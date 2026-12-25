/* Vector PDF export: turns the graph's SVG into PDF drawing operators, so lines stay sharp at any zoom and text stays text.
   psVectorPdf(svgText, {page:'a4'|'letter'|'fit', title, footer}) resolves to a Blob, or null when the graph uses something
   this writer cannot represent exactly (the caller then falls back to a high-resolution picture). */
(function(){
  const N = v => { const s = (+v).toFixed(3); return s.indexOf('.') < 0 ? s : s.replace(/0+$/, '').replace(/\.$/, '') || '0'; };
  const mul = (a, b) => [a[0]*b[0]+a[2]*b[1], a[1]*b[0]+a[3]*b[1], a[0]*b[2]+a[2]*b[3], a[1]*b[2]+a[3]*b[3], a[0]*b[4]+a[2]*b[5]+a[4], a[1]*b[4]+a[3]*b[5]+a[5]];
  const colour = s => { /* computed style colours */
    if(!s || s === 'none' || s === 'transparent') return null;
    const m = /rgba?\(([^)]+)\)/.exec(s); if(!m) return undefined;
    const p = m[1].split(/[\s,\/]+/).map(parseFloat); return {c: p.slice(0, 3).map(v => N(v / 255)).join(' '), a: p.length > 3 ? p[3] : 1};
  };

  /* ---- path data -> m l c h operators (arcs become Bézier curves) ---- */
  function arc(x1, y1, rx, ry, phi, fa, fs, x2, y2){
    if(!rx || !ry) return [[x1, y1, x2, y2, x2, y2]];
    rx = Math.abs(rx); ry = Math.abs(ry); phi *= Math.PI / 180;
    const c = Math.cos(phi), s = Math.sin(phi), dx = (x1-x2)/2, dy = (y1-y2)/2, a = c*dx+s*dy, b = -s*dx+c*dy;
    const l = a*a/(rx*rx) + b*b/(ry*ry); if(l > 1){ rx *= Math.sqrt(l); ry *= Math.sqrt(l); }
    const den = rx*rx*b*b + ry*ry*a*a, q = (fa === fs ? -1 : 1) * Math.sqrt(Math.max(0, den ? (rx*rx*ry*ry - den) / den : 0));
    const cx1 = q*rx*b/ry, cy1 = -q*ry*a/rx, cx = c*cx1 - s*cy1 + (x1+x2)/2, cy = s*cx1 + c*cy1 + (y1+y2)/2;
    const t1 = Math.atan2((b-cy1)/ry, (a-cx1)/rx); let d = Math.atan2((-b-cy1)/ry, (-a-cx1)/rx) - t1;
    if(fs && d < 0) d += 2*Math.PI; if(!fs && d > 0) d -= 2*Math.PI;
    const n = Math.max(1, Math.ceil(Math.abs(d) / (Math.PI/2) - 1e-9)), st = d/n, k = 4/3*Math.tan(st/4), out = [];
    const P = (u, v) => [c*rx*u - s*ry*v + cx, s*rx*u + c*ry*v + cy];
    for(let i = 0; i < n; i++){ const t = t1+i*st, e = t+st, A = P(Math.cos(t)-k*Math.sin(t), Math.sin(t)+k*Math.cos(t)), B = P(Math.cos(e)+k*Math.sin(e), Math.sin(e)-k*Math.cos(e)), E = P(Math.cos(e), Math.sin(e)); out.push([...A, ...B, ...E]); }
    return out;
  }
  function pathOps(d){
    const tk = d.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) || [], o = [];
    let i = 0, cmd = '', x = 0, y = 0, sx = 0, sy = 0, px = 0, py = 0, prev = '';
    const num = () => +tk[i++];
    const cur = (a, b, c, e, X, Y) => { o.push([a, b, c, e, X, Y].map(N).join(' ') + ' c'); px = c; py = e; x = X; y = Y; };
    while(i < tk.length){
      if(/[a-zA-Z]/.test(tk[i])) cmd = tk[i++]; else if(!cmd || /[zZ]/.test(cmd)) return null;
      const r = cmd === cmd.toLowerCase(), C = cmd.toUpperCase(), ox = r ? x : 0, oy = r ? y : 0;
      if(C === 'M'){ x = ox+num(); y = oy+num(); sx = x; sy = y; o.push(N(x)+' '+N(y)+' m'); cmd = r ? 'l' : 'L'; }
      else if(C === 'L'){ x = ox+num(); y = oy+num(); o.push(N(x)+' '+N(y)+' l'); }
      else if(C === 'H'){ x = ox+num(); o.push(N(x)+' '+N(y)+' l'); }
      else if(C === 'V'){ y = oy+num(); o.push(N(x)+' '+N(y)+' l'); }
      else if(C === 'C') cur(ox+num(), oy+num(), ox+num(), oy+num(), ox+num(), oy+num());
      else if(C === 'S'){ const a = /[CS]/.test(prev) ? 2*x-px : x, b = /[CS]/.test(prev) ? 2*y-py : y; cur(a, b, ox+num(), oy+num(), ox+num(), oy+num()); }
      else if(C === 'Q' || C === 'T'){
        let a, b; if(C === 'Q'){ a = ox+num(); b = oy+num(); } else { a = /[QT]/.test(prev) ? 2*x-px : x; b = /[QT]/.test(prev) ? 2*y-py : y; }
        const X = ox+num(), Y = oy+num(); cur(x+2/3*(a-x), y+2/3*(b-y), X+2/3*(a-X), Y+2/3*(b-Y), X, Y); px = a; py = b;
      }
      else if(C === 'A'){ const rx = num(), ry = num(), ph = num(), fa = num(), fs = num(), X = ox+num(), Y = oy+num(); if(X !== x || Y !== y) arc(x, y, rx, ry, ph, fa, fs, X, Y).forEach(b => cur(...b)); x = X; y = Y; }
      else if(C === 'Z'){ o.push('h'); x = sx; y = sy; }
      else return null;
      if(!isFinite(x) || !isFinite(y)) return null;
      prev = C;
    }
    return o.join('\n');
  }
  const poly = (el, close) => { const p = (el.getAttribute('points') || '').trim().split(/[\s,]+/).map(Number); let s = ''; for(let i = 0; i+1 < p.length; i += 2) s += (i ? 'L' : 'M') + p[i] + ' ' + p[i+1]; return s + (close && s ? 'Z' : ''); };
  function shapeD(el){
    const a = n => el[n] && el[n].baseVal ? el[n].baseVal.value : 0;
    switch(el.localName){
      case 'path': return el.getAttribute('d') || '';
      case 'rect': { const x = a('x'), y = a('y'), w = a('width'), h = a('height'), r = Math.min(a('rx') || a('ry'), w/2, h/2);
        return !(w > 0 && h > 0) ? '' : r > 0 ? `M${x+r} ${y}h${w-2*r}a${r} ${r} 0 0 1 ${r} ${r}v${h-2*r}a${r} ${r} 0 0 1 ${-r} ${r}h${2*r-w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2*r-h}a${r} ${r} 0 0 1 ${r} ${-r}z` : `M${x} ${y}h${w}v${h}h${-w}z`; }
      case 'circle': case 'ellipse': { const c = el.localName === 'circle', x = a('cx'), y = a('cy'), rx = c ? a('r') : a('rx'), ry = c ? rx : a('ry'); return rx > 0 && ry > 0 ? `M${x-rx} ${y}a${rx} ${ry} 0 1 0 ${2*rx} 0a${rx} ${ry} 0 1 0 ${-2*rx} 0z` : ''; }
      case 'line': return `M${a('x1')} ${a('y1')}L${a('x2')} ${a('y2')}`;
      case 'polyline': return poly(el, false);
      case 'polygon': return poly(el, true);
    }
    return null;
  }

  /* ---- text: WinAnsi Helvetica, with Greek and maths from the built-in Symbol font ---- */
  const WIN = {'€':0x80,'…':0x85,'‘':0x91,'’':0x92,'“':0x93,'”':0x94,'•':0x95,'–':0x96,'—':0x97,'™':0x99,'\u00a0':32,'\u2009':32,'\u202f':32};
  const SYM = {'−':0x2d,'≤':0xa3,'≥':0xb3,'∞':0xa5,'→':0xae,'←':0xac,'↑':0xad,'↓':0xaf,'√':0xd6,'≈':0xbb,'≠':0xb9,'∑':0xe5,'∫':0xf2,'∂':0xb6,'◇':0xe0,'◊':0xe0,'·':0xd7,'∆':0x44,'∇':0xd1};
  'αa βb χc δd εe φf γg ηh ιi κk λl μm νn οo πp θq ρr σs τt υu ωw ξx ψy ζz ΑA ΒB ΧC ΔD ΕE ΦF ΓG ΗH ΙI ΚK ΛL ΜM ΝN ΟO ΠP ΘQ ΡR ΣS ΤT ΥU ΩW ΞX ΨY ΖZ'.split(' ').forEach(p => { SYM[p[0]] = p.charCodeAt(1); });
  const SUP = {'⁰':'0','⁴':'4','⁵':'5','⁶':'6','⁷':'7','⁸':'8','⁹':'9','⁻':'−','⁺':'+'}, SUB = {}; '₀₁₂₃₄₅₆₇₈₉'.split('').forEach((c, i) => { SUB[c] = String(i); });
  function glyph(ch){
    let k = 1, up = 0; if(SUP[ch]){ ch = SUP[ch]; k = .66; up = .36; } else if(SUB[ch]){ ch = SUB[ch]; k = .66; up = -.14; }
    const c = ch.charCodeAt(0);
    if(ch.length === 1 && ((c >= 32 && c < 127) || (c > 160 && c < 256))) return {f: 0, c, k, up};
    if(WIN[ch] !== undefined) return {f: 0, c: WIN[ch], k, up};
    if(SYM[ch] !== undefined) return {f: 1, c: SYM[ch], k, up};
    return null;
  }

  async function deflate(u8){
    if(typeof CompressionStream !== 'function') return null;
    try{ return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer()); }catch(_){ return null; }
  }
  const bytes = s => { const a = new Uint8Array(s.length); for(let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i) & 255; return a; };
  const loadImg = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

  async function convert(root, W, H, opts){
    const gs = new Map(), fonts = new Map(), imgs = [], out = [];
    const alpha = (a, ca) => { const k = N(a) + ' ' + N(ca); if(!gs.has(k)) gs.set(k, 'G' + gs.size); return '/' + gs.get(k) + ' gs\n'; };
    const font = (sym, bold, it) => { const n = sym ? 'Symbol' : 'Helvetica' + (bold || it ? '-' : '') + (bold ? 'Bold' : '') + (it ? 'Oblique' : ''); if(!fonts.has(n)) fonts.set(n, 'F' + fonts.size); return '/' + fonts.get(n); };
    const matOf = m => [m.a, m.b, m.c, m.d, m.e, m.f], cm = m => m.map(N).join(' ') + ' cm\n';
    const gradOf = s => { const m = /url\(["']?#([^"')]+)/.exec(s || ''); return m ? root.querySelector('[id="' + m[1] + '"]') : null; };
    const base = root.getScreenCTM().inverse();
    const local = el => matOf(base.multiply(el.getScreenCTM()));

    async function walk(el, op){
      const tag = el.localName;
      if(['defs', 'title', 'desc', 'style', 'metadata', 'clipPath', 'linearGradient', 'radialGradient'].includes(tag)) return true;
      const st = getComputedStyle(el); if(st.display === 'none' || st.visibility === 'hidden') return true;
      op *= +st.opacity;
      if(['g', 'svg', 'a'].includes(tag)){
        const clip = gradOf(el.getAttribute('clip-path'));
        if(clip){ out.push('q\n'); const m = local(el);
          let d = ''; for(const c of clip.children){ const cd = shapeD(c); if(cd === null) return false; const tr = c.transform && c.transform.baseVal.consolidate(), cmx = tr ? mul(m, matOf(tr.matrix)) : m, p = pathOps(cd); if(p === null) return false; const iv = new DOMMatrix(cmx).inverse(); d += cm(cmx) + p + '\n' + cmInv(iv); }
          out.push(d + 'W n\n'); }
        for(const c of el.children) if(!await walk(c, op)) return false;
        if(clip) out.push('Q\n');
        return true;
      }
      if(tag === 'text') return text(el, st, op);
      if(tag === 'image'){
        const im = await loadImg(el.getAttribute('href') || el.getAttributeNS('http://www.w3.org/1999/xlink', 'href')), c = document.createElement('canvas');
        const up = st.imageRendering === 'pixelated' && im.naturalWidth < 600 ? Math.ceil(600 / im.naturalWidth) : 1;
        c.width = im.naturalWidth * up; c.height = im.naturalHeight * up; const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(im, 0, 0, c.width, c.height);
        const px = x.getImageData(0, 0, c.width, c.height).data; for(let i = 3; i < px.length; i += 4) if(px[i] < 250) return false; /* see-through pictures: use the fallback */
        const n = imgs.push({w: c.width, h: c.height, data: bytes(atob(c.toDataURL('image/jpeg', .96).split(',')[1]))}) - 1, a = k => el[k].baseVal.value;
        out.push('q\n' + alpha(op, op) + cm(local(el)) + cm([a('width'), 0, 0, -a('height'), a('x'), a('y') + a('height')]) + '/I' + n + ' Do\nQ\n');
        return true;
      }
      const d = shapeD(el); if(d === null) return false; if(!d) return true;
      const p = pathOps(d); if(p === null) return false;
      const fill = colour(st.fill), stroke = colour(st.stroke), lw = parseFloat(st.strokeWidth);
      if(fill === undefined){ /* linear gradient: fine strips clipped to the shape */
        const g = gradOf(st.fill); if(!g || g.localName !== 'linearGradient' || g.getAttribute('gradientUnits') !== 'userSpaceOnUse') return false;
        const v = k => g[k].baseVal.value, x1 = v('x1'), y1 = v('y1'), dx = v('x2')-x1, dy = v('y2')-y1, L = Math.hypot(dx, dy); if(!L) return true;
        const cs = document.createElement('canvas'); cs.width = 256; cs.height = 1; const cx = cs.getContext('2d'), lg = cx.createLinearGradient(0, 0, 256, 0);
        for(const s of g.children){ const ss = getComputedStyle(s); if(+ss.stopOpacity < 1) return false; lg.addColorStop(Math.min(1, Math.max(0, s.offset.baseVal)), ss.stopColor); }
        cx.fillStyle = lg; cx.fillRect(0, 0, 256, 1); const q = cx.getImageData(0, 0, 256, 1).data, big = 1e4; let s = 'q\n' + alpha(op * +st.fillOpacity, 1) + cm(local(el)) + p + '\nW n\n' + cm([dx/L, dy/L, -dy/L, dx/L, x1, y1]);
        for(let i = 0; i < 256; i++) s += [0, 1, 2].map(k => N(q[i*4+k]/255)).join(' ') + ' rg ' + N(i ? i*L/256 : -big) + ' ' + -big + ' ' + N(i === 0 ? big + L : (i === 255 ? big : L - i*L/256)) + ' ' + 2*big + ' re f\n';
        out.push(s + 'Q\n');
      }
      const doFill = fill && fill.a * +st.fillOpacity > 0 && el.localName !== 'line', doStroke = stroke && lw > 0 && stroke.a * +st.strokeOpacity > 0;
      if(stroke === undefined) return false;
      if(!doFill && !doStroke) return true;
      let s = 'q\n' + alpha(op * (fill ? fill.a : 1) * +st.fillOpacity, op * (stroke ? stroke.a : 1) * +st.strokeOpacity) + cm(local(el));
      if(doFill) s += fill.c + ' rg\n';
      if(doStroke){ s += stroke.c + ' RG ' + N(lw) + ' w ' + ({round: 1, square: 2}[st.strokeLinecap] || 0) + ' J ' + ({round: 1, bevel: 2}[st.strokeLinejoin] || 0) + ' j ' + N(Math.max(1, +st.strokeMiterlimit || 4)) + ' M\n';
        if(st.strokeDasharray && st.strokeDasharray !== 'none') s += '[' + st.strokeDasharray.split(/[\s,]+/).map(v => N(parseFloat(v))).join(' ') + '] ' + N(parseFloat(st.strokeDashoffset) || 0) + ' d\n'; }
      const eo = st.fillRule === 'evenodd' ? '*' : '';
      out.push(s + p + '\n' + (doFill && doStroke ? 'B' + eo : doFill ? 'f' + eo : 'S') + '\nQ\n');
      return true;
    }
    const cmInv = iv => cm([iv.a, iv.b, iv.c, iv.d, iv.e, iv.f]);

    /* the browser places every character (anchors, superscripts, rotation included); we only copy the positions */
    function text(el, st0, op){
      const m = local(el); let idx = 0, s = '';
      const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for(let t = w.nextNode(); t; t = w.nextNode()){
        const st = getComputedStyle(t.parentElement), size = parseFloat(st.fontSize), fill = colour(st.fill), halo = colour(st.stroke);
        if(fill === undefined || halo === undefined) return false;
        const bold = +st.fontWeight >= 600, it = st.fontStyle !== 'normal';
        for(const ch of t.data){
          if(idx >= el.getNumberOfChars()) break;
          const pos = el.getStartPositionOfChar(idx), rot = el.getRotationOfChar(idx) * Math.PI / 180; idx += ch.length;
          if(/\s/.test(ch)) continue;
          const g = glyph(ch); if(!g) return false;
          if(!fill && !halo) continue;
          const z = size * g.k, c = Math.cos(rot), n = Math.sin(rot);
          s += (fill ? alpha(op * fill.a * +st.fillOpacity, 1) + fill.c + ' rg 0 Tr ' : alpha(1, op * halo.a * +st.strokeOpacity) + halo.c + ' RG ' + N(parseFloat(st.strokeWidth) || 1) + ' w 1 j 1 Tr ') + font(g.f, bold, it) + ' ' + N(z) + ' Tf ' + [c, n, n, -c, pos.x, pos.y - g.up*size].map(N).join(' ') + ' Tm <' + g.c.toString(16).padStart(2, '0') + '> Tj\n';
        }
      }
      if(s) out.push('q\n' + cm(m) + 'BT\n' + s + 'ET\nQ\n');
      return true;
    }

    /* page geometry */
    const fit = opts.page === 'fit', A = opts.page === 'letter' ? [612, 792] : [595.28, 841.89], land = W >= H*0.9;
    const pw = fit ? W*.75 : land ? A[1] : A[0], ph = fit ? H*.75 : land ? A[0] : A[1], M = fit ? 0 : 36, foot = opts.footer && !fit ? 22 : 0;
    const k = Math.min((pw-2*M)/W, (ph-2*M-foot)/H), x0 = (pw-W*k)/2, y0 = M + foot + (ph-2*M-foot-H*k)/2;
    out.push('q\n' + cm([k, 0, 0, -k, x0, y0 + H*k]));
    if(!await walk(root, 1)) return null;
    out.push('Q\n');
    if(foot){ const f = [...opts.footer].map(glyph).filter(g => g && !g.f); out.push('BT 0.4 g ' + font(0, false, false) + ' 8 Tf ' + M + ' ' + (M-4) + ' Td <' + f.map(g => g.c.toString(16).padStart(2, '0')).join('') + '> Tj ET\n'); }

    /* file */
    const parts = [], off = []; let len = 0; const push = u => { parts.push(u); len += u.length; }, str = s => push(bytes(s));
    const obj = (n, head, data) => { off[n] = len; str(n + ' 0 obj\n' + head); if(data){ str('\nstream\n'); push(data); str('\nendstream'); } str('\nendobj\n'); };
    const raw = bytes(out.join('')), z = await deflate(raw), fl = [...fonts], base0 = 5, F = i => base0 + i, I = i => base0 + fl.length + i;
    const utf16 = s => 'FEFF' + [...Array(s.length)].map((_, i) => s.charCodeAt(i).toString(16).padStart(4, '0')).join('');
    str('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
    obj(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + N(pw) + ' ' + N(ph) + '] /Group << /S /Transparency /CS /DeviceRGB >> /Contents 4 0 R /Resources << /Font << ' + fl.map(([, id], i) => '/' + id + ' ' + F(i) + ' 0 R').join(' ') + ' >> /ExtGState << ' + [...gs].map(([v, id]) => '/' + id + ' << /ca ' + v.split(' ')[0] + ' /CA ' + v.split(' ')[1] + ' >>').join(' ') + ' >> /XObject << ' + imgs.map((_, i) => '/I' + i + ' ' + I(i) + ' 0 R').join(' ') + ' >> >> >>');
    obj(4, '<< /Length ' + (z || raw).length + (z ? ' /Filter /FlateDecode' : '') + ' >>', z || raw);
    fl.forEach(([n], i) => obj(F(i), '<< /Type /Font /Subtype /Type1 /BaseFont /' + n + (n === 'Symbol' ? '' : ' /Encoding /WinAnsiEncoding') + ' >>'));
    imgs.forEach((im, i) => obj(I(i), '<< /Type /XObject /Subtype /Image /Width ' + im.w + ' /Height ' + im.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + im.data.length + ' >>', im.data));
    const inf = base0 + fl.length + imgs.length; obj(inf, '<< /Title <' + utf16(opts.title || 'Graph') + '> /Creator (PlotStudio) >>');
    const xr = len; str('xref\n0 ' + (inf+1) + '\n0000000000 65535 f \n' + off.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<< /Size ' + (inf+1) + ' /Root 1 0 R /Info ' + inf + ' 0 R >>\nstartxref\n' + xr + '\n%%EOF\n');
    return new Blob(parts, {type: 'application/pdf'});
  }

  window.psVectorPdf = async function(svg, opts){
    if(!svg || !window.DOMMatrix) return null;
    const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;overflow:hidden;opacity:0;pointer-events:none';
    try{
      const doc = new DOMParser().parseFromString(svg, 'image/svg+xml'); if(doc.querySelector('parsererror')) return null;
      const root = document.importNode(doc.documentElement, true), vb = root.viewBox && root.viewBox.baseVal, W = (vb && vb.width) || root.width.baseVal.value, H = (vb && vb.height) || root.height.baseVal.value;
      if(!(W > 0 && H > 0)) return null;
      root.setAttribute('width', W); root.setAttribute('height', H); root.style.cssText = 'display:block;max-width:none;max-height:none;font-family:Helvetica,Arial,sans-serif';
      /* measure with the metrics the PDF will use */
      root.querySelectorAll('text,tspan').forEach(t => { t.style.fontFamily = 'Helvetica, Arial, sans-serif'; t.style.whiteSpace = 'pre'; /* keeps character positions and text in step */ if(+getComputedStyle(t).fontWeight > 400) t.style.fontWeight = 700; });
      box.appendChild(root); document.body.appendChild(box);
      return await convert(root, W, H, opts || {});
    }catch(e){ console.warn('Vector PDF not possible, using a picture:', e && e.message); return null; }
    finally{ box.remove(); }
  };
  /* the current graph as a vector PDF */
  window.psGraphPdf = o => (window.PSExport && PSExport.hasGraph()) ? psVectorPdf(PSExport.buildSvgString({bg: (o && o.bg) || '#ffffff', title: !o || o.title !== false, legend: o && o.legend}), Object.assign({page: 'a4', title: ((document.getElementById('chartTitle') || {}).value || '').trim()}, o && {page: o.page || 'a4', footer: o.footer})) : Promise.resolve(null);
})();
