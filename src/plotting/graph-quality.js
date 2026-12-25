/* Chart.js drawing extras: real box plots, slice percentages, histogram bin edges. All draw through chart.ctx, so SVG and PDF exports include them. */
(function(){
  if(!window.Chart || !Chart.register) return;
  /* when zoomed, label only round values; the exact edge values used to print on top of their neighbours */
  try{ Chart.defaults.scales.linear.ticks.includeBounds = false; }catch(_){}
  const css = n => getComputedStyle(document.body).getPropertyValue(n).trim();
  const ink = () => window._psInkSet ? window._psInkSet().ink : (css('--ink') || '#222');
  const main = c => c.canvas && c.canvas.id === 'mainChart';

  Chart.register({id: 'psBox', afterDatasetsDraw(c){
    if(!main(c)) return;
    c.data.datasets.forEach((d, i) => {
      if(!d._psBox || !c.isDatasetVisible(i)) return;
      const ctx = c.ctx, y = c.scales.y, meta = c.getDatasetMeta(i), a = c.chartArea;
      ctx.save(); ctx.beginPath(); ctx.rect(a.left, a.top, a.right - a.left, a.bottom - a.top); ctx.clip();
      d._psBox.forEach((s, k) => {
        const el = meta.data[k]; if(!el) return;
        const x = el.x, w = el.width, col = d.borderColor[k], Y = v => y.getPixelForValue(v), line = (x0, y0, x1, y1) => { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); };
        ctx.strokeStyle = col; ctx.lineWidth = 1.6; ctx.setLineDash([]);
        line(x, Y(s.q3), x, Y(s.wHi)); line(x, Y(s.q1), x, Y(s.wLo));
        line(x - w * .22, Y(s.wHi), x + w * .22, Y(s.wHi)); line(x - w * .22, Y(s.wLo), x + w * .22, Y(s.wLo));
        ctx.lineWidth = 2.6; line(x - w / 2, Y(s.median), x + w / 2, Y(s.median));
        ctx.lineWidth = 1.4; ctx.strokeStyle = ink(); const my = Y(s.mean); /* mean: open diamond */
        ctx.beginPath(); ctx.moveTo(x, my - 5); ctx.lineTo(x + 5, my); ctx.lineTo(x, my + 5); ctx.lineTo(x - 5, my); ctx.closePath(); ctx.stroke();
        ctx.strokeStyle = col; (s.out.length > 400 ? s.out.filter((_, q) => q % Math.ceil(s.out.length / 400) === 0) : s.out).forEach(v => { ctx.beginPath(); ctx.arc(x, Y(v), 3, 0, 6.2832); ctx.stroke(); });
      });
      ctx.restore();
    });
  }});

  Chart.register({id: 'psSlices', afterDatasetsDraw(c){
    const d = c.data.datasets[0]; if(!main(c) || !d || !d._psPct) return;
    const vals = d.data.map((v, i) => c.getDataVisibility(i) ? Math.abs(+v || 0) : 0), tot = vals.reduce((a, b) => a + b, 0); if(!tot) return;
    const ctx = c.ctx; ctx.save(); ctx.font = '600 11px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    c.getDatasetMeta(0).data.forEach((el, i) => {
      const p = vals[i] / tot, r = el.outerRadius; if(!vals[i] || !r) return;
      const txt = (p >= .1 ? Math.round(p * 100) : (p * 100).toFixed(1)) + '%', mid = (el.startAngle + el.endAngle) / 2, rr = el.innerRadius > 0 ? (el.innerRadius + r) / 2 : r * .72;
      if(p * 6.2832 * rr < ctx.measureText(txt).width + 6 || r < 60) return; /* only where it fits */
      const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(String(d.backgroundColor[i])), lum = m ? .299 * parseInt(m[1], 16) + .587 * parseInt(m[2], 16) + .114 * parseInt(m[3], 16) : 90;
      ctx.fillStyle = lum > 165 ? '#1b2430' : '#ffffff'; ctx.fillText(txt, el.x + Math.cos(mid) * rr, el.y + Math.sin(mid) * rr);
    });
    ctx.restore();
  }});

  /* histogram: print the bin edges under the edges instead of "a–b" under each bar */
  Chart.register({id: 'psHistEdges', beforeInit(c){
    const E = c.config.data && c.config.data._edges; if(!E || !c.canvas || c.canvas.id !== 'mainChart') return;
    const s = c.config.options.scales; s.x.ticks.display = false; c.config.options.layout = {padding: {right: 14}}; s.x.title.padding = {top: 20};
  }, afterDraw(c){
    const E = c.data._edges; if(!E || !main(c)) return;
    const X = c.scales.x, a = c.chartArea, n = E.length - 1, ctx = c.ctx, w = (a.right - a.left) / n;
    ctx.save(); ctx.font = (Chart.defaults.font.size - 1) + 'px ' + Chart.defaults.font.family; ctx.fillStyle = (window._psInkSet ? window._psInkSet().dim : css('--ink-dim')); ctx.strokeStyle = ctx.fillStyle; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.lineWidth = 1;
    const wide = Math.max(...E.map(e => ctx.measureText(String(e)).width)) + 12, step = Math.max(1, Math.ceil(wide / w));
    E.forEach((e, i) => { const x = a.left + i * w; ctx.beginPath(); ctx.moveTo(x, a.bottom); ctx.lineTo(x, a.bottom + 4); ctx.stroke(); if(i % step === 0) ctx.fillText(String(e), x, a.bottom + 7); });
    ctx.restore();
  }});
})();
