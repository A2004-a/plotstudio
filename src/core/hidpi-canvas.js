/* Sharp custom graphs on high-density screens.
   Custom renderers treat canvas.width / canvas.height as the drawing area in CSS pixels. For those, the real bitmap is
   made devicePixelRatio times larger and the context is scaled to match, so their code does not change.
   While a Chart.js chart owns the canvas, sizes pass straight through (Chart.js does its own scaling).
   window._psRenderScale overrides the ratio during export. */
(function(){
  const D = n => Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, n), W = D('width'), H = D('height');
  window.psHiDpiCanvas = function(c){
    if(!c || c._psHiDpi) return; c._psHiDpi = true;
    let lw = 0, lh = 0, k = 0; /* k = 0: native mode */
    const apply = () => {
      const r = c.parentElement ? c.parentElement.getBoundingClientRect() : {width: lw, height: lh};
      c.style.width = lw + 'px'; c.style.height = lh + 'px';
      /* never wider than its box */
      if(r.width && lw > r.width + 1){ c.style.width = '100%'; c.style.height = 'auto'; }
      c.getContext('2d').setTransform(k, 0, 0, k, 0, 0);
    };
    const enter = () => {
      if(window.Chart && Chart.getChart && Chart.getChart(c)){ k = 0; return false; }
      if(!k){ lw = W.get.call(c); lh = H.get.call(c); }
      k = window._psRenderScale || Math.min(3, Math.max(1, window.devicePixelRatio || 1));
      return true;
    };
    const def = (n, d, get, set) => Object.defineProperty(c, n, {configurable: true, enumerable: true, get: () => k ? get() : d.get.call(c), set: v => { if(!enter()){ d.set.call(c, v); return; } set(Math.max(0, Math.floor(+v || 0))); W.set.call(c, Math.round(lw * k)); H.set.call(c, Math.round(lh * k)); apply(); }});
    def('width', W, () => lw, v => { lw = v; });
    def('height', H, () => lh, v => { lh = v; });
  };
  ['mainChart', 'canvas3d'].forEach(id => psHiDpiCanvas(document.getElementById(id)));
  /* Bold and Italic for graph text: renderers name plain fonts, so the choice is added as the font is set */
  window.psFont = v => { const t = window._psTextStyle; if(!t || !(t.bold || t.italic)) return v; v = String(v); if(t.bold && !/\b(bold|[6-9]00)\b/.test(v)) v = 'bold ' + v; if(t.italic && !/\b(italic|oblique)\b/.test(v)) v = 'italic ' + v; return v; };
  const FP = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'font');
  if(FP && FP.set) Object.defineProperty(CanvasRenderingContext2D.prototype, 'font', {configurable: true, enumerable: true, get: FP.get, set(v){ FP.set.call(this, this.canvas && this.canvas.id === 'mainChart' ? psFont(v) : v); }});
})();
