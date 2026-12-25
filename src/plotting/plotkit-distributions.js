/* ===== pro step 61 (1/20): PlotKit engine for new graph types + ECDF plot (DKW band, survival mode, normal reference) ===== */
(function () {
  if (window.PSK) return;
  const $ = id => document.getElementById(id);
  const PAL = { classic: ['#2C6E9E', '#C1440E', '#2E8B57', '#7B5EA7', '#B8860B', '#4A7A8C'], cool: ['#0F5C8C', '#12809C', '#3FC6D8', '#7FD6E8', '#1D3557', '#457B9D'], warm: ['#B8442A', '#D97757', '#E3A857', '#8C5E3C', '#6E4B3A', '#C1440E'], mono: ['#1c2530', '#3d4a5c', '#5b6b7c', '#7d8b99', '#a4afb9', '#c9d2dc'], vivid: ['#E63946', '#F1A208', '#2A9D8F', '#457B9D', '#8E44AD', '#F4845F'], black: ['#000000', '#333333', '#666666', '#999999', '#CCCCCC', '#111111'] };
  const K = window.PSK = { S: {}, types: [] };
  window._psExtra = window._psExtra || {}; window._psExtraGT = window._psExtraGT || [];
  K.inkSet = () => window._psInkSet ? window._psInkSet() : (() => { const dk = document.body.getAttribute('data-theme') === 'dark'; return { dark: dk, ink: dk ? '#e2e8f0' : '#222', dim: dk ? '#94a3b8' : '#555', paper: dk ? '#1e242c' : '#fff', border: dk ? '#475569' : '#64748b', grid: dk ? 'rgba(148,163,184,0.25)' : 'rgba(128,128,128,0.25)', cardBg: dk ? 'rgba(26,32,42,0.92)' : 'rgba(255,255,255,0.92)' }; })();
  K.pal = i => { const dk = K.inkSet().dark; const p = (dk && window.currentPalette === 'black') ? ['#f1f5f9', '#cbd5e1', '#94a3b8', '#64748b', '#e2e8f0', '#475569'] : (dk && window.currentPalette === 'mono') ? ['#e2e8f0', '#cbd5e1', '#94a3b8', '#7d8b99', '#64748b', '#475569'] : (PAL[window.currentPalette] || PAL.classic); return p[((i % p.length) + p.length) % p.length] };
  K.num = ci => { if (typeof columns === 'undefined' || !columns || ci < 0 || !columns[ci] || !Array.isArray(columns[ci].values)) return []; const ex = window._excludedRowIndices; return columns[ci].values.map((v, r) => { if (ex && ex.has && ex.has(r)) return NaN; const t = String(v ?? '').trim(); return t === '' ? NaN : Number(t) }) };
  K.name = ci => (typeof columns !== 'undefined' && columns && ci >= 0 && columns[ci]) ? (columns[ci].longName || columns[ci].name || '') : '';
  K.sel = () => { const xEl = $('xColSelect'); const rawX = xEl ? xEl.value : ''; const xi = rawX !== '' && isFinite(+rawX) ? +rawX : -1; const cols = (typeof columns !== 'undefined' && Array.isArray(columns)) ? columns : []; let yis = [...document.querySelectorAll('.ycheck:checked')].map(c => +c.value).filter(i => i >= 0 && cols[i]); if (!yis.length) yis = cols.map((c, i) => i).filter(i => cols[i] && cols[i].type === 'Y' && i !== xi); return { xi, yis } };
  K.fmt = v => { if (!isFinite(v)) return '—'; const a = Math.abs(v); return (a !== 0 && (a >= 1e6 || a < 1e-3)) ? v.toExponential(2) : String(+v.toFixed(4)) };
  K.ticks = (lo, hi, n) => { const span = hi - lo || 1, raw = span / Math.max(2, n), mag = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / mag, st = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * mag, o = []; for (let v = Math.ceil(lo / st - 1e-9) * st; v <= hi + st * 1e-9; v += st)o.push(+v.toPrecision(12)); return o };
  K.ext = (arr, pad) => { let lo = Infinity, hi = -Infinity; arr.forEach(v => { if (isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v } }); if (!isFinite(lo)) return null; if (lo === hi) { lo -= 1; hi += 1 } const p = (hi - lo) * (pad || 0); return [lo - p, hi + p] };
  K.begin = id => { const iset = K.inkSet(); const c = $('mainChart'); const w3 = $('canvas3dWrap'); if (w3) w3.classList.remove('active'); if (!c) return { c: null, ctx: null, W: 0, H: 0, ink: iset.ink, dim: iset.dim, paper: iset.paper, dark: iset.dark }; c.style.display = 'block'; const ctx = c.getContext('2d'); if (!ctx) return { c, ctx: null, W: 0, H: 0, ink: iset.ink, dim: iset.dim, paper: iset.paper, dark: iset.dark }; if (!ctx._isSvgCtx) { if (typeof window.destroyChart === 'function') try { window.destroyChart(); } catch (_) { } const r = c.parentElement ? c.parentElement.getBoundingClientRect() : { width: 640, height: 420 }; c.width = Math.max(260, Math.floor(r.width)); c.height = Math.max(240, Math.floor(r.height)); } ['_isPareto', '_isWater', '_isContour', '_isHeat', '_isViolin', '_isPanels', '_isSvgDock'].forEach(f => c[f] = false); c._psSvgDock = null; c._psk = id; c._hits = []; ctx.clearRect(0, 0, c.width, c.height); return { c, ctx, W: c.width, H: c.height, ink: iset.ink, dim: iset.dim, paper: iset.paper, dark: iset.dark } };
  K.empty = (g, msg) => { g.ctx.fillStyle = g.dim; g.ctx.font = '13px sans-serif'; g.ctx.textAlign = 'center'; g.ctx.fillText(msg, g.W / 2, g.H / 2); if (window.setStatus) setStatus(msg) };
  K.lab = (id, def) => { const e = $(id); return (e && e.value && e.value.trim()) || def };
  /* frame: gridlines, ticks, axis titles. o:{xr,yr,xl,yl,title,mg,xcats:[labels],noGrid} -> {X,Y,mg,pw,ph} */
  K.frame = (g, o) => {
    const ctx = g.ctx, mg = Object.assign({ left: 64, right: 22, top: o.title ? (K.legendRow(g) ? 52 : 34) : 18, bottom: 52 }, o.mg || {}), pw = g.W - mg.left - mg.right, ph = g.H - mg.top - mg.bottom; if (pw < 40 || ph < 40) return null;
    const [x0, x1] = o.xr, [y0, y1] = o.yr, X = v => mg.left + (v - x0) / (x1 - x0 || 1) * pw, Y = v => mg.top + ph - (v - y0) / (y1 - y0 || 1) * ph, gv = ($('showGrid') || {}).value || 'none';
    ctx.font = '11px sans-serif'; ctx.lineWidth = 1; ctx.strokeStyle = (K.inkSet().grid || 'rgba(128,128,128,0.25)'); ctx.fillStyle = g.ink;
    const xt = o.xcats ? o.xcats.map((l, i) => i) : K.ticks(x0, x1, Math.floor(pw / 70)), yt = o.ycats ? o.ycats.map((l, i) => i) : K.ticks(y0, y1, Math.floor(ph / 40));
    ctx.setLineDash(gv === 'dashed' ? [5, 5] : []);
    if (gv !== 'none' && !o.noGrid) { ctx.beginPath(); xt.forEach(t => { const x = X(t); if (x >= mg.left - 1 && x <= mg.left + pw + 1) { ctx.moveTo(x, mg.top); ctx.lineTo(x, mg.top + ph) } }); yt.forEach(t => { const y = Y(t); if (y >= mg.top - 1 && y <= mg.top + ph + 1) { ctx.moveTo(mg.left, y); ctx.lineTo(mg.left + pw, y) } }); ctx.stroke() }
    ctx.setLineDash([]); ctx.strokeStyle = g.ink; ctx.strokeRect(Math.round(mg.left) + .5, Math.round(mg.top) + .5, Math.round(pw), Math.round(ph));
    ctx.textAlign = 'center'; ctx.textBaseline = 'top'; let prevRx = -1e9; xt.forEach((t, i) => { const x = X(t), sx = Math.round(x) + .5; if (x < mg.left - 1 || x > mg.left + pw + 1) return; ctx.beginPath(); ctx.moveTo(sx, mg.top + ph); ctx.lineTo(sx, mg.top + ph + 4); ctx.stroke(); const lbl = o.xcats ? String(o.xcats[i]).slice(0, 14) : K.fmt(t); const lw = (ctx.measureText ? ctx.measureText(lbl).width : lbl.length * 6.4) + 8; if (x - lw / 2 >= prevRx + 2) { ctx.fillText(lbl, x, mg.top + ph + 7); prevRx = x + lw / 2; } });
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; let prevLy = -1e9; yt.forEach((t, i) => { const y = Y(t), sy = Math.round(y) + .5; if (y < mg.top - 1 || y > mg.top + ph + 1) return; ctx.beginPath(); ctx.moveTo(mg.left - 4, sy); ctx.lineTo(mg.left, sy); ctx.stroke(); const lbl = o.ycats ? String(o.ycats[i]).slice(0, 14) : K.fmt(t); if (Math.abs(y - prevLy) >= 13) { ctx.fillText(lbl, mg.left - 7, y); prevLy = y; } });
    ctx.fillStyle = g.dim; ctx.font = '12px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    if (o.xl) ctx.fillText(o.xl, mg.left + pw / 2, g.H - 10);
    if (o.yl) { ctx.save(); ctx.translate(14, mg.top + ph / 2); ctx.rotate(-Math.PI / 2); ctx.fillText(o.yl, 0, 0); ctx.restore() }
    if (o.title) { ctx.fillStyle = g.ink; ctx.font = 'bold 13px sans-serif'; ctx.fillText(o.title, mg.left + pw / 2, 20) }
    return { X, Y, mg, pw, ph }
  };
  /* these charts fill the whole frame, so their legend sits in a row between title and plot instead of over the data */
  K.legendRow = g => ['ecdf', 'kde', 'lollipop', 'dumbbell'].includes(g.c && g.c._psk) && ($('showLegend') || { checked: true }).checked;
  K.legend = (g, fr, items) => { const ctx = g.ctx; if (!($('showLegend') || { checked: true }).checked || !items.length) return; ctx.save(); ctx.font = '11px sans-serif';
    if (K.legendRow(g) && fr && fr.X) {
      const ws = items.map(i => ctx.measureText(i.l).width + 36), tot = ws.reduce((a, b) => a + b, 0);
      if (tot <= fr.pw + 20) { let x = fr.mg.left + (fr.pw - tot) / 2 + 6; const y = fr.mg.top - 13; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; items.forEach((it, i) => { ctx.fillStyle = it.c; ctx.fillRect(x, y - 1.5, 16, 3); ctx.fillStyle = g.ink; ctx.fillText(it.l, x + 21, y); x += ws[i]; }); ctx.restore(); return; }
    }
    const w = Math.min(g.W - 16, Math.max(...items.map(i => ctx.measureText(i.l).width)) + 36), h = items.length * 17 + 10, mgL = (fr && fr.mg && Number.isFinite(fr.mg.left)) ? fr.mg.left : 12, mgT = (fr && fr.mg && Number.isFinite(fr.mg.top)) ? fr.mg.top : 14, pw = (fr && Number.isFinite(fr.pw)) ? fr.pw : (g.W - 24), x = Math.max(6, Math.min(g.W - w - 6, mgL + pw - w - 8)), y = Math.max(6, mgT + 8), iset = K.inkSet(), dk = iset.dark; ctx.fillStyle = iset.cardBg; ctx.strokeStyle = dk ? 'rgba(148,163,184,.45)' : 'rgba(100,116,139,.4)'; ctx.lineWidth = 1; ctx.beginPath(); if (typeof ctx.roundRect === 'function') ctx.roundRect(x + .5, y + .5, w, h, 4); else ctx.rect(x + .5, y + .5, w, h); ctx.fill(); ctx.stroke(); items.forEach((it, i) => { const yy = y + 13 + i * 17; ctx.fillStyle = it.c; ctx.fillRect(x + 7, yy - 1.5, 16, 3); ctx.fillStyle = g.ink; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(it.l, x + 29, yy) }); ctx.restore() };
  K.redrawDock = mc => {
    if (!mc || !mc._isSvgDock || !mc._psSvgDock) return;
    const dk = K.inkSet().dark, key = dk ? 'dark' : 'light', dock = mc._psSvgDock;
    const ctx = mc.getContext('2d');
    if (!(ctx && ctx._isSvgCtx)) { const r = mc.parentElement.getBoundingClientRect(); mc.width = Math.max(260, Math.floor(r.width)); mc.height = Math.max(240, Math.floor(r.height)); }
    const W = mc.width, H = mc.height; ctx.clearRect(0, 0, W, H);
    const paintImg = img => {
      if (!img || !(img.width > 0 && img.height > 0)) return;
      const pad = 2, sc = Math.min((W - pad * 2) / img.width, (H - pad * 2) / img.height);
      const dw = img.width * sc, dh = img.height * sc, dx = (W - dw) / 2, dy = (H - dh) / 2;
      ctx.drawImage(img, dx, dy, dw, dh);
    };
    if (dock.imgs && dock.imgs[key] && dock.imgs[key].complete) { paintImg(dock.imgs[key]); return; }
    const svgStr = dock.renderSvg({ dark: dk });
    if (!svgStr) return;
    const img = new Image();
    img.onload = () => { dock.imgs = dock.imgs || {}; dock.imgs[key] = img; if (mc._isSvgDock && mc._psSvgDock === dock) { ctx.clearRect(0, 0, mc.width, mc.height); paintImg(img); } };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgStr);
  };
  K.dockSvg = (id, title, renderSvgFn) => {
    if (typeof window.destroyChart === 'function') try { window.destroyChart(); } catch (_) { }
    try { const ch = window.Chart && Chart.getChart && Chart.getChart('mainChart'); if (ch) ch.destroy(); window.chart = null; } catch (_) { }
    if (typeof window.show3D === 'function') try { window.show3D(false); } catch (_) { }
    const w3 = $('canvas3dWrap'); if (w3) w3.classList.remove('active');
    const mc = $('mainChart'); if (!mc) return;
    mc.style.display = 'block';
    ['_isPareto', '_isWater', '_isContour', '_isHeat', '_isViolin', '_isPanels'].forEach(f => mc[f] = false);
    mc._psk = null; mc._hits = []; mc._isSvgDock = true;
    const dock = { id, title: title || id, renderSvg: renderSvgFn, imgs: {} };
    mc._psSvgDock = dock;
    ['light', 'dark'].forEach(mode => {
      const im = new Image();
      im.onload = () => { dock.imgs[mode] = im; if (mc._isSvgDock && mc._psSvgDock === dock) K.redrawDock(mc); };
      im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(renderSvgFn({ dark: mode === 'dark' }));
    });
    if (typeof window.switchView === 'function') window.switchView('graph');
    K.redrawDock(mc);
    if (window.setStatus) setStatus((title || id) + ' docked to Graph Canvas (supports SVG/PNG/PDF export & Dark/Light theme).');
  };
  /* hit areas for tooltips: {x,y,r,html} or {x0,y0,x1,y1,html} */
  let tipEl = null; const mc = $('mainChart');
  if (mc) {
    mc.addEventListener('mousemove', e => {
      if (!mc._psk || !mc._hits || !mc._hits.length) return; const r = mc.getBoundingClientRect(), x = (e.clientX - r.left) * mc.width / r.width, y = (e.clientY - r.top) * mc.height / r.height; let best = null, bd = 1e9;
      for (const h of mc._hits) { if (h.x0 !== undefined) { if (x >= h.x0 && x <= h.x1 && y >= h.y0 && y <= h.y1) { best = h; bd = 0; break } } else { const d = Math.hypot(h.x - x, h.y - y); if (d < (h.r || 10) && d < bd) { bd = d; best = h } } }
      if (!tipEl) { tipEl = document.createElement('div'); tipEl.setAttribute('aria-hidden', 'true'); tipEl.style.cssText = 'position:fixed;z-index:99998;pointer-events:none;background:rgba(20,24,30,.92);color:#fff;font:12px sans-serif;padding:5px 8px;border-radius:4px;max-width:260px'; document.body.appendChild(tipEl) }
      if (!best) { tipEl.style.display = 'none'; return } tipEl.innerHTML = best.html; tipEl.style.left = Math.min(innerWidth - 270, e.clientX + 14) + 'px'; tipEl.style.top = (e.clientY + 14) + 'px'; tipEl.style.display = 'block'
    });
    mc.addEventListener('mouseleave', () => { if (tipEl) tipEl.style.display = 'none' })
  }
  const redo = () => { const c = $('mainChart'); if (c && c._isSvgDock && K.redrawDock) { setTimeout(() => { try { K.redrawDock(c) } catch (e) { } }, 40); return; } if (c && c._psk && window._psExtra[c._psk]) setTimeout(() => { try { window._psExtra[c._psk]() } catch (e) { } }, 40) };
  window.addEventListener('resize', redo);['darkBtn', 'paletteSelect', 'showLegend', 'showGrid'].forEach(i => { const e = $(i); if (e) e.addEventListener(i === 'darkBtn' ? 'click' : 'change', redo) });
  /* register a graph type */
  K.reg = (id, label, render, defaults, fields) => {
    K.S[id] = Object.assign({}, defaults || {}); try { const s = localStorage.getItem('psk:' + id); if (s) Object.assign(K.S[id], JSON.parse(s)) } catch (e) { }
    window._psExtraGT.push({ id, label, chartjs: 'psk_' + id }); window._psExtra[id] = render; K.types.push(id);
    if (fields && window._psFormat && window._psFormat.add) window._psFormat.add(label.split(' (')[0] + ' Settings…', () => K.dialog(id, label, fields));
    const sel = $('chartTypeSelect'), cur = sel && sel.value; if (window.__psBuildGT) { window.__psBuildGT(); if (cur && sel) sel.value = cur }
  };
  K.dialog = (id, title, fields) => {
    const S = K.S[id]; const h = fields.map(f => f.t === 'chk' ? '<label style="display:block;margin-top:5px"><input type="checkbox" id="pskf_' + f.k + '"' + (S[f.k] ? ' checked' : '') + '> ' + f.l + '</label>' : f.t === 'sel' ? '<div style="margin-top:5px">' + f.l + '<br><select id="pskf_' + f.k + '" style="width:100%">' + f.o.map(o => '<option value="' + o + '"' + (S[f.k] == o ? ' selected' : '') + '>' + o + '</option>').join('') + '</select></div>' : '<div style="margin-top:5px">' + f.l + '<br><input class="num" type="' + (f.t === 'col' ? 'color' : 'number') + '" step="any" id="pskf_' + f.k + '" value="' + S[f.k] + '" style="width:100%"></div>').join('');
    showPrompt(title + ' settings', '<div class="small">Choose this graph type in the Graph menu, then adjust:</div>' + h, () => { fields.forEach(f => { const e = $('pskf_' + f.k); if (!e) return; S[f.k] = f.t === 'chk' ? e.checked : f.t === 'sel' ? e.value : f.t === 'col' ? e.value : (isFinite(parseFloat(e.value)) ? parseFloat(e.value) : S[f.k]) }); try { localStorage.setItem('psk:' + id, JSON.stringify(S)) } catch (e) { } const sel = $('chartTypeSelect'); if (sel && sel.value !== id) sel.value = id; plotGraph() })
  };
  const nrm = z => { const t = 1 / (1 + .2316419 * Math.abs(z)), d = .3989423 * Math.exp(-z * z / 2), p = d * t * (.3193815 + t * (-.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p };
  K.normcdf = nrm;
  /* ---------- ECDF ---------- */
  K.reg('ecdf', 'ECDF (Empirical CDF + DKW band)', function () {
    const g = K.begin('ecdf'), S = K.S.ecdf, { yis } = K.sel(); const sets = yis.map(ci => ({ ci, v: K.num(ci).filter(isFinite).sort((a, b) => a - b) })).filter(s => s.v.length);
    if (!sets.length) return K.empty(g, 'ECDF needs numeric data in at least one ticked Y column.');
    const ex = K.ext([].concat(...sets.map(s => [s.v[0], s.v[s.v.length - 1]])), .05), fr = K.frame(g, { xr: ex, yr: [0, 1], xl: K.lab('xAxisLabelInput', 'Value'), yl: K.lab('yAxisLabelInput', S.ccdf ? '1 − F(x)  (survival)' : 'F(x)  (cumulative proportion)'), title: 'Empirical cumulative distribution' }); if (!fr) return;
    const ctx = g.ctx, lg = [];
    sets.forEach((s, k) => {
      const n = s.v.length, col = K.pal(k), f = i => S.ccdf ? 1 - i / n : i / n, a = Math.sqrt(Math.log(2 / .05) / (2 * n)); lg.push({ l: K.name(s.ci) + ' (n=' + n + ')', c: col });
      if (S.band) {
        ctx.fillStyle = col + '26'; ctx.beginPath(); const up = [], lo = []; ctx.moveTo(fr.X(ex[0]), fr.Y(f(0)));
        for (let i = 0; i <= n; i++) { const x0 = i === 0 ? ex[0] : s.v[i - 1], x1 = i === n ? ex[1] : s.v[i]; up.push([x0, Math.min(1, f(i) + a)], [x1, Math.min(1, f(i) + a)]); lo.push([x0, Math.max(0, f(i) - a)], [x1, Math.max(0, f(i) - a)]) }
        up.forEach((p, i) => i ? ctx.lineTo(fr.X(p[0]), fr.Y(p[1])) : ctx.moveTo(fr.X(p[0]), fr.Y(p[1]))); lo.reverse().forEach(p => ctx.lineTo(fr.X(p[0]), fr.Y(p[1]))); ctx.closePath(); ctx.fill()
      }
      if (S.norm) { const m = s.v.reduce((q, v) => q + v, 0) / n, sd = Math.sqrt(s.v.reduce((q, v) => q + (v - m) ** 2, 0) / Math.max(1, n - 1)) || 1; ctx.strokeStyle = col; ctx.globalAlpha = .55; ctx.setLineDash([5, 4]); ctx.beginPath(); for (let i = 0; i <= 120; i++) { const x = ex[0] + (ex[1] - ex[0]) * i / 120, p = nrm((x - m) / sd), y = S.ccdf ? 1 - p : p; i ? ctx.lineTo(fr.X(x), fr.Y(y)) : ctx.moveTo(fr.X(x), fr.Y(y)) } ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1 }
      ctx.strokeStyle = col; ctx.lineWidth = +(($('lineSizeSelect') || {}).value) || 2; ctx.beginPath(); ctx.moveTo(fr.X(ex[0]), fr.Y(f(0)));
      for (let i = 0; i < n; i++) { ctx.lineTo(fr.X(s.v[i]), fr.Y(f(i))); ctx.lineTo(fr.X(s.v[i]), fr.Y(f(i + 1))) } ctx.lineTo(fr.X(ex[1]), fr.Y(f(n))); ctx.stroke(); ctx.lineWidth = 1;
      if (S.pts) for (let i = 0; i < n; i++) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(fr.X(s.v[i]), fr.Y(f(i + 1)), 2.4, 0, 6.2832); ctx.fill(); g.c._hits.push({ x: fr.X(s.v[i]), y: fr.Y(f(i + 1)), r: 7, html: '<b>' + K.name(s.ci) + '</b><br>x = ' + K.fmt(s.v[i]) + '<br>F = ' + K.fmt(f(i + 1)) }) }
    });
    K.legend(g, fr, lg); setStatus('ECDF: ' + sets.length + ' series' + (S.band ? ' with 95% DKW band' : '') + (S.ccdf ? ' (survival form)' : ''));
    g.c.setAttribute('aria-label', 'Empirical CDF of ' + sets.length + ' data series');
  }, { band: true, ccdf: false, pts: false, norm: false }, [{ k: 'band', l: 'Show 95% DKW confidence band', t: 'chk' }, { k: 'ccdf', l: 'Plot 1 − F(x) (survival form)', t: 'chk' }, { k: 'pts', l: 'Mark every data point (hover for values)', t: 'chk' }, { k: 'norm', l: 'Overlay fitted normal CDF (dashed)', t: 'chk' }]);
})();
;
/* ===== pro step 62 (2/20): Density (KDE) plot — Gaussian kernel, Silverman bandwidth x multiplier, histogram backdrop, rug, median lines ===== */
(function () {
  const K = window.PSK; if (!K) return; const $ = id => document.getElementById(id);
  K.stat = a => { const v = a.slice().sort((x, y) => x - y), n = v.length, m = v.reduce((s, x) => s + x, 0) / n, sd = Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, n - 1)), q = p => { const i = (n - 1) * p, l = Math.floor(i); return v[l] + (v[Math.min(n - 1, l + 1)] - v[l]) * (i - l) }; return { v, n, m, sd, q1: q(.25), med: q(.5), q3: q(.75), min: v[0], max: v[n - 1], q } };
  K.bw = (st, mult) => { const s = Math.min(st.sd, (st.q3 - st.q1) / 1.34) || st.sd || 1; return .9 * s * Math.pow(st.n, -.2) * (mult || 1) };
  K.kde = (v, h, lo, hi, N) => { const out = new Array(N), c = 1 / (v.length * h * 2.5066282746), src = v.length > 6000 ? v.filter((x, i) => i % Math.ceil(v.length / 6000) === 0) : v, sc = v.length / src.length; for (let j = 0; j < N; j++) { const x = lo + (hi - lo) * j / (N - 1); let s = 0; for (let i = 0; i < src.length; i++) { const z = (x - src[i]) / h; if (z > -6 && z < 6) s += Math.exp(-.5 * z * z) } out[j] = s * sc * c } return out };
  K.reg('kde', 'Density (KDE + Histogram + Rug)', function () {
    const g = K.begin('kde'), S = K.S.kde, { yis } = K.sel(), sets = yis.map(ci => ({ ci, st: null, a: K.num(ci).filter(isFinite) })).filter(s => s.a.length > 1);
    if (!sets.length) return K.empty(g, 'Density plot needs at least 2 numeric values in a ticked Y column.');
    let lo = Infinity, hi = -Infinity, ym = 0; sets.forEach(s => { s.st = K.stat(s.a); s.h = K.bw(s.st, S.bw); lo = Math.min(lo, s.st.min - S.cut * s.h); hi = Math.max(hi, s.st.max + S.cut * s.h) });
    sets.forEach(s => { s.d = K.kde(s.a, s.h, lo, hi, 240); ym = Math.max(ym, ...s.d); if (S.hist) { const nb = Math.max(5, Math.min(60, Math.ceil(Math.log2(s.st.n) + 1))), w = (s.st.max - s.st.min || 1) / nb, c = new Array(nb).fill(0); s.a.forEach(x => c[Math.min(nb - 1, Math.floor((x - s.st.min) / w))]++); s.hb = { w, c: c.map(k => k / (s.st.n * w)) }; ym = Math.max(ym, ...s.hb.c) } });
    const fr = K.frame(g, { xr: [lo, hi], yr: [0, ym * 1.1], xl: K.lab('xAxisLabelInput', 'Value'), yl: K.lab('yAxisLabelInput', 'Density'), title: 'Kernel density estimate' }); if (!fr) return; const ctx = g.ctx, lg = [];
    sets.forEach((s, k) => {
      const col = K.pal(k); lg.push({ l: K.name(s.ci) + ' (h=' + K.fmt(s.h) + ')', c: col });
      if (S.hist) s.hb.c.forEach((d, i) => { const x0 = fr.X(s.st.min + i * s.hb.w), x1 = fr.X(s.st.min + (i + 1) * s.hb.w); ctx.fillStyle = col + '2e'; ctx.fillRect(x0, fr.Y(d), x1 - x0 - 1, fr.Y(0) - fr.Y(d)); g.c._hits.push({ x0, x1, y0: fr.Y(d), y1: fr.Y(0), html: '<b>' + K.name(s.ci) + '</b><br>bin ' + K.fmt(s.st.min + i * s.hb.w) + ' – ' + K.fmt(s.st.min + (i + 1) * s.hb.w) + '<br>density ' + K.fmt(d) }) });
      ctx.beginPath(); s.d.forEach((d, j) => { const x = fr.X(lo + (hi - lo) * j / 239); j ? ctx.lineTo(x, fr.Y(d)) : ctx.moveTo(x, fr.Y(d)) }); ctx.lineTo(fr.X(hi), fr.Y(0)); ctx.lineTo(fr.X(lo), fr.Y(0)); ctx.closePath(); ctx.fillStyle = col + '40'; ctx.fill();
      ctx.beginPath(); s.d.forEach((d, j) => { const x = fr.X(lo + (hi - lo) * j / 239); j ? ctx.lineTo(x, fr.Y(d)) : ctx.moveTo(x, fr.Y(d)) }); ctx.strokeStyle = col; ctx.lineWidth = +(($('lineSizeSelect') || {}).value) || 2; ctx.stroke(); ctx.lineWidth = 1;
      if (S.med) { ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.moveTo(fr.X(s.st.med), fr.Y(0)); ctx.lineTo(fr.X(s.st.med), fr.Y(ym * 1.1)); ctx.stroke(); ctx.setLineDash([]) }
      if (S.rug) { ctx.strokeStyle = col; ctx.globalAlpha = .55; ctx.beginPath(); s.a.forEach(x => { const px = fr.X(x); ctx.moveTo(px, fr.Y(0)); ctx.lineTo(px, fr.Y(0) - 7 - k * 3) }); ctx.stroke(); ctx.globalAlpha = 1 }
    });
    K.legend(g, fr, lg); setStatus('Density: ' + sets.map(s => K.name(s.ci) + ' n=' + s.st.n + ', bandwidth ' + K.fmt(s.h)).join(' · '));
  }, { bw: 1, cut: 3, hist: true, rug: true, med: true }, [{ k: 'bw', l: 'Bandwidth multiplier (1 = Silverman rule)', t: 'num' }, { k: 'cut', l: 'Extend tails by (× bandwidth)', t: 'num' }, { k: 'hist', l: 'Show histogram backdrop', t: 'chk' }, { k: 'rug', l: 'Show rug ticks', t: 'chk' }, { k: 'med', l: 'Show median lines', t: 'chk' }]);
})();
;
/* ===== pro step 63 (3/20): Ridgeline plot — one density ridge per ticked Y column, adjustable overlap, shared X scale, median markers ===== */
(function () {
  const K = window.PSK; if (!K || !K.kde) return; const $ = id => document.getElementById(id);
  K.reg('ridge', 'Ridgeline (stacked densities)', function () {
    const g = K.begin('ridge'), S = K.S.ridge, { yis } = K.sel(), sets = yis.map(ci => ({ ci, a: K.num(ci).filter(isFinite) })).filter(s => s.a.length > 1);
    if (!sets.length) return K.empty(g, 'Ridgeline needs at least 2 numeric values in a ticked Y column.');
    let lo = Infinity, hi = -Infinity, ym = 0; sets.forEach(s => { s.st = K.stat(s.a); s.h = K.bw(s.st, S.bw); lo = Math.min(lo, s.st.min - 3 * s.h); hi = Math.max(hi, s.st.max + 3 * s.h) });
    sets.forEach(s => { s.d = K.kde(s.a, s.h, lo, hi, 200); ym = Math.max(ym, ...s.d) });
    const n = sets.length, labels = sets.map(s => K.name(s.ci)), fr = K.frame(g, { xr: [lo, hi], yr: [-.3, n - 1 + S.ov + .4], ycats: labels, xl: K.lab('xAxisLabelInput', 'Value'), title: 'Ridgeline plot', mg: { left: 96 }, noGrid: S.nogrid }); if (!fr) return;
    /* ycats ticks are at integers 0..n-1 */
    const ctx = g.ctx; for (let k = n - 1; k >= 0; k--) {
      const s = sets[k], col = K.pal(k), base = k, sc = S.ov / (ym || 1);
      ctx.beginPath(); s.d.forEach((d, j) => { const x = fr.X(lo + (hi - lo) * j / 199); j ? ctx.lineTo(x, fr.Y(base + d * sc)) : ctx.moveTo(x, fr.Y(base + d * sc)) }); ctx.lineTo(fr.X(hi), fr.Y(base)); ctx.lineTo(fr.X(lo), fr.Y(base)); ctx.closePath();
      ctx.fillStyle = col + 'b3'; ctx.fill(); ctx.strokeStyle = g.ink; ctx.lineWidth = 1.2; ctx.stroke();
      if (S.med) { ctx.strokeStyle = g.ink; ctx.beginPath(); ctx.moveTo(fr.X(s.st.med), fr.Y(base)); ctx.lineTo(fr.X(s.st.med), fr.Y(base + S.ov * .35)); ctx.stroke() }
      g.c._hits.push({ x0: fr.X(lo), x1: fr.X(hi), y0: fr.Y(base + S.ov), y1: fr.Y(base), html: '<b>' + labels[k] + '</b><br>n = ' + s.st.n + '<br>mean ' + K.fmt(s.st.m) + ' · median ' + K.fmt(s.st.med) + '<br>SD ' + K.fmt(s.st.sd) })
    }
    setStatus('Ridgeline: ' + n + ' ridges, shared bandwidth rule × ' + S.bw);
  }, { ov: 1.6, bw: 1, med: true, nogrid: false }, [{ k: 'ov', l: 'Ridge height / overlap (1 = touching, 2 = double overlap)', t: 'num' }, { k: 'bw', l: 'Bandwidth multiplier', t: 'num' }, { k: 'med', l: 'Show median ticks', t: 'chk' }, { k: 'nogrid', l: 'Hide gridlines', t: 'chk' }]);
})();
;
/* ===== pro step 64 (4/20): Lollipop chart + Dumbbell (before/after) chart — categories from the X column, values from ticked Y columns ===== */
(function () {
  const K = window.PSK; if (!K) return; const $ = id => document.getElementById(id);
  K.cats = (xi, max) => { const out = []; const c = columns[xi]; if (!c) return out; for (let r = 0; r < numRows && out.length < max; r++) { const ex = window._excludedRowIndices; if (ex && ex.has && ex.has(r)) continue; out.push({ r, l: String(c.values[r] ?? '').trim() || String(r + 1) }) } return out };
  K.reg('lollipop', 'Lollipop (stem + dot per category)', function () {
    const g = K.begin('lollipop'), S = K.S.lollipop, { xi, yis } = K.sel(); if (!yis.length) return K.empty(g, 'Lollipop needs a ticked Y column.');
    const cs = K.cats(xi, Math.max(3, S.max | 0)), ys = yis.map(ci => K.num(ci)); if (S.sort && yis.length) cs.sort((a, b) => (ys[0][b.r] || 0) - (ys[0][a.r] || 0));
    const all = [0]; cs.forEach(c => ys.forEach(y => { if (isFinite(y[c.r])) all.push(y[c.r]) })); const ex = K.ext(all, .08);
    const fr = K.frame(g, { xr: [-.6, cs.length - .4], yr: ex, xcats: cs.map(c => c.l), xl: K.lab('xAxisLabelInput', K.name(xi)), yl: K.lab('yAxisLabelInput', yis.map(K.name).join(', ')), title: 'Lollipop chart', mg: { bottom: cs.length > 14 ? 78 : 52 } }); if (!fr) return;
    const ctx = g.ctx, m = yis.length, off = i => (m > 1 ? (i - (m - 1) / 2) * .28 : 0), lg = [];
    ys.forEach((y, k) => {
      const col = K.pal(k); lg.push({ l: K.name(yis[k]), c: col }); cs.forEach((c, i) => {
        const v = y[c.r]; if (!isFinite(v)) return; const x = fr.X(i + off(k)), y0 = fr.Y(Math.max(ex[0], Math.min(0, ex[1]))), y1 = fr.Y(v);
        ctx.strokeStyle = col; ctx.lineWidth = S.stem; ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke(); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y1, S.dot, 0, 6.2832); ctx.fill(); g.c._hits.push({ x, y: y1, r: S.dot + 5, html: '<b>' + c.l + '</b><br>' + K.name(yis[k]) + ' = ' + K.fmt(v) })
      });
    });
    ctx.lineWidth = 1; if (m > 1) K.legend(g, fr, lg); setStatus('Lollipop: ' + cs.length + ' categories × ' + m + ' series');
  }, { max: 30, sort: false, stem: 2, dot: 5 }, [{ k: 'max', l: 'Maximum categories (rows) to draw', t: 'num' }, { k: 'sort', l: 'Sort categories by first series (descending)', t: 'chk' }, { k: 'stem', l: 'Stem width (px)', t: 'num' }, { k: 'dot', l: 'Dot radius (px)', t: 'num' }]);
  K.reg('dumbbell', 'Dumbbell (2 Y columns per category)', function () {
    const g = K.begin('dumbbell'), S = K.S.dumbbell, { xi, yis } = K.sel(); if (yis.length < 2) return K.empty(g, 'Dumbbell needs two ticked Y columns (start and end values).');
    const cs = K.cats(xi, Math.max(3, S.max | 0)), a = K.num(yis[0]), b = K.num(yis[1]); if (S.sort) cs.sort((p, q) => (b[q.r] - a[q.r]) - (b[p.r] - a[p.r]));
    const vals = []; cs.forEach(c => { if (isFinite(a[c.r])) vals.push(a[c.r]); if (isFinite(b[c.r])) vals.push(b[c.r]) }); const ex = K.ext(vals, .06); if (!ex) return K.empty(g, 'No numeric values found.');
    const n = cs.length, lab = cs.map(c => c.l).reverse(), fr = K.frame(g, { xr: ex, yr: [-.6, n - .4], ycats: lab, xl: K.lab('xAxisLabelInput', K.name(yis[0]) + '  →  ' + K.name(yis[1])), title: 'Dumbbell chart', mg: { left: 90 } }); if (!fr) return;
    const ctx = g.ctx, c0 = K.pal(0), c1 = K.pal(1); let up = 0;
    cs.forEach((c, i) => {
      const y = fr.Y(n - 1 - i), va = a[c.r], vb = b[c.r]; if (!isFinite(va) || !isFinite(vb)) return; if (vb > va) up++; ctx.strokeStyle = 'rgba(128,128,128,.7)'; ctx.lineWidth = S.bar; ctx.beginPath(); ctx.moveTo(fr.X(va), y); ctx.lineTo(fr.X(vb), y); ctx.stroke();
      [[va, c0, yis[0]], [vb, c1, yis[1]]].forEach(([v, col, ci]) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(fr.X(v), y, S.dot, 0, 6.2832); ctx.fill(); g.c._hits.push({ x: fr.X(v), y, r: S.dot + 5, html: '<b>' + c.l + '</b><br>' + K.name(ci) + ' = ' + K.fmt(v) + '<br>change ' + K.fmt(vb - va) }) })
    });
    ctx.lineWidth = 1; K.legend(g, fr, [{ l: K.name(yis[0]), c: c0 }, { l: K.name(yis[1]), c: c1 }]); setStatus('Dumbbell: ' + up + ' of ' + n + ' categories increased from ' + K.name(yis[0]) + ' to ' + K.name(yis[1]));
  }, { max: 25, sort: true, bar: 3, dot: 6 }, [{ k: 'max', l: 'Maximum categories (rows) to draw', t: 'num' }, { k: 'sort', l: 'Sort by size of change', t: 'chk' }, { k: 'bar', l: 'Connector width (px)', t: 'num' }, { k: 'dot', l: 'Dot radius (px)', t: 'num' }]);
})();
;
/* ===== pro step 65 (5/20): Raincloud plot — half-violin + box + jittered raw points; groups = ticked Y columns, or a category column splitting the first Y column ===== */
(function () {
  const K = window.PSK; if (!K || !K.kde) return; const $ = id => document.getElementById(id);
  K.reg('raincloud', 'Raincloud (half-violin + box + points)', function () {
    const g = K.begin('raincloud'), S = K.S.raincloud, { yis } = K.sel(); let groups = [];
    if (S.grp >= 0 && columns[S.grp] && yis.length) { const y = K.num(yis[0]), m = new Map(); columns[S.grp].values.forEach((v, r) => { const k = String(v ?? '').trim(); if (!k || !isFinite(y[r])) return; (m.get(k) || m.set(k, []).get(k)).push(y[r]) }); groups = [...m.entries()].map(([l, a]) => ({ l, a })) }
    else groups = yis.map(ci => ({ l: K.name(ci), a: K.num(ci).filter(isFinite) }));
    groups = groups.filter(q => q.a.length > 1).slice(0, 24); if (!groups.length) return K.empty(g, 'Raincloud needs ≥2 numeric values per group (tick Y columns, or set a Group column in Settings).');
    let lo = Infinity, hi = -Infinity, dm = 0; groups.forEach(q => { q.st = K.stat(q.a); q.h = K.bw(q.st, S.bw); lo = Math.min(lo, q.st.min - 2 * q.h); hi = Math.max(hi, q.st.max + 2 * q.h) });
    groups.forEach(q => { q.d = K.kde(q.a, q.h, lo, hi, 120); dm = Math.max(dm, ...q.d) }); const n = groups.length;
    const fr = K.frame(g, { xr: [-.7, n - .3], yr: [lo, hi], xcats: groups.map(q => q.l), yl: K.lab('yAxisLabelInput', S.grp >= 0 && yis.length ? K.name(yis[0]) : 'Value'), xl: K.lab('xAxisLabelInput', S.grp >= 0 && columns[S.grp] ? K.name(S.grp) : ''), title: 'Raincloud plot' }); if (!fr) return;
    const ctx = g.ctx, ink = g.ink, half = fr.pw / n * .36;
    groups.forEach((q, i) => {
      const col = K.pal(i), cx = fr.X(i);
      ctx.beginPath(); q.d.forEach((d, j) => { const y = fr.Y(lo + (hi - lo) * j / 119), x = cx - .06 * fr.pw / n - d / (dm || 1) * half; j ? ctx.lineTo(x, y) : ctx.moveTo(x, y) }); ctx.lineTo(cx - .06 * fr.pw / n, fr.Y(hi)); ctx.lineTo(cx - .06 * fr.pw / n, fr.Y(lo)); ctx.closePath(); ctx.fillStyle = col + '99'; ctx.fill(); ctx.strokeStyle = col; ctx.stroke();
      const bw = Math.min(14, fr.pw / n * .12), bx = cx + .0 * bw; ctx.strokeStyle = ink; ctx.fillStyle = g.paper; ctx.fillRect(bx - bw / 2, fr.Y(q.st.q3), bw, fr.Y(q.st.q1) - fr.Y(q.st.q3)); ctx.strokeRect(bx - bw / 2, fr.Y(q.st.q3), bw, fr.Y(q.st.q1) - fr.Y(q.st.q3));
      ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(bx - bw / 2, fr.Y(q.st.med)); ctx.lineTo(bx + bw / 2, fr.Y(q.st.med)); ctx.stroke(); ctx.lineWidth = 1;
      const iq = q.st.q3 - q.st.q1, wl = Math.max(q.st.min, q.st.q1 - 1.5 * iq), wh = Math.min(q.st.max, q.st.q3 + 1.5 * iq); ctx.beginPath(); ctx.moveTo(bx, fr.Y(q.st.q3)); ctx.lineTo(bx, fr.Y(wh)); ctx.moveTo(bx, fr.Y(q.st.q1)); ctx.lineTo(bx, fr.Y(wl)); ctx.stroke();
      q.a.forEach((v, k) => { const jit = (((k * 2654435761) >>> 0) % 1000 / 1000 - .5) * half * .9, px = cx + bw / 2 + 8 + half * .5 + jit; ctx.fillStyle = col; ctx.globalAlpha = .7; ctx.beginPath(); ctx.arc(px, fr.Y(v), S.pt, 0, 6.2832); ctx.fill(); ctx.globalAlpha = 1; if (q.a.length <= 200) g.c._hits.push({ x: px, y: fr.Y(v), r: S.pt + 4, html: '<b>' + q.l + '</b><br>value ' + K.fmt(v) }) });
      g.c._hits.push({ x0: cx - half - 6, x1: cx - 4, y0: fr.Y(hi), y1: fr.Y(lo), html: '<b>' + q.l + '</b><br>n = ' + q.st.n + '<br>median ' + K.fmt(q.st.med) + ' (IQR ' + K.fmt(q.st.q1) + '–' + K.fmt(q.st.q3) + ')<br>mean ' + K.fmt(q.st.m) + ' ± ' + K.fmt(q.st.sd) })
    });
    setStatus('Raincloud: ' + n + ' group(s)' + (S.grp >= 0 ? ' split by ' + K.name(S.grp) : ''));
  }, { grp: -1, bw: 1, pt: 2.6 }, [{ k: 'grp', l: 'Group column index (0 = A, 1 = B …; −1 = use ticked Y columns as groups)', t: 'num' }, { k: 'bw', l: 'Bandwidth multiplier', t: 'num' }, { k: 'pt', l: 'Point radius (px)', t: 'num' }]);
})();
;
/* ===== pro step 66 (6/20): Polar line (X = angle, Y = radius) + Wind rose (direction sectors stacked by magnitude class) ===== */
(function () {
  const K = window.PSK; if (!K) return; const $ = id => document.getElementById(id);
  K.polarFrame = (g, rmax, title, compass) => {
    const ctx = g.ctx, cx = g.W / 2, cy = g.H / 2 + 8, R = Math.min(g.W, g.H) / 2 - 46; if (R < 40) return null; ctx.font = '11px sans-serif'; ctx.strokeStyle = 'rgba(128,128,128,.35)'; ctx.fillStyle = g.dim;
    const tk = K.ticks(0, rmax, 4).filter(t => t <= rmax * 1.0001); tk.forEach(t => { ctx.beginPath(); ctx.arc(cx, cy, R * t / rmax, 0, 6.2832); ctx.stroke(); ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; ctx.fillText(K.fmt(t), cx + 3, cy - R * t / rmax) });
    for (let a = 0; a < 360; a += 30) { const r = a * Math.PI / 180; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + R * Math.sin(r), cy - R * Math.cos(r)); ctx.stroke(); ctx.fillStyle = g.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; const L = compass ? ({ 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[a] || a + '°') : a + '°'; ctx.fillText(L, cx + (R + 16) * Math.sin(r), cy - (R + 16) * Math.cos(r)) }
    ctx.fillStyle = g.ink; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillText(title, g.W / 2, 18); return { cx, cy, R }
  };
  K.reg('polarline', 'Polar Line (X = angle°, Y = radius)', function () {
    const g = K.begin('polarline'), S = K.S.polarline, { xi, yis } = K.sel(); if (!g.ctx) return; if (xi < 0 || typeof columns === 'undefined' || !columns[xi] || !yis.length) return K.empty(g, 'Polar line needs an X (angle) column and ticked Y (radius) columns.'); const ang = K.num(xi);
    const ser = yis.map(ci => ({ ci, v: K.num(ci) })); let rmax = 0; ser.forEach(s => s.v.forEach(v => { if (isFinite(v)) rmax = Math.max(rmax, Math.abs(v)) })); if (!(rmax > 0)) return K.empty(g, 'No numeric radius values.'); rmax = K.ticks(0, rmax * 1.05, 4).find(t => t >= rmax) || rmax * 1.05;
    const pf = K.polarFrame(g, rmax, 'Polar plot', S.compass); if (!pf) return; const ctx = g.ctx, lg = [];
    ser.forEach((s, k) => {
      const col = K.pal(k); lg.push({ l: K.name(s.ci), c: col }); const pts = []; for (let r = 0; r < numRows; r++) { let a = ang[r], v = s.v[r]; if (!isFinite(a) || !isFinite(v)) continue; if (S.rad) a = a * 180 / Math.PI; const t = (S.cw ? a : -a) * Math.PI / 180 + (S.rot * Math.PI / 180); pts.push({ x: pf.cx + pf.R * v / rmax * Math.sin(t), y: pf.cy - pf.R * v / rmax * Math.cos(t), a, v }) }
      if (S.fill && pts.length > 2) { ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.closePath(); ctx.fillStyle = col + '33'; ctx.fill() }
      ctx.strokeStyle = col; ctx.lineWidth = +(($('lineSizeSelect') || {}).value) || 2; ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke(); ctx.lineWidth = 1;
      if (S.pts || pts.length <= 80) pts.forEach(p => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(p.x, p.y, 2.5, 0, 6.2832); ctx.fill(); g.c._hits.push({ x: p.x, y: p.y, r: 7, html: '<b>' + K.name(s.ci) + '</b><br>angle ' + K.fmt(p.a) + '°<br>radius ' + K.fmt(p.v) }) })
    });
    K.legend(g, { mg: { left: 10 }, pw: g.W - 20 }, lg); setStatus('Polar line: ' + ser.length + ' series, radius scale 0–' + K.fmt(rmax));
  }, { compass: false, cw: true, rot: 0, fill: false, pts: false, rad: false }, [{ k: 'compass', l: 'Compass labels (N/E/S/W)', t: 'chk' }, { k: 'cw', l: 'Clockwise angles (0° at top)', t: 'chk' }, { k: 'rot', l: 'Rotate by (degrees)', t: 'num' }, { k: 'fill', l: 'Fill under curve', t: 'chk' }, { k: 'pts', l: 'Always show points', t: 'chk' }, { k: 'rad', l: 'X column is in radians', t: 'chk' }]);
  K.reg('windrose', 'Wind Rose (direction°, magnitude classes)', function () {
    const g = K.begin('windrose'), S = K.S.windrose, { xi, yis } = K.sel(); if (!g.ctx) return; if (xi < 0 || typeof columns === 'undefined' || !columns[xi] || !yis.length) return K.empty(g, 'Wind rose needs X = direction (degrees) and a ticked Y column = speed / magnitude.'); const dir = K.num(xi);
    const sp = K.num(yis[0]), nb = Math.max(4, Math.min(36, S.sect | 0)), w = 360 / nb, cl = Math.max(2, Math.min(8, S.cls | 0)), vals = []; for (let r = 0; r < numRows; r++)if (isFinite(dir[r]) && isFinite(sp[r])) vals.push({ d: ((dir[r] % 360) + 360) % 360, s: sp[r] });
    if (vals.length < 3) return K.empty(g, 'Need at least 3 rows with numeric direction and magnitude.'); const _svs = vals.map(v => v.s), smax = (typeof __psMax==='function'?__psMax(_svs):Math.max.apply(null,_svs)), smin = (typeof __psMin==='function'?__psMin(_svs):Math.min.apply(null,_svs)), step = (smax - smin || 1) / cl;
    const cnt = Array.from({ length: nb }, () => new Array(cl).fill(0)); vals.forEach(v => { const b = Math.floor(((v.d + w / 2) % 360) / w), c = Math.min(cl - 1, Math.floor((v.s - smin) / step)); cnt[b][c]++ });
    const tot = cnt.map(a => a.reduce((s, x) => s + x, 0)), _tmx = (typeof __psMax==='function'?__psMax(tot):Math.max.apply(null,tot)), mx = _tmx / vals.length * 100, rmax = K.ticks(0, mx * 1.05, 4).find(t => t >= mx) || mx * 1.05; const pf = K.polarFrame(g, rmax, 'Wind rose — % of observations', true); if (!pf) return; const ctx = g.ctx;
    for (let c = cl - 1; c >= 0; c--) {
      const col = K.pal(c); for (let b = 0; b < nb; b++) {
        let cum = 0; for (let k = 0; k <= c; k++)cum += cnt[b][k]; const r = pf.R * (cum / vals.length * 100) / rmax, a0 = (b * w - w / 2 + 90 * 0) * Math.PI / 180 - Math.PI / 2 + S.gap * Math.PI / 360, a1 = ((b + 1) * w - w / 2) * Math.PI / 180 - Math.PI / 2 - S.gap * Math.PI / 360;
        ctx.beginPath(); ctx.moveTo(pf.cx, pf.cy); ctx.arc(pf.cx, pf.cy, r, a0, a1); ctx.closePath(); ctx.fillStyle = col + 'd0'; ctx.fill(); ctx.strokeStyle = g.dark ? 'rgba(226,232,240,.38)' : 'rgba(0,0,0,.35)'; ctx.stroke();
        const am = (b * w) * Math.PI / 180; g.c._hits.push({ x: pf.cx + r * .8 * Math.sin(am), y: pf.cy - r * .8 * Math.cos(am), r: 12, html: '<b>Direction ' + (b * w).toFixed(0) + '°</b><br>class ' + K.fmt(smin + c * step) + '–' + K.fmt(smin + (c + 1) * step) + ': ' + cnt[b][c] + ' obs<br>sector total ' + tot[b] + ' (' + K.fmt(tot[b] / vals.length * 100) + '%)' })
      }
    }
    K.legend(g, { mg: { left: 10 }, pw: g.W - 20 }, Array.from({ length: cl }, (_, c) => ({ l: K.fmt(+(smin + c * step).toPrecision(4)) + '–' + K.fmt(+(smin + (c + 1) * step).toPrecision(4)), c: K.pal(c) }))); setStatus('Wind rose: ' + vals.length + ' obs, ' + nb + ' sectors, ' + cl + ' magnitude classes; dominant sector ' + (tot.indexOf(_tmx) * w).toFixed(0) + '°');
  }, { sect: 16, cls: 4, gap: 2 }, [{ k: 'sect', l: 'Direction sectors (4–36)', t: 'num' }, { k: 'cls', l: 'Magnitude classes (2–8)', t: 'num' }, { k: 'gap', l: 'Gap between sectors (degrees)', t: 'num' }]);
})();
;
/* ===== pro step 67 (7/20): Candlestick / OHLC — 4 ticked Y columns = Open, High, Low, Close; or aggregate ONE series into candles; moving-average overlay ===== */
(function () {
  const K = window.PSK; if (!K) return; const $ = id => document.getElementById(id);
  K.reg('candle', 'Candlestick / OHLC', function () {
    const g = K.begin('candle'), S = K.S.candle, { xi, yis } = K.sel(); let rows = [], mode;
    if (yis.length >= 4) { const [o, h, l, c] = yis.slice(0, 4).map(K.num); mode = 'O/H/L/C = ' + yis.slice(0, 4).map(K.name).join(', '); for (let r = 0; r < numRows; r++)if ([o, h, l, c].every(a => isFinite(a[r]))) rows.push({ r, o: o[r], h: Math.max(h[r], o[r], c[r]), l: Math.min(l[r], o[r], c[r]), c: c[r] }) }
    else if (yis.length >= 1) { const v = K.num(yis[0]), k = Math.max(2, S.grp | 0); mode = '1 series → candles of ' + k + ' rows (' + K.name(yis[0]) + ')'; for (let r = 0; r < numRows; r += k) { const a = []; for (let j = r; j < Math.min(numRows, r + k); j++)if (isFinite(v[j])) a.push(v[j]); if (a.length) rows.push({ r, o: a[0], h: Math.max(...a), l: Math.min(...a), c: a[a.length - 1] }) } }
    if (rows.length < 2) return K.empty(g, 'Candlestick: tick 4 Y columns (Open, High, Low, Close) in that order, or 1 Y column to aggregate.');
    const xs = columns[xi] ? columns[xi].values : [], n = rows.length, ex = K.ext(rows.flatMap(q => [q.h, q.l]), .06), step = Math.ceil(n / Math.max(2, Math.floor((g.W - 90) / 62))), lab = rows.map((q, i) => i % step === 0 ? String(xs[q.r] ?? q.r + 1).trim() : '');
    const fr = K.frame(g, { xr: [-.7, n - .3], yr: ex, xcats: lab, xl: K.lab('xAxisLabelInput', K.name(xi)), yl: K.lab('yAxisLabelInput', 'Price / value'), title: 'Candlestick chart' }); if (!fr) return;
    const ctx = g.ctx, bw = Math.max(2, Math.min(26, fr.pw / n * .62)), up = '#2E8B57', dn = '#C0392B'; let ups = 0;
    rows.forEach((q, i) => {
      const x = fr.X(i), u = q.c >= q.o; if (u) ups++; const col = u ? up : dn; ctx.strokeStyle = col; ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x, fr.Y(q.h)); ctx.lineTo(x, fr.Y(q.l)); ctx.stroke();
      const y0 = fr.Y(Math.max(q.o, q.c)), hh = Math.max(1, Math.abs(fr.Y(q.o) - fr.Y(q.c))); if (S.hollow && u) { ctx.fillStyle = g.paper; ctx.fillRect(x - bw / 2, y0, bw, hh); ctx.strokeRect(x - bw / 2 + .5, y0 + .5, bw - 1, hh - 1) } else ctx.fillRect(x - bw / 2, y0, bw, hh);
      g.c._hits.push({ x0: x - bw / 2 - 2, x1: x + bw / 2 + 2, y0: fr.Y(q.h), y1: fr.Y(q.l), html: '<b>' + String(xs[q.r] ?? q.r + 1) + '</b><br>Open ' + K.fmt(q.o) + ' · High ' + K.fmt(q.h) + '<br>Low ' + K.fmt(q.l) + ' · Close ' + K.fmt(q.c) + '<br>' + (u ? '▲' : '▼') + ' ' + K.fmt(q.c - q.o) })
    });
    if (S.ma > 1 && n > S.ma) { ctx.strokeStyle = K.pal(3); ctx.lineWidth = 2; ctx.beginPath(); let st = false; for (let i = S.ma - 1; i < n; i++) { let s = 0; for (let j = i - S.ma + 1; j <= i; j++)s += rows[j].c; const x = fr.X(i), y = fr.Y(s / S.ma); st ? ctx.lineTo(x, y) : ctx.moveTo(x, y); st = true } ctx.stroke(); ctx.lineWidth = 1; K.legend(g, fr, [{ l: 'SMA(' + S.ma + ') of close', c: K.pal(3) }]) }
    setStatus('Candlestick: ' + n + ' candles (' + mode + ') — ' + ups + ' up, ' + (n - ups) + ' down');
  }, { grp: 5, ma: 5, hollow: false }, [{ k: 'grp', l: 'Rows per candle when aggregating a single Y column', t: 'num' }, { k: 'ma', l: 'Moving-average period over closes (0 = off)', t: 'num' }, { k: 'hollow', l: 'Hollow candles for up moves', t: 'chk' }]);
})();
