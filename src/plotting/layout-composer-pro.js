/* ===== PlotStudio Round 4 Step 4/10: Multi-Panel Layout Page & Universal Vector SVG Composer (PS_LAYOUT_COMPOSE_PRO) ===== */
(function(){
  if(window.PS_LAYOUT_COMPOSE_PRO) return;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

  /* ---- 1. UNIVERSAL VECTOR SVG SERIALIZER (Line/Bar/Scatter/Pie/Doughnut/Radar/Bubble + Contour SVGs) ---- */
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
      // Axes gridlines & ticks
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
    const m = String(svgStr || '').match(/<svg\b([^>]*)>([\s\S]*?)<\/svg>/i);
    if(!m) return { vb: [0, 0, 450, 250], body: svgStr || '' };
    const attrs = m[1];
    let vb = [0, 0, 450, 250];
    const vbM = attrs.match(/viewBox\s*=\s*["']([^"']+)["']/i);
    if(vbM){
      const nums = vbM[1].trim().split(/[\s,]+/).map(Number);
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
    const pad = Math.max(10, Number(opts.pad) || 24);
    const gap = Math.max(6, Number(opts.gap) || 20);
    const masterTitle = String(opts.masterTitle || '').trim();
    const headerH = masterTitle ? 36 : 0;
    const panelAspect = Math.max(0.45, Math.min(1.4, Number(opts.panelAspect) || 0.66));
    const cellW = (pageW - 2 * pad - (cols - 1) * gap) / cols;
    const cellH = cellW * panelAspect;
    const pageH = Math.round(2 * pad + headerH + rows * cellH + (rows - 1) * gap);
    const labelStyle = opts.labelStyle || 'paren_lower';
    const labelPos = opts.labelPos || 'inside'; // inside | outside

    let out = '<rect x="0" y="0" width="'+pageW+'" height="'+pageH+'" fill="'+(opts.bg || '#ffffff')+'"/>';
    if(masterTitle){
      out += '<text x="'+(pageW / 2)+'" y="'+(pad + 18)+'" text-anchor="middle" font-size="18" font-weight="700" fill="#0f172a">'+esc(masterTitle)+'</text>';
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
        const lx = labelPos === 'outside' ? x - 6 : x + 10;
        const ly = labelPos === 'outside' ? y + 12 : y + 18;
        const anc = labelPos === 'outside' ? 'end' : 'start';
        out += '<text x="'+lx.toFixed(1)+'" y="'+ly.toFixed(1)+'" text-anchor="'+anc+'" font-size="14" font-weight="800" fill="#0f172a">'+esc(lbl)+'</text>';
      }
      out += '</g>';
    });

    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+pageW+' '+pageH+'" width="'+pageW+'" height="'+pageH+'" font-family="Arial, Helvetica, sans-serif">'+out+'</svg>';
  }

  /* ---- 3. WORKSPACE PANEL SHELF & CAPTURE ---- */
  const shelf = [];
  function captureCurrentGraph(customTitle){
    let svgMarkup = '';
    let dataUrl = '';
    const titleEl = $('chartTitle');
    const title = customTitle || (titleEl && titleEl.value) || ('Graph ' + (shelf.length + 1));
    if(window.chart && window.chart.canvas){
      try{ svgMarkup = chartToSvg(window.chart, { title: '' }); }catch(_){}
      try{ dataUrl = window.chart.canvas.toDataURL('image/png'); }catch(_){}
    }
    if(!svgMarkup && !dataUrl){
      // Fallback: grab active Pro SVG if visible, else sample placeholder SVG
      const anySvg = document.querySelector('#chartCanvasWrap svg, .ps-svgbox svg, .ps-de-svgbox svg, .ps-chm-svgbox svg');
      if(anySvg) svgMarkup = anySvg.outerHTML;
    }
    if(!svgMarkup && !dataUrl){
      svgMarkup = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 260"><rect width="420" height="260" fill="#fff"/><rect x="44" y="20" width="356" height="210" fill="none" stroke="#334155"/><polyline fill="none" stroke="#1d4ed8" stroke-width="2" points="50,210 120,165 190,145 260,88 330,62 390,40"/></svg>';
    }
    const item = { id: 'p_' + (Date.now().toString(36)) + '_' + (shelf.length + 1), title, svgMarkup, dataUrl };
    shelf.push(item);
    return item;
  }

  function addPanelSvg(svgMarkup, title){
    const item = { id: 'p_' + (Date.now().toString(36)) + '_' + (shelf.length + 1), title: title || ('Panel ' + (shelf.length + 1)), svgMarkup, dataUrl: '' };
    shelf.push(item);
    return item;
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
        '<div id="psLcHead"><span>PlotStudio Multi-Panel Layout Page &amp; Vector SVG Composer <span class="ps-lc-badge">1x2 / 2x2 / 2x3 Grid · (a)(b)(c) Callouts · Universal Vector SVG</span></span><button id="psLcClose" type="button" title="Close">\u00d7</button></div>' +
        '<div id="psLcBody">' +
          '<div class="ps-lc-card"><div class="ps-lc-grid">' +
            '<div class="ps-lc-fld"><label>Grid Columns</label><select id="psLcCols"><option value="1">1 Col (Vertical Stack)</option><option value="2" selected>2 Cols (1x2 / 2x2 / 2x3)</option><option value="3">3 Cols (1x3 / 2x3)</option></select></div>' +
            '<div class="ps-lc-fld"><label>Panel Label Format</label><select id="psLcLblFmt"><option value="paren_lower" selected>(a), (b), (c)</option><option value="paren_upper">(A), (B), (C)</option><option value="upper">A, B, C</option><option value="none">No Labels</option></select></div>' +
            '<div class="ps-lc-fld"><label>Page Width (px)</label><input id="psLcWidth" type="number" min="400" max="2400" step="50" value="1100"></div>' +
            '<div class="ps-lc-fld"><label>Gap (px)</label><input id="psLcGap" type="number" min="4" max="80" value="20"></div>' +
            '<div class="ps-lc-fld"><label>Master Figure Title</label><input id="psLcTitle" type="text" placeholder="Optional banner title..."></div>' +
            '<div class="ps-lc-fld"><button id="psLcCapBtn" type="button" class="btn primary" style="height:27px">+ Capture Graph</button></div>' +
          '</div></div>' +
          '<div class="ps-lc-split">' +
            '<div>' +
              '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px"><strong>Layout Shelf (<span id="psLcCount">0</span>)</strong><button id="psLcDemoBtn" type="button" class="btn">Seed 4 Sample Panels</button></div>' +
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
          '<button id="psLcExpSvgBtn" type="button" class="btn primary">Download Composite SVG</button>' +
          '<button id="psLcReportBtn" type="button" class="btn">Save to Report Sheet</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(d);

    $('psLcClose').onclick = () => d.classList.remove('open');
    d.addEventListener('mousedown', e => { if(e.target === d) d.classList.remove('open'); });

    const renderComposer = () => {
      $('psLcCount').textContent = String(shelf.length);
      $('psLcList').innerHTML = shelf.length ? shelf.map((pn, i) =>
        '<div class="ps-lc-item"><span class="meta"><b>'+formatPanelLabel(i, $('psLcLblFmt').value)+'</b> '+esc(pn.title)+'</span>' +
        '<button type="button" class="btn ps-lc-up" data-idx="'+i+'">Up</button>' +
        '<button type="button" class="btn ps-lc-del" data-idx="'+i+'">Del</button></div>'
      ).join('') : '<div style="padding:12px;color:#64748b">No panels captured yet. Click "+ Capture Graph" or "Seed 4 Sample Panels".</div>';

      document.querySelectorAll('#psLcList .ps-lc-del').forEach(b => b.onclick = () => {
        shelf.splice(Number(b.dataset.idx), 1); renderComposer();
      });
      document.querySelectorAll('#psLcList .ps-lc-up').forEach(b => b.onclick = () => {
        const i = Number(b.dataset.idx);
        if(i > 0){ const t = shelf[i - 1]; shelf[i - 1] = shelf[i]; shelf[i] = t; renderComposer(); }
      });

      if(shelf.length){
        lastCompositeSvg = composeLayoutSvg(shelf, {
          cols: Number($('psLcCols').value) || 2,
          labelStyle: $('psLcLblFmt').value,
          pageW: Number($('psLcWidth').value) || 1100,
          gap: Number($('psLcGap').value) || 20,
          masterTitle: $('psLcTitle').value
        });
        $('psLcPreview').innerHTML = lastCompositeSvg;
      } else {
        lastCompositeSvg = '';
        $('psLcPreview').innerHTML = '<div style="color:#64748b">Composite preview appears here.</div>';
      }
    };

    $('psLcCapBtn').onclick = () => {
      const item = captureCurrentGraph();
      renderComposer();
      $('psLcStatus').textContent = 'Captured panel "' + item.title + '" (' + shelf.length + ' total).';
    };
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
    $('psLcCols').onchange = renderComposer;
    $('psLcLblFmt').onchange = renderComposer;

    $('psLcExpSvgBtn').onclick = () => {
      if(!lastCompositeSvg){ $('psLcStatus').textContent = 'Capture or add panels first.'; return; }
      try{
        const blob = new Blob([lastCompositeSvg], { type: 'image/svg+xml' });
        const url = URL.createObjectURL(blob);
        if(typeof window.triggerDownload === 'function') window.triggerDownload(url, 'multi_panel_layout.svg');
        else { const a = document.createElement('a'); a.href = url; a.download = 'multi_panel_layout.svg'; document.body.appendChild(a); a.click(); a.remove(); }
        $('psLcStatus').textContent = 'Exported composite multi-panel vector SVG.';
      }catch(e){ $('psLcStatus').textContent = 'SVG ready in composer (' + lastCompositeSvg.length + ' chars).'; }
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
    chartToSvg, composeLayoutSvg, captureCurrentGraph, addPanelSvg, shelf,
    open, installHooks
  };
  window.psOriginR4Step04Init = init;

  if(window.PSX && PSX.bump){
    PSX.bump('v171', 281, 'PlotStudio Round 4 Step 4/10: Multi-Panel Layout Composer Pro — 1x2/2x2/2x3 Grid, (a)(b)(c) Labels & Universal Vector SVG');
  }
})();
