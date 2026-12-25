/* ===== PlotStudio Round 4 Step 9/10: Graph Theme Organizer, Format Painter & Batch Cloner (PS_THEME_CLONE_PRO) ===== */
(function(){
  if(window.PS_THEME_CLONE_PRO) return;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

  /* ---- 1. SCIENTIFIC THEME PRESETS ---- */
  const THEME_PRESETS = {
    classic_frame: {
      id: 'classic_frame', name: 'Classic Closed Frame',
      lineSize: 2.0, pointSize: 3.5, showLegend: true, showGrid: 'off', boxFrame: true, tickDir: 'in',
      bgColor: '#ffffff', inkColor: '#0f172a',
      colors: ['#0f172a', '#dc2626', '#2563eb', '#16a34a', '#9333ea', '#d97706']
    },
    nature_npg: {
      id: 'nature_npg', name: 'Nature (NPG)',
      lineSize: 2.2, pointSize: 4.0, showLegend: true, showGrid: 'off', boxFrame: true, tickDir: 'out',
      bgColor: '#ffffff', inkColor: '#1e293b',
      colors: ['#E64B35', '#4DBBD5', '#00A087', '#3C5488', '#F39B7F', '#8491B4']
    },
    okabe_ito: {
      id: 'okabe_ito', name: 'Okabe-Ito Colorblind Safe',
      lineSize: 2.4, pointSize: 4.2, showLegend: true, showGrid: 'y', boxFrame: false, tickDir: 'out',
      bgColor: '#ffffff', inkColor: '#1e293b',
      colors: ['#E69F00', '#56B4E9', '#009E73', '#0072B2', '#D55E00', '#CC79A7']
    },
    science_minimal: {
      id: 'science_minimal', name: 'Science Minimalist',
      lineSize: 1.8, pointSize: 3.0, showLegend: true, showGrid: 'on', boxFrame: false, tickDir: 'out',
      bgColor: '#ffffff', inkColor: '#334155',
      colors: ['#1d4ed8', '#be123c', '#0f766e', '#6d28d9', '#b45309', '#475569']
    },
    dark_slide: {
      id: 'dark_slide', name: 'Dark Presentation Slide',
      lineSize: 2.5, pointSize: 4.0, showLegend: true, showGrid: 'on', boxFrame: true, tickDir: 'out',
      bgColor: '#0f172a', inkColor: '#f8fafc',
      colors: ['#38bdf8', '#f472b6', '#34d399', '#fbbf24', '#a78bfa', '#fb7185']
    }
  };

  const userThemes = [];
  let copiedFormat = null;
  let activeTheme = Object.assign({}, THEME_PRESETS.classic_frame);

  function captureTheme(name){
    const ch = window.chart;
    const cols = [];
    if(ch && ch.data && Array.isArray(ch.data.datasets)){
      ch.data.datasets.forEach(ds => cols.push(ds.borderColor || ds.backgroundColor || '#1d4ed8'));
    }
    const card = $('chartCard');
    const isAppDark = document.body.getAttribute('data-theme') === 'dark';
    const thm = {
      id: 'usr_' + Date.now().toString(36),
      name: String(name || 'Captured Theme').trim(),
      lineSize: ($('lineSizeSelect') && parseFloat($('lineSizeSelect').value)) || activeTheme.lineSize || 2.0,
      pointSize: ($('pointSizeSelect') && parseFloat($('pointSizeSelect').value)) || activeTheme.pointSize || 3.5,
      showLegend: $('showLegend') ? !!$('showLegend').checked : activeTheme.showLegend,
      showGrid: $('showGrid') ? $('showGrid').value : activeTheme.showGrid,
      boxFrame: activeTheme.boxFrame !== false,
      bgColor: (card && card.style.backgroundColor) || (isAppDark ? '#161b22' : (activeTheme.bgColor || '#ffffff')),
      inkColor: isAppDark ? '#e2e8f0' : (activeTheme.inkColor || '#0f172a'),
      colors: cols.length ? cols : activeTheme.colors.slice()
    };
    return thm;
  }

  function applyTheme(thmIn){
    const t = typeof thmIn === 'string' ? (THEME_PRESETS[thmIn] || userThemes.find(u => u.id === thmIn || u.name === thmIn)) : thmIn;
    if(!t) throw new Error('Theme not found.');
    activeTheme = Object.assign({}, t);

    if($('lineSizeSelect')) $('lineSizeSelect').value = String(t.lineSize || 2);
    if($('pointSizeSelect')) $('pointSizeSelect').value = String(t.pointSize || 3.5);
    if($('showLegend')) $('showLegend').checked = !!t.showLegend;
    if($('showGrid') && t.showGrid) $('showGrid').value = {off:'none', on:'solid', x:'solid', y:'solid'}[t.showGrid] || String(t.showGrid);
    const card = $('chartCard');
    const isAppDark = document.body.getAttribute('data-theme') === 'dark';
    if(card){
      if(t.id === 'dark_slide') card.style.backgroundColor = t.bgColor || '#0f172a';
      else if(isAppDark && (!t.bgColor || /^#f{3,6}$/i.test(t.bgColor))) card.style.backgroundColor = '';
      else if(t.bgColor) card.style.backgroundColor = t.bgColor;
    }

    const ch = window.chart;
    if(ch && ch.data && Array.isArray(ch.data.datasets)){
      ch.data.datasets.forEach((ds, idx) => {
        const col = t.colors[idx % t.colors.length];
        ds.borderColor = col;
        ds.backgroundColor = col;
        if(ds.type !== 'bar') ds.borderWidth = t.lineSize || 2;
        if(ds.pointRadius !== undefined) ds.pointRadius = t.pointSize || 3.5;
      });
      if(ch.options && ch.options.scales){
        ['x', 'y', 'y1'].forEach(k => {
          const sc = ch.options.scales[k];
          if(!sc) return;
          if(!sc.grid) sc.grid = {};
          sc.grid.display = t.showGrid === 'x' || t.showGrid === 'y' ? t.showGrid === k : !!t.showGrid && !/^(off|none)$/.test(t.showGrid);
          if(t.bgColor === '#0f172a') sc.grid.color = 'rgba(148,163,184,0.22)';
          if(!sc.ticks) sc.ticks = {};
          if(t.inkColor) sc.ticks.color = t.inkColor;
        });
      }
      window._psAxisFrame = { on: !!activeTheme.boxFrame };
      if(typeof window._psSetToolbarFrame === 'function') window._psSetToolbarFrame(!!activeTheme.boxFrame);
      if(typeof window.Chart !== 'undefined' && !window.__psThemeBoxPlugin){
        window.__psThemeBoxPlugin = true;
        window.Chart.register({
          id: 'psThemeBoxFrame',
          afterDraw(c){
            if(window._psAxisMasterActive && c && c.canvas && c.canvas.id==='mainChart') return;
            if(!activeTheme || !activeTheme.boxFrame || !c.chartArea) return;
            const ca = c.chartArea, ctx = c.ctx;
            ctx.save();
            ctx.strokeStyle = activeTheme.inkColor || '#0f172a';
            ctx.lineWidth = 1.25;
            const x0=Math.round(ca.left)+0.5, y0=Math.round(ca.top)+0.5, x1=Math.round(ca.right)+0.5, y1=Math.round(ca.bottom)+0.5;
            ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
            ctx.restore();
          }
        });
      }
      try{ ch.update('none'); }catch(_){}
    }
    return activeTheme;
  }

  function saveUserTheme(name){
    const thm = captureTheme(name);
    userThemes.push(thm);
    return thm;
  }

  /* ---- 2. BATCH MULTI-COLUMN GRAPH CLONER ---- */
  function cloneGraphAcrossCols(xColIdx, yColIdxs, themeSpec){
    const cols = window.columns || [], nr = window.numRows || 0;
    const t = themeSpec ? (typeof themeSpec === 'string' ? THEME_PRESETS[themeSpec] : themeSpec) : activeTheme;
    if(!cols.length || xColIdx < 0 || xColIdx >= cols.length) throw new Error('Invalid X column.');
    const xVals = [];
    for(let r = 0; r < nr; r++) xVals.push(parseFloat(cols[xColIdx].values[r]));

    const cloned = [];
    yColIdxs.forEach((yi, k) => {
      if(yi < 0 || yi >= cols.length) return;
      const yName = cols[yi].longName || cols[yi].name || ('Y' + (k + 1));
      const pts = [];
      for(let r = 0; r < nr; r++){
        const xv = xVals[r], yv = parseFloat(cols[yi].values[r]);
        if(Number.isFinite(xv) && Number.isFinite(yv)) pts.push([xv, yv]);
      }
      const color = (t && t.colors) ? t.colors[k % t.colors.length] : '#1d4ed8';
      const bg = (t && t.bgColor) || '#ffffff';
      const ink = (t && t.inkColor) || '#0f172a';

      // Build clean themed SVG clone
      const W = 420, H = 240, pad = { l: 46, r: 16, t: 24, b: 34 };
      const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
      let svg;
      if(pts.length >= 2){
        const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
        const xLo = (typeof __psMin==='function'?__psMin(xs):Math.min.apply(null,xs)), xHi = (typeof __psMax==='function'?__psMax(xs):Math.max.apply(null,xs)), yLo = (typeof __psMin==='function'?__psMin(ys):Math.min.apply(null,ys)), yHi = (typeof __psMax==='function'?__psMax(ys):Math.max.apply(null,ys));
        const spY = Math.max(1e-9, yHi - yLo);
        const px = v => pad.l + ((v - xLo) / Math.max(1e-9, xHi - xLo)) * pw;
        const py = v => pad.t + ph * (1 - (v - (yLo - 0.08 * spY)) / (1.16 * spY));
        let inner = '<rect width="'+W+'" height="'+H+'" fill="'+bg+'"/>';
        inner += '<text x="'+(W/2)+'" y="16" font-size="11.5" font-weight="700" text-anchor="middle" fill="'+ink+'">'+esc(yName)+' vs '+esc(cols[xColIdx].longName||cols[xColIdx].name)+'</text>';
        if(t && t.showGrid && !/^(off|none)$/.test(t.showGrid)){
          for(let g = 1; g < 4; g++){
            const gy = pad.t + (g / 4) * ph;
            inner += '<line x1="'+pad.l+'" y1="'+gy.toFixed(1)+'" x2="'+(pad.l+pw)+'" y2="'+gy.toFixed(1)+'" stroke="'+(bg==='#181e27'?'#2a3444':'#cbd5e1')+'" stroke-dasharray="3,2"/>';
          }
        }
        inner += '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+ink+'" stroke-width="'+(t&&t.boxFrame?1.5:1)+'"/>';
        inner += '<polyline fill="none" stroke="'+color+'" stroke-width="'+(t?t.lineSize:2)+'" points="'+pts.map(p=>px(p[0]).toFixed(1)+','+py(p[1]).toFixed(1)).join(' ')+'"/>';
        pts.forEach(p => inner += '<circle cx="'+px(p[0]).toFixed(1)+'" cy="'+py(p[1]).toFixed(1)+'" r="'+(t?t.pointSize:3)+'" fill="'+color+'"/>');
        svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+W+' '+H+'" width="'+W+'" height="'+H+'">'+inner+'</svg>';
      } else {
        svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+W+' '+H+'"><rect width="'+W+'" height="'+H+'" fill="'+bg+'"/><text x="210" y="120" text-anchor="middle" fill="'+ink+'">No numeric pairs for '+esc(yName)+'</text></svg>';
      }
      cloned.push({ colIdx: yi, title: yName, color, svgMarkup: svg });
    });
    return cloned;
  }

  /* ---- Modal UI Construction ---- */
  let modalBuilt = false, activeTab = 'themes', lastCloned = [], lastResHtml = '';

  function ensureModal(){
    if(modalBuilt && $('psThemeProBack')) return;
    modalBuilt = true;
    const d = document.createElement('div');
    d.id = 'psThemeProBack';
    d.innerHTML =
      '<div id="psThemeProBox" role="dialog" aria-label="PlotStudio Graph Theme Organizer & Batch Cloner">' +
        '<div id="psThmHead"><span>PlotStudio Graph Theme Organizer, Format Painter &amp; Batch Cloner <span class="ps-thm-badge">NPG / Okabe-Ito / Scientific Classic · Copy/Paste Format · Batch Plot</span></span><button id="psThmClose" type="button" title="Close">\u00d7</button></div>' +
        '<div id="psThmTabs">' +
          '<button class="ps-thm-tab active" data-tab="themes" type="button">Theme Library &amp; Format Painter</button>' +
          '<button class="ps-thm-tab" data-tab="clone" type="button">Batch Multi-Column Graph Cloner</button>' +
        '</div>' +
        '<div id="psThmBody">' +
          '<div class="ps-thm-pane active" data-pane="themes">' +
            '<div class="ps-thm-card" style="display:flex;gap:7px;flex-wrap:wrap;align-items:end">' +
              '<div class="ps-thm-fld" style="min-width:170px"><label>Custom Theme Name</label><input id="psThmNewName" type="text" value="My Lab Theme"></div>' +
              '<button id="psThmSaveBtn" type="button" class="btn primary" style="height:27px">Save Active Graph as Theme</button>' +
              '<button id="psThmCopyBtn" type="button" class="btn" style="height:27px">Copy Format</button>' +
              '<button id="psThmPasteBtn" type="button" class="btn" style="height:27px">Paste Format</button>' +
            '</div>' +
            '<div id="psThmCards" class="ps-thm-cards"></div>' +
          '</div>' +

          '<div class="ps-thm-pane" data-pane="clone">' +
            '<div class="ps-thm-card"><div class="ps-thm-grid">' +
              '<div class="ps-thm-fld"><label>Shared X Column</label><select id="psThmClX"></select></div>' +
              '<div class="ps-thm-fld"><label>Y Cols (comma indices)</label><input id="psThmClYs" type="text" value="1, 2"></div>' +
              '<div class="ps-thm-fld"><label>Apply Theme</label><select id="psThmClThm">' +
                Object.keys(THEME_PRESETS).map(k => '<option value="'+k+'">'+esc(THEME_PRESETS[k].name)+'</option>').join('') +
              '</select></div>' +
              '<div class="ps-thm-fld"><button id="psThmClRun" type="button" class="btn primary" style="height:27px">Clone Graphs</button></div>' +
              '<div class="ps-thm-fld"><button id="psThmClToLay" type="button" class="btn" style="height:27px">-&gt; Layout Composer</button></div>' +
            '</div></div>' +
            '<div id="psThmClPrev" class="ps-thm-preview"></div>' +
          '</div>' +
        '</div>' +
        '<div id="psThmFoot">' +
          '<span id="psThmStatus" class="ps-thm-status">Ready — click a publication theme to apply or batch-clone across Y columns.</span>' +
          '<button id="psThmReportBtn" type="button" class="btn">Report Sheet</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(d);

    $('psThmClose').onclick = () => d.classList.remove('open');
    d.addEventListener('mousedown', e => { if(e.target === d) d.classList.remove('open'); });
    document.querySelectorAll('#psThmTabs .ps-thm-tab').forEach(btn => {
      btn.onclick = () => {
        activeTab = btn.dataset.tab;
        document.querySelectorAll('#psThmTabs .ps-thm-tab').forEach(b => b.classList.toggle('active', b === btn));
        document.querySelectorAll('#psThmBody .ps-thm-pane').forEach(p => p.classList.toggle('active', p.dataset.pane === activeTab));
      };
    });

    const renderSwatches = () => {
      const all = Object.values(THEME_PRESETS).concat(userThemes);
      $('psThmCards').innerHTML = all.map(t =>
        '<div class="ps-thm-swatch" data-tid="'+esc(t.id)+'">' +
          '<div style="font-weight:700;font-size:12px">'+esc(t.name)+'</div>' +
          '<div class="ps-thm-dots">' + t.colors.map(c => '<span class="ps-thm-dot" style="background:'+c+'"></span>').join('') + '</div>' +
          '<div style="font-size:10.5px;color:#64748b">lw '+t.lineSize+'pt · grid: '+esc(t.showGrid)+' · box: '+(t.boxFrame?'yes':'no')+'</div>' +
        '</div>'
      ).join('');
      document.querySelectorAll('#psThmCards .ps-thm-swatch').forEach(card => {
        card.onclick = () => {
          const applied = applyTheme(card.dataset.tid);
          $('psThmStatus').textContent = 'Applied theme "' + applied.name + '" to active chart.';
        };
      });
    };

    $('psThmSaveBtn').onclick = () => {
      const thm = saveUserTheme($('psThmNewName').value);
      renderSwatches();
      $('psThmStatus').textContent = 'Saved user theme "' + thm.name + '" (' + userThemes.length + ' custom).';
    };
    $('psThmCopyBtn').onclick = () => {
      copiedFormat = captureTheme('ClipboardFormat');
      $('psThmStatus').textContent = 'Copied active plot format (' + copiedFormat.colors.length + ' series style(s)).';
    };
    $('psThmPasteBtn').onclick = () => {
      if(!copiedFormat){ $('psThmStatus').textContent = 'Copy a format first.'; return; }
      applyTheme(copiedFormat);
      $('psThmStatus').textContent = 'Pasted plot format onto active graph.';
    };

    $('psThmClRun').onclick = () => {
      try{
        const cols = window.columns || [];
        const xIdx = Number($('psThmClX').value);
        const yIdxs = ($('psThmClYs').value || '').trim().split(/[,\s]+/).filter(Boolean).map(Number).filter(Number.isFinite);
        lastCloned = cloneGraphAcrossCols(xIdx, yIdxs, $('psThmClThm').value);
        $('psThmClPrev').innerHTML = lastCloned.map(c => '<div class="ps-thm-mini">'+c.svgMarkup+'</div>').join('');
        lastResHtml = lastCloned.map(c => c.svgMarkup).join('');
        $('psThmStatus').textContent = 'Cloned ' + lastCloned.length + ' themed graph(s) cleanly.';
      }catch(e){ $('psThmStatus').textContent = 'Clone notice: ' + e.message; }
    };

    $('psThmClToLay').onclick = () => {
      if(!lastCloned.length) $('psThmClRun').click();
      if(!lastCloned.length || !window.PS_LAYOUT_COMPOSE_PRO) return;
      lastCloned.forEach(c => window.PS_LAYOUT_COMPOSE_PRO.addPanelSvg(c.svgMarkup, c.title));
      $('psThmStatus').textContent = 'Pushed ' + lastCloned.length + ' cloned graphs directly into Layout Composer!';
    };

    $('psThmReportBtn').onclick = () => {
      if(typeof window.psCreateReportSheet !== 'function') return;
      window.psCreateReportSheet({ title: 'Batch Cloned Graphs (' + lastCloned.length + ')', category: 'THEMES & CLONE', html: lastResHtml || '<p>Theme applied: '+esc(activeTheme.name)+'</p>' });
      $('psThmStatus').textContent = 'Saved persistent Report Sheet.';
    };

    ensureModal._sync = () => {
      renderSwatches();
      const cols = window.columns || [];
      if($('psThmClX')){
        $('psThmClX').innerHTML = cols.map((c, i) => '<option value="'+i+'">'+esc(c.longName || c.name)+' ('+c.type+')</option>').join('');
        if(cols.length) $('psThmClX').value = '0';
      }
      if(cols.length > 1 && $('psThmClYs')){
        const ys = []; for(let i = 1; i < Math.min(cols.length, 5); i++) ys.push(i);
        $('psThmClYs').value = ys.join(', ');
      }
    };
  }

  function open(opts){
    ensureModal();
    if(ensureModal._sync) ensureModal._sync();
    const tab = (opts && opts.tab) ? opts.tab : 'themes';
    const b = document.querySelector('#psThmTabs .ps-thm-tab[data-tab="'+tab+'"]');
    if(b) b.click();
    $('psThemeProBack').classList.add('open');
  }

  function installHooks(){
    const prevBtn = $('psScriptProBtn') || $('psBayesProBtn') || $('psOptSolverBtn') || $('psStatProBtn');
    if(prevBtn && prevBtn.parentElement && !$('psThemeProBtn')){
      const b = document.createElement('button');
      b.type = 'button'; b.id = 'psThemeProBtn'; b.className = 'btn';
      b.textContent = 'Themes & Clone Pro...';
      b.title = 'Graph Theme Library, Copy/Paste Format Painter & Batch Multi-Column Graph Cloner';
      b.onclick = () => open({ tab: 'themes' });
      prevBtn.parentElement.appendChild(b);
    }
    const graphDrop = ($('mGrPlotDet') && $('mGrPlotDet').parentElement) || document.querySelector('[data-menu="graph"] .m-drop');
    if(graphDrop && !$('mGrThemePro')){
      const mb = document.createElement('button');
      mb.type = 'button'; mb.id = 'mGrThemePro';
      mb.textContent = 'Graph Themes, Copy Format & Batch Cloner...';
      mb.onclick = () => open({ tab: 'themes' });
      graphDrop.appendChild(mb);
    }
    if(window._psAnalysis && typeof window._psAnalysis.add === 'function' && !window.__psThemeMenuAdded){
      window.__psThemeMenuAdded = true;
      window._psAnalysis.add('Graph Themes, Copy/Paste Format & Batch Cloner...', () => open({ tab: 'themes' }));
    }
  }

  function init(){
    installHooks();
    setTimeout(installHooks, 180);
    if(typeof window.addEventListener === 'function') window.addEventListener('load', () => setTimeout(installHooks, 960));
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.PS_THEME_CLONE_PRO = {
    THEME_PRESETS, userThemes, captureTheme, applyTheme, saveUserTheme, cloneGraphAcrossCols,
    open, installHooks
  };
  window.psOriginR4Step09Init = init;

  if(window.PSX && PSX.bump){
    PSX.bump('v176', 286, 'PlotStudio Round 4 Step 9/10: Theme Organizer Pro — NPG/Okabe-Ito Presets, Copy/Paste Format & Batch Multi-Column Cloner');
  }
})();
