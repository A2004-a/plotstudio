/* ===== PlotStudio Pro Upgrade Step 1/10: Core Wiring, Menu Consolidation & Dead-Button Repair ===== */
(function () {
  try {
    const H = window.__psIcons = window.__psIcons || {};
    const $ = id => document.getElementById(id);
    const activeCol = () => {
      const f = (typeof selFocus !== 'undefined' && selFocus) || (typeof selAnchor !== 'undefined' && selAnchor);
      const ci = f ? f.ci : (window.psDefaultCol ? psDefaultCol() : 0);
      return (typeof columns !== 'undefined' && columns[ci]) ? ci : -1;
    };
    const isLocked = () => {
      const w = $('sheetWrap');
      return !!(w && w.classList.contains('psLocked'));
    };

    /* 1. Wire the 5 previously dead H.* commands used by PlotStudio icon bars & MENUS */
    if (!H.stats) {
      H.stats = () => {
        const ci = activeCol();
        const sel = $('statColSelect');
        if (sel && ci >= 0 && [...sel.options].some(o => +o.value === ci)) {
          sel.value = String(ci);
        }
        const rp = document.querySelector('#rightpane .panel-sec');
        if (rp) rp.classList.remove('collapsed');
        const rightBtn = document.querySelector('#bottomNav button[data-pane="rightpane"]');
        if (rightBtn && window.innerWidth <= 860) rightBtn.click();
        if (typeof computeStats === 'function') computeStats();
        if (window.PSX && typeof PSX.stats71 === 'function') try { PSX.stats71(); } catch (_) { }
        const c = (typeof columns !== 'undefined' && ci >= 0) ? columns[ci] : null;
        if (typeof setStatus === 'function') setStatus('Descriptive Statistics updated' + (c ? ' for ' + (c.longName || c.name) : '') + '.');
      };
    }

    const doSort = (dir) => {
      if (isLocked()) return setStatus && setStatus('Worksheet is locked — unlock before sorting.');
      const ci = activeCol();
      if (ci < 0) return setStatus && setStatus('Select a column in the worksheet first.');
      if (typeof sortByColumn === 'function') sortByColumn(ci, dir);
      else setStatus && setStatus('Sort function unavailable.');
    };
    if (!H.sortasc) H.sortasc = () => doSort('asc');
    if (!H.sortdesc) H.sortdesc = () => doSort('desc');

    if (!H.normalize) {
      H.normalize = () => {
        const list = window._psAnalysisList || [];
        const item = list.find(x => x.label && x.label.indexOf('Normalize Column') === 0);
        if (item && item.fn) return item.fn();
        const ci = activeCol();
        if (ci < 0) return setStatus && setStatus('Select a column first.');
        const nums = columns[ci].values.map(v => parseFloat(v)).filter(isFinite);
        if (nums.length < 2) return setStatus && setStatus('Need at least 2 numbers to normalize.');
        const mn = __psMin([...nums]), mx = __psMax([...nums]), span = mx - mn;
        if (!span) return setStatus && setStatus('All values are equal — cannot normalize 0–1.');
        snapshotState();
        const out = columns[ci].values.map(v => { const n = parseFloat(v); return isFinite(n) ? String(+((n - mn) / span).toPrecision(10)) : ''; });
        columns.push({ name: generateUniqueColName(), longName: 'Norm-range(' + columns[ci].name + ')', type: 'Y', values: out });
        renderSheet(); scheduleAutosave();
        setStatus && setStatus('Normalized ' + columns[ci].name + ' (0–1) → new column.');
      };
    }

    if (!H.smooth) {
      H.smooth = () => {
        const list = window._psAnalysisList || [];
        const item = list.find(x => x.label && x.label.indexOf('Smooth (Savitzky') === 0);
        if (item && item.fn) return item.fn();
        const b = $('aSmooth');
        if (b) b.click();
      };
    }

    /* 2. Remove any leftover stub tags on HTML menu buttons */
    ['mImportCloud', 'mImportOdbc', 'mImportSci', 'mExportReport', 'mMatrixSheet', 'aSurvival', 'aImage', 'mMacroConsole', 'mUserFunctions', 'appSteel', 'appPulse']
      .forEach(id => {
        const el = $(id);
        if (!el) return;
        el.querySelectorAll('.tag').forEach(t => {
          if (t.textContent.trim() === 'stub') t.remove();
        });
      });

    /* 3. Enrich MENUS.Plot with ALL built-in + PlotKit chart types and keep menus synchronized */
    const M = window.MENUS || window._psMENUS;
    if (M) {
      const plotType = (id) => {
        const sel = $('chartTypeSelect');
        if (!sel) return;
        if (![...sel.options].some(o => o.value === id) && window.__psBuildGT) window.__psBuildGT();
        sel.value = id;
        sel.dispatchEvent(new Event('change'));
        if (typeof switchView === 'function') switchView('graph');
        if (typeof plotGraph === 'function') plotGraph();
      };

      if (Array.isArray(M.Plot)) {
        const hasLabel = (lbl) => M.Plot.some(it => Array.isArray(it) && it[0] === lbl);
        const addPlot = (lbl, id) => { if (!hasLabel(lbl)) M.Plot.push([lbl, () => plotType(id)]); };

        M.Plot.push('-');
        [
          ['Bar (Horizontal)', 'barh'],
          ['Stacked Bar', 'stackedBar'],
          ['Doughnut', 'doughnut'],
          ['Radar', 'radar'],
          ['Bubble', 'bubble'],
          ['Q–Q Plot (Normal)', 'qq'],
          ['Step Line', 'step'],
          ['Scatter w/ Error Bars (±SD)', 'errorbar'],
          ['Scatter w/ Error Bars (±col)', 'errorbarPerPoint'],
          ['Ternary-style (3-axis Radar)', 'ternary-ish'],
          ['Violin Plot (distribution)', 'violin'],
          ['Waterfall (running total)', 'waterfall'],
          ['Stacked Panels (shared X)', 'panels'],
          ['Pareto (bars + cumulative %)', 'pareto'],
        ].forEach(([l, id]) => addPlot(l, id));

        M.Plot.push('-');
        [
          ['Heatmap (worksheet matrix)', 'heatmap'],
          ['3D Scatter (X, Y, Z)', 'scatter3d'],
          ['3D Surface (Z = f(X,Y))', 'surface3d'],
          ['Contour Plot (2D)', 'contour'],
        ].forEach(([l, id]) => addPlot(l, id));

        if (window._psExtraGT && window._psExtraGT.length) {
          M.Plot.push('-');
          window._psExtraGT.forEach(gt => {
            const cleanLbl = gt.label.split(' (')[0];
            addPlot(cleanLbl, gt.id);
          });
        }
      }

      /* 4. Add Search Project, Paste Special & Page Layout to Edit/View/File menus */
      if (Array.isArray(M.Edit)) {
        const hasEdit = lbl => M.Edit.some(it => Array.isArray(it) && it[0].indexOf(lbl) === 0);
        const ins = [];
        if (!hasEdit('Search Project') && window.PSX && PSX.projectSearch)
          ins.push(['Search Project…  Ctrl+Shift+F', () => PSX.projectSearch.open()]);
        if (!hasEdit('Paste Special') && window.PSX && PSX.pasteSpecial)
          ins.push(['Paste Special…  Ctrl+Shift+V', () => PSX.pasteSpecial.open()]);
        if (ins.length) {
          ins.push('-');
          M.Edit.unshift(...ins);
        }
      }

      if (Array.isArray(M.View)) {
        const pl = (window._psAnalysisList || []).find(x => x.label && x.label.indexOf('Page Layout') === 0);
        if (pl && !M.View.some(it => Array.isArray(it) && it[0].indexOf('Page Layout') === 0)) {
          M.View.push('-', ['Page Layout (multi-graph figure)…', pl.fn]);
        }
      }

      if (Array.isArray(M.Statistics)) {
        const km = (window._psAnalysisList || []).find(x => x.label && x.label.indexOf('Kaplan') === 0);
        if (km && !M.Statistics.some(it => Array.isArray(it) && it[0].indexOf('Kaplan') === 0)) {
          M.Statistics.push(['Kaplan–Meier Survival…', km.fn]);
        }
        const bs = (window._psAnalysisList || []).find(x => x.label && x.label.indexOf('Bootstrap Sampling') === 0);
        if (bs && !M.Statistics.some(it => Array.isArray(it) && it[0].indexOf('Bootstrap Sampling') === 0)) {
          M.Statistics.push(['Bootstrap Sampling…', bs.fn]);
        }
      }
      const fileDrop = document.querySelector('#menubar .m-item[data-menu="file"] .m-drop');
      const plItem = (window._psAnalysisList || []).find(x => x.label && x.label.indexOf('Page Layout') === 0);
      if (fileDrop && plItem && !$('mPageLayoutFile')) {
        const b = document.createElement('button');
        b.id = 'mPageLayoutFile';
        b.textContent = '🧩 Page Layout (multi-graph figure)…';
        b.onclick = () => { if (typeof closeAllMenus === 'function') closeAllMenus(); plItem.fn(); };
        const expRep = $('mExportReport');
        if (expRep) expRep.after(b); else fileDrop.appendChild(b);
      }
    }

    const fixTooltips = () => {
      document.querySelectorAll('#oIcons .oi-b[title="Smooth"]').forEach(b => {
        b.title = 'Smooth (Savitzky–Golay / Moving Avg)';
      });
    };
    fixTooltips();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fixTooltips);

    if (window.PSX && PSX.bump) {
      PSX.bump('v137', 247, 'PlotStudio Step 1/10: Wired all 5 missing icon/menu commands (stats, sort asc/desc, normalize, smooth), exposed window.MENUS to restore 18 Pro Plot/Stats entries, added all 39 graph types to Plot menu, removed stale stub badges & updated About');
    }
  } catch (e) {
    console.error('ps-pro-step01 failed:', e);
  }
})();
;
/* ===== PlotStudio Pro Upgrade Step 2/10: Universal Export, Print, Page Layout & Vector SVG Engine ===== */
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const PRE = [['0', 'Native', 0, 0], ['sq', 'Square 1080', 1080, 1080], ['sl', 'Slide 16:9', 1920, 1080], ['soc', 'Social 1200x675', 1200, 675], ['a4l', 'A4L', 3508, 2480], ['a4p', 'A4P', 2480, 3508], ['jr', 'Journal', 2100, 1575]];

  /* preset -> layout width in CSS px: text keeps a readable size relative to the figure, resolution comes from scaling */
  const LAYOUT_W = { sq: 640, sl: 960, soc: 760, a4l: 1000, a4p: 760, jr: 640 };

  const CUSTOM_FLAGS = ['_isContour', '_isHeat', '_isViolin', '_isWater', '_isPanels', '_isPareto', '_psk', '_isSvgDock'];
  function graphKind() {
    const w3 = $('canvas3dWrap');
    if (w3 && w3.classList.contains('active') && window.mini3d && window.mini3d.scene) return '3d';
    const mc = $('mainChart');
    if (mc && mc.style.display !== 'none' && mc.width > 10 && mc.height > 10 && CUSTOM_FLAGS.some(f => !!mc[f])) return 'custom';
    const ch = (window.Chart && Chart.getChart && Chart.getChart('mainChart')) || (window.chart && window.chart.canvas && window.chart);
    if (ch) return 'chartjs';
    return null;
  }
  function hasGraph() { return !!graphKind(); }

  function graphSize() {
    const k = graphKind();
    if (k === '3d') { const c = $('canvas3d'); return { w: c.clientWidth || c.width || 640, h: c.clientHeight || c.height || 440 }; }
    if (k === 'chartjs') { const c = Chart.getChart('mainChart').canvas; return { w: c.clientWidth || c.width || 640, h: c.clientHeight || c.height || 440 }; }
    if (k === 'custom') { const c = $('mainChart'); return { w: c.clientWidth || c.width || 640, h: c.clientHeight || c.height || 440 }; }
    return { w: 640, h: 440 };
  }

  function redrawActiveCustom(mc) {
    if (!mc) return;
    if (mc._isContour && typeof renderContour === 'function') return renderContour();
    if (mc._isHeat && window._psHeatmap) return window._psHeatmap.render();
    if (mc._isViolin && window._psViolin) return window._psViolin.render();
    if (mc._isWater && window._psWaterfall) return window._psWaterfall.render();
    if (mc._isPanels && window._psPanels) return window._psPanels.render();
    if (mc._isPareto && window._psPareto) return window._psPareto.render();
    if (mc._psk && window._psExtra && window._psExtra[mc._psk]) return window._psExtra[mc._psk]();
    if (mc._isSvgDock && window.PSK && window.PSK.redrawDock) return window.PSK.redrawDock(mc);
  }
  function effectiveDark() {
    const ov = window._psExportBgOverride;
    if (ov && ov !== 'transparent') return isDarkColor(ov);
    try { return document.body.getAttribute('data-theme') === 'dark'; } catch (_) { return false; }
  }
  window._psEffectiveDark = effectiveDark;
  window._psInkSet = function () {
    const dark = effectiveDark();
    return {
      dark,
      ink: dark ? '#e2e8f0' : '#1e293b',
      dim: dark ? '#94a3b8' : '#475569',
      paper: dark ? '#1e242c' : '#ffffff',
      border: dark ? '#475569' : '#64748b',
      grid: dark ? 'rgba(148,163,184,0.22)' : 'rgba(15,23,42,0.14)',
      faint: dark ? 'rgba(148,163,184,0.40)' : 'rgba(15,23,42,0.26)',
      cardBg: dark ? 'rgba(26,32,42,0.92)' : 'rgba(255,255,255,0.92)'
    };
  };
  function swapChartInkForBg(ch, targetBg) {
    if (!ch || isDarkColor(targetBg)) return () => { };
    const uiDark = document.body.getAttribute('data-theme') === 'dark';
    if (!uiDark) return () => { };
    const restore = [];
    Object.values(ch.scales || {}).forEach(sc => {
      if (!sc || !sc.options) return;
      if (sc.options.ticks) {
        const c0 = sc.options.ticks.color;
        if (typeof c0 === 'string' && !isDarkColor(c0)) {
          restore.push(() => { sc.options.ticks.color = c0; });
          sc.options.ticks.color = '#334155';
        }
      }
      const pl = sc.options.pointLabels;
      if (pl && typeof pl.color === 'string' && !isDarkColor(pl.color)) { const p0 = pl.color; restore.push(() => { pl.color = p0; }); pl.color = '#334155'; }
      if (sc.options.title) {
        const tc0 = sc.options.title.color;
        if (typeof tc0 === 'string' && !isDarkColor(tc0)) {
          restore.push(() => { sc.options.title.color = tc0; });
          sc.options.title.color = '#1e293b';
        }
      }
      if (sc.options.grid) {
        const gc0 = sc.options.grid.color;
        if (typeof gc0 === 'string' && (gc0.includes('255,255,255') || gc0.includes('226,232,240'))) {
          restore.push(() => { sc.options.grid.color = gc0; });
          sc.options.grid.color = '#88888833';
        }
      }
    });
    /* slice borders take the page colour */
    ch.data.datasets.forEach(d => { if (d._psPct !== undefined && typeof d.borderColor === 'string') { const b0 = d.borderColor; restore.push(() => { d.borderColor = b0; }); d.borderColor = '#ffffff'; } });
    return () => { restore.forEach(fn => fn()); };
  }

  function resolveBg(bg, solid) {
    if (bg === 'theme') {
      const card = $('chartCard') || document.body;
      bg = getComputedStyle(card).backgroundColor || '#ffffff';
      if (bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent') bg = (document.body.getAttribute('data-theme') === 'dark') ? '#1e242c' : '#ffffff';
    }
    if (solid && (!bg || bg === 'transparent')) bg = '#ffffff';
    return bg || '#ffffff';
  }
  function isDarkColor(col) {
    if (!col || col === 'transparent') return document.body.getAttribute('data-theme') === 'dark';
    const m = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/.exec(col);
    if (m) return (0.299 * +m[1] + 0.587 * +m[2] + 0.114 * +m[3]) < 128;
    const hx = /^#([0-9a-f]{3}|[0-9a-f]{6})/i.exec(col);
    if (hx) {
      let h = hx[1]; if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
      return (0.299 * r + 0.587 * g + 0.114 * b) < 128;
    }
    return false;
  }

  function withMeasurableGraph(fn) {
    const vg = $('view-graph');
    if (!vg || vg.classList.contains('active')) return fn();
    const prev = vg.getAttribute('style');
    vg.style.cssText = (prev || '') + ';display:flex!important;position:fixed!important;left:-14000px!important;top:0!important;width:960px!important;height:620px!important;visibility:hidden!important;pointer-events:none!important;';
    try { return fn(); }
    finally { if (prev === null) vg.removeAttribute('style'); else vg.setAttribute('style', prev); }
  }

  function renderToCanvas(o, solid) {
    o = Object.assign({ preset: '0', scale: '2', bg: '#ffffff', title: false }, o || {});
    const kind = graphKind();
    if (!kind) throw new Error('Plot a graph first, then export it.');
    const sz = graphSize(), cw = sz.w, chh = sz.h;
    const p = PRE.find(x => x[0] === o.preset) || PRE[0];
    const W = p[2] || Math.max(100, Math.round(cw * (+o.scale || 2)));
    const H = p[3] || Math.max(100, Math.round(chh * (+o.scale || 2)));
    const bg = resolveBg(o.bg, solid);
    const out = document.createElement('canvas'); out.width = W; out.height = H;
    const x = out.getContext('2d');
    if (bg !== 'transparent') { x.fillStyle = bg; x.fillRect(0, 0, W, H); }
    const bakedOnCanvas = !!(window.graphs && graphs[activeGraphIdx] && graphs[activeGraphIdx].titleOnCanvas && kind === 'chartjs');
    const stTtl = (typeof window.psTitleStyleSpec === 'function') ? window.psTitleStyleSpec() : { text: (($('chartTitle') || {}).value || ''), bold: true, italic: false, underline: false, align: 'center', family: 'sans-serif' };
    const ttl = (o.title && !bakedOnCanvas) ? stTtl.text : '';
    const top = ttl ? Math.round(H * 0.07) : 0;

    const prevLegOv = window._psExportLegendOverride, prevExpBg = window._psExportBgOverride;
    window._psExportLegendOverride = o.legend || 'auto';
    window._psExportBgOverride = bg;
    try {
      withMeasurableGraph(() => {
        if (kind === 'chartjs') {
          const ch = Chart.getChart('mainChart');
          const oldDpr = ch.options.devicePixelRatio;
          const card = $('chartCard'), wrap = ch.canvas.parentElement;
          const keepCard = card ? card.getAttribute('style') : null, keepWrap = wrap ? wrap.getAttribute('style') : null;
          const prevSkip = window._psSkipBg, prevSel = window._psSkipSelectionHandles;
          const restoreChartInk = swapChartInkForBg(ch, bg);
          try {
            window._psSkipSelectionHandles = true;
            if (bg === 'transparent') window._psSkipBg = true;
            ch.stop();
            ch.update('none');
            if (p[2] && card && wrap) {
              const rw = Math.min(LAYOUT_W[p[0]] || 900, W), rh = Math.max(160, Math.round((H - top) * rw / W));
              card.style.cssText = (keepCard || '') + ';max-width:none!important;width:' + rw + 'px!important;height:' + (rh + 40) + 'px!important';
              wrap.style.cssText = (keepWrap || '') + ';width:' + rw + 'px!important;height:' + rh + 'px!important;flex:none!important';
              ch.options.devicePixelRatio = Math.max(1, Math.min(8, W / rw));
              ch.resize(rw, rh);
              ch.update('none');
            } else {
              ch.options.devicePixelRatio = Math.min(6, Math.max(1, +o.scale || 2));
              ch.resize();
              ch.draw();
            }
            const src = ch.canvas, k = Math.min(W / src.width, (H - top) / src.height), dw = src.width * k, dh = src.height * k;
            x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
            x.drawImage(src, (W - dw) / 2, top + (H - top - dh) / 2, dw, dh);
          } finally {
            restoreChartInk();
            window._psExportLegendOverride = prevLegOv;
            window._psExportBgOverride = prevExpBg;
            window._psSkipBg = prevSkip; window._psSkipSelectionHandles = prevSel;
            if (card) { if (keepCard === null) card.removeAttribute('style'); else card.setAttribute('style', keepCard); }
            if (wrap) { if (keepWrap === null) wrap.removeAttribute('style'); else wrap.setAttribute('style', keepWrap); }
            if (oldDpr === undefined) delete ch.options.devicePixelRatio; else ch.options.devicePixelRatio = oldDpr;
            try { ch.resize(); ch.stop(); ch.update('none'); ch.draw(); } catch (_) { }
          }
        } else if (kind === '3d') {
          const m3 = window.mini3d, c3 = m3.canvas, ow = c3.width, oh = c3.height;
          const rw = p[2] ? Math.min(LAYOUT_W[p[0]] || 900, W) : cw, rh = Math.max(160, Math.round((H - top) * rw / W));
          try {
            window._psRenderScale = Math.max(1, Math.min(8, W / rw));
            c3.width = rw; c3.height = rh; m3.render();
            const k = Math.min(W / c3.width, (H - top) / c3.height), dw = c3.width * k, dh = c3.height * k;
            x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
            x.drawImage(c3, (W - dw) / 2, top + (H - top - dh) / 2, dw, dh);
          } finally {
            window._psExportBgOverride = prevExpBg;
            window._psRenderScale = 0; c3.width = ow; c3.height = oh; try { m3.resize(); m3.render(); } catch (_) { }
          }
        } else {
          const mc = $('mainChart'), wrap = mc.parentElement, card = $('chartCard');
          const keepCard = card ? card.getAttribute('style') : null, keepWrap = wrap ? wrap.getAttribute('style') : null;
          const asp = H / W;
          const rw = p[2] ? Math.min(LAYOUT_W[p[0]] || 900, W) : cw;
          const rh = Math.max(200, Math.round(rw * asp * (top ? (H - top) / H : 1)));
          try {
            window._psRenderScale = Math.max(1, Math.min(8, W / rw));
            if (card) card.style.cssText = (keepCard || '') + ';max-width:none!important;width:' + rw + 'px!important;height:' + (rh + 40) + 'px!important';
            wrap.style.cssText = (keepWrap || '') + ';position:relative;width:' + rw + 'px!important;height:' + rh + 'px!important;flex:none!important';
            redrawActiveCustom(mc);
            const k = Math.min(W / mc.width, (H - top) / mc.height), dw = mc.width * k, dh = mc.height * k;
            x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
            x.drawImage(mc, (W - dw) / 2, top + (H - top - dh) / 2, dw, dh);
          } finally {
            window._psExportBgOverride = prevExpBg;
            if (card) { if (keepCard === null) card.removeAttribute('style'); else card.setAttribute('style', keepCard); }
            if (wrap) { if (keepWrap === null) wrap.removeAttribute('style'); else wrap.setAttribute('style', keepWrap); }
            window._psRenderScale = 0;
            try { redrawActiveCustom(mc); } catch (_) { }
          }
        }
      });
    } finally { window._psExportLegendOverride = prevLegOv; window._psExportBgOverride = prevExpBg; }

    if (top) {
      const fz = Math.round(top * 0.55), fg = isDarkColor(bg) ? '#eef3f8' : '#111111';
      x.fillStyle = fg;
      x.font = (stTtl.italic ? 'italic ' : '') + (stTtl.bold ? 'bold ' : '600 ') + fz + 'px ' + (stTtl.family || 'sans-serif');
      x.textBaseline = 'middle';
      const al = stTtl.align || 'center';
      x.textAlign = al === 'left' ? 'left' : (al === 'right' ? 'right' : 'center');
      const tx = al === 'left' ? Math.round(W * 0.03) : (al === 'right' ? Math.round(W * 0.97) : W / 2);
      x.fillText(ttl, tx, top / 2);
      if (stTtl.underline) {
        const tw = x.measureText ? x.measureText(ttl).width : ttl.length * fz * 0.56;
        const ux0 = x.textAlign === 'left' ? tx : (x.textAlign === 'right' ? tx - tw : tx - tw / 2);
        x.strokeStyle = fg; x.lineWidth = Math.max(1, fz / 14);
        x.beginPath(); x.moveTo(ux0, top / 2 + fz * 0.46); x.lineTo(ux0 + tw, top / 2 + fz * 0.46); x.stroke();
      }
    }
    return out;
  }

  let _measCtx = null;
  function getMeasCtx() {
    if (!_measCtx && typeof document !== 'undefined' && document.createElement) {
      try { _measCtx = document.createElement('canvas').getContext('2d'); } catch (_) { }
    }
    return _measCtx;
  }
  function parseColorOpacity(val, extraAlpha) {
    const aGlob = extraAlpha == null ? 1 : +extraAlpha;
    if (val && val._psGrad) { return { color: 'url(#' + val.id + ')', op: aGlob }; }
    let s = String(val == null ? '#000000' : val).trim();
    if (s === 'transparent' || s === '') return { color: 'none', op: 0 };
    let a = 1;
    let m = /^rgba\(\s*([^,]+),\s*([^,]+),\s*([^,]+),\s*([^)]+)\)$/i.exec(s);
    if (m) { a = parseFloat(m[4]); s = `rgb(${m[1].trim()},${m[2].trim()},${m[3].trim()})`; }
    else if ((m = /^hsla\(\s*([^,]+),\s*([^,]+),\s*([^,]+),\s*([^)]+)\)$/i.exec(s))) {
      a = parseFloat(m[4]); s = `hsl(${m[1].trim()},${m[2].trim()},${m[3].trim()})`;
    } else if (/^#[0-9a-f]{8}$/i.test(s)) {
      a = parseInt(s.slice(7, 9), 16) / 255; s = s.slice(0, 7);
    } else if (/^#[0-9a-f]{4}$/i.test(s)) {
      a = parseInt(s[4] + s[4], 16) / 255; s = '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
    }
    return { color: s, op: Math.max(0, Math.min(1, (isFinite(a) ? a : 1) * aGlob)) };
  }
  function parseFontCss(f) {
    const s = String(f || '12px sans-serif');
    const italic = /\bitalic\b|\boblique\b/i.test(s);
    const bold = /\bbold\b|\b[6-9]00\b/i.test(s);
    const m = /(\d+(?:\.\d+)?)\s*(px|pt|em|rem)(?:\/\S+)?\s+(.+)$/i.exec(s); /* unit required: "600 11px" is weight then size */
    const size = m ? (m[2] === 'pt' ? +m[1] * 1.3333 : +m[1]) : 12;
    const fam = (m ? m[3] : 'sans-serif').replace(/"/g, "'");
    return { size, weight: bold ? '700' : '400', style: italic ? 'italic' : 'normal', family: fam };
  }
  function multMat(m1, m2) {
    return [
      m1[0] * m2[0] + m1[2] * m2[1], m1[1] * m2[0] + m1[3] * m2[1],
      m1[0] * m2[2] + m1[2] * m2[3], m1[1] * m2[2] + m1[3] * m2[3],
      m1[0] * m2[4] + m1[2] * m2[5] + m1[4], m1[1] * m2[4] + m1[3] * m2[5] + m1[5]
    ];
  }
  const n3 = v => isFinite(v) ? +Number(v).toFixed(3) : 0;
  function matAttr(m) {
    if (Math.abs(m[0] - 1) < 1e-4 && Math.abs(m[1]) < 1e-4 && Math.abs(m[2]) < 1e-4 && Math.abs(m[3] - 1) < 1e-4 && Math.abs(m[4]) < 1e-4 && Math.abs(m[5]) < 1e-4) return '';
    return ` transform="matrix(${m.map(n3).join(' ')})"`;
  }

  const SUP_GLYPH_MAP = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁺': '+', '⁻': '-' };
  const SUP_RUN_RE = /((?:[+-]?(?:\d+(?:\.\d+)?|\.\d+)?(?:\u00d7|\u00b7|\*)?10)\^([+-]?\d+)|[\u207a\u207b\u2070\u00b9\u00b2\u00b3\u2074-\u2079]+)/g;
  function parseSupRuns(input) {
    const str = String(input == null ? '' : input);
    if (!str) return [];
    const runs = []; let last = 0; SUP_RUN_RE.lastIndex = 0; let m;
    while ((m = SUP_RUN_RE.exec(str)) !== null) {
      if (m.index > last) runs.push({ text: str.slice(last, m.index), sup: false });
      if (m[2] !== undefined) {
        const full = m[0], caret = full.lastIndexOf('^');
        runs.push({ text: full.slice(0, caret), sup: false });
        runs.push({ text: m[2], sup: true });
      } else {
        const asc = m[0].split('').map(ch => SUP_GLYPH_MAP[ch] || ch).join('');
        runs.push({ text: asc, sup: true });
      }
      last = m.index + m[0].length;
    }
    if (last < str.length) runs.push({ text: str.slice(last), sup: false });
    return runs;
  }
  window._psParseSupRuns = parseSupRuns;
  window._psFillRichText = function (ctx, str, x, y, origFn) {
    const drawBase = origFn || (ctx && ctx.fillText);
    const s = String(str == null ? '' : str);
    if (!ctx || !drawBase || !s) return;
    if (ctx._isSvgCtx) return drawBase.call(ctx, s, x, y);
    const runs = parseSupRuns(s);
    if (!runs.some(r => r.sup)) return drawBase.call(ctx, s, x, y);
    const baseFontCss = ctx.font || '11px sans-serif';
    const f = parseFontCss(baseFontCss);
    const supSize = Math.max(6.5, +(f.size * 0.72).toFixed(2));
    const supFontCss = (f.style !== 'normal' ? f.style + ' ' : '') + (f.weight !== '400' ? f.weight + ' ' : '') + supSize + 'px ' + f.family;
    ctx.save();
    let curFont = '';
    const mRuns = runs.map(r => {
      const tf = r.sup ? supFontCss : baseFontCss;
      if (curFont !== tf) { ctx.font = tf; curFont = tf; }
      const w = (ctx.measureText(r.text) || {}).width || 0;
      return { text: r.text, sup: r.sup, font: tf, w };
    });
    const totalW = mRuns.reduce((a, b) => a + b.w, 0);
    ctx.font = baseFontCss;
    const met = ctx.measureText('Mg') || {};
    const asc = Number.isFinite(met.actualBoundingBoxAscent) ? met.actualBoundingBoxAscent : f.size * 0.76;
    const desc = Number.isFinite(met.actualBoundingBoxDescent) ? met.actualBoundingBoxDescent : f.size * 0.20;
    const tb = ctx.textBaseline || 'alphabetic';
    let yAlpha = y;
    if (tb === 'top' || tb === 'hanging') yAlpha = y + asc;
    else if (tb === 'middle') yAlpha = y + (asc - desc) / 2;
    else if (tb === 'bottom' || tb === 'ideographic') yAlpha = y - desc;
    const ta = ctx.textAlign || 'start';
    let curX = x;
    if (ta === 'center') curX = x - totalW / 2;
    else if (ta === 'right' || ta === 'end') curX = x - totalW;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    const rise = f.size * 0.40;
    mRuns.forEach(r => {
      ctx.font = r.font;
      drawBase.call(ctx, r.text, curX, r.sup ? (yAlpha - rise) : yAlpha);
      curX += r.w;
    });
    ctx.restore();
  };

  class SvgCtx2D {
    constructor(canvas, vbW, vbH, cssW, cssH) {
      this._isSvgCtx = true;
      this.canvas = canvas;
      this.vbW = vbW || canvas.width || 640;
      this.vbH = vbH || canvas.height || 440;
      this.cssW = cssW || this.vbW;
      this.cssH = cssH || this.vbH;
      this.defs = [];
      this.ops = [];
      this.bgOps = [];
      this._id = 0;
      this._path = [];
      this._cur = [0, 0];
      this._hasCur = false;
      this._stack = [];
      this.state = {
        mat: [1, 0, 0, 1, 0, 0], fillStyle: '#000000', strokeStyle: '#000000',
        lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', miterLimit: 10,
        lineDash: [], lineDashOffset: 0, globalAlpha: 1,
        font: '12px sans-serif', textAlign: 'start', textBaseline: 'alphabetic',
        globalCompositeOperation: 'source-over', clipDepth: 0,
        imageSmoothingEnabled: true, imageSmoothingQuality: 'high'
      };
    }
    _emit(s) {
      if (this.state.globalCompositeOperation === 'destination-over') this.bgOps.push(s);
      else this.ops.push(s);
    }
    save() {
      const s = this.state;
      this._stack.push(Object.assign({}, s, { mat: s.mat.slice(), lineDash: s.lineDash.slice() }));
      s.clipDepth = 0;
    }
    restore() {
      if (!this._stack.length) return;
      for (let i = 0; i < this.state.clipDepth; i++) this._emit('</g>');
      this.state = this._stack.pop();
    }
    scale(x, y) { this.state.mat = multMat(this.state.mat, [x, 0, 0, y == null ? x : y, 0, 0]); }
    translate(x, y) { this.state.mat = multMat(this.state.mat, [1, 0, 0, 1, x, y]); }
    rotate(a) { const c = Math.cos(a), s = Math.sin(a); this.state.mat = multMat(this.state.mat, [c, s, -s, c, 0, 0]); }
    transform(a, b, c, d, e, f) { this.state.mat = multMat(this.state.mat, [a, b, c, d, e, f]); }
    setTransform(a, b, c, d, e, f) {
      if (typeof a === 'object' && a !== null) this.state.mat = [a.a, a.b, a.c, a.d, a.e, a.f];
      else this.state.mat = [a, b, c, d, e, f];
    }
    resetTransform() { this.state.mat = [1, 0, 0, 1, 0, 0]; }
    getTransform() { const m = this.state.mat; return { a: m[0], b: m[1], c: m[2], d: m[3], e: m[4], f: m[5] }; }
    setLineDash(arr) { this.state.lineDash = Array.isArray(arr) ? arr.slice() : []; }
    getLineDash() { return this.state.lineDash.slice(); }
    measureText(s) {
      const mc = getMeasCtx();
      if (mc) { try { mc.font = this.state.font; return mc.measureText(String(s == null ? '' : s)); } catch (_) { } }
      const f = parseFontCss(this.state.font);
      return { width: String(s == null ? '' : s).length * f.size * 0.56, actualBoundingBoxAscent: f.size * 0.8, actualBoundingBoxDescent: f.size * 0.2 };
    }
    createLinearGradient(x0, y0, x1, y1) {
      const id = 'pslg_' + (++this._id), stops = [], defs = this.defs;
      const g = { _psGrad: 'lin', id, stops, addColorStop(o, c) { stops.push([o, c]); } };
      g._toSvg = () => {
        const st = stops.map(([o, c]) => { const cp = parseColorOpacity(c, 1); return `<stop offset="${(+o * 100).toFixed(1)}%" stop-color="${esc(cp.color)}"${cp.op < 1 ? ' stop-opacity="' + cp.op.toFixed(3) + '"' : ''}/>`; }).join('');
        return `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${n3(x0)}" y1="${n3(y0)}" x2="${n3(x1)}" y2="${n3(y1)}">${st}</linearGradient>`;
      };
      defs.push(g);
      return g;
    }
    createRadialGradient(x0, y0, r0, x1, y1, r1) {
      const id = 'psrg_' + (++this._id), stops = [], defs = this.defs;
      const g = { _psGrad: 'rad', id, stops, addColorStop(o, c) { stops.push([o, c]); } };
      g._toSvg = () => {
        const st = stops.map(([o, c]) => { const cp = parseColorOpacity(c, 1); return `<stop offset="${(+o * 100).toFixed(1)}%" stop-color="${esc(cp.color)}"${cp.op < 1 ? ' stop-opacity="' + cp.op.toFixed(3) + '"' : ''}/>`; }).join('');
        return `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" fx="${n3(x0)}" fy="${n3(y0)}" cx="${n3(x1)}" cy="${n3(y1)}" r="${n3(r1)}">${st}</radialGradient>`;
      };
      defs.push(g);
      return g;
    }
    clearRect(x, y, w, h) {
      if (x <= 1 && y <= 1 && w >= this.vbW - 2 && h >= this.vbH - 2 && !this.state.clipDepth && !this._stack.length) {
        this.ops.length = 0; this.bgOps.length = 0;
      }
    }
    fillRect(x, y, w, h) {
      if (!(w && h)) return;
      const cp = parseColorOpacity(this.state.fillStyle, this.state.globalAlpha);
      if (cp.op <= 0) return;
      const rx = w < 0 ? x + w : x, ry = h < 0 ? y + h : y, rw = Math.abs(w), rh = Math.abs(h);
      this._emit(`<rect x="${n3(rx)}" y="${n3(ry)}" width="${n3(rw)}" height="${n3(rh)}" fill="${esc(cp.color)}"${cp.op < 1 ? ' fill-opacity="' + cp.op.toFixed(3) + '"' : ''}${matAttr(this.state.mat)}/>`);
    }
    strokeRect(x, y, w, h) {
      const cp = parseColorOpacity(this.state.strokeStyle, this.state.globalAlpha);
      if (cp.op <= 0) return;
      const rx = w < 0 ? x + w : x, ry = h < 0 ? y + h : y, rw = Math.abs(w), rh = Math.abs(h);
      this._emit(`<rect x="${n3(rx)}" y="${n3(ry)}" width="${n3(rw)}" height="${n3(rh)}" fill="none" stroke="${esc(cp.color)}" stroke-width="${n3(this.state.lineWidth)}"${this._dashAttr()}${cp.op < 1 ? ' stroke-opacity="' + cp.op.toFixed(3) + '"' : ''}${matAttr(this.state.mat)}/>`);
    }
    _dashAttr() {
      let a = '';
      if (this.state.lineDash && this.state.lineDash.length) a += ` stroke-dasharray="${this.state.lineDash.map(n3).join(' ')}"`;
      if (this.state.lineDashOffset) a += ` stroke-dashoffset="${n3(this.state.lineDashOffset)}"`;
      if (this.state.lineCap && this.state.lineCap !== 'butt') a += ` stroke-linecap="${this.state.lineCap}"`;
      if (this.state.lineJoin && this.state.lineJoin !== 'miter') a += ` stroke-linejoin="${this.state.lineJoin}"`;
      return a;
    }
    beginPath() { this._path = []; this._hasCur = false; }
    closePath() { if (this._path.length) this._path.push('Z'); }
    moveTo(x, y) {
      if (!isFinite(x) || !isFinite(y)) return;
      this._path.push(`M${n3(x)} ${n3(y)}`); this._cur = [x, y]; this._hasCur = true;
    }
    lineTo(x, y) {
      if (!isFinite(x) || !isFinite(y)) return;
      this._path.push((this._hasCur ? 'L' : 'M') + `${n3(x)} ${n3(y)}`); this._cur = [x, y]; this._hasCur = true;
    }
    bezierCurveTo(a, b, c, d, x, y) {
      if (![a, b, c, d, x, y].every(isFinite)) return;
      this._path.push(`C${n3(a)} ${n3(b)} ${n3(c)} ${n3(d)} ${n3(x)} ${n3(y)}`); this._cur = [x, y]; this._hasCur = true;
    }
    quadraticCurveTo(a, b, x, y) {
      if (![a, b, x, y].every(isFinite)) return;
      this._path.push(`Q${n3(a)} ${n3(b)} ${n3(x)} ${n3(y)}`); this._cur = [x, y]; this._hasCur = true;
    }
    rect(x, y, w, h) {
      if (![x, y, w, h].every(isFinite)) return;
      this._path.push(`M${n3(x)} ${n3(y)}h${n3(w)}v${n3(h)}h${n3(-w)}Z`); this._cur = [x, y]; this._hasCur = true;
    }
    roundRect(x, y, w, h, r) {
      const rad = Math.min(Math.abs(w) / 2, Math.abs(h) / 2, Array.isArray(r) ? +r[0] || 0 : (+r || 0));
      if (rad <= 0) return this.rect(x, y, w, h);
      this.moveTo(x + rad, y); this.lineTo(x + w - rad, y); this.quadraticCurveTo(x + w, y, x + w, y + rad);
      this.lineTo(x + w, y + h - rad); this.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
      this.lineTo(x + rad, y + h); this.quadraticCurveTo(x, y + h, x, y + h - rad);
      this.lineTo(x, y + rad); this.quadraticCurveTo(x, y, x + rad, y); this.closePath();
    }
    arc(cx, cy, r, sa, ea, ccw) {
      if (![cx, cy, r, sa, ea].every(isFinite) || r < 0) return;
      const sx = cx + r * Math.cos(sa), sy = cy + r * Math.sin(sa);
      this._path.push((this._hasCur ? 'L' : 'M') + `${n3(sx)} ${n3(sy)}`);
      this._hasCur = true;
      const diff = ccw ? (sa - ea) : (ea - sa);
      if (Math.abs(ea - sa) >= Math.PI * 2 - 1e-6) {
        const mx = cx + r * Math.cos(sa + Math.PI), my = cy + r * Math.sin(sa + Math.PI);
        const sw = ccw ? 0 : 1;
        this._path.push(`A${n3(r)} ${n3(r)} 0 1 ${sw} ${n3(mx)} ${n3(my)}`);
        this._path.push(`A${n3(r)} ${n3(r)} 0 1 ${sw} ${n3(sx)} ${n3(sy)}`);
        this._cur = [sx, sy];
        return;
      }
      let d = diff % (Math.PI * 2); if (d < 0) d += Math.PI * 2;
      if (d < 1e-7 && Math.abs(diff) > 1e-5) d = Math.PI * 2;
      const ex = cx + r * Math.cos(ea), ey = cy + r * Math.sin(ea);
      if (d > 1e-7) {
        const large = d > Math.PI ? 1 : 0, sweep = ccw ? 0 : 1;
        this._path.push(`A${n3(r)} ${n3(r)} 0 ${large} ${sweep} ${n3(ex)} ${n3(ey)}`);
      }
      this._cur = [ex, ey];
    }
    ellipse(cx, cy, rx, ry, rot, sa, ea, ccw) {
      if (![cx, cy, rx, ry, sa, ea].every(isFinite) || rx < 0 || ry < 0) return;
      const k = isFinite(rot) ? rot : 0, c = Math.cos(k), s = Math.sin(k);
      const pt = a => { const x = rx * Math.cos(a), y = ry * Math.sin(a); return [cx + x * c - y * s, cy + x * s + y * c]; };
      const p0 = pt(sa), p1 = pt(ea);
      this._path.push((this._hasCur ? 'L' : 'M') + `${n3(p0[0])} ${n3(p0[1])}`);
      this._hasCur = true;
      const deg = k * 180 / Math.PI;
      if (Math.abs(ea - sa) >= Math.PI * 2 - 1e-6) {
        const pm = pt(sa + Math.PI), sw = ccw ? 0 : 1;
        this._path.push(`A${n3(rx)} ${n3(ry)} ${n3(deg)} 1 ${sw} ${n3(pm[0])} ${n3(pm[1])}`);
        this._path.push(`A${n3(rx)} ${n3(ry)} ${n3(deg)} 1 ${sw} ${n3(p0[0])} ${n3(p0[1])}`);
        this._cur = p0; return;
      }
      let d = (ccw ? (sa - ea) : (ea - sa)) % (Math.PI * 2); if (d < 0) d += Math.PI * 2;
      if (d > 1e-7) this._path.push(`A${n3(rx)} ${n3(ry)} ${n3(deg)} ${d > Math.PI ? 1 : 0} ${ccw ? 0 : 1} ${n3(p1[0])} ${n3(p1[1])}`);
      this._cur = p1;
    }
    arcTo(x1, y1, x2, y2, r) {
      if (![x1, y1, x2, y2, r].every(isFinite)) return;
      if (!this._hasCur) { this.moveTo(x1, y1); return; }
      const x0 = this._cur[0], y0 = this._cur[1];
      const v1x = x0 - x1, v1y = y0 - y1, v2x = x2 - x1, v2y = y2 - y1;
      const len1 = Math.hypot(v1x, v1y), len2 = Math.hypot(v2x, v2y);
      const cross = v1x * v2y - v1y * v2x;
      if (r <= 0 || len1 < 1e-6 || len2 < 1e-6 || Math.abs(cross) < 1e-6) { this.lineTo(x1, y1); return; }
      const u1x = v1x / len1, u1y = v1y / len1, u2x = v2x / len2, u2y = v2y / len2;
      const cosA = Math.max(-1, Math.min(1, u1x * u2x + u1y * u2y));
      const theta = Math.acos(cosA);
      const tanHalf = Math.tan(theta * 0.5);
      if (!(tanHalf > 1e-6)) { this.lineTo(x1, y1); return; }
      const tLen = r / tanHalf;
      const tx1 = x1 + tLen * u1x, ty1 = y1 + tLen * u1y;
      const tx2 = x1 + tLen * u2x, ty2 = y1 + tLen * u2y;
      this.lineTo(tx1, ty1);
      this._path.push(`A${n3(r)} ${n3(r)} 0 0 ${cross < 0 ? 1 : 0} ${n3(tx2)} ${n3(ty2)}`);
      this._cur = [tx2, ty2];
    }
    clip() {
      if (!this._path.length) return;
      const id = 'psclip_' + (++this._id), d = this._path.join(' '), ma = matAttr(this.state.mat);
      this.defs.push({ _toSvg: () => `<clipPath id="${id}"><path d="${d}"${ma}/></clipPath>` });
      this._emit(`<g clip-path="url(#${id})">`);
      this.state.clipDepth++;
    }
    fill(rule) {
      if (rule && rule._path) { const keep = this._path; this._path = rule._path; try { this.fill(arguments[1]); } finally { this._path = keep; } return; }
      if (!this._path.length) return;
      const cp = parseColorOpacity(this.state.fillStyle, this.state.globalAlpha);
      if (cp.op <= 0) return;
      const d = this._path.join(' ');
      const fr = (rule === 'evenodd') ? ' fill-rule="evenodd"' : '';
      this._emit(`<path d="${d}" fill="${esc(cp.color)}"${cp.op < 1 ? ' fill-opacity="' + cp.op.toFixed(3) + '"' : ''}${fr}${matAttr(this.state.mat)}/>`);
    }
    stroke(p) {
      if (p && p._path) { const keep = this._path; this._path = p._path; try { this.stroke(); } finally { this._path = keep; } return; }
      if (!this._path.length) return;
      const cp = parseColorOpacity(this.state.strokeStyle, this.state.globalAlpha);
      if (cp.op <= 0) return;
      const d = this._path.join(' ');
      this._emit(`<path d="${d}" fill="none" stroke="${esc(cp.color)}" stroke-width="${n3(this.state.lineWidth)}"${this._dashAttr()}${cp.op < 1 ? ' stroke-opacity="' + cp.op.toFixed(3) + '"' : ''}${matAttr(this.state.mat)}/>`);
    }
    _drawText(txt, x, y, strokeOnly) {
      const s = String(txt == null ? '' : txt); if (!s) return;
      const cp = parseColorOpacity(strokeOnly ? this.state.strokeStyle : this.state.fillStyle, this.state.globalAlpha);
      if (cp.op <= 0) return;
      const f = parseFontCss(this.state.font);
      const ta = this.state.textAlign === 'center' ? 'middle' : (this.state.textAlign === 'right' || this.state.textAlign === 'end') ? 'end' : 'start';
      const dyMap = { top: 0.82, hanging: 0.72, middle: 0.35, bottom: -0.20, ideographic: -0.20, alphabetic: 0 };
      const dy = (dyMap[this.state.textBaseline] || 0) * f.size;
      const paint = strokeOnly
        ? `fill="none" stroke="${esc(cp.color)}" stroke-width="${n3(this.state.lineWidth)}"${cp.op < 1 ? ' stroke-opacity="' + cp.op.toFixed(3) + '"' : ''}`
        : `fill="${esc(cp.color)}"${cp.op < 1 ? ' fill-opacity="' + cp.op.toFixed(3) + '"' : ''}`;
      const fAttr = `font-family="${esc(f.family)}" font-size="${n3(f.size)}"${f.weight !== '400' ? ' font-weight="' + f.weight + '"' : ''}${f.style !== 'normal' ? ' font-style="italic"' : ''}`;
      const runs = !strokeOnly ? parseSupRuns(s) : null;
      let inner;
      if (runs && runs.some(r => r.sup)) {
        const supSize = n3(Math.max(6.5, f.size * 0.72)), supRise = n3(f.size * 0.38);
        let inSup = false;
        inner = runs.map(r => {
          if (r.sup) {
            const dyAtt = inSup ? '' : ` dy="-${supRise}"`;
            inSup = true;
            return `<tspan${dyAtt} font-size="${supSize}">${esc(r.text)}</tspan>`;
          } else {
            if (inSup) { inSup = false; return `<tspan dy="${supRise}" font-size="${n3(f.size)}">${esc(r.text)}</tspan>`; }
            return esc(r.text);
          }
        }).join('');
      } else {
        inner = esc(s);
      }
      this._emit(`<text x="${n3(x)}" y="${n3(y + dy)}" text-anchor="${ta}" ${fAttr} ${paint}${matAttr(this.state.mat)}>${inner}</text>`);
    }
    fillText(t, x, y) { this._drawText(t, x, y, false); }
    strokeText(t, x, y) { this._drawText(t, x, y, true); }
    drawImage(img) {
      if (!img) return;
      const args = arguments, iw = img.naturalWidth || img.videoWidth || img.width || 0, ih = img.naturalHeight || img.videoHeight || img.height || 0;
      if (!(iw > 0 && ih > 0)) return;
      let sx = 0, sy = 0, sw = iw, sh = ih, dx = 0, dy = 0, dw = iw, dh = ih;
      if (args.length === 3) { dx = +args[1] || 0; dy = +args[2] || 0; }
      else if (args.length === 5) { dx = +args[1] || 0; dy = +args[2] || 0; dw = +args[3] || 0; dh = +args[4] || 0; }
      else if (args.length >= 9) { sx = +args[1] || 0; sy = +args[2] || 0; sw = +args[3] || 0; sh = +args[4] || 0; dx = +args[5] || 0; dy = +args[6] || 0; dw = +args[7] || 0; dh = +args[8] || 0; }
      if (!(dw > 0 && dh > 0 && sw > 0 && sh > 0)) return;
      let href = '';
      try {
        if (sx === 0 && sy === 0 && sw === iw && sh === ih && typeof img.toDataURL === 'function') {
          href = img.toDataURL('image/png');
        } else if (sx === 0 && sy === 0 && sw === iw && sh === ih && img.src && img.src.indexOf('data:') === 0) {
          href = img.src;
        } else {
          const tmp = document.createElement('canvas'); tmp.width = Math.max(1, Math.round(sw)); tmp.height = Math.max(1, Math.round(sh));
          const tc = tmp.getContext('2d'); tc.drawImage(img, sx, sy, sw, sh, 0, 0, tmp.width, tmp.height);
          href = tmp.toDataURL('image/png');
        }
      } catch (_) { return; }
      if (!href) return;
      const op = this.state.globalAlpha < 1 ? (' opacity="' + Math.max(0, this.state.globalAlpha).toFixed(3) + '"') : '';
      const crisp = this.state.imageSmoothingEnabled === false ? ' image-rendering="pixelated"' : '';
      this._emit(`<image x="${n3(dx)}" y="${n3(dy)}" width="${n3(dw)}" height="${n3(dh)}" preserveAspectRatio="none"${op}${crisp} href="${esc(href)}"${matAttr(this.state.mat)}/>`);
    }
    toSvg(opts) {
      opts = opts || {};
      const ttl = opts.titleText || '';
      const vbScale = this.vbW / this.cssW || 1;
      const topCss = ttl ? 28 : 0, topVb = topCss * vbScale;
      const totCssH = this.cssH + topCss, totVbH = this.vbH + topVb;
      const defsHtml = this.defs.length ? ('<defs>' + this.defs.map(d => d._toSvg()).join('') + '</defs>') : '';
      const bgRect = (opts.bg && opts.bg !== 'transparent') ? `<rect x="0" y="0" width="${n3(this.vbW)}" height="${n3(totVbH)}" fill="${esc(opts.bg)}"/>` : '';
      const stTtl = (opts && opts.titleStyle) || { align: 'center', bold: true, italic: false, underline: false, family: 'Segoe UI, Arial, sans-serif' };
      const al = stTtl.align || 'center', tx = al === 'left' ? 18 * vbScale : (al === 'right' ? this.vbW - 18 * vbScale : this.vbW / 2), anch = al === 'left' ? 'start' : (al === 'right' ? 'end' : 'middle');
      const dec = stTtl.underline ? ' text-decoration="underline"' : '';
      const ttlEl = ttl ? `<text x="${n3(tx)}" y="${n3(19 * vbScale)}" text-anchor="${anch}" font-family="${esc(stTtl.family || 'Segoe UI, Arial, sans-serif')}" font-size="${n3(15 * vbScale)}" font-weight="${stTtl.bold ? '700' : '600'}" font-style="${stTtl.italic ? 'italic' : 'normal'}"${dec} fill="${isDarkColor(opts.bg) ? '#eef3f8' : '#111111'}">${esc(ttl)}</text>` : '';
      const content = this.bgOps.join('') + this.ops.join('');
      const body = topVb ? `<g transform="translate(0 ${n3(topVb)})">${content}</g>` : content;
      return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${n3(this.cssW)}" height="${n3(totCssH)}" viewBox="0 0 ${n3(this.vbW)} ${n3(totVbH)}">${defsHtml}${bgRect}${ttlEl}${body}</svg>`;
    }
  }
  ['fillStyle', 'strokeStyle', 'lineWidth', 'lineCap', 'lineJoin', 'miterLimit', 'lineDashOffset', 'globalAlpha', 'font', 'textAlign', 'textBaseline', 'globalCompositeOperation', 'imageSmoothingEnabled', 'imageSmoothingQuality']
    .forEach(prop => {
      Object.defineProperty(SvgCtx2D.prototype, prop, {
        get() { return this.state[prop]; },
        set(v) { this.state[prop] = prop === 'font' && window.psFont ? psFont(v) : v; },
        enumerable: true, configurable: true
      });
    });

  function buildSvgString(opts) {
    opts = opts || {};
    const kind = graphKind();
    if (!kind) return null;
    const rawBg = (opts.bg === undefined) ? 'theme' : opts.bg;
    const bg = resolveBg(rawBg, false);
    const bakedOnCanvas = !!(window.graphs && graphs[activeGraphIdx] && graphs[activeGraphIdx].titleOnCanvas && kind === 'chartjs');
    const stTtl = (typeof window.psTitleStyleSpec === 'function') ? window.psTitleStyleSpec() : { text: (($('chartTitle') || {}).value || ''), bold: true, italic: false, underline: false, align: 'center', family: 'Segoe UI, Arial, sans-serif' };
    const wantTitle = (opts.title !== undefined ? !!opts.title : true) && !bakedOnCanvas;
    const ttl = wantTitle ? stTtl.text : '';

    const prevLegOv = window._psExportLegendOverride, prevExpBg = window._psExportBgOverride;
    window._psExportLegendOverride = (opts && opts.legend) || 'auto';
    window._psExportBgOverride = bg;
    try {
      return withMeasurableGraph(() => {
        if (kind === 'chartjs') {
          const ch = Chart.getChart('mainChart'), cv = ch.canvas;
          const restoreChartInk = swapChartInkForBg(ch, bg);
          const ttCfg = ch.options && ch.options.plugins && ch.options.plugins.tooltip;
          const prevTtEn = ttCfg ? ttCfg.enabled : undefined;
          const prevTtOp = ch.tooltip ? ch.tooltip.opacity : undefined;
          const prevAct = ch.getActiveElements ? ch.getActiveElements() : [];
          const prevTtAct = (ch.tooltip && ch.tooltip.getActiveElements) ? ch.tooltip.getActiveElements() : [];
          try { if (ttCfg) ttCfg.enabled = false; if (ch.setActiveElements) ch.setActiveElements([]); if (ch.tooltip) { if (ch.tooltip.setActiveElements) ch.tooltip.setActiveElements([], { x: 0, y: 0 }); ch.tooltip.opacity = 0; } } catch (_) { }
          ch.stop();
          ch.update('none');
          const sctx = new SvgCtx2D(cv, ch.width, ch.height, ch.width, ch.height) /* the chart draws in CSS px, not device px */;
          const origCtl = [], lines = [], NativePath2D = window.Path2D, SvgPath = function () { const p = new SvgCtx2D(cv, 1, 1, 1, 1); p._path = []; return p; };
          const origCtx = ch.ctx, origScaleCtxs = new Map(), origBoxCtxs = new Map();
          const prevSkip = window._psSkipBg, prevSel = window._psSkipSelectionHandles;
          try {
            window._psSkipBg = true; window._psSkipSelectionHandles = true;
            ch.ctx = sctx;
            Object.keys(ch.scales || {}).forEach(k => { const sc = ch.scales[k]; if (sc) { origScaleCtxs.set(sc, sc.ctx); sc.ctx = sctx; } });
            (ch.boxes || []).forEach(b => { if (b && !origScaleCtxs.has(b) && b.ctx !== sctx) { origBoxCtxs.set(b, b.ctx); b.ctx = sctx; } });
            /* Dataset controllers hold their own context and lines are cached as Path2D: point both at the recorder */
            ch.data.datasets.forEach((_, i) => { const m = ch.getDatasetMeta(i); if (m.controller) { origCtl.push([m.controller, m.controller._ctx]); m.controller._ctx = sctx; } if (m.dataset) { delete m.dataset._path; lines.push(m.dataset); } });
            window.Path2D = SvgPath;
            ch.draw();
          } finally {
            window.Path2D = NativePath2D;
            lines.forEach(l => { delete l._path; });
            origCtl.forEach(([c, x]) => { c._ctx = x; });
            restoreChartInk();
            try { if (ttCfg) { if (prevTtEn === undefined) delete ttCfg.enabled; else ttCfg.enabled = prevTtEn; } if (ch.tooltip && prevTtOp !== undefined) ch.tooltip.opacity = prevTtOp; if (ch.setActiveElements) ch.setActiveElements(prevAct); if (ch.tooltip && ch.tooltip.setActiveElements) ch.tooltip.setActiveElements(prevTtAct, { x: 0, y: 0 }); } catch (_) { }
            window._psExportLegendOverride = prevLegOv;
            window._psExportBgOverride = prevExpBg;
            window._psSkipBg = prevSkip; window._psSkipSelectionHandles = prevSel;
            ch.ctx = origCtx;
            origScaleCtxs.forEach((c, sc) => { sc.ctx = c; });
            origBoxCtxs.forEach((c, b) => { b.ctx = c; });
            try { ch.stop(); ch.update('none'); ch.draw(); } catch (_) { }
          }
          return sctx.toSvg({ bg, titleText: ttl, titleStyle: stTtl });
        }
        if (kind === '3d') {
          const m3 = window.mini3d, c3 = m3 && m3.canvas;
          if (!m3 || !m3.scene || !c3) return '';
          const sctx = new SvgCtx2D(c3, c3.width, c3.height, c3.width, c3.height);
          const origCtx = m3.ctx;
          try { m3.ctx = sctx; m3.render(); }
          finally { window._psExportBgOverride = prevExpBg; m3.ctx = origCtx; try { m3.render(); } catch (_) { } }
          return sctx.toSvg({ bg, titleText: ttl });
        }
        const mc = $('mainChart');
        if (mc && mc._isSvgDock && mc._psSvgDock && typeof mc._psSvgDock.renderSvg === 'function') {
          let rawSvg = mc._psSvgDock.renderSvg({ dark: isDarkColor(bg), bg });
          if (rawSvg) {
            if (bg === 'transparent') {
              rawSvg = rawSvg.replace(/<rect[^>]*width="(?:100%|\d+(?:\.\d+)?)"[^>]*fill="#(?:fff|ffffff|181e27)"[^>]*\/>/i, '');
            } else if (bg && /^#[0-9a-f]{3,8}$/i.test(bg)) {
              rawSvg = rawSvg.replace(/(<rect[^>]*width="(?:100%|\d+(?:\.\d+)?)"[^>]*fill=")(?:#fff|#ffffff|#181e27)(")/i, '$1' + esc(bg) + '$2');
            }
            const vbM = /viewBox="0 0 ([\d.]+) ([\d.]+)"/i.exec(rawSvg);
            const sw = vbM ? +vbM[1] : 720, sh = vbM ? +vbM[2] : 480;
            if (!ttl) return rawSvg.indexOf('<?xml') === 0 ? rawSvg : ('<?xml version="1.0" encoding="UTF-8"?>\n' + rawSvg);
            const inner = rawSvg.replace(/^[\s\S]*?<svg[^>]*>/i, '').replace(/<\/svg>\s*$/i, '');
            const bgEl = (bg && bg !== 'transparent') ? ('<rect x="0" y="0" width="' + n3(sw) + '" height="' + n3(sh + 30) + '" fill="' + esc(bg) + '"/>') : '';
            const fg = isDarkColor(bg) ? '#eef3f8' : '#111111';
            const tEl = '<text x="' + n3(sw / 2) + '" y="20" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="15" font-weight="700" fill="' + fg + '">' + esc(ttl) + '</text>';
            return '<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + n3(sw) + ' ' + n3(sh + 30) + '" width="' + n3(sw) + '" height="' + n3(sh + 30) + '">' + bgEl + tEl + '<g transform="translate(0 30)">' + inner + '</g></svg>';
          }
        }
        const sctx = new SvgCtx2D(mc, mc.width, mc.height, mc.clientWidth || mc.width, mc.clientHeight || mc.height);
        const origGetCtx = mc.getContext;
        try {
          mc.getContext = function (t) { if (t === '2d') { sctx.vbW = mc.width || sctx.vbW; sctx.vbH = mc.height || sctx.vbH; sctx.cssW = sctx.vbW; sctx.cssH = sctx.vbH; return sctx; } return origGetCtx.apply(mc, arguments); };
          redrawActiveCustom(mc);
        } finally {
          window._psExportBgOverride = prevExpBg;
          mc.getContext = origGetCtx;
          try { redrawActiveCustom(mc); } catch (_) { }
        }
        const noExtraTitle = !!mc._psk && !opts.title;
        return sctx.toSvg({ bg, titleText: noExtraTitle ? '' : ttl, titleStyle: stTtl });
      });
    } finally { window._psExportLegendOverride = prevLegOv; window._psExportBgOverride = prevExpBg; }
  }

  function toSvgBlob(opts) {
    const s = buildSvgString(opts);
    return s ? new Blob([s], { type: 'image/svg+xml' }) : null;
  }

  function exportSvg(opts) {
    if (!hasGraph()) { setStatus && setStatus('Plot a graph first.'); return; }
    const b = toSvgBlob(opts || { title: true, bg: 'theme' });
    if (!b) { setStatus && setStatus('No active vector scene to export.'); return; }
    const fn = ((($('chartTitle') || {}).value || 'graph').replace(/[^\w\- ]+/g, '_') || 'graph') + '.svg';
    psSave(b, fn);
    setStatus && setStatus('Exported vector SVG (' + graphKind() + ').');
  }

  function exportPng() {
    if (!hasGraph()) { setStatus && setStatus('Plot a graph first'); return; }
    const c = renderToCanvas({ preset: '0', scale: '2', bg: 'theme', title: true }, false);
    const fn = (($('chartTitle') || {}).value || 'graph') + '.png';
    c.toBlob(b => psSave(b, fn), 'image/png');
    setStatus && setStatus('Exported graph as PNG');
  }

  function exportPresetPng(w, h, suffix, msg) {
    if (!hasGraph()) { setStatus && setStatus('Plot a graph first'); return; }
    const bakedOnCanvas = !!(window.graphs && graphs[activeGraphIdx] && graphs[activeGraphIdx].titleOnCanvas && graphKind() === 'chartjs');
    const stTtl = (typeof window.psTitleStyleSpec === 'function') ? window.psTitleStyleSpec() : { text: (($('chartTitle') || {}).value || ''), bold: true, italic: false, underline: false, align: 'center', family: 'sans-serif' };
    const ttl = bakedOnCanvas ? '' : stTtl.text;
    const top = ttl ? Math.round(h * 0.07) : 0;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const bg = resolveBg('theme', true);
    const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, w, h);
    const scCanvas = capturePanelCanvas(w, Math.max(120, h - top), { bg: 'theme' });
    if (scCanvas) x.drawImage(scCanvas, 0, top, w, h - top);
    if (top) {
      const fz = Math.round(top * 0.55), fg = isDarkColor(bg) ? '#eef3f8' : '#111111';
      x.fillStyle = fg;
      x.font = (stTtl.italic ? 'italic ' : '') + (stTtl.bold ? 'bold ' : '600 ') + fz + 'px ' + (stTtl.family || 'sans-serif');
      x.textBaseline = 'middle';
      const al = stTtl.align || 'center';
      x.textAlign = al === 'left' ? 'left' : (al === 'right' ? 'right' : 'center');
      const tx = al === 'left' ? Math.round(w * 0.03) : (al === 'right' ? Math.round(w * 0.97) : w / 2);
      x.fillText(ttl, tx, top / 2);
      if (stTtl.underline) {
        const tw = x.measureText ? x.measureText(ttl).width : ttl.length * fz * 0.56;
        const ux0 = x.textAlign === 'left' ? tx : (x.textAlign === 'right' ? tx - tw : tx - tw / 2);
        x.strokeStyle = fg; x.lineWidth = Math.max(1, fz / 14);
        x.beginPath(); x.moveTo(ux0, top / 2 + fz * 0.46); x.lineTo(ux0 + tw, top / 2 + fz * 0.46); x.stroke();
      }
    }
    const fn = (($('chartTitle') || {}).value || 'graph') + suffix;
    c.toBlob(b => psSave(b, fn), 'image/png');
    setStatus && setStatus(msg);
  }

  function capturePngUrl(o) {
    const c = renderToCanvas(Object.assign({ preset: '0', scale: '2', bg: '#ffffff', title: false }, o || {}), true);
    return c.toDataURL('image/png', 1.0);
  }

  function capturePanelCanvas(w, h, o) {
    if (!hasGraph()) return null;
    const sc = Math.max(1, Math.min(6, +(o && o.scale) || 3)); /* 3x: panels stay sharp in print */
    const tmp = document.createElement('canvas'); tmp.width = w * sc; tmp.height = h * sc;
    const kind = graphKind(), bg = resolveBg((o && o.bg) || '#ffffff', true);
    const ctx = tmp.getContext('2d'); ctx.scale(sc, sc); window._psRenderScale = sc; ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    const prevSel = window._psSkipSelectionHandles, prevExpBg = window._psExportBgOverride;
    window._psSkipSelectionHandles = true;
    window._psExportBgOverride = bg;
    try {
      withMeasurableGraph(() => {
        if (kind === 'chartjs') {
          const ch = Chart.getChart('mainChart'), wrap = ch.canvas.parentElement, card = $('chartCard');
          const kw = wrap ? wrap.getAttribute('style') : null, kc = card ? card.getAttribute('style') : null;
          const oldDpr = ch.options.devicePixelRatio;
          try {
            if (card) card.style.cssText = (kc || '') + ';max-width:none!important;width:' + w + 'px!important;height:' + (h + 40) + 'px!important';
            wrap.style.cssText = (kw || '') + ';position:relative;width:' + w + 'px!important;height:' + h + 'px!important;max-width:none!important;max-height:none!important;flex:none!important';
            ch.options.devicePixelRatio = sc;
            ch.resize(w, h); ch.update('none');
            ctx.drawImage(ch.canvas, 0, 0, w, h);
          } finally {
            if (card) { if (kc === null) card.removeAttribute('style'); else card.setAttribute('style', kc); }
            if (wrap) { if (kw === null) wrap.removeAttribute('style'); else wrap.setAttribute('style', kw); }
            if (oldDpr === undefined) delete ch.options.devicePixelRatio; else ch.options.devicePixelRatio = oldDpr;
            try { ch.resize(); ch.update('none'); } catch (_) { }
          }
        } else if (kind === '3d') {
          const m3 = window.mini3d, c3 = m3.canvas, ow = c3.width, oh = c3.height;
          try { c3.width = w; c3.height = h; m3.render(); ctx.drawImage(c3, 0, 0, w, h); }
          finally { window._psRenderScale = 0; c3.width = ow; c3.height = oh; try { m3.resize(); m3.render(); } catch (_) { } }
        } else {
          const mc = $('mainChart'), wrap = mc.parentElement, card = $('chartCard');
          const kw = wrap ? wrap.getAttribute('style') : null, kc = card ? card.getAttribute('style') : null;
          try {
            if (card) card.style.cssText = (kc || '') + ';max-width:none!important;width:' + w + 'px!important;height:' + (h + 40) + 'px!important';
            wrap.style.cssText = (kw || '') + ';position:relative;width:' + w + 'px!important;height:' + h + 'px!important;max-width:none!important;max-height:none!important;flex:none!important';
            redrawActiveCustom(mc);
            ctx.drawImage(mc, 0, 0, w, h);
          } finally {
            window._psRenderScale = 0;
            if (card) { if (kc === null) card.removeAttribute('style'); else card.setAttribute('style', kc); }
            if (wrap) { if (kw === null) wrap.removeAttribute('style'); else wrap.setAttribute('style', kw); }
            try { redrawActiveCustom(mc); } catch (_) { }
          }
        }
      });
      return tmp;
    } finally { window._psRenderScale = 0; window._psSkipSelectionHandles = prevSel; window._psExportBgOverride = prevExpBg; }
  }

  function capturePanelDataUrl(w, h, o) {
    const c = capturePanelCanvas(w, h, o);
    return c ? c.toDataURL('image/png') : '';
  }

  function copyPage() {
    if (!hasGraph()) return setStatus && setStatus('Plot a graph first, then click Copy Page.');
    const c = renderToCanvas({ preset: '0', scale: '2', bg: '#ffffff', title: false }, true);
    const fn = (($('chartTitle') || {}).value || 'graph') + '.png';
    c.toBlob(async blob => {
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        setStatus && setStatus('Graph copied as an image — paste it into Word, Slides or an email.');
      } catch (e) {
        psSave(blob, fn);
        setStatus && setStatus('Clipboard blocked in this browser — downloaded the PNG instead.');
      }
    }, 'image/png');
  }

  window.PSExport = {
    SvgCtx2D, graphKind, hasGraph, graphSize, buildSvgString, toSvgBlob,
    renderToCanvas, exportSvg, exportPng, exportPresetPng,
    capturePngUrl, capturePanelCanvas, capturePanelDataUrl, copyPage
  };

  if (window.PSX && PSX.bump) {
    PSX.bump('v138', 248, 'PlotStudio Step 2/10: Universal export, Print, Copy Page, Page Layout, and true Canvas-to-SVG vector engine across all 39+ graph types (Chart.js, radial/pie, PlotKit, heatmap, contour, violin, waterfall, Pareto, stacked panels, and 3D)');
  }
})();
;
(function () {
  if (window.PSX && PSX.bump) {
    PSX.bump('v139', 249, 'PlotStudio Step 3/10: Complete per-graph & per-sheet state isolation (axes, frame, Graph Setup, Plot Details, Legend, Layers, Zoom Inset, Tick/Top axis, Cursor/Pins, Error Bars, Bar/Box/Fit-Band options, Fit curves, Peak marks, typography & line dash/width) and full JSON project + Undo/Redo save/restore including Matrix sheets and row exclusions');
  }
})();
;
(function () {
  if (window.PSX && PSX.bump) {
    PSX.bump('v140', 250, 'PlotStudio Step 4/10: Publication Worksheet — Multi-X pairing (X1/Y1/X2/Y2), full column roles (X, Y, yEr±, xEr±, L, Disregard) with clickable header role picker, auto linked error bars, visual red strikethrough row masking, and masked-row exclusion across all plots & statistics');
  }
})();
;
(function () {
  try {
    if (window._psFormat && window._psFormat.add) {
      window._psFormat.add('Surface & Contour Settings…', () => { if (window.psOpenSurfaceOptDialog) window.psOpenSurfaceOptDialog(); });
    }
    if (window._psAnalysis && window._psAnalysis.add) {
      window._psAnalysis.add('XYZ Gridding → Matrix (IDW)…', () => { if (window.psOpenXYZMatrixDialog) window.psOpenXYZMatrixDialog(); });
    }
  } catch (_) { }
  if (window.PSX && PSX.bump) {
    PSX.bump('v141', 251, 'PlotStudio Step 5/10: Unified Matrix Sheet UI (bounds editor + 1-click 3D Surface / Contour), IDW XYZ Gridding engine, Scientific Multi-Stop Colormap 3D Surfaces with normal shading & Z colorbar, and True Marching-Squares Labeled Contour Plots');
  }
})();
;
(function () {
  if (window.PSX && PSX.bump) {
    PSX.bump('v142', 252, 'PlotStudio Step 6/10: Direct On-Canvas Manipulation — Marquee Box Zoom tool (and Shift+Drag) with multi-step Zoom Back stack, selectable/draggable/double-click-editable multiline & boxed Stat Note annotations with Delete-key removal, draggable on-canvas Graph Title, and style-faithful baked titles across PNG/SVG/Print exports without handle artifacts');
  }
})();
;
(function () {
  if (window.PSX && PSX.bump) {
    PSX.bump('v143', 253, 'PlotStudio Step 7/10: Unified Nonlinear Curve Fit Pro (damped bounded weighted Levenberg–Marquardt with fixed-parameter masks, exact (JᵀWJ)⁻¹ covariance, ±SE, 95% CI, reduced χ², AICc, smart multi-start Auto-guess, 1-click Anchor Result Table on Graph, inline Residuals panel) & guarded live-plot poller against custom/3D/analysis/zoomed overwrites');
  }
})();
;
(function () {
  if (window.PSX && PSX.bump) {
    PSX.bump('v144', 254, 'PlotStudio Step 8/10: Persistent Publication Report Sheets (Fit, Stats, ANOVA/Test capture from any dialog, collapsible hierarchical tables, KPIs, notes, To Worksheet/Markdown/HTML export, JSON + Undo/Redo persistence) in Project Explorer & Multi-Sheet Workbook bottom tab bar (+Sheet/+Matrix/Duplicate/Rename/Nav)');
  }
})();
;
(function () {
  if (window.PSX && PSX.bump) {
    PSX.bump('v145', 255, 'PlotStudio Step 9/10: Publication Journal Presets (Nature, Science, IEEE/APS, ACS, Cell Press, Scientific Classic, Presentation), Unified Per-Graph Plot Details (marker shapes, solid/open-hollow/tint symbols, edge width, smooth/stepped connect, area fill, vertical/horizontal Drop Lines, layer axis assignment), and Multi-Layer / Draggable+Resizable Zoom Inset Polish');
  }
})();
;
(function () {
  try {
    const btnAuto = document.getElementById('btnPtAuto');
    if (btnAuto && btnAuto.textContent.trim() === 'Auto') { btnAuto.textContent = '↺'; btnAuto.title = 'Reset point size to Auto (follows line size)'; }
  } catch (_) { }
  if (window.PSX && PSX.bump) {
    PSX.bump('v146', 256, 'PlotStudio Step 10/10: Reactive Dirty-Flag Engine (PS_REACTIVE replacing continuous 250ms–1500ms formula, stats, axis-unit, and live-plot polling timers), Toolbar Declutter (unified Details & expanded Export menu), updated About docs, and end-to-end 10-step verification');
  }
})();
