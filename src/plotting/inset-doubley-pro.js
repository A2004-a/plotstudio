/* ===== PlotStudio Round 3 Step 4/10: Zoom Inset Magnifier, Linked Double-Y & Reference Band Layers ===== */
(function(){
  if(window.PS_LAYER_LINK_PRO) return;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const fmt = (v, d) => Number.isFinite(v) ? (Math.abs(v) >= 1e5 || (Math.abs(v) > 0 && Math.abs(v) < 1e-3) ? v.toExponential(3) : Number(v.toFixed(d == null ? 3 : d)).toString()) : '—';

  /* ---- Shared Layer State ---- */
  const cfg = {
    inset: {
      enabled: false,
      xMin: 0, xMax: 1,
      yMin: null, yMax: null, // null = auto from ROI points
      corner: 'tr', // tr | tl | br | bl
      widthFrac: 0.36,
      heightFrac: 0.36,
      callout: true
    },
    y2: {
      enabled: false,
      seriesIndices: [], // datasets assigned to right Y2 axis
      label: 'Right Y2',
      color: '#dc2626',
      min: null,
      max: null
    },
    refs: [] // [{ axis:'y'|'x', val, val2(optional for band), label, color, dash:true }]
  };

  /* ---- 1. Pure Inset Geometry Mapper ---- */
  function computeInsetBounds(datasets, xLo, xHi, yMinIn, yMaxIn){
    const rx0 = Math.min(xLo, xHi), rx1 = Math.max(xLo, xHi);
    let yLo = Infinity, yHi = -Infinity;
    const clippedSeries = [];
    for(let si = 0; si < datasets.length; si++){
      const ds = datasets[si];
      if(!ds || !Array.isArray(ds.data) || ds.hidden) continue;
      const pts = [];
      for(let i = 0; i < ds.data.length; i++){
        const d = ds.data[i];
        const x = typeof d === 'number' ? i : Number(d && d.x);
        const y = typeof d === 'number' ? d : Number(d && d.y);
        if(!Number.isFinite(x) || !Number.isFinite(y)) continue;
        if(x >= rx0 && x <= rx1){
          pts.push({ x, y });
          if(y < yLo) yLo = y;
          if(y > yHi) yHi = y;
        }
      }
      if(pts.length) clippedSeries.push({ color: ds.borderColor || '#1d4ed8', pts });
    }
    if(!Number.isFinite(yLo) || !Number.isFinite(yHi)){ yLo = 0; yHi = 1; }
    const ySpan = Math.max(1e-9, yHi - yLo);
    const fy0 = Number.isFinite(yMinIn) ? yMinIn : (yLo - 0.08 * ySpan);
    const fy1 = Number.isFinite(yMaxIn) ? yMaxIn : (yHi + 0.08 * ySpan);
    return { xMin: rx0, xMax: rx1, yMin: fy0, yMax: fy1, clippedSeries };
  }

  function computeInsetRect(ca, corner, wFrac, hFrac){
    const w = Math.max(90, Math.round((ca.right - ca.left) * Math.max(0.2, Math.min(0.6, wFrac || 0.36))));
    const h = Math.max(70, Math.round((ca.bottom - ca.top) * Math.max(0.2, Math.min(0.6, hFrac || 0.36))));
    const pad = 12;
    const left = (corner === 'tl' || corner === 'bl') ? (ca.left + pad) : (ca.right - w - pad);
    const top = (corner === 'bl' || corner === 'br') ? (ca.bottom - h - pad) : (ca.top + pad);
    return { left, top, right: left + w, bottom: top + h, width: w, height: h };
  }

  /* ---- 2. Apply Double-Y Right Axis on Live Chart ---- */
  function applyDoubleY(){
    const c = window.chart;
    if(!c || !c.data || !Array.isArray(c.data.datasets)) return false;
    c.data.datasets.forEach((ds, idx) => {
      ds.yAxisID = (cfg.y2.enabled && cfg.y2.seriesIndices.includes(idx)) ? 'y2' : 'y';
    });
    if(cfg.y2.enabled){
      const lbl = window.PS_TYPO_SIG_PRO ? window.PS_TYPO_SIG_PRO.formatSciText(cfg.y2.label) : cfg.y2.label;
      c.options.scales.y2 = {
        type: 'linear',
        position: 'right',
        grid: { drawOnChartArea: false },
        ticks: { color: cfg.y2.color || '#dc2626', font: { size: 11 } },
        title: { display: true, text: lbl || 'Y2', color: cfg.y2.color || '#dc2626', font: { weight: '600', size: 12 } }
      };
      if(Number.isFinite(cfg.y2.min)) c.options.scales.y2.min = cfg.y2.min;
      if(Number.isFinite(cfg.y2.max)) c.options.scales.y2.max = cfg.y2.max;
    } else if(c.options.scales && c.options.scales.y2){
      delete c.options.scales.y2;
    }
    c.update();
    return true;
  }

  /* ---- 3. Chart.js Canvas Overlay Plugin (Reference Bands + Zoom Inset Box) ---- */
  if(window.Chart && typeof window.Chart.register === 'function'){
    window.Chart.register({
      id: 'psLayerLinkPro',
      beforeDatasetsDraw(c){
        if(!c || !c.canvas || c.canvas.id !== 'mainChart' || !cfg.refs.length) return;
        const xs = c.scales.x, ys = c.scales.y, ca = c.chartArea;
        if(!xs || !ys || !ca) return;
        const ctx = c.ctx;
        ctx.save();
        ctx.beginPath(); ctx.rect(ca.left, ca.top, ca.right - ca.left, ca.bottom - ca.top); ctx.clip();
        cfg.refs.forEach(rf => {
          if(rf.axis === 'y' && Number.isFinite(rf.val2)){
            const y1 = ys.getPixelForValue(rf.val), y2 = ys.getPixelForValue(rf.val2);
            ctx.fillStyle = rf.color || 'rgba(16, 185, 129, 0.14)';
            ctx.fillRect(ca.left, Math.min(y1, y2), ca.right - ca.left, Math.abs(y2 - y1));
          } else if(rf.axis === 'x' && Number.isFinite(rf.val2)){
            const x1 = xs.getPixelForValue(rf.val), x2 = xs.getPixelForValue(rf.val2);
            ctx.fillStyle = rf.color || 'rgba(59, 130, 246, 0.14)';
            ctx.fillRect(Math.min(x1, x2), ca.top, Math.abs(x2 - x1), ca.bottom - ca.top);
          }
        });
        ctx.restore();
      },
      afterDatasetsDraw(c){
        if(!c || !c.canvas || c.canvas.id !== 'mainChart') return;
        const xs = c.scales.x, ys = c.scales.y, ca = c.chartArea;
        if(!xs || !ys || !ca) return;
        const ctx = c.ctx;

        // A. Draw crisp reference lines + inline labels
        if(cfg.refs.length){
          ctx.save();
          ctx.beginPath(); ctx.rect(ca.left, ca.top, ca.right - ca.left, ca.bottom - ca.top); ctx.clip();
          cfg.refs.forEach(rf => {
            if(Number.isFinite(rf.val2)) return; // bands drawn behind datasets
            ctx.strokeStyle = rf.color || '#dc2626';
            ctx.lineWidth = 1.5;
            if(rf.dash !== false) ctx.setLineDash([5, 3]);
            ctx.beginPath();
            if(rf.axis === 'x'){
              const px = xs.getPixelForValue(rf.val);
              ctx.moveTo(px, ca.top); ctx.lineTo(px, ca.bottom); ctx.stroke();
              if(rf.label){ ctx.setLineDash([]); ctx.fillStyle = rf.color || '#dc2626'; ctx.font = '600 10.5px Arial,sans-serif'; ctx.fillText(rf.label, px + 4, ca.top + 14); }
            } else {
              const py = ys.getPixelForValue(rf.val);
              ctx.moveTo(ca.left, py); ctx.lineTo(ca.right, py); ctx.stroke();
              if(rf.label){ ctx.setLineDash([]); ctx.fillStyle = rf.color || '#dc2626'; ctx.font = '600 10.5px Arial,sans-serif'; ctx.fillText(rf.label, ca.left + 6, py - 4); }
            }
            ctx.setLineDash([]);
          });
          ctx.restore();
        }

        // B. Draw Zoom Inset Magnifier Box & Source ROI Callouts
        if(cfg.inset.enabled){
          const ib = computeInsetBounds(c.data.datasets || [], cfg.inset.xMin, cfg.inset.xMax, cfg.inset.yMin, cfg.inset.yMax);
          const box = computeInsetRect(ca, cfg.inset.corner, cfg.inset.widthFrac, cfg.inset.heightFrac);
          const padIn = { l: 30, r: 8, t: 10, b: 18 };
          const pw = Math.max(20, box.width - padIn.l - padIn.r);
          const ph = Math.max(20, box.height - padIn.t - padIn.b);

          // Main-plot ROI highlight box
          const rxL = Math.max(ca.left, Math.min(ca.right, xs.getPixelForValue(ib.xMin)));
          const rxR = Math.max(ca.left, Math.min(ca.right, xs.getPixelForValue(ib.xMax)));
          const ryT = Math.max(ca.top, Math.min(ca.bottom, ys.getPixelForValue(ib.yMax)));
          const ryB = Math.max(ca.top, Math.min(ca.bottom, ys.getPixelForValue(ib.yMin)));

          ctx.save();
          ctx.strokeStyle = '#0284c7';
          ctx.lineWidth = 1.3;
          ctx.setLineDash([4, 3]);
          ctx.strokeRect(rxL, ryT, Math.max(4, rxR - rxL), Math.max(4, ryB - ryT));
          if(cfg.inset.callout){
            ctx.strokeStyle = 'rgba(2, 132, 199, 0.55)';
            ctx.beginPath();
            ctx.moveTo(rxR, ryT); ctx.lineTo(box.left, box.top);
            ctx.moveTo(rxR, ryB); ctx.lineTo(box.left, box.bottom);
            ctx.stroke();
          }
          ctx.setLineDash([]);

          // Inset Box Canvas + Axes
          const expLight = window._psExportBgOverride && /^#f{3,6}$/i.test(String(window._psExportBgOverride).trim());
          const dark = !expLight && (window._psEffectiveDark ? window._psEffectiveDark() : document.body.getAttribute('data-theme') === 'dark');
          ctx.fillStyle = dark ? '#161b22' : '#ffffff';
          ctx.fillRect(box.left, box.top, box.width, box.height);
          ctx.strokeStyle = dark ? '#e2e8f0' : '#0f172a';
          ctx.lineWidth = 1.4;
          ctx.strokeRect(box.left, box.top, box.width, box.height);

          const axL = box.left + padIn.l, axT = box.top + padIn.t;
          ctx.strokeStyle = dark ? '#94a3b8' : '#475569';
          ctx.lineWidth = 1;
          ctx.strokeRect(axL, axT, pw, ph);

          const pxIn = v => axL + ((v - ib.xMin) / Math.max(1e-12, ib.xMax - ib.xMin)) * pw;
          const pyIn = v => axT + ph * (1 - (v - ib.yMin) / Math.max(1e-12, ib.yMax - ib.yMin));

          ctx.save();
          ctx.beginPath(); ctx.rect(axL, axT, pw, ph); ctx.clip();
          ib.clippedSeries.forEach(s => {
            ctx.strokeStyle = s.color; ctx.lineWidth = 1.7;
            ctx.beginPath();
            s.pts.forEach((p, idx) => {
              const x = pxIn(p.x), y = pyIn(p.y);
              if(idx === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
            });
            ctx.stroke();
          });
          ctx.restore();

          // Inset numeric min/max tick labels
          ctx.fillStyle = dark ? '#cbd5e1' : '#334155';
          ctx.font = '9px Arial,sans-serif';
          ctx.textAlign = 'right';
          ctx.fillText(fmt(ib.yMax, 2), axL - 3, axT + 8);
          ctx.fillText(fmt(ib.yMin, 2), axL - 3, axT + ph);
          ctx.textAlign = 'left';
          ctx.fillText(fmt(ib.xMin, 2), axL, axT + ph + 11);
          ctx.textAlign = 'right';
          ctx.fillText(fmt(ib.xMax, 2), axL + pw, axT + ph + 11);
          ctx.restore();
        }
      }
    });
  }

  /* ---- 4. Modal UI ---- */
  let modalBuilt = false, activeTab = 'inset';

  function ensureModal(){
    if(modalBuilt && $('psLayerProBack')) return;
    modalBuilt = true;
    const d = document.createElement('div');
    d.id = 'psLayerProBack';
    d.innerHTML =
      '<div id="psLayerProBox" role="dialog" aria-label="Publication Inset Zoom, Double-Y & Reference Band Pro">' +
        '<div id="psLyHead"><span>PlotStudio Layer Linking: Zoom Inset, Double-Y &amp; Reference Bands <span class="ps-ly-badge">Inset Magnifier · Y2 Axis · Tolerance Bands</span></span><button id="psLyClose" type="button" title="Close">\u00d7</button></div>' +
        '<div id="psLyTabs">' +
          '<button class="ps-ly-tab active" data-tab="inset" type="button">In-Plot Zoom Inset Magnifier</button>' +
          '<button class="ps-ly-tab" data-tab="y2" type="button">Double-Y (Left Y1 / Right Y2)</button>' +
          '<button class="ps-ly-tab" data-tab="refs" type="button">Reference Lines &amp; Shaded Bands</button>' +
        '</div>' +
        '<div id="psLyBody">' +
          '<div class="ps-ly-pane active" data-pane="inset">' +
            '<div class="ps-ly-card"><div class="ps-ly-grid">' +
              '<div class="ps-ly-fld"><label>Zoom X Min</label><input id="psLyInX0" type="number" step="any"></div>' +
              '<div class="ps-ly-fld"><label>Zoom X Max</label><input id="psLyInX1" type="number" step="any"></div>' +
              '<div class="ps-ly-fld"><label>Box Corner</label><select id="psLyInCor"><option value="tr" selected>Top-Right</option><option value="tl">Top-Left</option><option value="br">Bottom-Right</option><option value="bl">Bottom-Left</option></select></div>' +
              '<div class="ps-ly-fld"><label>Size % of Plot</label><input id="psLyInSz" type="number" min="20" max="55" value="36"></div>' +
              '<div class="ps-ly-fld"><button id="psLyInApply" type="button" class="btn primary" style="height:27px">Enable / Update Inset</button></div>' +
              '<div class="ps-ly-fld"><button id="psLyInOff" type="button" class="btn" style="height:27px">Hide Inset</button></div>' +
            '</div></div>' +
          '</div>' +

          '<div class="ps-ly-pane" data-pane="y2">' +
            '<div class="ps-ly-card"><div class="ps-ly-grid">' +
              '<div class="ps-ly-fld"><label>Right Y2 Title</label><input id="psLyY2Lbl" type="text" value="Secondary Y_{2}"></div>' +
              '<div class="ps-ly-fld"><label>Y2 Color</label><input id="psLyY2Col" type="color" value="#dc2626"></div>' +
              '<div class="ps-ly-fld"><button id="psLyY2Apply" type="button" class="btn primary" style="height:27px">Bind Checked Series to Y2</button></div>' +
              '<div class="ps-ly-fld"><button id="psLyY2Off" type="button" class="btn" style="height:27px">Disable Right Y2</button></div>' +
            '</div><div style="margin-top:7px"><div style="font-size:11px;font-weight:600;color:var(--o-ink-dim,#475569)">Assign Plotted Series to Right Axis (Y2):</div><div id="psLyY2Cols" class="ps-ly-cols-box"></div></div></div>' +
          '</div>' +

          '<div class="ps-ly-pane" data-pane="refs">' +
            '<div class="ps-ly-card"><div class="ps-ly-grid">' +
              '<div class="ps-ly-fld"><label>Axis</label><select id="psLyRfAx"><option value="y" selected>Horizontal (Y = const / band)</option><option value="x">Vertical (X = const / band)</option></select></div>' +
              '<div class="ps-ly-fld"><label>Value 1</label><input id="psLyRfV1" type="number" step="any" value="0"></div>' +
              '<div class="ps-ly-fld"><label>Value 2 (blank = line, set = band)</label><input id="psLyRfV2" type="number" step="any" placeholder="optional"></div>' +
              '<div class="ps-ly-fld"><label>Inline Label</label><input id="psLyRfLbl" type="text" value="Threshold"></div>' +
              '<div class="ps-ly-fld"><button id="psLyRfAdd" type="button" class="btn primary" style="height:27px">Add Ref Line / Band</button></div>' +
              '<div class="ps-ly-fld"><button id="psLyRfClr" type="button" class="btn" style="height:27px">Clear All Refs</button></div>' +
            '</div></div>' +
            '<div id="psLyRfTbl" class="ps-ly-tbl-wrap"></div>' +
          '</div>' +
        '</div>' +
        '<div id="psLyFoot"><span id="psLyStatus" class="ps-ly-status">Ready — configure an in-plot Zoom Inset, bind Right Y2 series, or add reference bands.</span></div>' +
      '</div>';
    document.body.appendChild(d);

    $('psLyClose').onclick = () => d.classList.remove('open');
    d.addEventListener('mousedown', e => { if(e.target === d) d.classList.remove('open'); });
    document.querySelectorAll('#psLyTabs .ps-ly-tab').forEach(btn => {
      btn.onclick = () => {
        activeTab = btn.dataset.tab;
        document.querySelectorAll('#psLyTabs .ps-ly-tab').forEach(b => b.classList.toggle('active', b === btn));
        document.querySelectorAll('#psLyBody .ps-ly-pane').forEach(p => p.classList.toggle('active', p.dataset.pane === activeTab));
      };
    });

    function refreshRefTable(){
      let h = '<table class="ps-ly-tbl"><thead><tr><th>Axis</th><th>Range / Value</th><th>Label</th></tr></thead><tbody>';
      cfg.refs.forEach(r => {
        h += '<tr><td>'+esc(r.axis.toUpperCase())+'</td><td>'+fmt(r.val,3)+(Number.isFinite(r.val2)?' .. '+fmt(r.val2,3):'')+'</td><td>'+esc(r.label)+'</td></tr>';
      });
      h += '</tbody></table>';
      $('psLyRfTbl').innerHTML = cfg.refs.length ? h : '<div style="padding:8px;color:#64748b">No reference lines or bands yet.</div>';
    }

    $('psLyInApply').onclick = () => {
      const a = parseFloat($('psLyInX0').value), b = parseFloat($('psLyInX1').value);
      if(!Number.isFinite(a) || !Number.isFinite(b) || a === b){ $('psLyStatus').textContent = 'Enter distinct Zoom X Min and Max values.'; return; }
      cfg.inset.enabled = true;
      cfg.inset.xMin = Math.min(a, b); cfg.inset.xMax = Math.max(a, b);
      cfg.inset.corner = $('psLyInCor').value;
      const frac = Math.max(0.2, Math.min(0.55, (Number($('psLyInSz').value) || 36) / 100));
      cfg.inset.widthFrac = frac; cfg.inset.heightFrac = frac;
      if(window.chart) window.chart.draw();
      $('psLyStatus').textContent = 'Zoom Inset active on [' + fmt(cfg.inset.xMin, 2) + ', ' + fmt(cfg.inset.xMax, 2) + '].';
    };
    $('psLyInOff').onclick = () => {
      cfg.inset.enabled = false;
      if(window.chart) window.chart.draw();
      $('psLyStatus').textContent = 'Zoom Inset hidden.';
    };

    $('psLyY2Apply').onclick = () => {
      const sel = [...$('psLyY2Cols').querySelectorAll('input:checked')].map(i => Number(i.value));
      cfg.y2.enabled = sel.length > 0;
      cfg.y2.seriesIndices = sel;
      cfg.y2.label = $('psLyY2Lbl').value || 'Right Y2';
      cfg.y2.color = $('psLyY2Col').value || '#dc2626';
      applyDoubleY();
      $('psLyStatus').textContent = cfg.y2.enabled ? ('Bound ' + sel.length + ' series to Right Y2 axis.') : 'Select at least 1 series for Y2.';
    };
    $('psLyY2Off').onclick = () => {
      cfg.y2.enabled = false;
      cfg.y2.seriesIndices = [];
      applyDoubleY();
      $('psLyStatus').textContent = 'Right Y2 axis disabled.';
    };

    $('psLyRfAdd').onclick = () => {
      const ax = $('psLyRfAx').value, v1 = parseFloat($('psLyRfV1').value), v2Raw = $('psLyRfV2').value.trim();
      const v2 = v2Raw ? parseFloat(v2Raw) : NaN;
      if(!Number.isFinite(v1)){ $('psLyStatus').textContent = 'Enter numeric Value 1.'; return; }
      cfg.refs.push({
        axis: ax, val: v1, val2: Number.isFinite(v2) ? v2 : NaN,
        label: $('psLyRfLbl').value.trim(),
        color: Number.isFinite(v2) ? (ax === 'y' ? 'rgba(16,185,129,0.16)' : 'rgba(59,130,246,0.16)') : '#dc2626'
      });
      refreshRefTable();
      if(window.chart) window.chart.draw();
      $('psLyStatus').textContent = 'Added reference ' + (Number.isFinite(v2) ? 'band' : 'line') + ' at ' + fmt(v1, 2) + '.';
    };
    $('psLyRfClr').onclick = () => {
      cfg.refs = [];
      refreshRefTable();
      if(window.chart) window.chart.draw();
      $('psLyStatus').textContent = 'Cleared reference lines & bands.';
    };

    ensureModal._sync = () => {
      const c = window.chart;
      if(c && c.scales && c.scales.x){
        const lo = Number.isFinite(c.scales.x.min) ? c.scales.x.min : 0;
        const hi = Number.isFinite(c.scales.x.max) ? c.scales.x.max : 10;
        const sp = hi - lo || 1;
        if(!$('psLyInX0').value) $('psLyInX0').value = Number((lo + 0.25 * sp).toPrecision(4));
        if(!$('psLyInX1').value) $('psLyInX1').value = Number((lo + 0.65 * sp).toPrecision(4));
      }
      const dss = (c && c.data && c.data.datasets) ? c.data.datasets : [];
      if($('psLyY2Cols')){
        $('psLyY2Cols').innerHTML = dss.map((ds, i) => '<label><input type="checkbox" value="'+i+'"'+(i > 0 && dss.length > 1 && cfg.y2.seriesIndices.includes(i) ? ' checked' : (i === 1 && !cfg.y2.seriesIndices.length ? ' checked' : ''))+'> '+esc(ds.label || ('Series '+(i+1)))+'</label>').join('');
      }
      refreshRefTable();
    };
  }

  function open(opts){
    if(typeof window.switchView === 'function') window.switchView('graph');
    if(!window.chart && typeof window.plotGraph === 'function') window.plotGraph();
    ensureModal();
    if(ensureModal._sync) ensureModal._sync();
    const tab = (opts && opts.tab) ? opts.tab : 'inset';
    const b = document.querySelector('#psLyTabs .ps-ly-tab[data-tab="'+tab+'"]');
    if(b) b.click();
    $('psLayerProBack').classList.add('open');
  }

  function installHooks(){
    const prevBtn = $('psReshapeProBtn') || $('psTypoSigBtn') || $('psStatProBtn');
    if(prevBtn && prevBtn.parentElement && !$('psLayerLinkBtn')){
      const b = document.createElement('button');
      b.type = 'button'; b.id = 'psLayerLinkBtn'; b.className = 'btn';
      b.textContent = 'Inset Zoom & Double-Y...';
      b.title = 'On-Canvas Zoom Inset Magnifier, Right Y2 Axis Assignment & Tolerance Reference Bands';
      b.onclick = () => open({ tab: 'inset' });
      prevBtn.parentElement.appendChild(b);
    }
    const gMenu = $('graphTypeMenu');
    if(gMenu && !$('mGrLayerLinkPro')){
      const gb = document.createElement('button');
      gb.type = 'button'; gb.id = 'mGrLayerLinkPro';
      gb.textContent = 'Zoom Inset, Double-Y & Ref Bands...';
      gb.onclick = () => open({ tab: 'inset' });
      gMenu.appendChild(gb);
    }
    if(window._psFormat && typeof window._psFormat.add === 'function' && !window.__psLayerFormatAdded){
      window.__psLayerFormatAdded = true;
      window._psFormat.add('Add Zoom Inset / Double-Y / Reference Bands...', () => open({ tab: 'inset' }));
    }
  }

  function init(){
    installHooks();
    setTimeout(installHooks, 180);
    if(typeof window.addEventListener === 'function') window.addEventListener('load', () => setTimeout(installHooks, 960));
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.PS_LAYER_LINK_PRO = {
    computeInsetBounds, computeInsetRect, applyDoubleY,
    getConfig: () => cfg, open, installHooks
  };
  window.psOriginR3Step04Init = init;

  if(window.PSX && PSX.bump){
    PSX.bump('v161', 271, 'PlotStudio Round 3 Step 4/10: On-Canvas Zoom Inset Magnifier, Double-Y Linking & Reference Tolerance Bands');
  }
})();
