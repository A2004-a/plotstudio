/* Smart tools: sensible column defaults in dialogs, Chart Gallery with recommendations, Fill by Example, Data Health Check. */
(function(){
  const $ = id => document.getElementById(id), esc = s => window.psEsc ? psEsc(String(s)) : String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const say = t => { try{ setStatus(t); }catch(_){} };
  const label = c => c.longName && c.longName !== c.name ? c.name + ' · ' + c.longName : c.name;
  const txt = v => String(v ?? '').trim();
  const STRICT = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;
  const filled = c => c.values.slice(0, numRows).map(txt).filter(v => v !== '');

  /* ---------- column pickers: do not start on the X column ---------- */
  const isText = c => { const f = filled(c).slice(0, 200); return f.length > 0 && f.filter(v => STRICT.test(v)).length < f.length / 2; };
  window.psSmartPickers = root => {
    if(!columns || columns.length < 2 || !columns[0] || columns[0].type !== 'X') return;
    const picks = [...root.querySelectorAll('select')].filter(s => {
      const o = [...s.options].filter(x => /^\d+$/.test(x.value)); /* a list of every column, maybe with extra choices */
      return o.length >= columns.length && columns.every((c, i) => { const t = o.find(x => +x.value === i); return t && t.textContent.trim().startsWith(c.name); });
    });
    const f = window.selFocus || window.selAnchor, ys = columns.map((c, i) => i).filter(i => columns[i].type === 'Y' && filled(columns[i]).length && !isText(columns[i]));
    if(!ys.length) return;
    /* tick lists that name every column: leave the X column out when enough others remain */
    const lists = {}; root.querySelectorAll('input[type=checkbox]').forEach(b => { if(/^\d+$/.test(b.value)) (lists[b.className || b.name || b.closest('div')?.className || ''] ||= []).push(b); });
    Object.values(lists).forEach(l => { if(l.length < 3 || !l.every(b => columns[+b.value] && (b.closest('label') || b.parentNode).textContent.trim().startsWith(columns[+b.value].name))) return; const of = i => l.find(b => +b.value === i); const on = l.filter(b => b.checked); if(!on.some(b => columns[+b.value].type === 'X')) return; const keep = on.filter(b => ys.includes(+b.value)), rest = ys.filter(i => of(i) && !of(i).checked); if(keep.length + rest.length < 2) return; on.forEach(b => { if(columns[+b.value].type === 'X') b.checked = false; }); while(keep.length < 2){ const b = of(rest.shift()); b.checked = true; keep.push(b); } });
    /* tools that compare two measurements never mean "the X column" */
    const title = ($('promptTitle') || {}).textContent || '', twin = root.id === 'promptBody' && /permutation|bland|passing|deming|concordance|cliff|effect size|hodges|steel|chi-square test|pairwise (difference|columns)/i.test(title);
    if(f && ys.includes(f.ci)) ys.unshift(...ys.splice(ys.indexOf(f.ci), 1));
    const used = new Set(picks.filter(s => s.value !== '0').map(s => +s.value)), cats = columns.map((c, i) => i).filter(i => isText(columns[i]) && filled(columns[i]).length);
    if(twin && picks.some(s => s.value !== '' && columns[+s.value] && columns[+s.value].type === 'X')) used.clear();
    picks.forEach(s => {
      if(twin){ if(s.value === '' || +s.value < 0 || !columns[+s.value]) return; } else if(s.value !== '0' || s.options[s.selectedIndex].defaultSelected && picks.length > 1 && s === picks[0] && picks.some(q => q.value !== '0')) return; /* X, Y pairs are already right */
      /* the words just before the list */
      let lab = '', n = s; while(n && lab.trim().length < 3 && n !== root){ let p = n.previousSibling; while(p && lab.trim().length < 3){ if(!(p.querySelector && p.querySelector('select')) && p.nodeName !== 'SELECT') lab = p.textContent + ' ' + lab; else break; p = p.previousSibling; } n = n.parentNode; }
      if(!twin && /\bX\b|time|independent|dose|concentration|\bsort/i.test(lab)) return;
      const pool = (twin ? /factor|group col|group by|categor/i : /factor|group|categor|subject|label|class|by\b/i).test(lab) && cats.length ? cats : ys, next = pool.find(i => !used.has(i));
      if(next === undefined) return;
      s.value = String(next); used.add(next); s.dispatchEvent(new Event('change', {bubbles: true}));
    });
  };

  /* ---------- shared sheet ---------- */
  function sheet(id, title, body, foot){
    const old = $(id); if(old) old.remove();
    const back = document.activeElement, ov = document.createElement('div'); ov.id = id; ov.className = 'st-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', title);
    ov.innerHTML = '<div class="st-box"><header><h3>' + title + '</h3><button type="button" class="st-x" aria-label="Close">✕</button></header><div class="st-body">' + body + '</div>' + (foot ? '<footer>' + foot + '</footer>' : '') + '</div>';
    document.body.appendChild(ov);
    const close = () => { ov.remove(); document.removeEventListener('keydown', key, true); if(back && back.isConnected) try{ back.focus(); }catch(_){} };
    const key = e => {
      if(e.key === 'Escape'){ e.stopPropagation(); close(); }
      else if(e.key === 'Tab'){ const f = [...ov.querySelectorAll('button,input,select,textarea')].filter(x => !x.disabled && x.offsetParent); if(!f.length) return; const i = f.indexOf(document.activeElement); if(e.shiftKey && i <= 0){ e.preventDefault(); f[f.length-1].focus(); } else if(!e.shiftKey && i === f.length-1){ e.preventDefault(); f[0].focus(); } }
    };
    document.addEventListener('keydown', key, true);
    ov.querySelector('.st-x').onclick = close; ov.addEventListener('mousedown', e => { if(e.target === ov) close(); });
    return {ov, close, q: s => ov.querySelector(s)};
  }

  /* ---------- Chart Gallery ---------- */
  const ax = '<path class="a" d="M8 6v38h58"/>', L = (d, c) => '<path class="l ' + (c || '') + '" d="' + d + '"/>', B = (x, y, w, h, c) => '<rect class="f ' + (c || '') + '" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '"/>', D = (x, y, r, c) => '<circle class="f ' + (c || '') + '" cx="' + x + '" cy="' + y + '" r="' + (r || 2.4) + '"/>';
  const grid = (n, m, fn) => { let s = ''; for(let i = 0; i < n; i++) for(let j = 0; j < m; j++) s += fn(i, j); return s; };
  const pts = [[14,36],[20,30],[25,33],[31,24],[37,27],[43,18],[50,20],[57,11]], dots = pts.map(p => D(p[0], p[1])).join('');
  const bell = (x, y, w, h) => `M${x} ${y}C${x+w*.3} ${y} ${x+w*.33} ${y-h} ${x+w*.5} ${y-h}S${x+w*.7} ${y} ${x+w} ${y}`;
  const slice = (a, b, r0, c) => { const p = (r, t) => (37 + r*Math.cos(t)).toFixed(1) + ' ' + (25 + r*Math.sin(t)).toFixed(1); return '<path class="f ' + c + '" d="M' + p(r0, a) + 'L' + p(19, a) + 'A19 19 0 ' + (b-a > Math.PI ? 1 : 0) + ' 1 ' + p(19, b) + 'L' + p(r0, b) + (r0 ? 'A' + r0 + ' ' + r0 + ' 0 ' + (b-a > Math.PI ? 1 : 0) + ' 0 ' + p(r0, a) : '') + 'Z"/>'; };
  const rings = '<circle class="g" cx="37" cy="25" r="19"/><circle class="g" cx="37" cy="25" r="11"/>', cube = '<path class="a" d="M14 34l20 10 26-10M14 34V14M14 14l24-9 22 8v21M34 44V24M14 14l20 10 26-11"/>';
  const box = (x, y, h, c) => L(`M${x+5} ${y-6}v${h+12}M${x+1} ${y-6}h8M${x+1} ${y+h+6}h8`, c) + B(x, y, 10, h, 'o ' + c) + L(`M${x} ${y+h*.45}h10`, c);
  const ICON = {
    volcano: ax + [[14,14],[19,20],[17,10],[23,26]].map(p => D(...p,2.4,'b')).join('') + [[58,12],[54,20],[60,18],[51,26]].map(p => D(...p,2.4)).join('') + [[30,36],[34,40],[38,39],[42,36],[36,33],[32,40],[40,41]].map(p => D(...p,2,'o')).join(''), clustermap: L('M8 16h6v10H8M14 21h4v15H8M18 28h3') + [0,1,2,3].map(r => [0,1,2,3].map(c => B(24+c*10, 8+r*9, 9, 8, ['','o','b o','b'][(r*3+c*2+(r>1?1:0))%4])).join('')).join(''),
    line: ax + L('M10 36L20 22 31 28 42 13 53 19 64 9') + L('M10 40L20 36 31 37 42 30 53 31 64 25', 'b'), scatter: ax + dots, lineMarkers: ax + L('M12 36L24 24 36 28 48 13 61 18') + [[12,36],[24,24],[36,28],[48,13],[61,18]].map(p => D(...p)).join(''),
    step: ax + L('M10 38h11V28h11v5h11V17h11v-7h10'), area: ax + '<path class="f o" d="M9 43V32L22 18 36 27 50 11 65 20V43Z"/>' + L('M9 32L22 18 36 27 50 11 65 20'), bar: ax + B(13,24,8,19) + B(25,14,8,29) + B(37,30,8,13) + B(49,19,8,24), barh: ax + B(9,9,34,6) + B(9,19,48,6) + B(9,29,22,6),
    stackedBar: ax + B(14,28,9,15) + B(14,18,9,10,'b') + B(30,22,9,21) + B(30,9,9,13,'b') + B(46,32,9,11) + B(46,20,9,12,'b'), pie: slice(-1.57,.7,0,'') + slice(.7,2.9,0,'b') + slice(2.9,4.71,0,'c'), doughnut: slice(-1.57,.7,10,'') + slice(.7,2.9,10,'b') + slice(2.9,4.71,10,'c'),
    polar: rings + slice(-1.57,-.3,0,'o') + '<path class="f b o" d="M37 25L48 21A12 12 0 0 1 35 37Z"/><path class="f c o" d="M37 25L34 40A15 15 0 0 1 37 10Z"/>', radar: '<path class="g" d="M37 5l19 14-7 22H25L18 19ZM37 25V5M37 25l19-6M37 25l12 16M37 25L25 41M37 25L18 19"/><path class="f o" d="M37 10l13 11-4 16-15 0-8-16Z"/>' + L('M37 10l13 11-4 16-15 0-8-16Z'), 'ternary-ish': '<path class="g" d="M37 5L60 43H14ZM25 24h24M20 34h34"/><path class="f o" d="M37 14L50 38 24 34Z"/>' + L('M37 14L50 38 24 34Z'),
    bubble: ax + D(19,32,4,'o') + D(32,22,7,'o') + D(47,29,5,'o b') + D(56,15,8,'o'), box: ax + box(15,18,14,'') + box(32,14,18,'b') + box(49,22,12,'c'), histogram: ax + [8,18,30,34,24,12,5].map((h, i) => B(11+i*7.5, 43-h, 7, h)).join(''), qq: ax + L('M11 41L63 9','b') + [[14,41],[21,35],[28,31],[35,26],[42,21],[50,17],[59,8]].map(p => D(...p)).join(''),
    errorbar: ax + '<rect class="f o" x="9" y="16" width="56" height="16"/>' + L('M9 24h56','d') + dots, errorbarPerPoint: ax + [[16,32],[28,24],[40,27],[53,14]].map(p => L(`M${p[0]} ${p[1]-7}v14M${p[0]-3} ${p[1]-7}h6M${p[0]-3} ${p[1]+7}h6`) + D(...p)).join(''),
    scatter3d: cube + D(24,28) + D(32,18) + D(41,30) + D(48,20) + D(38,12), surface3d: '<path class="f o" d="M10 32C20 14 27 12 37 22S53 14 64 24L48 40C40 28 32 44 24 42Z"/>' + L('M10 32C20 14 27 12 37 22S53 14 64 24M17 37C26 20 32 20 40 30S52 22 57 31M24 42C32 44 40 28 48 40M10 32L24 42M37 22L40 30M64 24L48 40'), contour: '<rect class="a" x="8" y="6" width="58" height="38"/>' + L('M16 26C16 10 34 12 40 14S60 20 54 30 34 42 26 38 16 34 16 26Z') + L('M23 26C23 17 34 18 38 19S50 23 46 29 34 35 29 33 23 30 23 26Z','b') + L('M31 26c0-4 9-3 9 0s-9 4-9 0Z','c'),
    heatmap: grid(6, 4, (i, j) => '<rect class="f" style="opacity:' + (.18 + ((i*7+j*5)%9)/11).toFixed(2) + '" x="' + (9+i*9.5) + '" y="' + (6+j*9.5) + '" width="8.6" height="8.6"/>'), violin: ax + '<path class="f o" d="M22 7C27 16 31 20 29 26S24 36 22 42C20 36 17 32 15 26S17 16 22 7Z"/><path class="f b o" d="M48 10C51 18 58 22 56 29S50 36 48 41C46 36 42 35 40 29S45 18 48 10Z"/>', raincloud: ax + '<path class="f o" d="M10 24C18 24 20 8 34 8S52 24 64 24Z"/>' + B(24,28,22,5,'o b') + [16,24,31,36,44,53].map((x, i) => D(x, 39-(i%2)*2, 1.5)).join(''),
    waterfall: ax + B(12,32,8,11) + B(23,22,8,10) + B(34,15,8,7) + B(45,15,8,9,'b') + B(56,24,8,19,'c'), panels: '<rect class="a" x="8" y="5" width="58" height="17"/><rect class="a" x="8" y="27" width="58" height="17"/>' + L('M10 18L22 10 34 15 48 8 64 13') + L('M10 32L22 40 34 33 48 38 64 31','b'), pareto: ax + B(11,16,9,27) + B(22,25,9,18) + B(33,32,9,11) + B(44,37,9,6) + L('M15 22L27 14 38 10 49 8 63 7','b'), ecdf: ax + L('M9 43h7V34h9v-6h6V18h10V12h9V8h16'),
    kde: ax + '<path class="f o" d="' + bell(10,43,40,32) + 'Z"/><path class="f b o" d="' + bell(26,43,38,24) + 'Z"/>' + L(bell(10,43,40,32)) + L(bell(26,43,38,24),'b'), ridge: [18,30,42].map((y, i) => '<path class="f o ' + ['','b','c'][i] + '" d="' + bell(10+i*6,y,42,15) + 'Z"/>' + L(bell(10+i*6,y,42,15), ['','b','c'][i])).join(''), lollipop: ax + [[15,18],[26,28],[37,11],[48,24],[59,15]].map(p => L(`M${p[0]} 43V${p[1]}`) + D(p[0],p[1],3)).join(''), dumbbell: ax + [[16,40,12],[24,56,22],[14,33,32]].map(p => '<path class="g" d="M' + p[0] + ' ' + p[2] + 'H' + p[1] + '"/>' + D(p[0],p[2],3) + D(p[1],p[2],3,'b')).join(''),
    polarline: rings + L('M37 25C40 10 54 14 50 25S34 44 28 34 30 24 37 25'), windrose: rings + [0,1,2,3,4,5,6,7].map(i => { const a = i*.785, r = [16,9,12,6,10,17,8,12][i]; return `<path class="f ${i%2?'b':''}" d="M37 25L${(37+r*Math.cos(a-.25)).toFixed(1)} ${(25+r*Math.sin(a-.25)).toFixed(1)}L${(37+r*Math.cos(a+.25)).toFixed(1)} ${(25+r*Math.sin(a+.25)).toFixed(1)}Z"/>`; }).join(''), candle: ax + [[14,20,14,''],[26,14,12,''],[38,18,15,'b'],[51,10,13,'']].map(p => L(`M${p[0]+3} ${p[1]-5}v${p[2]+10}`, p[3]) + B(p[0],p[1],6.5,p[2],p[3])).join(''),
    hexbin: grid(6, 4, (i, j) => { const x = 14+i*9+(j%2)*4.5, y = 11+j*8.5; return '<path class="f" style="opacity:' + Math.max(.12, 1-Math.hypot(x-38, y-24)/26).toFixed(2) + `" d="M${x} ${y-4.6}l4 2.3v4.6l-4 2.3-4-2.3v-4.6Z"/>`; }), parallel: '<path class="a" d="M12 6v38M30 6v38M47 6v38M64 6v38"/>' + L('M12 12L30 34 47 16 64 28') + L('M12 34L30 14 47 36 64 12','b') + L('M12 24L30 26 47 24 64 40','c'), treemap: B(8,6,28,38) + B(37.5,6,28,20,'b') + B(37.5,27.5,16,16.5,'c') + B(55,27.5,10.5,16.5,'o')
  };
  const GROUPS = [
    ['Trends over X', ['line','lineMarkers','step','area','panels','candle']], ['Relationships', ['scatter','bubble','hexbin','volcano','errorbar','errorbarPerPoint','contour','surface3d','scatter3d']], ['Distributions', ['histogram','kde','box','violin','raincloud','ridge','ecdf','qq']],
    ['Compare categories', ['bar','barh','stackedBar','lollipop','dumbbell','pareto','waterfall','radar','ternary-ish']], ['Parts of a whole', ['pie','doughnut','treemap','polar']], ['Many variables & direction', ['heatmap','clustermap','parallel','polarline','windrose']]
  ];
  function shape(){ /* facts about the plotted columns */
    const xi = +($('xColSelect') || {}).value || 0, X = columns[xi], ticked = [...document.querySelectorAll('.ycheck:checked')].map(c => +c.value), ys = (ticked.length ? ticked : columns.map((c, i) => i).filter(i => i !== xi)).filter(i => columns[i] && filled(columns[i]).length && !isText(columns[i]));
    const xv = X ? X.values.slice(0, numRows).map(txt) : [], n = Math.max(0, ...ys.map(i => filled(columns[i]).length)), date = X && window.psParseDateTime ? xv.filter(Boolean).slice(0, 30).every(v => !STRICT.test(v) && psParseDateTime(v)) && xv.some(Boolean) : false, text = !!X && isText(X) && !date;
    const xn = xv.map(parseFloat).filter(isFinite); let sorted = xn.length > 1; for(let i = 1; i < xn.length && sorted; i++) if(xn[i] <= xn[i-1]) sorted = false;
    const v0 = ys.length ? columns[ys[0]].values.slice(0, numRows).map(parseFloat).filter(isFinite) : [];
    return {xi, X, ys, n, date, text, sorted, positive: v0.length > 0 && v0.every(v => v >= 0), names: ys.map(i => label(columns[i]).toLowerCase())};
  }
  function recommend(){
    const s = shape(), r = [], add = (t, why) => { if(!r.some(x => x[0] === t)) r.push([t, why]); }, k = s.ys.length;
    if(!k) return r;
    if(s.names.length >= 4 && ['open','high','low','close'].every(w => s.names.some(n => n.includes(w)))) add('candle', 'open, high, low and close columns found');
    if(s.text){
      if(k === 2) add('dumbbell', 'two values per category');
      add(s.n > 10 ? 'barh' : 'bar', s.n + ' named categories' + (s.n > 10 ? ', easier to read sideways' : ''));
      if(k === 1 && s.positive && s.n <= 7) add('doughnut', 'few positive parts of one total');
      if(k === 1 && s.positive && s.n > 4) add('pareto', 'shows which categories matter most');
      if(k >= 3) add('heatmap', k + ' values for each category');
    } else {
      if(s.names.some(n => /(^|[^a-z])(sd|sem|se|err|error|std|±|uncertainty)([^a-z]|$)/.test(n))) add('errorbarPerPoint', 'an error column is present');
      if(s.date || s.sorted) add(s.n <= 40 ? 'lineMarkers' : 'line', (s.date ? 'dates' : 'steadily rising X') + ' with ' + k + (k > 1 ? ' series' : ' series'));
      if(s.n > 2000) add('hexbin', s.n.toLocaleString() + ' points would overlap'); else if(!s.sorted) add('scatter', 'X values are not in order');
      if(k >= 2 && (s.date || s.sorted)) add('panels', 'each series on its own scale');
      if(k >= 2 && s.n >= 5) add('box', 'compares the spread of ' + k + ' columns');
      if(k >= 4) add('parallel', k + ' variables at once');
      if(s.n >= 30) add('kde', 'distribution of ' + s.n + ' values'); else if(s.n >= 8) add('histogram', 'distribution of ' + s.n + ' values');
    }
    return r.slice(0, 5);
  }
  function plotAs(t){
    const sel = $('chartTypeSelect'); if(![...sel.options].some(o => o.value === t) && window.__psBuildGT) __psBuildGT();
    if(![...sel.options].some(o => o.value === t)) return say('This graph type is not available.');
    sel.value = t; sel.dispatchEvent(new Event('change', {bubbles: true})); if(window.switchView) switchView('graph'); plotGraph();
  }
  function gallery(){
    const sel = $('chartTypeSelect'), names = {}; [...sel.options].forEach(o => { names[o.value] = o.textContent.trim(); });
    const card = (t, why) => names[t] ? '<button type="button" class="st-card' + (sel.value === t ? ' on' : '') + '" data-t="' + t + '"' + (sel.value === t ? ' aria-current="true"' : '') + '><svg viewBox="0 0 74 50" aria-hidden="true">' + (ICON[t] || ax + dots) + '</svg><b>' + esc({errorbar: 'Scatter with SD band', errorbarPerPoint: 'Scatter with error bars'}[t] || names[t].replace(/\s*\(.*\)$/, '')) + '</b>' + (why ? '<small>' + esc(why) + '</small>' : '') + '</button>' : '';
    const rec = recommend(), known = new Set(GROUPS.flatMap(g => g[1])), extra = Object.keys(names).filter(t => !known.has(t));
    const S = sheet('psGallery', 'Chart gallery', '<input type="search" class="st-find" placeholder="Find a chart, e.g. distribution" aria-label="Find a chart">' +
      (rec.length ? '<section><h4>Suggested for your data</h4><div class="st-cards">' + rec.map(r => card(...r)).join('') + '</div></section>' : '') +
      GROUPS.concat(extra.length ? [['Other', extra]] : []).map(g => '<section><h4>' + g[0] + '</h4><div class="st-cards">' + g[1].map(t => card(t)).join('') + '</div></section>').join('') + '<p class="st-none" hidden>No chart matches that. Try “bar”, “spread” or “3D”.</p>');
    const find = S.q('.st-find'); find.focus();
    find.oninput = () => { const q = find.value.trim().toLowerCase(); let any = false; S.ov.querySelectorAll('section').forEach(sec => { const h = sec.querySelector('h4').textContent.toLowerCase().includes(q); let n = 0; sec.querySelectorAll('.st-card').forEach(c => { const ok = h || c.textContent.toLowerCase().includes(q); c.hidden = !ok; n += ok; }); sec.hidden = !n; any = any || n > 0; }); S.q('.st-none').hidden = any; };
    find.onkeydown = e => { if(e.key === 'Enter'){ const c = [...S.ov.querySelectorAll('.st-card')].find(x => x.offsetParent); if(c) c.click(); } };
    S.ov.addEventListener('click', e => { const c = e.target.closest('.st-card'); if(c){ S.close(); plotAs(c.dataset.t); } });
  }

  /* ---------- Fill by Example ---------- */
  const TOK = /[A-Za-z\u00c0-\u024f\u0370-\u03ff\u0900-\u097f]+|\d+(?:\.\d+)?/g, cap = w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
  const CASE = {'': w => w, U: w => w.toUpperCase(), L: w => w.toLowerCase(), T: cap}, CN = {U: ' in capitals', L: ' in lower case', T: ' capitalised'}, ord = n => ['1st','2nd','3rd'][n] || (n+1) + 'th';
  /* pieces that can produce part of the answer from a row: whole cell, n-th word/number (from either end), its first letters, text around a separator */
  function atoms(row, names){
    const out = [];
    row.forEach((v, c) => {
      const cell = v, add = (get, d, cost) => { for(const k in CASE) out.push({get: r => { const x = get(txt(r[c])); return x === undefined ? undefined : CASE[k](x); }, d: d + (CN[k] || ''), cost: cost + (k ? .6 : 0)}); };
      if(cell === '') return;
      add(s => s, names[c], 1);
      const n = (cell.match(TOK) || []).length; if(n > 12) return;
      for(let i = 0; i < n; i++){
        const back = n - 1 - i, front = s => (s.match(TOK) || [])[i], end = s => { const m = s.match(TOK) || []; return m[m.length-1-back]; };
        if(n > 1 || /[^A-Za-z0-9.]/.test(cell)){ add(front, ord(i) + ' part of ' + names[c], 1.2 + i*.05); if(n > 1) add(end, (back ? ord(back) + ' part from the end' : 'last part') + ' of ' + names[c], 1.25 + back*.05); }
        for(const len of [1, 2, 3, 4]) if(cell.match(TOK)[i].length > len){
          add(s => { const w = front(s); return w && w.slice(0, len); }, 'first ' + (len > 1 ? len + ' characters' : 'letter') + ' of ' + (n > 1 ? 'the ' + ord(i) + ' part of ' : '') + names[c], 1.9 + i*.05 + len*.1);
          add(s => { const w = end(s); return w && w.slice(-len); }, 'last ' + (len > 1 ? len + ' characters' : 'character') + ' of ' + (n > 1 ? 'the ' + (back ? ord(back) + ' part from the end' : 'last part') + ' of ' : '') + names[c], 2 + back*.05 + len*.1);
        }
      }
      for(const sep of ['@', '-', '_', '/', ',', ':', ' ', '.', '(']) { const p = cell.split(sep); if(p.length > 1 && p.length < 6) p.forEach((_, i) => add(s => { const q = s.split(sep); return q[i] === undefined ? undefined : q[i].trim(); }, 'text ' + (i ? 'after “' + sep + '”' : 'before “' + sep + '”') + ' in ' + names[c], 1.5 + i*.1)); }
    });
    return out;
  }
  function textRule(ex, names){
    const [r0, want] = ex[0], A = atoms(r0, names).map(a => ({a, s: a.get(r0)})).filter(x => x.s !== undefined && x.s !== ''), at = {};
    /* best partial programs by position in the wanted text */
    const beam = [[{cost: 0, p: []}]]; const N = want.length; if(!N || N > 200) return null;
    for(let i = 0; i < N; i++){
      const cur = (beam[i] || []).sort((a, b) => a.cost - b.cost).slice(0, 60); if(!cur.length) continue;
      const here = at[i] = A.filter(x => want.startsWith(x.s, i));
      for(const st of cur){
        for(const x of here){ const j = i + x.s.length; (beam[j] = beam[j] || []).push({cost: st.cost + x.a.cost, p: st.p.concat(x.a)}); }
        const last = st.p[st.p.length-1], ch = want[i], lit = typeof last === 'string', w = /[A-Z]/.test(ch) ? 2.9 : /\d/.test(ch) ? 2.2 : /[a-z]/.test(ch) ? 1.6 : .35; /* copying from the data is better than typing letters */
        (beam[i+1] = beam[i+1] || []).push({cost: st.cost + w + (lit ? 0 : .3), p: lit ? st.p.slice(0, -1).concat(last + ch) : st.p.concat(ch)});
      }
    }
    const run = (p, r) => { let s = ''; for(const x of p){ if(typeof x === 'string') s += x; else { const v = x.get(r); if(v === undefined) return undefined; s += v; } } return s; };
    const ok = (beam[N] || []).sort((a, b) => a.cost - b.cost).find(s => s.p.some(x => typeof x !== 'string') && ex.every(([r, w]) => run(s.p, r) === w));
    return ok ? {run: r => run(ok.p, r), why: ok.p.map(x => typeof x === 'string' ? '“' + x + '”' : x.d).join(' + ')} : null;
  }
  function numberRule(ex, names){
    if(!ex.every(e => STRICT.test(e[1]))) return null;
    const dec = Math.max(...ex.map(e => (e[1].split('.')[1] || '').length)), out = v => !isFinite(v) ? undefined : String(+v.toFixed(Math.max(dec, 0))), num = (r, c) => STRICT.test(txt(r[c])) ? +txt(r[c]) : NaN, fits = f => ex.every(([r, w]) => { const v = f(r); return isFinite(v) && Math.abs(+v.toFixed(dec) - +w) < 1e-9 * Math.max(1, Math.abs(+w)); });
    const C = names.map((_, i) => i).filter(i => ex.every(e => isFinite(num(e[0], i)))), T = [];
    C.forEach(i => { T.push([r => num(r, i), names[i] + ' rounded'], [r => num(r, i)**2, names[i] + ' squared'], [r => Math.sqrt(num(r, i)), '√ ' + names[i]], [r => Math.log(num(r, i)), 'ln ' + names[i]], [r => Math.log10(num(r, i)), 'log₁₀ ' + names[i]], [r => 1/num(r, i), '1 / ' + names[i]]); });
    C.forEach(i => C.forEach(j => { if(i < j){ T.push([r => num(r, i)+num(r, j), names[i] + ' + ' + names[j]], [r => num(r, i)*num(r, j), names[i] + ' × ' + names[j]], [r => (num(r, i)+num(r, j))/2, 'mean of ' + names[i] + ' and ' + names[j]]); } if(i !== j) T.push([r => num(r, i)-num(r, j), names[i] + ' − ' + names[j]], [r => num(r, i)/num(r, j), names[i] + ' ÷ ' + names[j]], [r => 100*num(r, i)/num(r, j), names[i] + ' as % of ' + names[j]]); }));
    if(C.length > 2) T.push([r => C.reduce((s, i) => s + num(r, i), 0), 'sum of all number columns']);
    for(const [f, why] of T) if(fits(f)) return {run: r => out(f(r)), why};
    if(ex.length >= 2) for(const i of C){ /* straight line through the examples */
      const [a, b] = [ex[0], ex.find(e => num(e[0], i) !== num(ex[0][0], i))]; if(!b) continue;
      const nice = v => { for(let d = 0; d < 7; d++){ const q = +v.toFixed(d); if(Math.abs(q - v) <= 10**-dec / Math.max(1, Math.abs(num(b[0], i))) + 1e-12) return q; } return v; };
      const m = nice((+b[1] - +a[1]) / (num(b[0], i) - num(a[0], i))), k = +(+a[1] - m*num(a[0], i)).toFixed(dec + 1), f = r => m*num(r, i) + k;
      if(fits(f)) return {run: r => out(f(r)), why: names[i] + ' × ' + m + (k ? (k < 0 ? ' − ' : ' + ') + Math.abs(k) : ''), weak: ex.length === 2};
    }
    return null;
  }
  const learn = (ex, names) => ex.length ? numberRule(ex, names) || textRule(ex, names) : null;
  function fillByExample(){
    const src = columns.map((c, i) => i).filter(i => filled(columns[i]).length); if(!src.length) return say('Add some data first.');
    const names = src.map(i => columns[i].longName || columns[i].name), rowOf = r => src.map(i => txt(columns[i].values[r])), rows = []; for(let r = 0; r < numRows && rows.length < 2000; r++) if(rowOf(r).some(v => v !== '')) rows.push(r);
    const show = rows.slice(0, 12), given = {};
    const S = sheet('psFillEx', 'Fill by example', '<p class="st-lead">Type the result you want in the first row or two. PlotStudio works out the pattern and fills in the rest.</p><div class="st-scroll"><table class="st-tab"><thead><tr>' + names.map(n => '<th>' + esc(n) + '</th>').join('') + '<th>Result</th></tr></thead><tbody>' + show.map(r => '<tr>' + rowOf(r).map(v => '<td>' + esc(v) + '</td>').join('') + '<td><input data-r="' + r + '" aria-label="Result for row ' + (r+1) + '" autocomplete="off" spellcheck="false"></td></tr>').join('') + '</tbody></table></div><p class="st-rule" aria-live="polite"></p>',
      '<label>Column name <input class="st-name" value="Result" autocomplete="off"></label><span></span><button type="button" class="btn st-cancel">Cancel</button><button type="button" class="btn primary st-ok" disabled>Fill ' + rows.length.toLocaleString() + ' rows</button>');
    let rule = null; const inputs = [...S.ov.querySelectorAll('input[data-r]')], msg = S.q('.st-rule');
    const update = () => {
      const ex = Object.entries(given).map(([r, v]) => [rowOf(+r), v]); rule = learn(ex, names);
      inputs.forEach(i => { if(given[i.dataset.r] !== undefined) return; const v = rule ? rule.run(rowOf(+i.dataset.r)) : ''; i.placeholder = v === undefined ? '?' : v; });
      const miss = rule ? rows.filter(r => rule.run(rowOf(r)) === undefined).length : 0;
      msg.textContent = !ex.length ? '' : rule ? 'Pattern: ' + rule.why + (miss ? '. ' + miss + ' row' + (miss > 1 ? 's do' : ' does') + ' not fit and will stay empty' : '') + (rule.weak ? '. Add a third example to confirm it' : '') : ex.length > 1 ? 'No single pattern gives all of these results. Check for a typo, or change one example.' : 'No pattern found from this example. Add another row.';
      S.q('.st-ok').disabled = !rule;
    };
    inputs.forEach((i, k) => { i.oninput = () => { if(i.value.trim() === '') delete given[i.dataset.r]; else given[i.dataset.r] = i.value.trim(); update(); }; i.onkeydown = e => { if(e.key === 'Enter' || e.key === 'ArrowDown'){ e.preventDefault(); (inputs[k+1] || S.q('.st-ok')).focus(); } else if(e.key === 'ArrowUp' && k){ e.preventDefault(); inputs[k-1].focus(); } }; });
    inputs[0].focus(); S.q('.st-cancel').onclick = S.close;
    S.q('.st-ok').onclick = () => {
      if(!rule) return; const values = Array(numRows).fill(''); let n = 0;
      for(let r = 0; r < numRows; r++){ const row = rowOf(r); if(!row.some(v => v !== '')) continue; const v = given[r] !== undefined ? given[r] : rule.run(row); if(v !== undefined && v !== ''){ values[r] = v; n++; } }
      snapshotState(); columns.push({name: generateUniqueColName(), longName: S.q('.st-name').value.trim() || 'Result', type: 'Y', values, comments: rule.why});
      const why = rule.why; S.close(); renderSheet(); scheduleAutosave(); say('Filled ' + n.toLocaleString() + ' rows in a new column: ' + why + '.');
    };
  }

  /* ---------- Data Health Check ---------- */
  const THOU = /^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/, DECC = /^[+-]?\d+,\d+$/, MONEY = /^([$€£¥₹]\s*)([+-]?[\d,]*\.?\d+)$|^([+-]?[\d,]*\.?\d+)\s*(%|[$€£¥₹])$/;
  const clean = v => { v = v.trim(); const m = MONEY.exec(v); if(m) v = (m[2] || m[3]); if(THOU.test(v)) return v.replace(/,/g, ''); if(DECC.test(v)) return v.replace(',', '.'); return v; };
  function scan(){
    const out = [], add = (sev, title, detail, fixLabel, fix) => out.push({sev, title, detail, fixLabel, fix}), plural = (n, w) => n.toLocaleString() + ' ' + w + (n === 1 ? '' : 's');
    const rowKey = r => columns.map(c => txt(c.values[r])).join('\u0001'), blank = [], dup = [], seen = new Set(); let lastUsed = -1;
    for(let r = 0; r < numRows; r++){ const k = rowKey(r); if(!k.replace(/\u0001/g, '')) blank.push(r); else { lastUsed = r; if(seen.has(k)) dup.push(r); seen.add(k); } }
    const inner = blank.filter(r => r < lastUsed);
    const dropRows = list => () => { const s = new Set(list), keep = []; for(let r = 0; r < numRows; r++) if(!s.has(r)) keep.push(r); columns.forEach(c => { c.values = keep.map(r => c.values[r]); }); numRows = keep.length; };
    if(dup.length) add(2, plural(dup.length, 'repeated row'), 'Row ' + (dup[0]+1) + ' is identical to an earlier one. Repeats give those values extra weight in every statistic.', 'Remove repeats', dropRows(dup));
    if(inner.length) add(1, plural(inner.length, 'empty row') + ' between the data', 'They break lines in a graph.', 'Remove empty rows', dropRows(inner));
    columns.forEach((c, ci) => {
      const v = c.values.slice(0, numRows), f = v.map(txt), have = f.filter(x => x !== ''), nm = '<b>' + esc(label(c)) + '</b>'; if(!have.length) return;
      const strict = have.filter(x => STRICT.test(x)).length, fixable = f.map((x, i) => i).filter(i => f[i] !== '' && !STRICT.test(f[i]) && STRICT.test(clean(f[i])));
      const numeric = strict + fixable.length >= have.length * .6;
      if(fixable.length && numeric){ const e = f[fixable[0]], read = parseFloat(e); add(3, plural(fixable.length, 'number') + ' not read correctly in ' + nm, '“' + esc(e) + '” is read as ' + (isFinite(read) ? read : 'text') + ' and should be ' + clean(e) + '.', 'Convert to numbers', () => fixable.forEach(i => { c.values[i] = clean(f[i]); })); }
      const odd = numeric ? f.map((x, i) => i).filter(i => f[i] !== '' && !STRICT.test(clean(f[i])) && !(window.psParseDateTime && psParseDateTime(f[i]))) : [];
      if(odd.length) add(2, plural(odd.length, 'text value') + ' among the numbers in ' + nm, 'For example “' + esc(f[odd[0]].slice(0, 30)) + '” in row ' + (odd[0]+1) + '. ' + (isFinite(parseFloat(f[odd[0]])) ? 'Only its leading number is used.' : 'It is skipped in graphs and statistics.'), 'Clear them', () => odd.forEach(i => { c.values[i] = ''; }));
      const pad = v.map((x, i) => i).filter(i => typeof v[i] === 'string' && v[i] !== v[i].trim());
      if(pad.length && !numeric) add(1, plural(pad.length, 'value') + ' with stray spaces in ' + nm, 'Groups such as “A” and “A ” are counted separately.', 'Trim spaces', () => pad.forEach(i => { c.values[i] = v[i].trim(); }));
      if(!numeric){ const by = new Map(); have.forEach(x => { const k = x.toLowerCase().replace(/\s+/g, ' '); (by.get(k) || by.set(k, new Map()).get(k)).set(x, (by.get(k).get(x) || 0) + 1); }); const multi = [...by.values()].filter(m => m.size > 1);
        if(multi.length){ const best = m => [...m].sort((a, b) => b[1]-a[1])[0][0]; add(2, plural(multi.length, 'category').replace('categorys', 'categories') + ' spelled more than one way in ' + nm, [...multi[0].keys()].slice(0, 3).map(x => '“' + esc(x) + '”').join(' and ') + ' look like the same thing.', 'Use one spelling', () => { const map = new Map(); multi.forEach(m => { const b = best(m); m.forEach((_, k) => map.set(k, b)); }); f.forEach((x, i) => { if(map.has(x)) c.values[i] = map.get(x); }); }); } }
      let first = f.findIndex(x => x !== ''), end = f.length - 1; while(end > first && f[end] === '') end--;
      const gaps = []; for(let i = first; i <= end; i++) if(f[i] === '' && !blank.includes(i)) gaps.push(i);
      if(gaps.length){ const canFill = numeric && c.type !== 'X'; add(1, plural(gaps.length, 'missing value') + ' in ' + nm, 'First in row ' + (gaps[0]+1) + '.' + (canFill ? ' Filling draws a straight line between the neighbours; these become estimates, not measurements.' : ''), canFill ? 'Fill by interpolation' : '', canFill ? () => { const g = new Set(gaps), y = f.map(x => parseFloat(clean(x))); gaps.forEach(i => { let a = i-1, b = i+1; while(a >= 0 && (g.has(a) || !isFinite(y[a]))) a--; while(b <= end && (g.has(b) || !isFinite(y[b]))) b++; if(a >= 0 && b <= end) c.values[i] = String(+(y[a] + (y[b]-y[a])*(i-a)/(b-a)).toPrecision(8)); }); } : null); }
      if(numeric){
        const y = f.map(x => x === '' ? NaN : parseFloat(clean(x))), s = y.filter(isFinite).sort((a, b) => a-b), n = s.length, q = p => { const h = (n-1)*p, l = Math.floor(h); return s[l] + (h-l)*((s[l+1] ?? s[l]) - s[l]); };
        if(n > 3 && s[0] === s[n-1]) add(1, nm + ' never changes', 'Every value is ' + s[0] + ', so it cannot explain anything.', '', null);
        else if(n >= 8 && c.type !== 'X'){ const a = q(.25), b = q(.75), w = 3*(b-a), far = w > 0 ? y.map((x, i) => i).filter(i => y[i] < a-w || y[i] > b+w) : []; if(far.length) add(2, plural(far.length, 'extreme value') + ' in ' + nm, 'Row ' + (far[0]+1) + ' is ' + y[far[0]] + ', far outside the middle half (' + +a.toPrecision(4) + ' to ' + +b.toPrecision(4) + '). Check whether it is real before removing it.', 'Exclude from analysis', () => { window._excludedRowIndices = window._excludedRowIndices || new Set(); far.forEach(i => _excludedRowIndices.add(i)); }); }
        if(c.type === 'X' && ci === columns.findIndex(z => z.type === 'X') && n > 2){ const seq = y.filter(isFinite); let back = 0; for(let i = 1; i < seq.length; i++) if(seq[i] < seq[i-1]) back++; if(back && back < seq.length*.2) add(1, nm + ' is not in order', 'A line graph would double back ' + plural(back, 'time') + '.', 'Sort by this column', () => { const o = [...Array(numRows).keys()].sort((p, r) => (isFinite(y[p]) ? y[p] : Infinity) - (isFinite(y[r]) ? y[r] : Infinity) || p-r); columns.forEach(k => { k.values = o.map(i => k.values[i]); }); }); }
      }
    });
    /* excluded rows are already dealt with */
    return out.filter(i => !(i.fixLabel === 'Exclude from analysis' && window._excludedRowIndices && _excludedRowIndices.size)).sort((a, b) => b.sev - a.sev);
  }
  function health(){
    if(!columns.some(c => filled(c).length)) return say('Add some data first.');
    const S = sheet('psHealth', 'Data health check', '<div class="st-health"></div>', '<span class="st-note" aria-live="polite">Each fix can be undone.</span><span></span><button type="button" class="btn st-undo" disabled>Undo last fix</button><button type="button" class="btn primary st-done">Done</button>');
    let list = [], fixes = 0;
    const draw = () => { list = scan(); const used = columns.filter(c => filled(c).length).length;
      S.q('.st-health').innerHTML = '<p class="st-lead">' + (list.length ? list.length + (list.length === 1 ? ' thing' : ' things') + ' to look at in ' : 'No problems found in ') + numRows.toLocaleString() + ' rows and ' + used + (used === 1 ? ' column.' : ' columns.') + '</p>' + list.map((x, i) => '<div class="st-issue s' + x.sev + '"><div><strong>' + x.title + '</strong><span>' + x.detail + '</span></div>' + (x.fix ? '<button type="button" class="btn" data-i="' + i + '">' + x.fixLabel + '</button>' : '') + '</div>').join('');
      S.q('.st-undo').disabled = !fixes; };
    const after = () => { renderSheet(); if(window.refreshColumnSelectors) refreshColumnSelectors(); scheduleAutosave(); if(window.computeStats) try{ computeStats(); }catch(_){} if(window._psHasGraph || (window.PSExport && PSExport.hasGraph())) try{ plotGraph(); }catch(_){} };
    S.ov.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if(!b) return; const x = list[+b.dataset.i]; snapshotState(); x.fix(); fixes++; after(); draw(); S.q('.st-note').textContent = 'Done: ' + x.fixLabel.toLowerCase() + '.'; (S.q('[data-i]') || S.q('.st-done')).focus(); });
    S.q('.st-undo').onclick = () => { if(!fixes) return; $('mUndo').click(); fixes--; draw(); S.q('.st-note').textContent = 'Undone.'; };
    S.q('.st-done').onclick = S.close; draw(); (S.q('[data-i]') || S.q('.st-done')).focus();
  }

  window.psSmart = {sheet, gallery, recommend, plotAs, fillByExample, learn, health, scan};

  /* ---------- menus and toolbar ---------- */
  function mount(){
    const put = (drop, before, id, text, fn) => { if(!drop || $(id)) return; const b = document.createElement('button'); b.type = 'button'; b.id = id; b.textContent = text; b.setAttribute('role', 'menuitem'); b.onclick = () => { try{ closeAllMenus(); }catch(_){} try{ PS_MENU_OPT.closeEverything(); }catch(_){} fn(); }; const a = before && $(before); if(a && a.parentElement === drop) a.before(b); else drop.appendChild(b); };
    const drop = n => document.querySelector('#menubar .m-item[data-menu="' + n + '"] .m-drop');
    put($('graphTypeMenu') || drop('graph'), 'mGrAxisPro', 'mGallery', '🖼 Chart Gallery (suggested for your data)…', gallery);
    put(drop('edit'), 'mWsWrangleSub', 'mFillExample', '✨ Fill by Example…', fillByExample);
    put(drop('edit'), 'mWsWrangleSub', 'mHealth', '🩺 Data Health Check…', health);
    const plot = $('tbPlot'); if(plot && !$('tbGallery')){ const b = document.createElement('button'); b.type = 'button'; b.id = 'tbGallery'; b.className = 'btn'; b.textContent = 'Gallery'; b.title = 'Chart gallery: pick a graph by picture, with suggestions for your data'; b.onclick = gallery; plot.before(b); }
  }
  /* replaces the older read-only health table */
  const oldH = (window.PSX && PSX.imp || []).findIndex(x => /Data Health Check/.test(x.label)); if(oldH >= 0){ PSX.imp[oldH].fn = health; const b = $('imp' + (oldH + 1)); if(b) b.onclick = health; }
  mount(); setTimeout(mount, 400); window.addEventListener('load', () => setTimeout(mount, 1200));
})();
