/* ===== PlotStudio Multi-Panel Layout Page, Linked Axes & Universal Vector SVG Composer (PS_LAYOUT_COMPOSE_PRO) ===== */
(function(){
  if(window.PS_LAYOUT_COMPOSE_PRO) return;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

  /* ---- 1. FALLBACK VECTOR SVG SERIALIZER ---- */
  function chartToSvg(chartInst, opts){
    opts = opts || {};
    if(!chartInst || !chartInst.config) throw new Error('No active Chart.js instance available.');
    const type = chartInst.config.type || 'line';
    const canvas = chartInst.canvas || { width: 640, height: 400 };
    const W = Math.max(200, Number(opts.width) || canvas.width || 640);
    const H = Math.max(150, Number(opts.height) || canvas.height || 400);
    const bg = opts.bg || '#ffffff';
    const ink = opts.ink || '#1e293b';
    const dimInk = opts.dimInk || '#475569';
    const title = opts.title != null ? opts.title : (chartInst.options && chartInst.options.plugins && chartInst.options.plugins.title && chartInst.options.plugins.title.text ? chartInst.options.plugins.title.text : '');

    let inner = '<rect x="0" y="0" width="'+W+'" height="'+H+'" fill="'+bg+'"/>';
    if(title) inner += '<text x="'+(W/2)+'" y="20" text-anchor="middle" font-size="14" font-weight="700" fill="'+ink+'">'+esc(title)+'</text>';

    if(type === 'pie' || type === 'doughnut'){
      const meta = chartInst.getDatasetMeta(0);
      const arcs = (meta && meta.data) || [];
      const ds = (chartInst.data && chartInst.data.datasets && chartInst.data.datasets[0]) || {};
      const cols = Array.isArray(ds.backgroundColor) ? ds.backgroundColor : ['#2563eb','#dc2626','#059669','#d97706','#7c3aed','#0891b2'];
      arcs.forEach((arc, i) => {
        if(!arc) return;
        const cx = arc.x, cy = arc.y, ro = arc.outerRadius || 100, ri = arc.innerRadius || 0;
        const a0 = arc.startAngle, a1 = arc.endAngle, da = a1 - a0;
        if(da <= 1e-6) return;
        const large = da > Math.PI ? 1 : 0;
        const x0 = cx + ro * Math.cos(a0), y0 = cy + ro * Math.sin(a0);
        const x1 = cx + ro * Math.cos(a1), y1 = cy + ro * Math.sin(a1);
        const fill = cols[i % cols.length];
        let dPath;
        if(ri > 0.5){
          const xi1 = cx + ri * Math.cos(a1), yi1 = cy + ri * Math.sin(a1);
          const xi0 = cx + ri * Math.cos(a0), yi0 = cy + ri * Math.sin(a0);
          dPath = 'M'+x0.toFixed(2)+' '+y0.toFixed(2)+' A'+ro+' '+ro+' 0 '+large+' 1 '+x1.toFixed(2)+' '+y1.toFixed(2)+' L'+xi1.toFixed(2)+' '+yi1.toFixed(2)+' A'+ri+' '+ri+' 0 '+large+' 0 '+xi0.toFixed(2)+' '+yi0.toFixed(2)+' Z';
        } else {
          dPath = 'M'+cx.toFixed(2)+' '+cy.toFixed(2)+' L'+x0.toFixed(2)+' '+y0.toFixed(2)+' A'+ro+' '+ro+' 0 '+large+' 1 '+x1.toFixed(2)+' '+y1.toFixed(2)+' Z';
        }
        inner += '<path d="'+dPath+'" fill="'+fill+'" stroke="#ffffff" stroke-width="1.5"/>';
      });
    } else if(type === 'radar' || type === 'polarArea'){
      const rScale = chartInst.scales && chartInst.scales.r;
      const cx = rScale ? rScale.xCenter : W / 2, cy = rScale ? rScale.yCenter : H / 2;
      const rad = rScale ? rScale.drawingArea : Math.min(W, H) * 0.34;
      for(let g = 1; g <= 4; g++){
        inner += '<circle cx="'+cx+'" cy="'+cy+'" r="'+((rad * g) / 4).toFixed(1)+'" fill="none" stroke="#cbd5e1" stroke-dasharray="3,2"/>';
      }
      (chartInst.data.datasets || []).forEach((ds, di) => {
        const meta = chartInst.getDatasetMeta(di);
        if(!meta || meta.hidden || !meta.data || !meta.data.length) return;
        const col = ds.borderColor || '#2563eb';
        const pts = meta.data.map(el => el.x.toFixed(2)+','+el.y.toFixed(2)).join(' ');
        inner += '<polygon points="'+pts+'" fill="'+(ds.backgroundColor || col)+'" fill-opacity="0.22" stroke="'+col+'" stroke-width="2"/>';
      });
    } else {
      const ca = chartInst.chartArea || { left: 48, top: 28, right: W - 18, bottom: H - 34 };
      ['x', 'y', 'y1'].forEach(axId => {
        const sc = chartInst.scales && chartInst.scales[axId];
        if(!sc) return;
        (sc.ticks || []).forEach(tk => {
          if(axId === 'x'){
            const x = sc.getPixelForValue(tk.value);
            inner += '<line x1="'+x.toFixed(1)+'" y1="'+ca.top+'" x2="'+x.toFixed(1)+'" y2="'+ca.bottom+'" stroke="#e2e8f0" stroke-width="1"/>';
            inner += '<text x="'+x.toFixed(1)+'" y="'+(ca.bottom + 14)+'" text-anchor="middle" font-size="10" fill="'+dimInk+'">'+esc(tk.label != null ? tk.label : tk.value)+'</text>';
          } else {
            const y = sc.getPixelForValue(tk.value);
            if(axId === 'y') inner += '<line x1="'+ca.left+'" y1="'+y.toFixed(1)+'" x2="'+ca.right+'" y2="'+y.toFixed(1)+'" stroke="#e2e8f0" stroke-width="1"/>';
            const xp = axId === 'y' ? ca.left - 5 : ca.right + 5;
            const anc = axId === 'y' ? 'end' : 'start';
            inner += '<text x="'+xp.toFixed(1)+'" y="'+(y + 3).toFixed(1)+'" text-anchor="'+anc+'" font-size="10" fill="'+dimInk+'">'+esc(tk.label != null ? tk.label : tk.value)+'</text>';
          }
        });
      });
      inner += '<rect x="'+ca.left+'" y="'+ca.top+'" width="'+(ca.right - ca.left)+'" height="'+(ca.bottom - ca.top)+'" fill="none" stroke="'+ink+'" stroke-width="1.2"/>';

      (chartInst.data.datasets || []).forEach((ds, di) => {
        const meta = chartInst.getDatasetMeta(di);
        if(!meta || meta.hidden || !meta.data || !meta.data.length) return;
        const col = ds.borderColor || '#1d4ed8';
        const fill = ds.backgroundColor || col;
        if(meta.type === 'bar'){
          meta.data.forEach(el => {
            const bw = el.width || 12, x = el.x - bw / 2, y = Math.min(el.y, el.base), bh = Math.abs(el.base - el.y);
            inner += '<rect x="'+x.toFixed(1)+'" y="'+y.toFixed(1)+'" width="'+bw.toFixed(1)+'" height="'+bh.toFixed(1)+'" fill="'+fill+'" stroke="'+col+'" stroke-width="1"/>';
          });
        } else if(meta.type === 'bubble'){
          meta.data.forEach((el, pi) => {
            const r = (ds.data[pi] && ds.data[pi].r) || (el.options && el.options.radius) || 5;
            inner += '<circle cx="'+el.x.toFixed(1)+'" cy="'+el.y.toFixed(1)+'" r="'+r+'" fill="'+fill+'" fill-opacity="0.65" stroke="'+col+'" stroke-width="1"/>';
          });
        } else {
          const showLine = (ds.showLine !== false && meta.type !== 'scatter') || (meta.type === 'scatter' && ds.showLine);
          if(showLine){
            const pts = meta.data.map(el => el.x.toFixed(1)+','+el.y.toFixed(1)).join(' ');
            inner += '<polyline points="'+pts+'" fill="none" stroke="'+col+'" stroke-width="'+(ds.borderWidth || 2)+'"/>';
          }
          const pr = ds.pointRadius !== undefined ? ds.pointRadius : 3;
          if(pr > 0){
            meta.data.forEach(el => inner += '<circle cx="'+el.x.toFixed(1)+'" cy="'+el.y.toFixed(1)+'" r="'+pr+'" fill="'+col+'"/>');
          }
        }
      });
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+W+' '+H+'" width="'+W+'" height="'+H+'" font-family="Segoe UI, Arial, sans-serif">'+inner+'</svg>';
  }

  /* ---- 2. MULTI-PANEL COMPOSITE SVG GENERATOR ---- */
  function extractInnerSvg(svgStr){
    const cleaned = String(svgStr || '').replace(/<\?xml[\s\S]*?\?>/i, '');
    const m = cleaned.match(/<svg\b([^>]*)>([\s\S]*?)<\/svg>/i);
    if(!m) return { vb: [0, 0, 450, 250], body: cleaned };
    const attrs = m[1];
    let vb = [0, 0, 450, 250];
    const vbM = attrs.match(/viewBox\s*=\s*["']([^"']+)["']/i);
    if(vbM){
      const nums = vbM[1].trim().split(/[\s,]+/).filter(Boolean).map(Number);
      if(nums.length === 4 && nums[2] > 0 && nums[3] > 0) vb = nums;
    } else {
      const wM = attrs.match(/\bwidth\s*=\s*["']?([\d.]+)/i), hM = attrs.match(/\bheight\s*=\s*["']?([\d.]+)/i);
      if(wM && hM) vb = [0, 0, Number(wM[1]) || 450, Number(hM[1]) || 250];
    }
    return { vb, body: m[2] };
  }

  function formatPanelLabel(idx, style){
    const ch = String.fromCharCode(65 + (idx % 26));
    const lc = ch.toLowerCase();
    if(style === 'none') return '';
    if(style === 'paren_lower') return '(' + lc + ')';
    if(style === 'paren_upper') return '(' + ch + ')';
    if(style === 'upper') return ch;
    return lc;
  }

  function composeLayoutSvg(panels, opts){
    opts = opts || {};
    const list = (panels || []).slice();
    const cols = Math.max(1, Math.min(4, Math.round(Number(opts.cols) || 2)));
    const rows = Math.max(1, Math.ceil(Math.max(1, list.length) / cols));
    const pageW = Math.max(400, Number(opts.pageW) || 1100);
    const labelPos = opts.labelPos || 'inside'; // inside | outside | bottom_left | top_center
    const linkX = !!opts.linkX;
    const linkY = !!opts.linkY;
    const baseGap = Math.max(4, Number(opts.gap) || 20);
    const gap = (linkX || linkY) ? Math.min(baseGap, 14) : baseGap;
    const pad = Math.max(labelPos === 'outside' ? 34 : 18, Number(opts.pad) || (labelPos === 'outside' ? 34 : 24));
    const masterTitle = String(opts.masterTitle || '').trim();
    const headerH = masterTitle ? 38 : (linkX || linkY ? 18 : 0);
    const panelAspect = Math.max(0.45, Math.min(1.4, Number(opts.panelAspect) || 0.66));
    const cellW = (pageW - 2 * pad - (cols - 1) * gap) / cols;
    const cellH = cellW * panelAspect;
    const pageH = Math.round(2 * pad + headerH + rows * cellH + (rows - 1) * gap);
    const labelStyle = opts.labelStyle || 'paren_lower';

    let out = '<rect x="0" y="0" width="'+pageW+'" height="'+pageH+'" fill="'+(opts.bg || '#ffffff')+'"/>';
    if(masterTitle){
      out += '<text x="'+(pageW / 2)+'" y="'+(pad + 18)+'" text-anchor="middle" font-size="18" font-weight="700" fill="#0f172a">'+esc(masterTitle)+'</text>';
    }
    if(linkX || linkY){
      const badge = 'Linked Axes: ' + [linkX ? 'X' : '', linkY ? 'Y' : ''].filter(Boolean).join(' & ');
      out += '<text x="'+(pageW - pad)+'" y="'+(pad + 12)+'" text-anchor="end" font-size="10.5" font-weight="600" fill="#0369a1">'+esc(badge)+'</text>';
    }

    list.forEach((pn, idx) => {
      const r = Math.floor(idx / cols), c = idx % cols;
      const x = pad + c * (cellW + gap);
      const y = pad + headerH + r * (cellH + gap);
      const headOffset = pn.title ? 20 : 0;
      out += '<g id="panel_'+(idx + 1)+'">';
      out += '<rect x="'+x.toFixed(1)+'" y="'+y.toFixed(1)+'" width="'+cellW.toFixed(1)+'" height="'+cellH.toFixed(1)+'" fill="#ffffff" stroke="#cbd5e1" stroke-width="1"/>';
      if(pn.title){
        out += '<text x="'+(x + cellW / 2).toFixed(1)+'" y="'+(y + 14).toFixed(1)+'" text-anchor="middle" font-size="11.5" font-weight="600" fill="#334155">'+esc(pn.title)+'</text>';
      }
      if(pn.svgMarkup){
        const parsed = extractInnerSvg(pn.svgMarkup);
        const [vx, vy, vw, vh] = parsed.vb;
        out += '<svg x="'+x.toFixed(1)+'" y="'+(y + headOffset).toFixed(1)+'" width="'+cellW.toFixed(1)+'" height="'+(cellH - headOffset).toFixed(1)+'" viewBox="'+vx+' '+vy+' '+vw+' '+vh+'" preserveAspectRatio="xMidYMid meet">'+parsed.body+'</svg>';
      } else if(pn.dataUrl){
        out += '<image x="'+x.toFixed(1)+'" y="'+(y + headOffset).toFixed(1)+'" width="'+cellW.toFixed(1)+'" height="'+(cellH - headOffset).toFixed(1)+'" href="'+pn.dataUrl+'"/>';
      }
      const lbl = formatPanelLabel(idx, labelStyle);
      if(lbl){
        let lx = x + 10, ly = y + 18, anc = 'start';
        if(labelPos === 'outside'){ lx = x - 6; ly = y + 12; anc = 'end'; }
        else if(labelPos === 'bottom_left'){ lx = x + 10; ly = y + cellH - 8; anc = 'start'; }
        else if(labelPos === 'top_center'){ lx = x + cellW / 2; ly = y + 17; anc = 'middle'; }
        out += '<text x="'+lx.toFixed(1)+'" y="'+ly.toFixed(1)+'" text-anchor="'+anc+'" font-size="14" font-weight="800" fill="#0f172a">'+esc(lbl)+'</text>';
      }
      out += '</g>';
    });

    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+pageW+' '+pageH+'" width="'+pageW+'" height="'+pageH+'" font-family="Arial, Helvetica, sans-serif">'+out+'</svg>';
  }

  /* ---- 3. WORKSPACE PANEL SHELF, UNIVERSAL CAPTURE & LINKED AXES ---- */
  const shelf = [];
  let savedOpts = { cols: 2, labelStyle: 'paren_lower', labelPos: 'inside', pageW: 1100, gap: 20, masterTitle: '', linkX: false, linkY: false };

  function readActiveBounds(){
    const ch = (window.Chart && Chart.getChart && Chart.getChart('mainChart')) || window.chart;
    if(!ch || !ch.scales) return null;
    const xs = ch.scales.x, ys = ch.scales.y;
    const inv = (k, v) => (window._psAxisMasterInv && Number.isFinite(v)) ? window._psAxisMasterInv(k, v, ch) : v;
    const xMin = xs && Number.isFinite(xs.min) ? inv('x', xs.min) : NaN;
    const xMax = xs && Number.isFinite(xs.max) ? inv('x', xs.max) : NaN;
    const yMin = ys && Number.isFinite(ys.min) ? inv('y', ys.min) : NaN;
    const yMax = ys && Number.isFinite(ys.max) ? inv('y', ys.max) : NaN;
    if(!Number.isFinite(xMin) && !Number.isFinite(yMin)) return null;
    return { xMin, xMax, yMin, yMax };
  }

  function captureActiveSnapshot(customTitle, graphIdx){
    let svgMarkup = '';
    let dataUrl = '';
    const titleEl = $('chartTitle');
    const gObj = (Array.isArray(window.graphs) && typeof graphIdx === 'number' && window.graphs[graphIdx]) ? window.graphs[graphIdx] : null;
    const title = customTitle || (gObj && (gObj.title || gObj.name)) || (titleEl && titleEl.value) || ('Graph ' + (shelf.length + 1));

    // Universal capture via PSExport.buildSvgString (supports Chart.js, PlotKit, Heatmap, Contour, Violin, 3D, Brackets, Annotations)
    if(window.PSExport && typeof window.PSExport.buildSvgString === 'function'){
      try{ svgMarkup = window.PSExport.buildSvgString({ bg: '#ffffff', title: '' }) || ''; }catch(_){}
    }
    if(!svgMarkup && window.chart && window.chart.canvas){
      try{ svgMarkup = chartToSvg(window.chart, { title: '' }); }catch(_){}
    }
    if(window.chart && window.chart.canvas){
      try{ dataUrl = window.chart.canvas.toDataURL('image/png'); }catch(_){}
    } else if($('mainChart') && $('mainChart').toDataURL){
      try{ dataUrl = $('mainChart').toDataURL('image/png'); }catch(_){}
    }
    if(!svgMarkup && !dataUrl){
      const anySvg = document.querySelector('#chartCanvasWrap svg, .ps-svgbox svg, .ps-de-svgbox svg, .ps-chm-svgbox svg');
      if(anySvg) svgMarkup = anySvg.outerHTML;
    }
    if(!svgMarkup && !dataUrl){
      svgMarkup = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 260"><rect width="420" height="260" fill="#fff"/><rect x="44" y="20" width="356" height="210" fill="none" stroke="#334155"/><polyline fill="none" stroke="#1d4ed8" stroke-width="2" points="50,210 120,165 190,145 260,88 330,62 390,40"/></svg>';
    }
    return {
      id: 'p_' + (Date.now().toString(36)) + '_' + (shelf.length + 1),
      title,
      svgMarkup,
      dataUrl,
      graphIdx: typeof graphIdx === 'number' ? graphIdx : (Number.isInteger(window.activeGraphIdx) ? window.activeGraphIdx : null),
      bounds: readActiveBounds()
    };
  }

  function captureCurrentGraph(customTitle, optGraphIdx){
    const curIdx = Number.isInteger(window.activeGraphIdx) ? window.activeGraphIdx : 0;
    const targetIdx = (typeof optGraphIdx === 'number' && Number.isInteger(optGraphIdx) && window.graphs && window.graphs[optGraphIdx]) ? optGraphIdx : curIdx;
    let item;
    if(targetIdx !== curIdx && typeof window.loadGraph === 'function'){
      try{
        window.loadGraph(targetIdx);
        item = captureActiveSnapshot(customTitle, targetIdx);
      } finally {
        try{ window.loadGraph(curIdx); }catch(_){}
      }
    } else {
      item = captureActiveSnapshot(customTitle, targetIdx);
    }
    shelf.push(item);
    return item;
  }

  function captureAllOpenGraphs(){
    const list = Array.isArray(window.graphs) ? window.graphs : [];
    if(!list.length) return [captureCurrentGraph()];
    const curIdx = Number.isInteger(window.activeGraphIdx) ? window.activeGraphIdx : 0;
    const added = [];
    try{
      for(let i = 0; i < list.length; i++){
        if(i !== curIdx && typeof window.loadGraph === 'function') window.loadGraph(i);
        const item = captureActiveSnapshot(list[i].title || list[i].name || ('Graph ' + (i + 1)), i);
        shelf.push(item);
        added.push(item);
      }
    } finally {
      if(typeof window.loadGraph === 'function' && Number.isInteger(curIdx)) try{ window.loadGraph(curIdx); }catch(_){}
    }
    return added;
  }

  function syncLinkedAxes(opts){
    opts = opts || {};
    const linkX = !!opts.linkX, linkY = !!opts.linkY;
    if((!linkX && !linkY) || !shelf.length) return 0;
    const finiteBounds = shelf.filter(p => p && p.bounds);
    if(!finiteBounds.length) return 0;

    let gxMin = Infinity, gxMax = -Infinity, gyMin = Infinity, gyMax = -Infinity;
    finiteBounds.forEach(p => {
      if(Number.isFinite(p.bounds.xMin)) gxMin = Math.min(gxMin, p.bounds.xMin);
      if(Number.isFinite(p.bounds.xMax)) gxMax = Math.max(gxMax, p.bounds.xMax);
      if(Number.isFinite(p.bounds.yMin)) gyMin = Math.min(gyMin, p.bounds.yMin);
      if(Number.isFinite(p.bounds.yMax)) gyMax = Math.max(gyMax, p.bounds.yMax);
    });

    const curIdx = Number.isInteger(window.activeGraphIdx) ? window.activeGraphIdx : 0;
    let updated = 0;
    try{
      shelf.forEach((pn, idx) => {
        if(pn.graphIdx == null || !window.graphs || !window.graphs[pn.graphIdx] || typeof window.loadGraph !== 'function') return;
        window.loadGraph(pn.graphIdx);
        window._psAxis = window._psAxis || {};
        if(linkX && Number.isFinite(gxMin) && Number.isFinite(gxMax) && gxMax > gxMin){
          window._psAxis.x = Object.assign({}, window._psAxis.x || {}, { min: gxMin, max: gxMax });
        }
        if(linkY && Number.isFinite(gyMin) && Number.isFinite(gyMax) && gyMax > gyMin){
          window._psAxis.y = Object.assign({}, window._psAxis.y || {}, { min: gyMin, max: gyMax });
        }
        if(typeof window.plotGraph === 'function') window.plotGraph();
        if(typeof window.syncActiveGraphFromUI === 'function') window.syncActiveGraphFromUI();
        const refreshed = captureActiveSnapshot(pn.title, pn.graphIdx);
        shelf[idx] = Object.assign({}, pn, { svgMarkup: refreshed.svgMarkup, dataUrl: refreshed.dataUrl, bounds: refreshed.bounds });
        updated++;
      });
    } finally {
      if(typeof window.loadGraph === 'function' && Number.isInteger(curIdx)) try{ window.loadGraph(curIdx); }catch(_){}
    }
    return updated;
  }

  function addPanelSvg(svgMarkup, title){
    const item = { id: 'p_' + (Date.now().toString(36)) + '_' + (shelf.length + 1), title: title || ('Panel ' + (shelf.length + 1)), svgMarkup, dataUrl: '', graphIdx: null, bounds: null };
    shelf.push(item);
    return item;
  }

  function serializeState(){
    return {
      opts: Object.assign({}, savedOpts),
      shelf: shelf.map(pn => ({
        id: pn.id, title: pn.title, svgMarkup: pn.svgMarkup || '', dataUrl: pn.dataUrl || '',
        graphIdx: pn.graphIdx != null ? pn.graphIdx : null,
        bounds: pn.bounds || null
      }))
    };
  }

  function restoreState(st){
    shelf.length = 0;
    if(st && st.opts) savedOpts = Object.assign({}, savedOpts, st.opts);
    else savedOpts = { cols: 2, labelStyle: 'paren_lower', labelPos: 'inside', pageW: 1100, gap: 20, masterTitle: '', linkX: false, linkY: false };
    if(st && Array.isArray(st.shelf)){
      st.shelf.forEach(pn => { if(pn) shelf.push(Object.assign({}, pn)); });
    }
    if(modalBuilt){
      if($('psLcCols')) $('psLcCols').value = String(savedOpts.cols || 2);
      if($('psLcLblFmt')) $('psLcLblFmt').value = savedOpts.labelStyle || 'paren_lower';
      if($('psLcLblPos')) $('psLcLblPos').value = savedOpts.labelPos || 'inside';
      if($('psLcWidth')) $('psLcWidth').value = String(savedOpts.pageW || 1100);
      if($('psLcGap')) $('psLcGap').value = String(savedOpts.gap || 20);
      if($('psLcTitle')) $('psLcTitle').value = savedOpts.masterTitle || '';
      if($('psLcLinkX')) $('psLcLinkX').checked = !!savedOpts.linkX;
      if($('psLcLinkY')) $('psLcLinkY').checked = !!savedOpts.linkY;
      if(ensureModal._render) ensureModal._render();
    }
  }

  /* ---- Modal UI Construction ---- */
  let modalBuilt = false, lastCompositeSvg = '';

  function ensureModal(){
    if(modalBuilt && $('psLayoutCompBack')) return;
    modalBuilt = true;
    const d = document.createElement('div');
    d.id = 'psLayoutCompBack';
    d.innerHTML =
      '<div id="psLayoutCompBox" role="dialog" aria-label="PlotStudio Multi-Panel Layout & Vector SVG Composer">' +
        '<div id="psLcHead"><span>PlotStudio Multi-Panel Layout Page &amp; Vector SVG Composer <span class="ps-lc-badge">1x2 / 2x2 / 2x3 · Linked Axes · SVG / PNG / PDF</span></span><button id="psLcClose" type="button" title="Close">\u00d7</button></div>' +
        '<div id="psLcBody">' +
          '<div class="ps-lc-card"><div class="ps-lc-grid">' +
            '<div class="ps-lc-fld"><label>Grid Columns</label><select id="psLcCols"><option value="1">1 Col (Vertical Stack)</option><option value="2" selected>2 Cols (1x2 / 2x2 / 2x3)</option><option value="3">3 Cols (1x3 / 2x3)</option><option value="4">4 Cols (2x4 Strip)</option></select></div>' +
            '<div class="ps-lc-fld"><label>Panel Labels</label><select id="psLcLblFmt"><option value="paren_lower" selected>(a), (b), (c)</option><option value="paren_upper">(A), (B), (C)</option><option value="upper">A, B, C</option><option value="none">No Labels</option></select></div>' +
            '<div class="ps-lc-fld"><label>Label Position</label><select id="psLcLblPos"><option value="inside" selected>Top-Left Inside</option><option value="outside">Top-Left Outside</option><option value="bottom_left">Bottom-Left Inside</option><option value="top_center">Top-Center</option></select></div>' +
            '<div class="ps-lc-fld"><label>Page Width (px)</label><input id="psLcWidth" type="number" min="400" max="2400" step="50" value="1100"></div>' +
            '<div class="ps-lc-fld"><label>Gap (px)</label><input id="psLcGap" type="number" min="4" max="80" value="20"></div>' +
            '<div class="ps-lc-fld"><label>Master Figure Title</label><input id="psLcTitle" type="text" placeholder="Optional banner title..."></div>' +
            '<div class="ps-lc-fld"><label>Source Graph</label><select id="psLcGraphPick"></select></div>' +
            '<div class="ps-lc-fld" style="justify-content:flex-end;gap:4px"><div style="display:flex;gap:4px"><button id="psLcCapBtn" type="button" class="btn primary" style="height:27px;flex:1">+ Capture</button><button id="psLcCapAllBtn" type="button" class="btn" style="height:27px" title="Capture every open graph in workbook">+ All Graphs</button></div></div>' +
          '</div>' +
          '<div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin-top:8px;padding-top:6px;border-top:1px solid var(--o-line-soft,#cbd5e1)">' +
            '<label style="display:inline-flex;align-items:center;gap:5px;font-size:11.5px;cursor:pointer"><input id="psLcLinkX" type="checkbox"> Link X Axis Range Across Panels</label>' +
            '<label style="display:inline-flex;align-items:center;gap:5px;font-size:11.5px;cursor:pointer"><input id="psLcLinkY" type="checkbox"> Link Y Axis Range Across Panels</label>' +
            '<button id="psLcSyncAxBtn" type="button" class="btn" title="Synchronize shared X/Y bounds across captured graphs and re-render panels">Sync Linked Axes</button>' +
          '</div></div>' +
          '<div class="ps-lc-split">' +
            '<div>' +
              '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px"><strong>Layout Shelf (<span id="psLcCount">0</span>)</strong><span style="display:flex;gap:4px"><button id="psLcDemoBtn" type="button" class="btn">Seed 4 Sample</button><button id="psLcClearBtn" type="button" class="btn">Clear</button></span></div>' +
              '<div id="psLcList" class="ps-lc-list"></div>' +
            '</div>' +
            '<div>' +
              '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px"><strong>Composite Layout Preview</strong><button id="psLcRenderBtn" type="button" class="btn primary">Refresh Layout</button></div>' +
              '<div id="psLcPreview" class="ps-lc-preview"></div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div id="psLcFoot">' +
          '<span id="psLcStatus" class="ps-lc-status">Ready — capture open graphs or build a multi-panel publication sheet.</span>' +
          '<button id="psLcExpSvgBtn" type="button" class="btn primary">Download SVG</button>' +
          '<button id="psLcExpPngBtn" type="button" class="btn">Download PNG (Hi-DPI)</button>' +
          '<button id="psLcExpPdfBtn" type="button" class="btn">Print / PDF</button>' +
          '<button id="psLcReportBtn" type="button" class="btn">Save to Report Sheet</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(d);

    const refreshGraphPicker = () => {
      const sel = $('psLcGraphPick');
      if(!sel) return;
      const list = Array.isArray(window.graphs) ? window.graphs : [];
      const curIdx = Number.isInteger(window.activeGraphIdx) ? window.activeGraphIdx : 0;
      sel.innerHTML = list.length ? list.map((g, i) => '<option value="'+i+'"'+(i===curIdx?' selected':'')+'>'+esc((g.name||('Graph '+(i+1))) + (g.title ? (' — ' + g.title) : ''))+'</option>').join('') : '<option value="0">Active Graph</option>';
    };

    const syncSavedOpts = () => {
      savedOpts = {
        cols: Number($('psLcCols').value) || 2,
        labelStyle: $('psLcLblFmt').value,
        labelPos: $('psLcLblPos').value,
        pageW: Number($('psLcWidth').value) || 1100,
        gap: Number($('psLcGap').value) || 20,
        masterTitle: $('psLcTitle').value,
        linkX: !!$('psLcLinkX').checked,
        linkY: !!$('psLcLinkY').checked
      };
    };

    $('psLcClose').onclick = () => d.classList.remove('open');
    d.addEventListener('mousedown', e => { if(e.target === d) d.classList.remove('open'); });

    const renderComposer = () => {
      refreshGraphPicker();
      syncSavedOpts();
      $('psLcCount').textContent = String(shelf.length);
      $('psLcList').innerHTML = shelf.length ? shelf.map((pn, i) =>
        '<div class="ps-lc-item"><span class="meta"><b>'+formatPanelLabel(i, savedOpts.labelStyle)+'</b> '+esc(pn.title)+'</span>' +
        '<button type="button" class="btn ps-lc-up" data-idx="'+i+'">Up</button>' +
        '<button type="button" class="btn ps-lc-del" data-idx="'+i+'">Del</button></div>'
      ).join('') : '<div style="padding:12px;color:var(--o-ink-dim,#64748b)">No panels captured yet. Pick a graph above and click "+ Capture" or "+ All Graphs".</div>';

      document.querySelectorAll('#psLcList .ps-lc-del').forEach(b => b.onclick = () => {
        shelf.splice(Number(b.dataset.idx), 1); renderComposer();
      });
      document.querySelectorAll('#psLcList .ps-lc-up').forEach(b => b.onclick = () => {
        const i = Number(b.dataset.idx);
        if(i > 0){ const t = shelf[i - 1]; shelf[i - 1] = shelf[i]; shelf[i] = t; renderComposer(); }
      });

      if(shelf.length){
        lastCompositeSvg = composeLayoutSvg(shelf, savedOpts);
        $('psLcPreview').innerHTML = lastCompositeSvg;
      } else {
        lastCompositeSvg = '';
        $('psLcPreview').innerHTML = '<div style="color:var(--o-ink-dim,#64748b)">Composite preview appears here.</div>';
      }
    };

    $('psLcCapBtn').onclick = () => {
      const sel = $('psLcGraphPick');
      const idx = sel && sel.value !== '' ? Number(sel.value) : undefined;
      const item = captureCurrentGraph(undefined, Number.isFinite(idx) ? idx : undefined);
      renderComposer();
      $('psLcStatus').textContent = 'Captured panel "' + item.title + '" (' + shelf.length + ' total).';
    };
    $('psLcCapAllBtn').onclick = () => {
      const added = captureAllOpenGraphs();
      renderComposer();
      $('psLcStatus').textContent = 'Captured ' + added.length + ' open graph(s) onto composite layout.';
    };
    $('psLcSyncAxBtn').onclick = () => {
      syncSavedOpts();
      if(!savedOpts.linkX && !savedOpts.linkY){
        $('psLcLinkX').checked = true; $('psLcLinkY').checked = true;
        syncSavedOpts();
      }
      const n = syncLinkedAxes(savedOpts);
      renderComposer();
      $('psLcStatus').textContent = n ? ('Synchronized shared axes across ' + n + ' captured graph panel(s).') : 'Capture open workbook graphs first to synchronize linked axes.';
    };
    $('psLcClearBtn').onclick = () => { shelf.length = 0; renderComposer(); $('psLcStatus').textContent = 'Cleared layout shelf.'; };
    $('psLcDemoBtn').onclick = () => {
      const titles = ['Signal Kinetics', 'Bar Comparison', 'Scatter Correlation', 'Residual Check'];
      const ptsList = ['40,200 120,160 200,110 280,65 380,35', '40,180 120,130 200,150 280,90 380,115', '40,190 120,145 200,105 280,75 380,45', '40,120 120,115 200,125 280,118 380,122'];
      const cols = ['#1d4ed8', '#dc2626', '#059669', '#7c3aed'];
      titles.forEach((tt, i) => {
        addPanelSvg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 240"><rect width="420" height="240" fill="#fff"/><rect x="36" y="18" width="364" height="196" fill="none" stroke="#334155"/><polyline fill="none" stroke="'+cols[i]+'" stroke-width="2.2" points="'+ptsList[i]+'"/></svg>', tt);
      });
      renderComposer();
      $('psLcStatus').textContent = 'Added 4 vector sample panels to layout grid.';
    };
    $('psLcRenderBtn').onclick = renderComposer;
    ['psLcCols','psLcLblFmt','psLcLblPos','psLcLinkX','psLcLinkY'].forEach(id => {
      if($(id)) $(id).onchange = renderComposer;
    });

    $('psLcExpSvgBtn').onclick = () => {
      if(!lastCompositeSvg){ $('psLcStatus').textContent = 'Capture or add panels first.'; return; }
      try{
        const blob = new Blob([lastCompositeSvg], { type: 'image/svg+xml' });
        if(window.psDeliver) window.psDeliver(blob, 'multi_panel_layout.svg');
        else if(typeof window.triggerDownload === 'function') window.triggerDownload(URL.createObjectURL(blob), 'multi_panel_layout.svg');
        $('psLcStatus').textContent = 'Exported composite multi-panel vector SVG.';
      }catch(e){ $('psLcStatus').textContent = 'SVG ready in composer (' + lastCompositeSvg.length + ' chars).'; }
    };

    $('psLcExpPngBtn').onclick = () => {
      if(!lastCompositeSvg){ $('psLcStatus').textContent = 'Capture or add panels first.'; return; }
      try{
        const svgUrl = URL.createObjectURL(new Blob([lastCompositeSvg], { type: 'image/svg+xml;charset=utf-8' }));
        const img = new Image();
        img.onload = () => {
          try{
            const vb = extractInnerSvg(lastCompositeSvg).vb;
            const scale = 2;
            const w = Math.max(400, Math.round((vb[2] || 1100) * scale));
            const h = Math.max(300, Math.round((vb[3] || 700) * scale));
            const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
            const cx = cv.getContext('2d');
            cx.fillStyle = '#ffffff'; cx.fillRect(0, 0, w, h);
            cx.drawImage(img, 0, 0, w, h);
            cv.toBlob(blob => {
              if(blob){
                if(window.psDeliver) window.psDeliver(blob, 'multi_panel_layout.png');
                else if(typeof window.triggerDownload === 'function') window.triggerDownload(URL.createObjectURL(blob), 'multi_panel_layout.png');
              }
              URL.revokeObjectURL(svgUrl);
              $('psLcStatus').textContent = 'Exported Hi-DPI composite PNG (' + w + 'x' + h + ').';
            }, 'image/png');
          }catch(_){ URL.revokeObjectURL(svgUrl); }
        };
        img.onerror = () => { URL.revokeObjectURL(svgUrl); $('psLcStatus').textContent = 'PNG rasterization unavailable here — export SVG instead.'; };
        img.src = svgUrl;
      }catch(_){}
    };

    $('psLcExpPdfBtn').onclick = () => {
      if(!lastCompositeSvg){ $('psLcStatus').textContent = 'Capture or add panels first.'; return; }
      const w = window.open('', '_blank', 'width=980,height=720');
      if(!w){ $('psLcStatus').textContent = 'Pop-up blocked — save to Report Sheet or download SVG to print.'; return; }
      w.document.open();
      w.document.write('<!doctype html><html><head><title>PlotStudio Layout</title><style>@page{size:landscape;margin:10mm}body{margin:0;display:flex;justify-content:center;align-items:center;background:#fff}svg{max-width:100%;height:auto}</style></head><body>' + lastCompositeSvg + '<script>window.onload=function(){setTimeout(function(){window.print();},120);};<\/script></body></html>');
      w.document.close();
      $('psLcStatus').textContent = 'Opened print/PDF view for composite multi-panel layout.';
    };

    $('psLcReportBtn').onclick = () => {
      if(typeof window.psCreateReportSheet !== 'function') return;
      window.psCreateReportSheet({
        title: 'Multi-Panel Layout (' + shelf.length + ' panels)',
        category: 'LAYOUT COMPOSER',
        html: lastCompositeSvg || '<p>Capture panels first.</p>'
      });
      $('psLcStatus').textContent = 'Saved composite SVG figure to Report Sheet.';
    };

    ensureModal._render = renderComposer;
    restoreState({ opts: savedOpts, shelf: shelf.slice() });
  }

  function open(){
    ensureModal();
    if(ensureModal._render) ensureModal._render();
    $('psLayoutCompBack').classList.add('open');
  }

  function installHooks(){
    const prevBtn = $('psThermalProBtn') || $('psChromProBtn') || $('psDoeRsmBtn') || $('psStatProBtn');
    if(prevBtn && prevBtn.parentElement && !$('psLayoutCompBtn')){
      const b = document.createElement('button');
      b.type = 'button'; b.id = 'psLayoutCompBtn'; b.className = 'btn';
      b.textContent = 'Layout Composer Pro...';
      b.title = 'PlotStudio Multi-Panel Layout Page (1x2, 2x2, 2x3) & Universal Vector SVG Composer';
      b.onclick = open;
      prevBtn.parentElement.appendChild(b);
    }
    const graphDrop = ($('mGrPlotDet') && $('mGrPlotDet').parentElement) || document.querySelector('[data-menu="graph"] .m-drop');
    if(graphDrop && !$('mGrLayoutCompPro')){
      const mb = document.createElement('button');
      mb.type = 'button'; mb.id = 'mGrLayoutCompPro';
      mb.textContent = 'Multi-Panel Layout Page & Vector SVG Composer...';
      mb.onclick = open;
      graphDrop.appendChild(mb);
    }
    if(window._psAnalysis && typeof window._psAnalysis.add === 'function' && !window.__psLayoutCompMenuAdded){
      window.__psLayoutCompMenuAdded = true;
      window._psAnalysis.add('Multi-Panel Layout Page & Composite SVG Composer...', open);
    }
  }

  function init(){
    installHooks();
    setTimeout(installHooks, 180);
    if(typeof window.addEventListener === 'function') window.addEventListener('load', () => setTimeout(installHooks, 960));
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.PS_LAYOUT_COMPOSE_PRO = {
    chartToSvg, composeLayoutSvg, captureCurrentGraph, captureAllOpenGraphs, syncLinkedAxes,
    addPanelSvg, shelf, serializeState, restoreState, open, installHooks
  };
  window.psOriginR4Step04Init = init;

  if(window.PSX && PSX.bump){
    PSX.bump('v171', 281, 'PlotStudio Step 9/10: Multi-Panel Layout Composer Pro — Universal SVG Capture, Linked X/Y Axes, PNG/PDF Export & Persistence');
  }
})();
