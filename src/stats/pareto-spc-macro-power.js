/* ===== step 64 (plan A 5/20): Pareto chart — sorted bars + cumulative-% line on a right axis, 80/20 reference line, "vital few" highlighting, count-categories mode, group tail into "Other", labels, hover read-out, sorted table to worksheet. First-class graph type (Graph type ▸ Pareto) with Graph Format ▸ Pareto Settings… ===== */
(function () {
  if (!window._psFormat || !window.PSX) return;
  const P = window.PSX, $ = id => document.getElementById(id);
  const S = window._psPareto0 = window._psPareto0 || { count: false, thr: 80, top: 0, labels: true, cumLab: false, dec: 0, vital: '#d9381e', other: '#7a8fa8', line: '#1b1b1b', other_name: 'Other' };
  const persist = () => { try { storeSet('style:pareto', JSON.stringify(S), false) } catch (e) { } };
  const fmt = (v, d) => { if (!isFinite(v)) return '—'; const a = Math.abs(v); return (a !== 0 && (a >= 1e6 || a < 1e-3)) ? v.toExponential(2) : (+v.toFixed(d === undefined ? 3 : d)).toString() };
  function niceTicks(lo, hi, n) { const span = hi - lo || 1, raw = span / n, mag = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / mag, step = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * mag, out = []; for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step)out.push(+v.toPrecision(12)); return out }
  function getData() {
    const xi = +($('xColSelect') || {}).value; let yi = [...document.querySelectorAll('.ycheck:checked')].map(c => +c.value).filter(i => columns[i])[0];
    if (yi === undefined) yi = columns.findIndex((c, i) => c.type === 'Y' && i !== xi);
    const excl = window._excludedRowIndices || new Set(), agg = new Map(); let ignored = 0, name = '';
    if (S.count) {
      if (!columns[xi]) return null; name = 'Count';
      for (let r = 0; r < numRows; r++) { if (excl.has && excl.has(r)) continue; const l = String(columns[xi].values[r] ?? '').trim(); if (l === '') continue; agg.set(l, (agg.get(l) || 0) + 1) }
    } else {
      if (yi === undefined || yi < 0 || !columns[yi]) return null; name = columns[yi].longName || columns[yi].name; const hasLab = columns[xi] && xi !== yi;
      for (let r = 0; r < numRows; r++) {
        if (excl.has && excl.has(r)) continue; const v = parseFloat(columns[yi].values[r]); if (!isFinite(v)) continue; if (v <= 0) { ignored++; continue }
        let l = String(r + 1); if (hasLab) { const raw = columns[xi].values[r]; if (raw !== '' && raw != null) l = String(raw).trim() } agg.set(l, (agg.get(l) || 0) + v)
      }
    }
    let items = [...agg.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
    if (!items.length) return null;
    if (S.top > 0 && items.length > S.top + 1) { const rest = items.slice(S.top), sum = rest.reduce((s, q) => s + q.value, 0); items = items.slice(0, S.top); items.push({ label: S.other_name || 'Other', value: sum, other: rest.length }) }
    const total = items.reduce((s, q) => s + q.value, 0); let run = 0, vitalEnd = -1;
    items.forEach((q, i) => { run += q.value; q.cum = run; q.share = q.value / total * 100; q.cumPct = run / total * 100; if (vitalEnd < 0 && q.cumPct >= S.thr - 1e-9) vitalEnd = i });
    if (vitalEnd < 0) vitalEnd = items.length - 1;
    return { items, total, vitalEnd, name, ignored };
  }
  function render() {
    const canvas = $('mainChart'); canvas.style.display = 'block'; const ctx = canvas.getContext('2d');
    if (!(ctx && ctx._isSvgCtx)) { if (typeof window.destroyChart === 'function') try { window.destroyChart(); } catch (_) { } const rect = canvas.parentElement.getBoundingClientRect(); canvas.width = Math.max(260, Math.floor(rect.width)); canvas.height = Math.max(240, Math.floor(rect.height)); }
    canvas._isPareto = true; canvas._isWater = false; canvas._isContour = false; canvas._isHeat = false; canvas._isViolin = false; canvas._isPanels = false; canvas._isSvgDock = false; canvas._psSvgDock = null; canvas._psk = null;
    const W = canvas.width, H = canvas.height; ctx.clearRect(0, 0, W, H);
    const _th = window._psInkSet ? window._psInkSet() : (() => { const dk = document.body.getAttribute('data-theme') === 'dark'; return { dark: dk, ink: dk ? '#e2e8f0' : '#222', dim: dk ? '#94a3b8' : '#555' }; })();
    const ink = _th.ink, dim = _th.dim;
    const d = getData();
    if (!d) { ctx.fillStyle = dim; ctx.font = '13px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(S.count ? 'Pareto (count mode) needs a category column as X.' : 'Pareto needs positive numeric values in a Y column — tick one column, then Plot.', W / 2, H / 2); setStatus('Pareto: no usable data.'); return }
    const it = d.items, n = it.length, rotate = n > 8 || it.some(b => b.label.length > 9), labH = rotate ? Math.min(100, 14 + __psMax([...it.map(b => b.label.length)]) * 5) : 24;
    const mg = { left: 66, right: 54, top: 26, bottom: labH + 30 }, pw = W - mg.left - mg.right, ph = H - mg.top - mg.bottom; if (pw < 40 || ph < 40) return;
    const Y = v => mg.top + ph - v / d.total * ph, YP = p => mg.top + ph - p / 100 * ph, slot = pw / n, bw = Math.min(slot * .72, 90);
    ctx.font = '11px sans-serif'; ctx.lineWidth = 1; ctx.textBaseline = 'middle';
    niceTicks(0, d.total, Math.max(3, Math.floor(ph / 42))).forEach(t => { const y = Y(t); ctx.strokeStyle = 'rgba(128,128,128,0.22)'; ctx.beginPath(); ctx.moveTo(mg.left, y); ctx.lineTo(mg.left + pw, y); ctx.stroke(); ctx.strokeStyle = ink; ctx.beginPath(); ctx.moveTo(mg.left - 4, y); ctx.lineTo(mg.left, y); ctx.stroke(); ctx.fillStyle = ink; ctx.textAlign = 'right'; ctx.fillText(fmt(t, 4), mg.left - 7, y) });
    for (let p = 0; p <= 100; p += 20) { const y = YP(p); ctx.strokeStyle = ink; ctx.beginPath(); ctx.moveTo(mg.left + pw, y); ctx.lineTo(mg.left + pw + 4, y); ctx.stroke(); ctx.fillStyle = ink; ctx.textAlign = 'left'; ctx.fillText(p + '%', mg.left + pw + 7, y) }
    ctx.strokeStyle = ink; ctx.strokeRect(mg.left + .5, mg.top + .5, pw, ph);
    const geo = []; let lastR = -1e9; ctx.font = '11px sans-serif';
    const every = Math.max(1, Math.ceil((rotate ? 15 : Math.max(...it.map(b => ctx.measureText(b.label).width)) + 6) / slot));
    it.forEach((b, i) => {
      const cx = mg.left + slot * (i + .5), x0 = cx - bw / 2, y1 = Y(b.value), y0 = Y(0);
      ctx.fillStyle = i <= d.vitalEnd ? S.vital : S.other; ctx.fillRect(x0, y1, bw, Math.max(1, y0 - y1));
      if (S.labels) { ctx.fillStyle = ink; ctx.font = '11px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; const vt = fmt(b.value, S.dec), tw = ctx.measureText(vt).width / 2; if (cx - tw > lastR + 3) { ctx.fillText(vt, cx, y1 - 2); lastR = cx + tw } }
      ctx.fillStyle = ink; ctx.font = '11px sans-serif'; const ly = mg.top + ph + 8;
      if (i % every) { } else if (rotate) { ctx.save(); ctx.translate(cx, ly); ctx.rotate(-Math.PI / 4); ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText(b.label, 4, 4); ctx.restore() } else { ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText(b.label, cx, ly) }
      geo.push({ x0, x1: x0 + bw, b })
    });
    /* threshold line */
    const yt = YP(S.thr); ctx.strokeStyle = 'rgba(217,56,30,.8)'; ctx.setLineDash([6, 4]); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(mg.left, yt); ctx.lineTo(mg.left + pw, yt); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(217,56,30,.95)'; ctx.font = '11px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; ctx.fillText(S.thr + '%', mg.left + 4, yt - 2);
    /* cumulative line (adapt default #1b1b1b line to dark/export ink cleanly) */
    const lineCol = (S.line === '#1b1b1b' || S.line === '#111' || S.line === '#222') ? ink : S.line;
    ctx.strokeStyle = lineCol; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(mg.left, YP(0)); it.forEach((b, i) => ctx.lineTo(mg.left + slot * (i + .5), YP(b.cumPct))); ctx.stroke();
    it.forEach((b, i) => {
      const cx = mg.left + slot * (i + .5), cy = YP(b.cumPct); ctx.fillStyle = lineCol; ctx.beginPath(); ctx.arc(cx, cy, 3.5, 0, 6.2832); ctx.fill();
      if (S.cumLab) { ctx.fillStyle = ink; ctx.font = '10px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.fillText(fmt(b.cumPct, 1) + '%', cx, cy - 6) }
    });
    /* axis titles */
    ctx.fillStyle = dim; ctx.font = '12px sans-serif'; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'center';
    const yl = ($('yAxisLabelInput') && $('yAxisLabelInput').value.trim()) || d.name;
    ctx.save(); ctx.translate(13, mg.top + ph / 2); ctx.rotate(-Math.PI / 2); ctx.fillText(yl, 0, 0); ctx.restore();
    ctx.save(); ctx.translate(W - 10, mg.top + ph / 2); ctx.rotate(Math.PI / 2); ctx.fillText('Cumulative %', 0, 0); ctx.restore();
    canvas._pa = { geo, mg, pw, ph, slot, n }; canvas.setAttribute('aria-label', 'Pareto chart of ' + n + ' categories. ' + (d.vitalEnd + 1) + ' categories account for ' + fmt(it[d.vitalEnd].cumPct, 1) + '% of the total.');
    P._paretoLast = d;
    setStatus('Pareto: ' + n + ' categories; top ' + (d.vitalEnd + 1) + ' (' + fmt((d.vitalEnd + 1) / n * 100, 0) + '%) account for ' + fmt(it[d.vitalEnd].cumPct, 1) + '% of the total' + (d.ignored ? ' (' + d.ignored + ' non-positive value(s) ignored)' : '') + '. Graph Format ▸ Pareto Settings… to adjust.');
  }
  let tip = null; const mc = $('mainChart');
  if (mc) {
    mc.addEventListener('mousemove', e => {
      if (!mc._isPareto || !mc._pa) return; const w = mc._pa, r = mc.getBoundingClientRect(), x = (e.clientX - r.left) * mc.width / r.width, y = (e.clientY - r.top) * mc.height / r.height;
      if (!tip) { tip = document.createElement('div'); tip.id = 'psParTip'; tip.setAttribute('aria-hidden', 'true'); tip.style.cssText = 'position:fixed;z-index:99998;pointer-events:none;background:rgba(20,24,30,.92);color:#fff;font:12px Arial,sans-serif;padding:6px 9px;border-radius:4px;display:none'; document.body.appendChild(tip) }
      const i = Math.floor((x - w.mg.left) / w.slot); if (i < 0 || i >= w.n || y < w.mg.top || y > w.mg.top + w.ph) { tip.style.display = 'none'; return }
      const b = w.geo[i].b; tip.innerHTML = '<b>' + String(b.label).replace(/</g, '&lt;') + '</b>' + (b.other ? ' (' + b.other + ' merged)' : '') + '<br>value ' + fmt(b.value, 4) + '<br>share ' + fmt(b.share, 2) + '%<br>cumulative ' + fmt(b.cumPct, 2) + '%';
      tip.style.left = Math.min(innerWidth - 190, e.clientX + 14) + 'px'; tip.style.top = (e.clientY + 14) + 'px'; tip.style.display = 'block';
    });
    mc.addEventListener('mouseleave', () => { if (tip) tip.style.display = 'none' });
  }
  window.addEventListener('resize', () => { const c = $('mainChart'); if (c && c._isPareto) render() });
  const db = $('darkBtn'); if (db) db.addEventListener('click', () => setTimeout(() => { const c = $('mainChart'); if (c && c._isPareto) render() }, 60));
  function dialog() {
    const row = (...c) => '<div style="display:flex;gap:6px;margin-top:5px">' + c.map(x => '<div style="flex:1">' + x + '</div>').join('') + '</div>', col = (id, l, v) => l + '<br><input type="color" id="' + id + '" style="width:100%;height:24px" value="' + v + '">';
    showPrompt('Pareto Settings', '<div class="small" style="margin-bottom:6px">Choose <b>Pareto</b> as the graph type. The first ticked Y column holds the values (duplicate labels are summed); the X column supplies the categories.</div>'
      + '<label><input type="checkbox" id="paCnt"' + (S.count ? ' checked' : '') + '> Count categories in the X column instead (ignore Y values)</label>'
      + row('Reference line (%)<br><input class="num" type="number" id="paThr" min="1" max="99" style="width:100%" value="' + S.thr + '">', 'Keep top N categories (0 = all)<br><input class="num" type="number" id="paTop" min="0" style="width:100%" value="' + S.top + '">')
      + row('Label decimals<br><input class="num" type="number" id="paDec" min="0" max="6" style="width:100%" value="' + S.dec + '">', 'Name for merged tail<br><input class="num" id="paOn" style="width:100%" value="' + String(S.other_name).replace(/"/g, '&quot;') + '">')
      + row(col('paV', 'Vital-few colour', S.vital), col('paO', 'Remaining colour', S.other), col('paL', 'Cumulative line', S.line))
      + '<div style="margin-top:8px;display:flex;flex-wrap:wrap;gap:12px"><label><input type="checkbox" id="paLb"' + (S.labels ? ' checked' : '') + '> Bar value labels</label><label><input type="checkbox" id="paCl"' + (S.cumLab ? ' checked' : '') + '> Cumulative % labels</label></div>'
      + '<div style="margin-top:8px"><label><input type="checkbox" id="paWr"> Also write the sorted table (Category, Value, Share %, Cumulative %) to the worksheet</label></div>', () => {
        S.count = $('paCnt').checked; const t = parseFloat($('paThr').value); S.thr = isFinite(t) ? Math.max(1, Math.min(99, t)) : 80; const tp = parseInt($('paTop').value, 10); S.top = isFinite(tp) ? Math.max(0, tp) : 0;
        const dc = parseInt($('paDec').value, 10); S.dec = isFinite(dc) ? Math.max(0, Math.min(6, dc)) : 0; S.other_name = $('paOn').value.trim() || 'Other';
        S.vital = $('paV').value; S.other = $('paO').value; S.line = $('paL').value; S.labels = $('paLb').checked; S.cumLab = $('paCl').checked; const wr = $('paWr').checked; persist();
        const sl = $('chartTypeSelect'); if (sl.value !== 'pareto') sl.value = 'pareto'; plotGraph();
        if (wr) { const d = getData(); if (d) { P.addCol('Pareto category', d.items.map(q => q.label)); P.addCol('Pareto value', d.items.map(q => q.value)); P.addCol('Share %', d.items.map(q => q.share)); P.addCol('Cumulative %', d.items.map(q => q.cumPct)) } }
      });
  }
  window._psFormat.add('Pareto Settings…', dialog);
  window._psPareto = { render, open: dialog };
  (async () => { try { const s = await storeGet('style:pareto', false); if (s && !window._psExplicitProjectLoaded) { Object.assign(S, JSON.parse(s)); const c = $('mainChart'); if (c && c._isPareto) render() } } catch (e) { } })();
})();
;
/* ===== step 65 (plan B 1/20): SPC Control Charts — Individuals & Moving Range, X̄-R, X̄-S, p, c, u charts; Western Electric rules 1-4; Cp/Cpk/Pp/Ppk; results to worksheet ===== */
(function () {
  const P = window.PSX; if (!P) return;
  const $ = id => document.getElementById(id);
  const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
  const sdev = a => { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)) };
  const lg = P.lgamma || (x => { const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, .1208650973866179e-2, -.5395239384953e-5]; let y = x, t = x + 5.5; t -= (x + .5) * Math.log(t); let s = 1.000000000190015; for (const k of c) s += k / ++y; return -t + Math.log(2.5066282746310005 * s / x) });
  const T = { A2: [, , 1.880, 1.023, 0.729, 0.577, 0.483, 0.419, 0.373, 0.337, 0.308], D3: [, , 0, 0, 0, 0, 0, 0.076, 0.136, 0.184, 0.223], D4: [, , 3.267, 2.574, 2.282, 2.114, 2.004, 1.924, 1.864, 1.816, 1.777], d2: [, , 1.128, 1.693, 2.059, 2.326, 2.534, 2.704, 2.847, 2.970, 3.078] };
  const c4 = n => Math.sqrt(2 / (n - 1)) * Math.exp(lg(n / 2) - lg((n - 1) / 2));
  const RULE = { 1: 'beyond 3σ', 2: '2 of 3 beyond 2σ', 3: '4 of 5 beyond 1σ', 4: '8 in a row on one side' };
  const rep = (v, n) => Array.from({ length: n }, () => v);
  const chunk = (v, k) => { const g = []; for (let i = 0; i + k <= v.length; i += k)g.push(v.slice(i, i + k)); return g };
  /* Western Electric / Nelson style run rules on z-scores (z = (x-CL)/σ_i) */
  function flags(z, rules) {
    const n = z.length, F = z.map(() => []);
    for (let i = 0; i < n; i++) {
      if (!isFinite(z[i])) continue;
      if (rules[1] && Math.abs(z[i]) > 3) F[i].push(1);
      for (const s of [1, -1]) {
        if (rules[2] && i >= 2 && s * z[i] > 2 && [z[i - 2], z[i - 1], z[i]].filter(x => s * x > 2).length >= 2) F[i].push(2);
        if (rules[3] && i >= 4 && s * z[i] > 1 && [z[i - 4], z[i - 3], z[i - 2], z[i - 1], z[i]].filter(x => s * x > 1).length >= 4) F[i].push(3);
        if (rules[4] && i >= 7 && [0, 1, 2, 3, 4, 5, 6, 7].every(j => s * z[i - j] > 0)) F[i].push(4);
      }
    }
    return F;
  }
  function mk(title, y, cl, ucl, lcl, rules, yTitle, labels, variable, sigArr) {
    const z = y.map((v, i) => { const s = (sigArr && sigArr[i] > 0) ? sigArr[i] : ((ucl[i] - cl[i]) / 3); return s > 0 ? (v - cl[i]) / s : NaN });
    const F = flags(z, rules);
    return { title, y, cl, ucl, lcl, flags: F, yTitle, labels: labels || y.map((_, i) => i + 1), variable: !!variable, oc: F.filter(f => f.length).length };
  }
  /* build(): pure computation, no DOM. opt: {type,rules,k,lsl,usl} */
  function build(type, vals, sizes, opt) {
    const rules = opt.rules || { 1: true, 4: true }, k = opt.k, out = { type, charts: [], notes: [] };
    if (type === 'imr') {
      const x = vals.filter(isFinite); if (x.length < 5) return { error: 'Individuals chart needs at least 5 numeric values.' };
      const mr = x.map((v, i) => i ? Math.abs(v - x[i - 1]) : NaN), mrb = mean(mr.filter(isFinite)), cl = mean(x), sw = mrb / T.d2[2], n = x.length;
      out.charts.push(mk('Individuals (I) chart', x, rep(cl, n), rep(cl + 3 * sw, n), rep(cl - 3 * sw, n), rules, 'Individual value'));
      const mrc = mk('Moving Range (MR) chart', mr, rep(mrb, n), rep(T.D4[2] * mrb, n), rep(0, n), { 1: true }, 'Moving range');
      mrc.y = mr.map(v => isFinite(v) ? v : null); out.charts.push(mrc);
      out.all = x; out.sigW = sw; out.info = ['n = ' + n, 'centre = ' + P.f(cl, 5), 'σ(within) = MR̄/1.128 = ' + P.f(sw, 5), 'MR̄ = ' + P.f(mrb, 5)];
    } else if (type === 'xbarr' || type === 'xbars') {
      if (!(k >= 2) || (type === 'xbarr' && k > 10) || k > 25) return { error: type === 'xbarr' ? 'X̄-R supports subgroup sizes 2–10 (use X̄-S for larger).' : 'Subgroup size must be 2–25.' };
      const g = chunk(vals.filter(isFinite), k); if (g.length < 2) return { error: 'Need at least 2 complete subgroups of size ' + k + ' (found ' + g.length + ').' };
      const xm = g.map(mean), xb = mean(xm), m = g.length; let sw, disp, dn, dTitle;
      if (type === 'xbarr') {
        const R = g.map(s => __psMax([...s]) - __psMin([...s])), rb = mean(R); sw = rb / T.d2[k];
        out.charts.push(mk('X̄ chart (subgroup mean)', xm, rep(xb, m), rep(xb + T.A2[k] * rb, m), rep(xb - T.A2[k] * rb, m), rules, 'Subgroup mean'));
        out.charts.push(mk('R chart (subgroup range)', R, rep(rb, m), rep(T.D4[k] * rb, m), rep(T.D3[k] * rb, m), { 1: true }, 'Range'));
        out.info = ['subgroups = ' + m + ' × ' + k, 'X̄̄ = ' + P.f(xb, 5), 'R̄ = ' + P.f(rb, 5), 'σ(within) = R̄/d2 = ' + P.f(sw, 5)];
      } else {
        const S = g.map(sdev), sb = mean(S), C = c4(k), A3 = 3 / (C * Math.sqrt(k)), f = 3 * Math.sqrt(1 - C * C) / C, B3 = Math.max(0, 1 - f), B4 = 1 + f; sw = sb / C;
        out.charts.push(mk('X̄ chart (subgroup mean)', xm, rep(xb, m), rep(xb + A3 * sb, m), rep(xb - A3 * sb, m), rules, 'Subgroup mean'));
        out.charts.push(mk('S chart (subgroup SD)', S, rep(sb, m), rep(B4 * sb, m), rep(B3 * sb, m), { 1: true }, 'Standard deviation'));
        out.info = ['subgroups = ' + m + ' × ' + k, 'X̄̄ = ' + P.f(xb, 5), 'S̄ = ' + P.f(sb, 5), 'σ(within) = S̄/c4 = ' + P.f(sw, 5)];
      }
      out.all = g.flat(); out.sigW = sw;
    } else if (type === 'p' || type === 'u' || type === 'c') {
      const rows = [];
      for (let i = 0; i < vals.length; i++) { const d = vals[i]; if (!isFinite(d)) continue; const n = type === 'c' ? 1 : (sizes ? sizes[i] : k); if (!(n > 0)) continue; if (d < 0) return { error: 'Counts cannot be negative (row ' + (i + 1) + ').' }; if (type === 'p' && d > n) return { error: 'Row ' + (i + 1) + ': defectives exceed sample size.' }; rows.push({ d, n }) }
      if (rows.length < 5) return { error: 'Need at least 5 valid samples.' };
      const D = rows.reduce((s, r) => s + r.d, 0), N = rows.reduce((s, r) => s + r.n, 0), m = rows.length;
      if (type === 'c') {
        const cb = D / m, s = 3 * Math.sqrt(cb); out.charts.push(mk('c chart (defects per unit)', rows.map(r => r.d), rep(cb, m), rep(cb + s, m), rep(Math.max(0, cb - s), m), rules, 'Defects'));
        out.info = ['samples = ' + m, 'c̄ = ' + P.f(cb, 5)];
      } else {
        const pb = D / N, pr = type === 'p', sigArr = rows.map(r => Math.sqrt((pr ? Math.max(0, pb * (1 - pb)) : Math.max(0, pb)) / r.n)), ucl = sigArr.map(sg => { const s = 3 * sg; return pr ? Math.min(1, pb + s) : pb + s }), lcl = sigArr.map(sg => Math.max(0, pb - 3 * sg));
        const cls = pr ? 'p chart (proportion defective)' : 'u chart (defects per unit)';
        const vary = rows.some(r => r.n !== rows[0].n);
        out.charts.push(mk(cls, rows.map(r => r.d / r.n), rep(pb, m), ucl, lcl, rules, pr ? 'Proportion' : 'Defects per unit', null, vary, sigArr));
        out.info = ['samples = ' + m, (pr ? 'p̄ = ' : 'ū = ') + P.f(pb, 5), 'total n = ' + N, vary ? 'variable sample size → stepped limits' : 'constant sample size'];
      }
    } else return { error: 'Unknown chart type.' };
    /* capability */
    if (out.all && (isFinite(opt.lsl) || isFinite(opt.usl))) {
      const mu = mean(out.all), so = sdev(out.all), sw = out.sigW, lsl = opt.lsl, usl = opt.usl, cap = {};
      if (isFinite(lsl) && isFinite(usl)) { cap.Cp = (usl - lsl) / (6 * sw); cap.Pp = (usl - lsl) / (6 * so) }
      const up = isFinite(usl) ? (usl - mu) : Infinity, lo = isFinite(lsl) ? (mu - lsl) : Infinity;
      cap.Cpk = Math.min(up, lo) / (3 * sw); cap.Ppk = Math.min(up, lo) / (3 * so); cap.mu = mu; cap.so = so;
      const below = isFinite(lsl) ? out.all.filter(v => v < lsl).length : 0, above = isFinite(usl) ? out.all.filter(v => v > usl).length : 0;
      cap.out = below + above; cap.n = out.all.length; out.cap = cap;
    }
    return out;
  }
  P.spc = { build, flags, c4, T };

  function dialog() {
    if (!columns.length) return setStatus('Worksheet is empty.');
    const ck = (id, l, on) => '<label style="margin-right:12px"><input type="checkbox" id="' + id + '"' + (on ? ' checked' : '') + '> ' + l + '</label>';
    showPrompt('Control Charts (SPC)',
      '<div class="small" style="margin-bottom:6px">Pick a chart type and the column holding the measurements (or counts). Points that break a run rule are shown in red.</div>'
      + '<label>Chart type<br><select id="spT" style="width:100%"><option value="imr">Individuals &amp; Moving Range (I-MR)</option><option value="xbarr">X̄-R (subgroups 2–10)</option><option value="xbars">X̄-S (subgroups 2–25)</option><option value="p">p chart (proportion defective)</option><option value="c">c chart (defect counts)</option><option value="u">u chart (defects per unit)</option></select></label><br><br>'
      + '<label>Data column (measurements / defectives / defects)<br><select id="spC" style="width:100%">' + P.opts(1) + '</select></label><br><br>'
      + '<label>Sample-size column (p, u charts)<br><select id="spN" style="width:100%">' + P.opts(0, '(use fixed n below)') + '</select></label><br><br>'
      + '<label>Subgroup size (X̄ charts) / fixed sample size n (p, u)<br><input class="num" type="number" id="spK" min="2" value="5" style="width:100%"></label><br><br>'
      + '<div><b>Run rules</b><br>' + ck('spR1', '1: beyond 3σ', 1) + ck('spR2', '2: 2 of 3 beyond 2σ', 0) + ck('spR3', '3: 4 of 5 beyond 1σ', 0) + ck('spR4', '4: 8 on one side', 1) + '</div><br>'
      + '<div style="display:flex;gap:8px"><label style="flex:1">LSL (optional)<br><input class="num" id="spL" style="width:100%" inputmode="decimal" placeholder="lower spec"></label><label style="flex:1">USL (optional)<br><input class="num" id="spU" style="width:100%" inputmode="decimal" placeholder="upper spec"></label></div><br>'
      + ck('spZ', 'Show ±1σ / ±2σ zone lines', 0) + '<br>' + ck('spW', 'Write results to worksheet', 0),
      () => {
        const type = $('spT').value, ci = +$('spC').value, ni = +$('spN').value, k = +$('spK').value;
        const rules = { 1: $('spR1').checked, 2: $('spR2').checked, 3: $('spR3').checked, 4: $('spR4').checked };
        const lsl = parseFloat($('spL').value), usl = parseFloat($('spU').value), zones = $('spZ').checked, wr = $('spW').checked;
        if (isFinite(lsl) && isFinite(usl) && lsl >= usl) return setStatus('LSL must be lower than USL.');
        const vals = P.num(columns[ci]), sizes = (ni >= 0 && (type === 'p' || type === 'u')) ? P.num(columns[ni]) : null;
        if ((type === 'p' || type === 'u') && !sizes && !(k > 0)) return setStatus('Enter a sample size n or choose a sample-size column.');
        const R = build(type, vals, sizes, { rules, k, lsl, usl });
        if (R.error) return setStatus('SPC: ' + R.error);
        if (wr) {
          const c0 = R.charts[0], c1 = R.charts[1];
          P.addCol('SPC sample', c0.labels, 'X'); P.addCol('SPC value', c0.y); P.addCol('SPC CL', c0.cl); P.addCol('SPC UCL', c0.ucl); P.addCol('SPC LCL', c0.lcl);
          P.addCol('SPC rules broken', c0.flags.map(f => f.join(',')));
          if (c1) { P.addCol('SPC dispersion', c1.y.map(v => v === null ? NaN : v)); P.addCol('SPC disp UCL', c1.ucl); P.addCol('SPC disp LCL', c1.lcl) }
        }
        setTimeout(() => show(R, zones), 30);
      });
  }
  function show(R, zones) {
    const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    let html = R.charts.map((c, i) => '<div style="position:relative;width:min(660px,88vw);height:' + (i ? 190 : 250) + 'px;margin-bottom:6px"><canvas id="psSpc' + i + '"></canvas></div>').join('');
    html += '<div class="small" style="margin-top:4px">' + R.info.map(esc).join(' &nbsp;|&nbsp; ') + '</div>';
    const oc = R.charts.map(c => c.oc), tot = oc.reduce((s, v) => s + v, 0);
    html += '<div style="margin-top:6px;font-size:12px"><b>' + (tot ? '⚠ ' + tot + ' signal' + (tot > 1 ? 's' : '') + ' — process may not be in statistical control' : '✔ No run-rule signals — process appears in statistical control') + '</b></div>';
    const list = []; R.charts.forEach(c => c.flags.forEach((f, i) => { if (f.length && list.length < 14) list.push('<tr><td style="padding:2px 8px;border:1px solid #ddd">' + esc(c.title.split(' ')[0]) + '</td><td style="padding:2px 8px;border:1px solid #ddd">' + c.labels[i] + '</td><td style="padding:2px 8px;border:1px solid #ddd">' + P.f(c.y[i], 5) + '</td><td style="padding:2px 8px;border:1px solid #ddd">' + f.map(r => r + ' (' + RULE[r] + ')').join('; ') + '</td></tr>') }));
    if (list.length) html += '<div style="max-height:130px;overflow:auto;margin-top:4px"><table style="border-collapse:collapse;font-size:11px"><tr><th style="padding:2px 8px;border:1px solid #bbb;background:#eef2f8">Chart</th><th style="padding:2px 8px;border:1px solid #bbb;background:#eef2f8">Point</th><th style="padding:2px 8px;border:1px solid #bbb;background:#eef2f8">Value</th><th style="padding:2px 8px;border:1px solid #bbb;background:#eef2f8">Rule</th></tr>' + list.join('') + '</table></div>';
    if (R.cap) { const c = R.cap, f = P.f; html += '<div class="small" style="margin-top:8px"><b>Capability</b> (n = ' + c.n + ', mean ' + f(c.mu, 4) + ', σ overall ' + f(c.so, 4) + '): ' + (c.Cp !== undefined ? 'Cp ' + f(c.Cp, 3) + ' · ' : '') + 'Cpk ' + f(c.Cpk, 3) + ' · ' + (c.Pp !== undefined ? 'Pp ' + f(c.Pp, 3) + ' · ' : '') + 'Ppk ' + f(c.Ppk, 3) + ' · observations outside spec: ' + c.out + '</div>' }
    showPrompt('Control Charts — ' + R.charts.map(c => c.title.split(' ')[0]).join(' / '), html, () => { });
    setTimeout(() => {
      if (!window.Chart) return;
      R.charts.forEach((c, i) => {
        const cv = $('psSpc' + i); if (!cv) return; const o = Chart.getChart(cv); if (o) o.destroy();
        const st = c.variable, ln = (d, col, lab, dash, w) => ({ label: lab, data: d, borderColor: col, borderDash: dash || [], borderWidth: w || 1.4, pointRadius: 0, fill: false, stepped: st, tension: 0, order: 5 });
        const ds = [{
          label: 'Value', data: c.y, borderColor: '#1f4e9c', backgroundColor: '#1f4e9c', borderWidth: 1.5, tension: 0, order: 1,
          pointRadius: c.flags.map(f => f.length ? 6 : 3), pointBackgroundColor: c.flags.map(f => f.length ? '#d62828' : '#1f4e9c'), pointBorderColor: c.flags.map(f => f.length ? '#7a0000' : '#1f4e9c'), spanGaps: false
        },
        ln(c.cl, '#2a9d4a', 'Centre line', [], 1.6), ln(c.ucl, '#d62828', 'UCL', [7, 4]), ln(c.lcl, '#d62828', 'LCL', [7, 4])];
        if (zones && i === 0) [1, 2].forEach(m => { ds.push(ln(c.cl.map((v, j) => v + m * (c.ucl[j] - v) / 3), '#9aa0a6', '+' + m + 'σ', [2, 3], 1)); ds.push(ln(c.cl.map((v, j) => v - m * (c.ucl[j] - v) / 3), '#9aa0a6', '−' + m + 'σ', [2, 3], 1)) });
        new Chart(cv, {
          type: 'line', data: { labels: c.labels, datasets: ds }, options: {
            responsive: true, maintainAspectRatio: false, animation: false,
            plugins: { annotationsPlugin: false, title: { display: true, text: c.title }, legend: { labels: { boxWidth: 14, font: { size: 10 }, filter: it => !/σ$/.test(it.text) } } },
            scales: { x: { title: { display: true, text: 'Sample' } }, y: { title: { display: true, text: c.yTitle } } }
          }
        });
      });
    }, 50);
    setStatus('SPC: ' + (tot ? tot + ' run-rule signal(s) found' : 'no signals — in control') + '.');
  }
  P.addAfter('aBland', 'aSPC', '📊 Control Charts (SPC)…', dialog);
  const b = $('aSPC'); if (b) b.insertAdjacentHTML('beforeend', ' <span class="tag">new</span>');
  P.spc.open = dialog;
})();
;
/* ===== step 66 (plan B 2/20): Macro Console v2 — upgrades the step-50 console: vector maths on col() or bare column letters, variables, for / while / if blocks, print, stats, sort, del, plot, title, newcol; old scripts still run; whole run undoable ===== */
(function () {
  const P = window.PSX; if (!P) return;
  const $ = id => document.getElementById(id);
  const clean = a => (Array.isArray(a) ? a : [a]).filter(x => typeof x === 'number' && isFinite(x));
  const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
  const variance = a => { const m = mean(a); return a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1) };
  const median = a => { const s = [...a].sort((x, y) => x - y), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2 };
  const ops = { '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => a / b, '%': (a, b) => a % b, '^': Math.pow, '==': (a, b) => a == b ? 1 : 0, '!=': (a, b) => a != b ? 1 : 0, '<': (a, b) => a < b ? 1 : 0, '>': (a, b) => a > b ? 1 : 0, '<=': (a, b) => a <= b ? 1 : 0, '>=': (a, b) => a >= b ? 1 : 0, '&&': (a, b) => a && b ? 1 : 0, '||': (a, b) => a || b ? 1 : 0 };
  function bin(o, a, b) {
    if (typeof a === 'string' || typeof b === 'string') { if (o === '+') return String(a) + String(b); if (o === '==' || o === '!=') return ops[o](a, b); throw new Error('cannot apply ' + o + ' to text') }
    const f = ops[o], A = Array.isArray(a), B = Array.isArray(b);
    if (A || B) { if (A && B && a.length !== b.length) throw new Error('length mismatch (' + a.length + ' vs ' + b.length + ')'); const n = A ? a.length : b.length, r = new Array(n); for (let i = 0; i < n; i++)r[i] = f(A ? a[i] : a, B ? b[i] : b); return r }
    return f(a, b);
  }
  const map = (v, f) => Array.isArray(v) ? v.map(f) : f(v);
  const F1 = { sqrt: Math.sqrt, sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan, exp: Math.exp, ln: Math.log, log: Math.log10, log10: Math.log10, abs: Math.abs, round: Math.round, floor: Math.floor, ceil: Math.ceil, sign: Math.sign };
  const RED = { sum: a => a.reduce((s, x) => s + x, 0), mean: a => a.length ? mean(a) : NaN, sd: a => a.length > 1 ? Math.sqrt(variance(a)) : NaN, var: a => a.length > 1 ? variance(a) : NaN, min: a => a.length ? __psMin([...a]) : NaN, max: a => a.length ? __psMax([...a]) : NaN, median: a => a.length ? median(a) : NaN, count: a => a.length, prod: a => a.reduce((s, x) => s * x, 1) };
  const randn = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v) };
  const arr = v => Array.isArray(v) ? v : [v];
  function tok(s) {
    const r = [], re = /\s*(?:(\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+)|([A-Za-z_][A-Za-z0-9_]*)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|(==|!=|<=|>=|&&|\|\||[-+*\/^%<>!(),\[\]:]))/y;
    re.lastIndex = 0;
    while (re.lastIndex < s.length) {
      const rest = s.slice(re.lastIndex); if (!rest.trim()) break; const m = re.exec(s); if (!m) throw new Error('unexpected character near "' + rest.trim().slice(0, 12) + '"');
      if (m[1] !== undefined) r.push({ t: 'n', v: parseFloat(m[1]) }); else if (m[2] !== undefined) r.push({ t: 'i', v: m[2] }); else if (m[3] !== undefined) r.push({ t: 's', v: m[3].slice(1, -1) }); else r.push({ t: 'o', v: m[4] })
    }
    return r;
  }
  function scan(code) {
    const items = []; let cur = '', q = null;
    const push = () => { const t = cur.trim().replace(/\s*\{$/, ' {'); if (t) items.push(t); cur = '' };
    for (let i = 0; i < code.length; i++) {
      const ch = code[i];
      if (q) { cur += ch; if (ch === '\\') cur += code[++i] || ''; else if (ch === q) q = null; continue }
      if (ch === '"' || ch === "'") { q = ch; cur += ch; continue }
      if ((ch === '/' && code[i + 1] === '/') || ch === '#') { while (i < code.length && code[i] !== '\n') i++; push(); continue }
      if (ch === '\n' || ch === ';') { push(); continue }
      if (ch === '{') { cur += '{'; push(); continue }
      if (ch === '}') { push(); items.push('}'); continue }
      cur += ch
    }
    push(); return items;
  }
  function parse(items) {
    let i = 0;
    function block() {
      const out = [];
      while (i < items.length) {
        const s = items[i]; if (s === '}') return out; i++;
        if (s.endsWith('{')) {
          const h = s.slice(0, -1).trim(), body = block(); if (items[i] !== '}') throw new Error('missing }'); i++; let m;
          if (m = h.match(/^for\s*\(?\s*([A-Za-z_]\w*)\s*=\s*(.+?)\)?$/s)) out.push({ t: 'for', v: m[1], r: m[2], body });
          else if (m = h.match(/^while\s*\((.*)\)$/s)) out.push({ t: 'while', c: m[1], body });
          else if (m = h.match(/^if\s*\((.*)\)$/s)) { const n = { t: 'if', c: m[1], a: body, b: null }; if (items[i] === 'else {') { i++; n.b = block(); if (items[i] !== '}') throw new Error('missing }'); i++ } out.push(n) }
          else throw new Error('unknown block "' + h + '"');
        } else out.push({ t: 's', s });
      }
      return out
    }
    const r = block(); if (i < items.length) throw new Error('unmatched }'); return r;
  }
  const HELP = ['Commands (separate with new lines or ;)', '  x = expr            variable        x += 1  (also -= *= /=)', '  col(B) = expr       write column (B, a long name, or a number); new names create a column', '  col(B)[3] = expr    write one cell (1-based)', '  print expr          show a value, e.g.  print "mean = " + mean(col(B))', '  stats col(B)        n, mean, SD, min, median, max', '  newcol Name         add an empty column  (also: new Name)', '  sort B [desc]       sort all rows by a column     del B   delete a column', '  Bare column letters work too:  C = A*2 + sin(B)', '  plot [type]         plot (types: line, scatter, bar, histogram, box …)', '  title text          set the graph title', '  for i = 1:10 { … }  also  a:step:b ;   while (cond) { … } ;   if (cond) { … } else { … }', 'Functions: sqrt sin cos tan asin acos atan exp ln log abs round floor ceil sign pow atan2 mod', '  sum mean sd var min max median count prod len  cumsum diff sort rev shift smooth(x,w) clip(x,lo,hi)', '  rownum() seq(a,b[,step]) linspace(a,b,n) rand(n) randn(n) iff(cond,a,b) corr(x,y) slope(x,y) intercept(x,y)', 'Operators: + - * / % ^  == != < > <= >=  && ||   Indexing: col(B)[5]  col(B)[2:6]   Constants: pi e', 'Comments: // or #   Tip: Ctrl+Enter runs the script; the whole run can be undone with Ctrl+Z.'];
  /* run(code): executes the script; returns {out:[lines], error, dirty} */
  function run(code) {
    const out = [], vars = { pi: Math.PI, e: Math.E, true: 1, false: 0 }; let steps = 0, snap = false, dirty = false;
    const touch = () => { if (!snap) { snapshotState(); snap = true } dirty = true };
    const fmt = v => typeof v === 'string' ? v : Array.isArray(v) ? '[' + v.slice(0, 8).map(x => P.f(x, 6)).join(', ') + (v.length > 8 ? ', … (' + v.length + ' values)' : '') + ']' : P.f(v, 6);
    function colIndex(ref) {
      ref = String(ref).trim().replace(/^["']|["']$/g, '');
      if (/^\d+$/.test(ref)) { const i = +ref - 1; return i < columns.length ? i : -1 }
      const l = ref.toLowerCase(); let i = columns.findIndex(c => c.name.toLowerCase() === l); if (i < 0) i = columns.findIndex(c => (c.longName || '').toLowerCase() === l); return i;
    }
    const getCol = ref => { const i = colIndex(ref); if (i < 0) throw new Error('no column "' + ref + '"'); return P.num(columns[i]) };
    const sv = v => typeof v === 'number' ? (isFinite(v) ? String(+v.toPrecision(10)) : '') : String(v);
    function growTo(n) { if (n > numRows) { numRows = n; columns.forEach(c => { while (c.values.length < numRows) c.values.push('') }) } }
    function setCol(ref, idx, val) {
      touch(); let i = colIndex(ref);
      if (i < 0) { const nm = String(ref).trim().replace(/^["']|["']$/g, ''); if (/^\d+$/.test(nm)) throw new Error('no column ' + nm); const L = colLetter(columns.length); columns.push({ name: L, longName: nm.toUpperCase() === L ? L : nm, type: 'Y', values: Array(numRows).fill('') }); i = columns.length - 1 }
      const c = columns[i];
      if (idx !== undefined) { const k = ev(idx); if (typeof k !== 'number' || k < 1) throw new Error('bad row index'); if (Array.isArray(val)) throw new Error('a single cell needs a single value'); growTo(k); c.values[k - 1] = sv(val); return }
      const a = Array.isArray(val) ? val : Array(numRows).fill(val); growTo(a.length);
      c.values = a.map(sv); while (c.values.length < numRows) c.values.push('');
    }
    function call(n, a) {
      if (F1[n]) { if (a.length !== 1) throw new Error(n + '() takes 1 argument'); return map(a[0], F1[n]) }
      if (RED[n]) { return RED[n](clean(a[0])) }
      const need = k => { if (a.length < k) throw new Error(n + '() needs ' + k + ' argument(s)') };
      switch (n) {
        case 'len': need(1); return Array.isArray(a[0]) ? a[0].length : String(a[0]).length;
        case 'pow': need(2); return bin('^', a[0], a[1]);
        case 'atan2': { need(2); if (!Array.isArray(a[0]) && !Array.isArray(a[1])) return Math.atan2(a[0], a[1]); const n = Math.max(arr(a[0]).length, arr(a[1]).length); return Array.from({ length: n }, (_, i) => Math.atan2(Array.isArray(a[0]) ? a[0][i] : a[0], Array.isArray(a[1]) ? a[1][i] : a[1])) }
        case 'mod': need(2); return bin('%', a[0], a[1]);
        case 'cumsum': { need(1); let s = 0; return arr(a[0]).map(v => s += v) }
        case 'diff': { need(1); const x = arr(a[0]); return x.map((v, i) => i ? v - x[i - 1] : NaN) }
        case 'sort': need(1); return [...arr(a[0])].sort((x, y) => x - y);
        case 'rev': need(1); return [...arr(a[0])].reverse();
        case 'shift': { need(2); const x = arr(a[0]), k = a[1]; return x.map((_, i) => x[i - k] === undefined ? NaN : x[i - k]) }
        case 'smooth': { need(2); const x = arr(a[0]), w = Math.max(1, Math.floor(a[1])), h = Math.floor(w / 2); return x.map((_, i) => { const s = x.slice(Math.max(0, i - h), i + h + 1).filter(isFinite); return s.length ? mean(s) : NaN }) }
        case 'clip': need(3); return map(a[0], v => Math.min(a[2], Math.max(a[1], v)));
        case 'rownum': return Array.from({ length: numRows }, (_, i) => i + 1);
        case 'seq': { need(2); const s = a[2] || 1, r = []; if (!s) throw new Error('seq step cannot be 0'); for (let x = a[0]; s > 0 ? x <= a[1] + 1e-12 : x >= a[1] - 1e-12; x += s) { r.push(x); if (r.length > 1e6) break } return r }
        case 'linspace': { need(3); const k = Math.floor(a[2]); return Array.from({ length: k }, (_, i) => k > 1 ? a[0] + (a[1] - a[0]) * i / (k - 1) : a[0]) }
        case 'rand': need(1); return Array.from({ length: Math.floor(a[0]) }, Math.random);
        case 'randn': need(1); return Array.from({ length: Math.floor(a[0]) }, randn);
        case 'iff': { need(3); const c = arr(a[0]); return c.map((v, i) => v ? (Array.isArray(a[1]) ? a[1][i] : a[1]) : (Array.isArray(a[2]) ? a[2][i] : a[2])) }
        case 'corr': case 'slope': case 'intercept': { need(2); const x = arr(a[0]), y = arr(a[1]); if (x.length !== y.length) throw new Error('length mismatch'); const px = [], py = []; x.forEach((v, i) => { if (isFinite(v) && isFinite(y[i])) { px.push(v); py.push(y[i]) } }); if (px.length < 2) return NaN; const mx = mean(px), my = mean(py); let sxx = 0, sxy = 0, syy = 0; px.forEach((v, i) => { sxx += (v - mx) ** 2; sxy += (v - mx) * (py[i] - my); syy += (py[i] - my) ** 2 }); return n === 'corr' ? sxy / Math.sqrt(sxx * syy) : n === 'slope' ? sxy / sxx : my - sxy / sxx * mx }
      }
      throw new Error('unknown function "' + n + '"');
    }
    function ev(src) {
      const T = tok(src); let p = 0;
      const isO = v => T[p] && T[p].t === 'o' && T[p].v === v, eat = v => { if (isO(v)) { p++; return true } return false }, need = v => { if (!eat(v)) throw new Error('expected "' + v + '"') };
      const CMP = ['==', '!=', '<', '>', '<=', '>='];
      function or() { let a = and(); while (isO('||')) { p++; a = bin('||', a, and()) } return a }
      function and() { let a = cmp(); while (isO('&&')) { p++; a = bin('&&', a, cmp()) } return a }
      function cmp() { let a = add(); while (T[p] && T[p].t === 'o' && CMP.includes(T[p].v)) { const o = T[p++].v; a = bin(o, a, add()) } return a }
      function add() { let a = mul(); while (isO('+') || isO('-')) { const o = T[p++].v; a = bin(o, a, mul()) } return a }
      function mul() { let a = un(); while (isO('*') || isO('/') || isO('%')) { const o = T[p++].v; a = bin(o, a, un()) } return a }
      function un() { if (eat('-')) return bin('-', 0, un()); if (eat('+')) return un(); if (eat('!')) return map(un(), x => x ? 0 : 1); return pw() }
      function pw() { let a = post(); if (eat('^')) a = bin('^', a, un()); return a }
      function post() {
        let a = prim();
        while (isO('[')) {
          p++; const i = or();
          if (eat(':')) { const j = or(); need(']'); a = arr(a).slice(i - 1, j) }
          else { need(']'); if (!Array.isArray(a)) throw new Error('cannot index a single value'); const v = a[i - 1]; if (v === undefined) throw new Error('index ' + i + ' out of range (1–' + a.length + ')'); a = v }
        }
        return a
      }
      function prim() {
        const t = T[p++]; if (!t) throw new Error('unexpected end of expression');
        if (t.t === 'n' || t.t === 's') return t.v;
        if (t.t === 'o' && t.v === '(') { const v = or(); need(')'); return v }
        if (t.t === 'i') {
          if (t.v === 'col' && isO('(')) { p++; const a = T[p++]; if (!a || a.t === 'o') throw new Error('col( needs a column name or number'); need(')'); return getCol(a.v) }
          if (isO('(')) { p++; const args = []; if (!isO(')')) { do { args.push(or()) } while (eat(',')) } need(')'); return call(t.v, args) }
          if (t.v in vars) return vars[t.v];
          if (colIndex(t.v) >= 0 && /^[A-Za-z]{1,3}$/.test(t.v)) return getCol(t.v);
          throw new Error('unknown name "' + t.v + '"')
        }
        throw new Error('unexpected "' + t.v + '"');
      }
      const v = or(); if (p < T.length) throw new Error('unexpected "' + T[p].v + '"'); return v;
    }
    const truthy = v => { if (Array.isArray(v)) throw new Error('condition must be a single value'); return !!v };
    function stmt(s) {
      s = s.trim(); if (!s) return; let m;
      if (m = s.match(/^col\(\s*([^)]+?)\s*\)\s*(?:\[(.+?)\])?\s*=(?!=)\s*(.+)$/s)) { setCol(m[1], m[2], ev(m[3])); return }
      if (m = s.match(/^([A-Za-z_]\w*)\s*([+\-*\/])=\s*(.+)$/s)) { if (!(m[1] in vars)) throw new Error('unknown variable "' + m[1] + '"'); vars[m[1]] = bin(m[2], vars[m[1]], ev(m[3])); return }
      if (m = s.match(/^([A-Za-z_]\w*)\s*=(?!=)\s*(.+)$/s)) { if (!(m[1] in vars) && /^[A-Za-z]{1,3}$/.test(m[1]) && colIndex(m[1]) >= 0) { setCol(m[1], undefined, ev(m[2])); return } vars[m[1]] = ev(m[2]); return }
      const w = s.split(/\s+/)[0].toLowerCase(), rest = s.slice(w.length).trim();
      switch (w) {
        case 'print': case 'type': out.push(rest ? fmt(ev(rest)) : ''); return;
        case 'help': HELP.forEach(l => out.push(l)); return;
        case 'stats': { const a = clean(ev(rest)); if (!a.length) throw new Error('no numeric values'); out.push('n=' + a.length + '  mean=' + P.f(mean(a), 6) + '  sd=' + (a.length > 1 ? P.f(Math.sqrt(variance(a)), 6) : '—') + '  min=' + P.f(__psMin([...a]), 6) + '  median=' + P.f(median(a), 6) + '  max=' + P.f(__psMax([...a]), 6)); return }
        case 'sort': { const mm = rest.match(/^(?:col\(\s*)?([^)\s]+)\s*\)?(?:\s+(desc|asc))?$/i); if (!mm) throw new Error('usage: sort B [desc]'); const ci = colIndex(mm[1]); if (ci < 0) throw new Error('no column "' + mm[1] + '"'); touch(); const key = P.num(columns[ci]), ord = key.map((v, i) => i).sort((x, y) => { const a = key[x], b = key[y]; if (!isFinite(a) && !isFinite(b)) return x - y; if (!isFinite(a)) return 1; if (!isFinite(b)) return -1; return (mm[2] && mm[2].toLowerCase() === 'desc' ? b - a : a - b) || x - y }); columns.forEach(c => { const o = c.values.slice(); c.values = ord.map(i => o[i] === undefined ? '' : o[i]) }); out.push('sorted by ' + P.cn(columns[ci]) + (mm[2] && mm[2].toLowerCase() === 'desc' ? ' (descending)' : '')); return }
        case 'del': case 'delete': { const mm = rest.match(/^(?:col\(\s*)?([^)\s]+)\s*\)?$/); if (!mm) throw new Error('usage: del B'); const ci = colIndex(mm[1]); if (ci < 0) throw new Error('no column "' + mm[1] + '"'); if (columns.length < 2) throw new Error('cannot delete the last column'); touch(); columns.splice(ci, 1); out.push('deleted column ' + mm[1]); return }
        case 'new': case 'add': { const nm = rest.replace(/^column\s*/i, '').trim() || 'New'; setCol(nm, undefined, Array(numRows).fill(NaN)); return }
        case 'newcol': { if (!rest) throw new Error('newcol needs a name'); setCol(rest, undefined, Array(numRows).fill(NaN)); return }
        case 'title': { const e = $('chartTitle'); if (e) { e.value = rest.replace(/^["']|["']$/g, ''); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })) } return }
        case 'plot': { if (rest) { const sel = $('chartTypeSelect'), r = rest.toLowerCase(), o = [...sel.options].find(o => o.value.toLowerCase() === r) || [...sel.options].find(o => o.textContent.toLowerCase().startsWith(r)); if (!o) throw new Error('unknown graph type "' + rest + '"'); sel.value = o.value } if (dirty) renderSheet(); $('tbPlot').click(); return }
        case 'status': setStatus(rest.replace(/^["']|["']$/g, '')); return;
      }
      out.push(fmt(ev(s)));
    }
    function exec(nodes) {
      for (const n of nodes) {
        if (++steps > 2e6) throw new Error('step limit reached (infinite loop?)');
        if (n.t === 's') { try { stmt(n.s) } catch (e) { throw new Error(e.message + '    ← ' + n.s.slice(0, 70)) } }
        else if (n.t === 'for') {
          const q = n.r.split(':').map(x => ev(x)); let a, s = 1, b;
          if (q.length === 2) [a, b] = q; else if (q.length === 3) [a, s, b] = q; else throw new Error('for needs  a:b  or  a:step:b');
          if (![a, s, b].every(x => typeof x === 'number' && isFinite(x)) || !s) throw new Error('bad for range');
          for (let x = a; s > 0 ? x <= b + 1e-12 : x >= b - 1e-12; x += s) { vars[n.v] = x; exec(n.body) }
        }
        else if (n.t === 'while') { while (truthy(ev(n.c))) { exec(n.body); if (++steps > 2e6) throw new Error('step limit reached (infinite loop?)') } }
        else if (n.t === 'if') { if (truthy(ev(n.c))) exec(n.a); else if (n.b) exec(n.b) }
      }
    }
    let error = null;
    try { exec(parse(scan(code))) } catch (e) { error = e.message }
    if (dirty) { try { renderSheet(); scheduleAutosave() } catch (e) { } }
    return { out, error, dirty };
  }
  P.macroLT = { run, scan, parse, help: HELP };

  const EX = '// Example: normalise column B, running total of C, then plot\ntotal = sum(col(B));\nprint "sum of B = " + total;\ncol(E) = col(B) / max(col(B));\ncol(F) = cumsum(col(C));\nsquares = 0;\nfor i = 1:5 { squares += i^2; }\nprint "1²+…+5² = " + squares;\nstats col(E)\nplot line\n';
  function open() {
    let saved = ''; try { saved = localStorage.getItem('ps_macro') || '' } catch (e) { }
    const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    showPrompt('Macro Console (Vector Script)',
      '<div class="small" style="margin-bottom:4px">Type <code>help</code> for the full command list. <b>Ctrl+Enter</b> runs. Each run can be undone with Ctrl+Z.</div>'
      + '<textarea id="mcCode" spellcheck="false" style="width:min(640px,86vw);height:190px;font:12px/1.4 Consolas,Menlo,monospace;box-sizing:border-box;tab-size:2">' + esc(saved || EX) + '</textarea>'
      + '<div style="margin:6px 0"><button class="btn primary" id="mcRun">▶ Run</button> <button class="btn" id="mcEx">Example</button> <button class="btn" id="mcHelp">Help</button> <button class="btn" id="mcClr">Clear output</button></div>'
      + '<pre id="mcOut" style="width:min(640px,86vw);max-height:170px;min-height:46px;overflow:auto;margin:0;padding:6px;background:#f6f8fa;border:1px solid #ccd;font:12px/1.4 Consolas,Menlo,monospace;box-sizing:border-box;white-space:pre-wrap">Ready.</pre>',
      () => { });
    setTimeout(() => {
      const code = $('mcCode'), o = $('mcOut'); if (!code || !o) return;
      const doRun = () => {
        try { localStorage.setItem('ps_macro', code.value) } catch (e) { }
        const r = run(code.value); o.textContent = (r.out.join('\n') + (r.error ? (r.out.length ? '\n' : '') + '✖ Error: ' + r.error : (r.out.length ? '\n' : '') + '✔ Done' + (r.dirty ? ' — worksheet updated' : ''))).trim(); o.style.color = r.error ? '#b00020' : ''; o.scrollTop = o.scrollHeight;
        setStatus(r.error ? 'Macro: ' + r.error : 'Macro finished' + (r.dirty ? ' (worksheet updated)' : '') + '.')
      };
      $('mcRun').onclick = doRun; $('mcEx').onclick = () => { code.value = EX };
      $('mcHelp').onclick = () => { o.style.color = ''; o.textContent = HELP.join('\n') }; $('mcClr').onclick = () => { o.textContent = '' };
      code.addEventListener('keydown', e => {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); doRun() }
        if (e.key === 'Tab') { e.preventDefault(); const s = code.selectionStart; code.value = code.value.slice(0, s) + '  ' + code.value.slice(code.selectionEnd); code.selectionStart = code.selectionEnd = s + 2 }
      });
    }, 40);
  }
  const install = () => { P.hook('mMacroConsole', open); const b = $('mMacroConsole'); if (b) b.innerHTML = '⌨ Macro Console (Vector Script) <span class="tag">new</span>' };
  install(); P.macroLT.open = open; P.macroLT.install = install;
})();
;
/* ===== step 67 (plan B 3/20): Dose–Response — 4-parameter logistic (Hill) fit with optional fixed bottom 0 / top 100, multi-curve, EC50/IC50 with 95% CI, EC10/EC90, R², log-dose plot, fitted values to worksheet ===== */
(function () {
  const P = window.PSX; if (!P) return;
  const $ = id => document.getElementById(id);
  const NAMES = ['bottom', 'top', 'logEC50', 'hill'];
  const model = (p, x) => p[0] + (p[1] - p[0]) / (1 + Math.pow(10, (p[2] - x) * p[3]));
  function solve(A, b) {
    const n = b.length, M = A.map((r, i) => r.slice().concat([b[i]]));
    for (let c = 0; c < n; c++) {
      let m = c; for (let r = c + 1; r < n; r++)if (Math.abs(M[r][c]) > Math.abs(M[m][c])) m = r;
      if (Math.abs(M[m][c]) < 1e-300) return null;[M[c], M[m]] = [M[m], M[c]];
      for (let r = c + 1; r < n; r++) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++)M[r][k] -= f * M[c][k] }
    }
    const x = new Array(n); for (let i = n - 1; i >= 0; i--) { let s = M[i][n]; for (let k = i + 1; k < n; k++)s -= M[i][k] * x[k]; x[i] = s / M[i][i] }
    return x.every(isFinite) ? x : null;
  }
  function inverse(A) { const n = A.length, cols = []; for (let j = 0; j < n; j++) { const e = new Array(n).fill(0); e[j] = 1; const c = solve(A, e); if (!c) return null; cols.push(c) } return A.map((_, i) => cols.map(c => c[i])) }
  function tinv(df) {
    const tab = { 1: 12.706, 2: 4.303, 3: 3.182, 4: 2.776, 5: 2.571, 6: 2.447, 7: 2.365, 8: 2.306, 9: 2.262, 10: 2.228 }; if (tab[df]) return tab[df];
    const z = 1.959964; return z + (z ** 3 + z) / (4 * df) + (5 * z ** 5 + 16 * z ** 3 + 3 * z) / (96 * df * df) + (3 * z ** 7 + 19 * z ** 5 + 17 * z ** 3 - 15 * z) / (384 * df ** 3);
  }
  /* one Levenberg–Marquardt run on the free subset, with box bounds */
  function lm(xs, ys, p0, free, lo, hi) {
    const n = xs.length, k = free.length;
    const full = pf => { const p = p0.slice(); free.forEach((j, i) => p[j] = pf[i]); return p };
    const sse = pf => { const p = full(pf); let s = 0; for (let i = 0; i < n; i++) { const r = ys[i] - model(p, xs[i]); s += r * r } return isFinite(s) ? s : Infinity };
    let pf = free.map(j => p0[j]), cur = sse(pf), lam = 1e-3, A = null;
    const jac = pf => {
      const p = full(pf), J = [], r = []; for (let i = 0; i < n; i++) { r.push(ys[i] - model(p, xs[i])); J.push([]) }
      free.forEach((j, c) => { const h = 1e-6 * (Math.abs(p[j]) + 1e-3), q = p.slice(); q[j] += h; for (let i = 0; i < n; i++)J[i][c] = (model(q, xs[i]) - model(p, xs[i])) / h }); return { J, r }
    };
    for (let it = 0; it < 300; it++) {
      const { J, r } = jac(pf); A = Array.from({ length: k }, () => new Array(k).fill(0)); const g = new Array(k).fill(0);
      for (let i = 0; i < n; i++)for (let a = 0; a < k; a++) { g[a] += J[i][a] * r[i]; for (let b = 0; b < k; b++)A[a][b] += J[i][a] * J[i][b] }
      let improved = false;
      for (let t = 0; t < 30; t++) {
        const B = A.map((row, a) => row.map((v, b) => a === b ? v + lam * (v || 1) : v)), d = solve(B, g);
        if (!d) { lam *= 10; continue }
        const cand = pf.map((v, i) => Math.min(hi[free[i]], Math.max(lo[free[i]], v + d[i]))), s = sse(cand);
        if (s < cur) { const rel = (cur - s) / (cur || 1); pf = cand; cur = s; lam = Math.max(lam * 0.3, 1e-12); improved = true; if (rel < 1e-13) it = 1e9; break }
        lam *= 5; if (lam > 1e14) break;
      }
      if (!improved) break;
    }
    return { p: full(pf), sse: cur, A };
  }
  /* fitDR(): x = dose (>0), y = response; fixed = {bottom?, top?} */
  function fitDR(dose, y, fixed) {
    const xs = [], ys = []; for (let i = 0; i < dose.length; i++)if (dose[i] > 0 && isFinite(dose[i]) && isFinite(y[i])) { xs.push(Math.log10(dose[i])); ys.push(y[i]) }
    const free = [], p0 = [NaN, NaN, 0, 1]; if (fixed.bottom === undefined) free.push(0); else p0[0] = fixed.bottom; if (fixed.top === undefined) free.push(1); else p0[1] = fixed.top; free.push(2, 3);
    const n = xs.length; if (n < free.length + 1) return { error: 'Need at least ' + (free.length + 1) + ' valid points (dose > 0) — found ' + n + '.' };
    const ymin = __psMin([...ys]), ymax = __psMax([...ys]), xmin = __psMin([...xs]), xmax = __psMax([...xs]);
    const b0 = fixed.bottom !== undefined ? fixed.bottom : ymin, t0 = fixed.top !== undefined ? fixed.top : ymax, mid = (b0 + t0) / 2;
    const ord = xs.map((_, i) => i).sort((a, b) => xs[a] - xs[b]), third = Math.max(1, Math.floor(n / 3));
    const lowM = ord.slice(0, third).reduce((s, i) => s + ys[i], 0) / third, hiM = ord.slice(-third).reduce((s, i) => s + ys[i], 0) / third, sg = (hiM >= lowM ? 1 : -1);
    let g = (xmin + xmax) / 2; for (let a = 1; a < ord.length; a++) { const i = ord[a - 1], j = ord[a]; if ((ys[i] - mid) * (ys[j] - mid) <= 0 && ys[i] !== ys[j]) { g = xs[i] + (mid - ys[i]) / (ys[j] - ys[i]) * (xs[j] - xs[i]); break } }
    const sorted = [...xs].sort((a, b) => a - b), med = sorted[Math.floor(n / 2)];
    const lo = [-Infinity, -Infinity, xmin - 2, -10], hi = [Infinity, Infinity, xmax + 2, 10];
    let best = null;
    for (const h of [1, 2, 0.6]) for (const e of [g, med, g - 0.5, g + 0.5]) {
      const p = p0.slice(); if (fixed.bottom === undefined) p[0] = b0; if (fixed.top === undefined) p[1] = t0; p[2] = Math.min(hi[2], Math.max(lo[2], e)); p[3] = sg * h;
      let r; try { r = lm(xs, ys, p, free, lo, hi) } catch (er) { continue }
      if (r && isFinite(r.sse) && (!best || r.sse < best.sse)) best = r;
    }
    if (!best) return { error: 'Fit did not converge — check the data (needs a sigmoidal trend over a range of doses).' };
    const df = n - free.length, s2 = df > 0 ? best.sse / df : NaN, inv = df > 0 ? inverse(best.A) : null, tc = df > 0 ? tinv(df) : NaN;
    const se = NAMES.map(() => NaN); if (inv) free.forEach((j, i) => { const v = inv[i][i] * s2; se[j] = v >= 0 ? Math.sqrt(v) : NaN });
    const ybar = ys.reduce((s, v) => s + v, 0) / n, sst = ys.reduce((s, v) => s + (v - ybar) ** 2, 0), r2 = sst > 0 ? 1 - best.sse / sst : NaN, adj = df > 0 && sst > 0 ? 1 - (best.sse / df) / (sst / (n - 1)) : NaN;
    const p = best.p, ec = Math.pow(10, p[2]), ci = [Math.pow(10, p[2] - tc * se[2]), Math.pow(10, p[2] + tc * se[2])];
    const ecF = pct => Math.pow(10, p[2] + Math.log10(pct / (100 - pct)) / Math.abs(p[3] || 1e-12));
    return {
      p, se, tc, df, n, sse: best.sse, rmse: Math.sqrt(best.sse / n), r2, adj, ec50: ec, ec50ci: ci, decreasing: (p[1] - p[0]) * p[3] < 0, ec10: ecF(10), ec90: ecF(90), free, xs, ys,
      predict: d => model(p, Math.log10(d))
    };
  }
  P.doseResponse = { fit: fitDR, tinv, model };

  const COL = ['#1f77b4', '#d62728', '#2ca02c', '#ff7f0e', '#9467bd', '#8c564b', '#e377c2', '#17becf'];
  function dialog() {
    if (columns.length < 2) return setStatus('Dose–Response needs a dose column (X) and at least one response column (Y).');
    const ycols = columns.map((c, i) => '<label style="display:block"><input type="checkbox" class="drY" value="' + i + '"' + (i === 1 ? ' checked' : '') + '> ' + P.cn(c) + '</label>').join('');
    showPrompt('Dose–Response (4-parameter logistic)',
      '<div class="small" style="margin-bottom:6px">Fits y = bottom + (top − bottom) / (1 + 10^((logEC50 − log₁₀ dose) × hill)). Rows with dose ≤ 0 are skipped (e.g. the zero-dose control).</div>'
      + '<label>Dose / concentration column (X)<br><select id="drX" style="width:100%">' + P.opts(0) + '</select></label><br><br>'
      + '<div><b>Response columns (one curve each)</b><div style="max-height:110px;overflow:auto;border:1px solid #ccc;padding:3px 6px">' + ycols + '</div></div><br>'
      + '<label>Model<br><select id="drM" style="width:100%"><option value="4">4-parameter (bottom and top free)</option><option value="b0">3-parameter — bottom fixed at 0</option><option value="t100">3-parameter — top fixed at 100</option><option value="2">2-parameter — bottom 0, top 100</option></select></label><br><br>'
      + '<label><input type="checkbox" id="drN"> Normalize each response to 0–100 % (min → 0, max → 100) before fitting</label><br>'
      + '<label><input type="checkbox" id="drC"> Draw EC50 marker lines</label> &nbsp; <label><input type="checkbox" id="drW"> Write fitted values &amp; smooth curve to worksheet</label>',
      () => {
        const xi = +$('drX').value, ys = [...document.querySelectorAll('.drY:checked')].map(e => +e.value).filter(i => i !== xi);
        if (!ys.length) return setStatus('Tick at least one response column (different from the dose column).');
        const m = $('drM').value, norm = $('drN').checked, mark = $('drC').checked, wr = $('drW').checked;
        const fixed = {}; if (m === 'b0' || m === '2') fixed.bottom = 0; if (m === 't100' || m === '2') fixed.top = 100;
        const dose = P.num(columns[xi]), res = [];
        for (const ci of ys) {
          let y = P.num(columns[ci]);
          if (norm) { const f = y.filter(isFinite), lo = __psMin([...f]), hi = __psMax([...f]); if (hi > lo) y = y.map(v => (v - lo) / (hi - lo) * 100) }
          const r = fitDR(dose, y, fixed); r.name = P.cn(columns[ci]); r.ci = ci; r.y = y; res.push(r);
        }
        const bad = res.filter(r => r.error); if (bad.length === res.length) return setStatus('Dose–Response: ' + bad[0].error);
        const good = res.filter(r => !r.error);
        if (wr) {
          const nr = numRows, pad = a => { while (a.length < nr) a.push(NaN); return a };
          const xmin = __psMin([...good.map(r => __psMin([...r.xs]))]), xmax = __psMax([...good.map(r => __psMax([...r.xs]))]), gx = [], pts = 100;
          for (let i = 0; i < pts; i++)gx.push(Math.pow(10, xmin + (xmax - xmin) * i / (pts - 1)));
          good.forEach(r => { P.addCol('DR fit – ' + r.name, pad(dose.map(d => d > 0 && isFinite(d) ? r.predict(d) : NaN))) });
          P.addCol('DR curve dose', pad(gx.slice()), 'X'); good.forEach(r => P.addCol('DR curve – ' + r.name, pad(gx.map(d => r.predict(d)))));
        }
        setTimeout(() => show(good, bad, dose, mark, norm), 30);
      });
  }
  function show(good, bad, dose, mark, norm) {
    const f = P.f, th = 'style="padding:3px 6px;border:1px solid #bbb;background:#eef2f8;text-align:left"', td = 'style="padding:3px 6px;border:1px solid #ddd"';
    const rows = good.map((r, i) => {
      const lab = r.decreasing ? 'IC50' : 'EC50'; return '<tr><td ' + td + '><span style="color:' + COL[i % COL.length] + '">■</span> ' + r.name + '</td><td ' + td + '>' + r.n + '</td><td ' + td + '><b>' + f(r.ec50, 4) + '</b> <span class="small">(' + lab + ')</span><br><span class="small">' + f(r.ec50ci[0], 3) + ' – ' + f(r.ec50ci[1], 3) + '</span></td>'
        + '<td ' + td + '>' + f(r.p[3], 3) + (isFinite(r.se[3]) ? ' ± ' + f(r.se[3], 2) : '') + '</td><td ' + td + '>' + f(r.p[0], 4) + (r.free.includes(0) && isFinite(r.se[0]) ? ' ± ' + f(r.se[0], 3) : ' (fixed)') + '</td><td ' + td + '>' + f(r.p[1], 4) + (r.free.includes(1) && isFinite(r.se[1]) ? ' ± ' + f(r.se[1], 3) : ' (fixed)') + '</td>'
        + '<td ' + td + '>' + f(r.ec10, 3) + ' / ' + f(r.ec90, 3) + '</td><td ' + td + '>' + f(r.r2, 4) + '<br><span class="small">adj ' + f(r.adj, 4) + '</span></td></tr>'
    }).join('');
    const note = '<div style="max-height:150px;overflow:auto;margin-top:6px"><table style="border-collapse:collapse;font-size:11px"><tr><th ' + th + '>Curve</th><th ' + th + '>n</th><th ' + th + '>EC50 / IC50 (95% CI)</th><th ' + th + '>Hill slope</th><th ' + th + '>Bottom</th><th ' + th + '>Top</th><th ' + th + '>EC10 / EC90</th><th ' + th + '>R²</th></tr>' + rows + '</table></div>'
      + (bad.length ? '<div class="small" style="color:#b00020;margin-top:4px">Skipped: ' + bad.map(b => b.name + ' — ' + b.error).join('; ') + '</div>' : '')
      + '<div class="small" style="margin-top:4px">Intervals use the parameter covariance (t-distribution, df = n − parameters). EC10/EC90 are relative to the fitted curve\'s own bottom and top.' + (norm ? ' Responses were normalized to 0–100 %.' : '') + '</div>';
    const xmin = __psMin([...good.map(r => __psMin([...r.xs]))]), xmax = __psMax([...good.map(r => __psMax([...r.xs]))]), grid = [];
    for (let i = 0; i < 120; i++)grid.push(Math.pow(10, xmin - 0.1 + (xmax - xmin + 0.2) * i / 119));
    const ds = [];
    good.forEach((r, i) => {
      const c = COL[i % COL.length];
      ds.push({ type: 'scatter', label: r.name + ' (data)', data: r.xs.map((x, k) => ({ x: Math.pow(10, x), y: r.ys[k] })), backgroundColor: c + '99', borderColor: c, pointRadius: 3.5, order: 2 });
      ds.push({ type: 'scatter', label: r.name + ' (fit)', data: grid.map(d => ({ x: d, y: r.predict(d) })), showLine: true, pointRadius: 0, borderColor: c, borderWidth: 2, backgroundColor: c, order: 1 });
      if (mark) { const y0 = __psMin([...r.ys]), ye = r.predict(r.ec50); ds.push({ type: 'scatter', label: r.name + ' EC50', data: [{ x: r.ec50, y: Math.min(y0, ye) }, { x: r.ec50, y: ye }], showLine: true, pointRadius: 0, borderColor: c, borderDash: [5, 4], borderWidth: 1.2, order: 3 }) }
    });
    P.chart('Dose–Response — ' + good.map(r => r.name).join(', '), note, {
      type: 'scatter', data: { datasets: ds }, options: {
        plugins: { legend: { labels: { boxWidth: 12, font: { size: 10 }, filter: it => !/EC50$/.test(it.text) } } },
        scales: { x: { type: 'logarithmic', title: { display: true, text: 'Dose (log scale)' } }, y: { title: { display: true, text: norm ? 'Response (% of range)' : 'Response' } } }
      }
    });
    setStatus('Dose–Response: ' + good.map(r => (r.decreasing ? 'IC50 ' : 'EC50 ') + f(r.ec50, 3) + ' (' + r.name + ')').join('; ') + '.');
  }
  P.addAfter('aSPC', 'aDose', '💊 Dose–Response (4PL, EC50 / IC50)…', dialog);
  const b = $('aDose'); if (b) b.insertAdjacentHTML('beforeend', ' <span class="tag">new</span>');
  P.doseResponse.open = dialog;
})();
;
/* ===== step 68 (plan B 4/20): Power Analysis & Sample Size — one/two-sample & paired t (exact noncentral t), two proportions, one-way ANOVA (noncentral F), correlation (Fisher z); solve for n, power or detectable effect; power curve ===== */
(function () {
  const P = window.PSX; if (!P) return;
  const $ = id => document.getElementById(id);
  /* ---------- special functions (self-contained) ---------- */
  const LC = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  function lg(x) { if (x < .5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lg(1 - x); x -= 1; let a = LC[0]; const t = x + 7.5; for (let i = 1; i < 9; i++)a += LC[i] / (x + i); return .5 * Math.log(2 * Math.PI) + (x + .5) * Math.log(t) - t + Math.log(a) }
  function gser(a, x) { let ap = a, sum = 1 / a, del = sum; for (let n = 0; n < 600; n++) { ap++; del *= x / ap; sum += del; if (Math.abs(del) < Math.abs(sum) * 1e-15) break } return sum * Math.exp(-x + a * Math.log(x) - lg(a)) }
  function gcf(a, x) { let b = x + 1 - a, c = 1e300, d = 1 / b, h = d; for (let i = 1; i < 600; i++) { const an = -i * (i - a); b += 2; d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300; c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; const de = d * c; h *= de; if (Math.abs(de - 1) < 1e-15) break } return Math.exp(-x + a * Math.log(x) - lg(a)) * h }
  const gQ = (a, x) => x <= 0 ? 1 : x < a + 1 ? 1 - gser(a, x) : gcf(a, x);
  const pnorm = z => { const q = .5 * gQ(.5, z * z / 2); return z >= 0 ? 1 - q : q };
  function qnorm(p) {
    const a = [-3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02, 1.383577518672690e+02, -3.066479806614716e+01, 2.506628277459239e+00], b = [-5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02, 6.680131188771972e+01, -1.328068155288572e+01], c = [-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00, -2.549732539343734e+00, 4.374664141464968e+00, 2.938163982698783e+00], d = [7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e+00, 3.754408661907416e+00];
    const pl = .02425; let x;
    if (p < pl) { const q = Math.sqrt(-2 * Math.log(p)); x = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1) }
    else if (p > 1 - pl) { const q = Math.sqrt(-2 * Math.log(1 - p)); x = -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1) }
    else { const q = p - .5, r = q * q; x = (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1) }
    const e = pnorm(x) - p, u = e * Math.sqrt(2 * Math.PI) * Math.exp(x * x / 2); return x - u / (1 + x * u / 2);
  }
  function betacf(a, b, x) {
    const FP = 1e-300; let qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - qab * x / qap; if (Math.abs(d) < FP) d = FP; d = 1 / d; let h = d;
    for (let m = 1; m <= 400; m++) {
      const m2 = 2 * m; let aa = m * (b - m) * x / ((qam + m2) * (a + m2)); d = 1 + aa * d; if (Math.abs(d) < FP) d = FP; c = 1 + aa / c; if (Math.abs(c) < FP) c = FP; d = 1 / d; h *= d * c;
      aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2)); d = 1 + aa * d; if (Math.abs(d) < FP) d = FP; c = 1 + aa / c; if (Math.abs(c) < FP) c = FP; d = 1 / d; const del = d * c; h *= del; if (Math.abs(del - 1) < 3e-15) break
    }
    return h
  }
  function betai(a, b, x) { if (x <= 0) return 0; if (x >= 1) return 1; const bt = Math.exp(lg(a + b) - lg(a) - lg(b) + a * Math.log(x) + b * Math.log(1 - x)); return x < (a + 1) / (a + b + 2) ? bt * betacf(a, b, x) / a : 1 - bt * betacf(b, a, 1 - x) / b }
  const tcdf = (t, df) => { const q = .5 * betai(df / 2, .5, df / (df + t * t)); return t >= 0 ? 1 - q : q };
  function qt(p, df) { let lo = 0, hi = 1; while (tcdf(hi, df) < p && hi < 1e8) hi *= 2; for (let i = 0; i < 120; i++) { const m = (lo + hi) / 2; if (tcdf(m, df) < p) lo = m; else hi = m } return (lo + hi) / 2 }
  /* ∫ F(sqrt(v/df)) f_chi2(v;df) dv by Simpson in s = sqrt(v) */
  function chiInt(df, F) {
    const hiV = df + 12 * Math.sqrt(2 * df) + 30, sMax = Math.sqrt(hiV), N = 3000, h = (sMax - 1e-12) / N, half = df / 2, lc = -half * Math.log(2) - lg(half);
    const g = s => { const v = s * s; return F(Math.sqrt(v / df)) * Math.exp(lc + (half - 1) * Math.log(v) - v / 2 + Math.log(2 * s)) };
    let sum = g(1e-12) + g(sMax); for (let i = 1; i < N; i++)sum += g(1e-12 + i * h) * (i % 2 ? 4 : 2); return sum * h / 3;
  }
  /* power of a t-test with noncentrality delta */
  function powerT(delta, df, alpha, sides) {
    const tc = qt(1 - alpha / sides, df), up = chiInt(df, r => 1 - pnorm(tc * r - delta));
    const lo = sides === 2 ? chiInt(df, r => pnorm(-tc * r - delta)) : 0; return Math.min(1, up + lo);
  }
  function qf(p, d1, d2) { let lo = 0, hi = 1; const cdf = x => betai(d1 / 2, d2 / 2, d1 * x / (d1 * x + d2)); while (cdf(hi) < p && hi < 1e9) hi *= 2; for (let i = 0; i < 120; i++) { const m = (lo + hi) / 2; if (cdf(m) < p) lo = m; else hi = m } return (lo + hi) / 2 }
  function powerF(lambda, d1, d2, alpha) {
    const fc = qf(1 - alpha, d1, d2), y = d1 * fc / (d1 * fc + d2), m = lambda / 2, jmax = Math.min(8000, Math.ceil(m + 14 * Math.sqrt(m + 1) + 60)); let cdf = 0;
    for (let j = 0; j <= jmax; j++) { const lw = -m + (j ? j * Math.log(m) - lg(j + 1) : 0); if (m === 0 && j > 0) break; const w = Math.exp(lw); if (w < 1e-18 && j > m) break; cdf += w * betai(d1 / 2 + j, d2 / 2, y) }
    return Math.max(0, Math.min(1, 1 - cdf));
  }
  /* ---------- test definitions ---------- */
  const TESTS = {
    t2: { label: 'Two-sample t-test (independent groups)', per: true, min: 2, eff: 'd' },
    t1: { label: 'One-sample t-test', per: false, min: 2, eff: 'd' },
    tp: { label: 'Paired t-test', per: false, min: 2, eff: 'd' },
    p2: { label: 'Two proportions (z-test)', per: true, min: 2, eff: 'p' },
    anova: { label: 'One-way ANOVA (k groups)', per: true, min: 2, eff: 'f' },
    corr: { label: 'Correlation (Pearson r ≠ 0)', per: false, min: 4, eff: 'r' }
  };
  /* power(test, o, n): o = {es, alpha, sides, p1, p2, k} */
  function power(test, o, n) {
    const a = o.alpha, s = o.sides;
    if (test === 't2') { const d = Math.abs(o.es); return powerT(d * Math.sqrt(n / 2), 2 * n - 2, a, s) }
    if (test === 't1' || test === 'tp') { const d = Math.abs(o.es); return powerT(d * Math.sqrt(n), n - 1, a, s) }
    if (test === 'p2') {
      const pb = (o.p1 + o.p2) / 2, zc = qnorm(1 - a / s), se0 = Math.sqrt(2 * pb * (1 - pb)), se1 = Math.sqrt(o.p1 * (1 - o.p1) + o.p2 * (1 - o.p2)), df = Math.abs(o.p2 - o.p1);
      if (se1 === 0) return df > 0 ? 1 : 0; let p = pnorm((df * Math.sqrt(n) - zc * se0) / se1); if (s === 2) p += pnorm((-df * Math.sqrt(n) - zc * se0) / se1); return Math.min(1, p)
    }
    if (test === 'anova') { const N = o.k * n; return powerF(o.es * o.es * N, o.k - 1, N - o.k, a) }
    if (test === 'corr') { if (n <= 3) return 0; const z = Math.atanh(Math.abs(o.es)) * Math.sqrt(n - 3), zc = qnorm(1 - a / s); let p = pnorm(z - zc); if (s === 2) p += pnorm(-z - zc); return Math.min(1, p) }
    throw new Error('unknown test');
  }
  function findN(test, o, target) {
    const lo0 = TESTS[test].min, f = n => power(test, o, n); if (f(lo0) >= target) return lo0;
    let hi = lo0 * 2; while (f(hi) < target) { hi *= 2; if (hi > 5e7) return null }
    let lo = hi / 2; while (hi - lo > 1) { const m = Math.floor((lo + hi) / 2); if (f(m) >= target) hi = m; else lo = m } return hi;
  }
  function findEffect(test, o, n, target) {
    const T = TESTS[test]; let lo, hi, mk;
    if (T.eff === 'p') { const up = o.p2 >= o.p1; lo = 0; hi = up ? 1 - o.p1 : o.p1; mk = x => Object.assign({}, o, { p2: up ? o.p1 + x : o.p1 - x }); hi -= 1e-9 }
    else { lo = 0; hi = T.eff === 'r' ? 0.99999 : T.eff === 'f' ? 6 : 12; mk = x => Object.assign({}, o, { es: x }) }
    if (power(test, mk(hi), n) < target) return null;
    for (let i = 0; i < 70; i++) { const m = (lo + hi) / 2; if (power(test, mk(m), n) < target) lo = m; else hi = m }
    const x = (lo + hi) / 2; return T.eff === 'p' ? mk(x).p2 : x;
  }
  P.power = { power, findN, findEffect, qnorm, qt, tcdf, betai, TESTS };

  /* ---------- UI ---------- */
  function dialog() {
    const opt = Object.entries(TESTS).map(([k, v]) => '<option value="' + k + '">' + v.label + '</option>').join('');
    const row = (cls, html) => '<div class="pwr" data-w="' + cls + '" style="margin-top:7px">' + html + '</div>';
    const inp = (id, v, extra) => '<input class="num" type="number" id="' + id + '" value="' + v + '" step="any" style="width:100%" ' + (extra || '') + '>';
    const two = (a, b) => '<div style="display:flex;gap:8px"><div style="flex:1">' + a + '</div><div style="flex:1">' + b + '</div></div>';
    showPrompt('Power Analysis & Sample Size',
      '<label>Statistical test<br><select id="pwT" style="width:100%">' + opt + '</select></label>'
      + '<div style="margin-top:7px"><label>Solve for<br><select id="pwS" style="width:100%"><option value="n">Sample size (n) for a target power</option><option value="power">Power for a given n</option><option value="eff">Smallest detectable effect for given n and power</option></select></label></div>'
      + row('all', two('Significance level α<br>' + inp('pwA', 0.05, 'min="0.0001" max="0.5"'), '<label>Tails<br><select id="pwSd" style="width:100%"><option value="2">Two-sided</option><option value="1">One-sided</option></select></label>'))
      + row('pw', inp('pwP', 0.8, 'min="0.05" max="0.999"').replace('<input', 'Target power<br><input'))
      + row('n', inp('pwN', 20, 'min="2"').replace('<input', '<span id="pwNL">Sample size n</span><br><input'))
      + row('d', two('Effect size d (Cohen)<br>' + inp('pwD', 0.5, 'min="0"'), '<span class="small">or enter Δ and SD: </span><br>' + '<span style="display:flex;gap:4px"><input class="num" id="pwDl" placeholder="Δ" style="width:50%" inputmode="decimal"><input class="num" id="pwSD" placeholder="SD" style="width:50%" inputmode="decimal"></span>'))
      + row('f', inp('pwF', 0.25, 'min="0"').replace('<input', 'Effect size f (Cohen)<br><input'))
      + row('r', inp('pwR', 0.3, 'min="0" max="0.99"').replace('<input', 'Correlation r under H1<br><input'))
      + row('k', inp('pwK', 3, 'min="2" step="1"').replace('<input', 'Number of groups k<br><input'))
      + row('p', two('Proportion in group 1<br>' + inp('pwP1', 0.5, 'min="0" max="1"'), '<span id="pwP2w">Proportion in group 2<br>' + inp('pwP2', 0.6, 'min="0" max="1"') + '</span>'))
      + '<div class="small" style="margin-top:8px">Benchmarks — d: 0.2 small · 0.5 medium · 0.8 large; f: 0.10 / 0.25 / 0.40; r: 0.1 / 0.3 / 0.5. t-test power uses the exact noncentral t distribution.</div>'
      + '<label style="display:block;margin-top:6px"><input type="checkbox" id="pwW"> Write the power-curve table (n, power) to the worksheet</label>',
      () => { const R = read(); if (!R) return; setTimeout(() => show(R), 30) });
    setTimeout(() => {
      const refresh = () => {
        const t = $('pwT').value, s = $('pwS').value, T = TESTS[t];
        document.querySelectorAll('.pwr').forEach(el => {
          const w = el.dataset.w; let on = true;
          if (w === 'pw') on = s !== 'power'; else if (w === 'n') on = s !== 'n'; else if (w === 'd') on = T.eff === 'd' && s !== 'eff'; else if (w === 'f') on = T.eff === 'f' && s !== 'eff'; else if (w === 'r') on = T.eff === 'r' && s !== 'eff'; else if (w === 'k') on = t === 'anova'; else if (w === 'p') on = T.eff === 'p';
          el.style.display = on ? '' : 'none'
        });
        const p2 = $('pwP2w'); if (p2) p2.style.display = s === 'eff' ? 'none' : '';
        const nl = $('pwNL'); if (nl) nl.textContent = T.per ? 'Sample size per group' : 'Sample size n (pairs / observations)';
      };
      if (!$('pwT')) return;
      $('pwT').onchange = refresh; $('pwS').onchange = refresh; refresh();
    }, 40);
  }
  function read() {
    const t = $('pwT').value, s = $('pwS').value, v = id => parseFloat($(id).value), T = TESTS[t];
    const o = { alpha: v('pwA'), sides: +$('pwSd').value, p1: v('pwP1'), p2: v('pwP2'), k: Math.round(v('pwK')) || 3, es: 0 };
    if (!(o.alpha > 0 && o.alpha < 1)) { setStatus('Power: α must be between 0 and 1.'); return null }
    if (T.eff === 'd') { const dl = v('pwDl'), sd = v('pwSD'); o.es = (isFinite(dl) && isFinite(sd) && sd > 0) ? dl / sd : v('pwD') } else if (T.eff === 'f') o.es = v('pwF'); else if (T.eff === 'r') o.es = v('pwR');
    const R = { t, s, o, wr: $('pwW').checked, target: v('pwP'), n: Math.round(v('pwN')) };
    if (s !== 'eff' && T.eff !== 'p' && !(Math.abs(o.es) > 0)) { setStatus('Power: effect size must be non-zero.'); return null }
    if (T.eff === 'p' && s !== 'eff' && !(o.p1 >= 0 && o.p1 <= 1 && o.p2 >= 0 && o.p2 <= 1 && o.p1 !== o.p2)) { setStatus('Power: enter two different proportions between 0 and 1.'); return null }
    if (T.eff === 'p' && s === 'eff' && !(o.p1 > 0 && o.p1 < 1)) { setStatus('Power: group-1 proportion must be between 0 and 1.'); return null }
    if (s !== 'n' && !(R.n >= T.min)) { setStatus('Power: sample size must be at least ' + T.min + '.'); return null }
    if (s !== 'power' && !(R.target > 0 && R.target < 1)) { setStatus('Power: target power must be between 0 and 1.'); return null }
    if (t === 'anova' && !(o.k >= 2)) { setStatus('Power: ANOVA needs k ≥ 2 groups.'); return null }
    return R;
  }
  function show(R) {
    const { t, s, o } = R, T = TESTS[t], f = P.f, tails = o.sides === 2 ? 'two-sided' : 'one-sided';
    let n = R.n, pw = R.target, es = o.es, headline, o2 = o;
    if (s === 'n') { n = findN(t, o, R.target); if (n === null) return setStatus('Power: required n exceeds 50,000,000 — the effect is too small to detect.'); pw = power(t, o, n); headline = 'Required sample size: <b>' + n + (T.per ? ' per group' : '') + '</b>' + (T.per ? ' (' + n * (t === 'anova' ? o.k : 2) + ' in total)' : '') + ' — achieved power <b>' + f(pw, 4) + '</b> (target ' + R.target + ')' }
    else if (s === 'power') { pw = power(t, o, n); headline = 'Power with n = ' + n + (T.per ? ' per group' : '') + ': <b>' + f(pw, 4) + '</b> (' + f(pw * 100, 2) + ' %) — chance of detecting the effect; Type II error β = ' + f(1 - pw, 4) }
    else {
      const x = findEffect(t, o, n, R.target); if (x === null) return setStatus('Power: no detectable effect reaches that power at this n.');
      if (T.eff === 'p') { o2 = Object.assign({}, o, { p2: x }); headline = 'Smallest detectable proportion in group 2: <b>' + f(x, 4) + '</b> (vs ' + o.p1 + ') at n = ' + n + ' per group and power ' + R.target }
      else { es = x; o2 = Object.assign({}, o, { es: x }); headline = 'Smallest detectable effect size (' + T.eff + '): <b>' + f(x, 4) + '</b> at n = ' + n + (T.per ? ' per group' : '') + ' and power ' + R.target }
    }
    const eff = T.eff === 'p' ? 'p₁ = ' + o2.p1 + ', p₂ = ' + f(o2.p2, 4) : T.eff + ' = ' + f(o2.es, 4);
    const target = s === 'power' ? pw : R.target;
    const ref = Math.max(T.min, n), nl = Math.max(T.min, Math.round(ref * (s === 'n' ? 0.3 : 0.35))), nh = Math.max(nl + 6, Math.round(ref * (s === 'n' ? 2.2 : 2.8))), ns = [], ps = [], steps = Math.min(40, nh - nl);
    for (let i = 0; i <= steps; i++) { const x = Math.round(nl + (nh - nl) * i / steps); if (!ns.length || ns[ns.length - 1] !== x) { ns.push(x); ps.push(power(t, o2, x)) } }
    if (R.wr) { P.addCol('Power n', ns, 'X'); P.addCol('Power (' + T.label.split(' (')[0] + ')', ps) }
    const note = headline + '<br><span class="small">' + T.label + ' · α = ' + o.alpha + ' (' + tails + ') · ' + eff + (t === 'anova' ? ' · k = ' + o.k : '') + '</span>';
    P.chart('Power analysis — ' + T.label, note, {
      type: 'scatter', data: {
        datasets: [
          { type: 'scatter', label: 'Power', data: ns.map((x, i) => ({ x, y: ps[i] })), showLine: true, pointRadius: 0, borderColor: '#1f4e9c', borderWidth: 2, backgroundColor: '#1f4e9c', order: 2 },
          { type: 'scatter', label: 'Target power', data: [{ x: ns[0], y: target }, { x: ns[ns.length - 1], y: target }], showLine: true, pointRadius: 0, borderColor: '#d62828', borderDash: [6, 4], borderWidth: 1.3, order: 3 },
          { type: 'scatter', label: 'Result', data: [{ x: n, y: s === 'power' ? pw : s === 'n' ? pw : R.target }], pointRadius: 7, pointStyle: 'rectRot', backgroundColor: '#2a9d4a', borderColor: '#14532d', order: 1 }]
      },
      options: { plugins: { legend: { labels: { boxWidth: 12, font: { size: 10 } } } }, scales: { x: { type: 'linear', title: { display: true, text: T.per ? 'Sample size per group' : 'Sample size n' } }, y: { min: 0, max: 1, title: { display: true, text: 'Power (1 − β)' } } } }
    });
    setStatus('Power: ' + (s === 'n' ? 'n = ' + n + (T.per ? ' per group' : '') : s === 'power' ? 'power = ' + f(pw, 3) : 'detectable ' + (T.eff === 'p' ? 'p₂ ' : 'effect ') + f(T.eff === 'p' ? o2.p2 : es, 3)) + ' (' + T.label.split(' (')[0] + ', α = ' + o.alpha + ').');
  }
  P.addAfter('aDose', 'aPower', '🔋 Power Analysis & Sample Size…', dialog);
  const b = $('aPower'); if (b) b.insertAdjacentHTML('beforeend', ' <span class="tag">new</span>');
  P.power.open = dialog;
})();
;
/* ===== step 69 (plan C 1/20): Large-data performance — auto decimation (LTTB / min-max), animation off, no point markers & lighter hit-testing for big series; status shows "N pts → shown M" ===== */
(function () {
  if (window.__ps69) return; window.__ps69 = true;
  const BIG = 5000, HUGE = 30000;
  const isNum = v => typeof v === 'number' && isFinite(v);
  function sortedX(d) { let p = -Infinity; for (let i = 0; i < d.length; i++) { const x = d[i] && d[i].x; if (!isNum(x)) return false; if (x < p) return false; p = x } return true }
  function bigSets(chart) { const out = []; (chart.config.data.datasets || []).forEach((ds, i) => { if (Array.isArray(ds.data) && ds.data.length > BIG && ds.data[0] && typeof ds.data[0] === 'object' && !Array.isArray(ds.data[0])) out.push(ds) }); return out }
  /* category line charts hold plain number arrays; when X labels are numeric and sorted, switch to a linear X axis so decimation can work */
  function toLinear(chart) {
    const cfg = chart.config, d = cfg.data, L = d.labels; if (!Array.isArray(L) || L.length <= BIG) return false;
    if (cfg.type !== 'line') return false;
    const dss = d.datasets || []; if (!dss.length || dss.some(ds => !Array.isArray(ds.data) || ds.data.length > L.length || (ds.data.length && typeof ds.data[0] === 'object' && ds.data[0] !== null))) return false;
    const xs = new Float64Array(L.length); let p = -Infinity;
    for (let i = 0; i < L.length; i++) { const v = typeof L[i] === 'number' ? L[i] : parseFloat(L[i]); if (!isFinite(v) || v < p || String(L[i]).trim() === '') return false; xs[i] = v; p = v }
    dss.forEach(ds => { const a = ds.data, o = new Array(a.length); for (let i = 0; i < a.length; i++) { const y = a[i]; o[i] = { x: xs[i], y: (y === null || y === undefined || y !== y) ? NaN : +y } } ds.data = o });
    const sc = cfg.options.scales = cfg.options.scales || {}; sc.x = Object.assign({}, sc.x, { type: 'linear' });
    if (sc.x.ticks) sc.x.ticks = Object.assign({}, sc.x.ticks, { maxTicksLimit: 12 });
    return true;
  }
  const plugin = {
    id: 'psBigData',
    beforeInit(chart) {
      try {
        const conv = toLinear(chart);
        const big = bigSets(chart); if (!big.length) return;
        const total = big.reduce((a, d) => a + d.data.length, 0);
        const o = chart.options; o.animation = false;
        chart._psBig = { total, huge: total > HUGE, sets: big.length, conv };
        const xs = chart.config.options && chart.config.options.scales && chart.config.options.scales.x;
        const lin = !xs || xs.type === 'linear';
        big.forEach(ds => {
          const lineLike = ds.showLine !== false && (chart.config.type === 'line' || chart.config.type === 'scatter');
          if (ds.pointRadius == null || ds.pointRadius > 1.5) { ds.pointRadius = lineLike ? (ds.data.length > HUGE ? 0 : 1) : (ds.data.length > HUGE ? 1.2 : 2) }
          ds.pointHitRadius = Math.min(ds.pointHitRadius || 6, 4); ds.normalized = true; ds.borderWidth = Math.min(ds.borderWidth || 2, 1.5);
          if (lineLike && lin && sortedX(ds.data)) { ds.parsing = false; ds._psDec = true }
        });
        if (big.some(d => d._psDec)) {
          const dc = chart.config.options.plugins = chart.config.options.plugins || {};
          dc.decimation = { enabled: true, algorithm: 'lttb', samples: Math.max(800, Math.round((chart.canvas.clientWidth || 900) * 1.6)), threshold: BIG };
        }
        try { o.interaction.mode = 'nearest'; o.interaction.intersect = false } catch (e) { }
      } catch (e) { console.warn('psBigData', e) }
    },
    afterUpdate(chart) {
      const b = chart._psBig; if (!b || chart._psBigMsg) return; chart._psBigMsg = 1;
      try {
        let shown = 0; chart.data.datasets.forEach((ds, i) => { const m = chart.getDatasetMeta(i); shown += (m.data || []).length });
        const msg = 'Large data mode: ' + b.total.toLocaleString() + ' pts' + (shown && shown < b.total ? ' → drawing ' + shown.toLocaleString() + ' (LTTB decimation keeps the shape)' : '') + ' · animation off';
        if (typeof window.setStatus === 'function') window.setStatus(msg);
      } catch (e) { }
    }
  };
  try { Chart.register(plugin) } catch (e) { console.warn('step69 register', e) }
  window.PSX = window.PSX || {}; window.PSX.bigData = { BIG, HUGE };
})();
