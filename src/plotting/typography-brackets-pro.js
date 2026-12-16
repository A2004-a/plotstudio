/* ===== PlotStudio Round 3 Step 2/10: Scientific Typography, Significance Brackets & Asymmetric Error Bars Pro ===== */
(function(){
  if(window.PS_TYPO_SIG_PRO) return;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const fmt = (v, d) => Number.isFinite(v) ? (Math.abs(v) >= 1e5 || (Math.abs(v) > 0 && Math.abs(v) < 1e-3) ? v.toExponential(3) : Number(v.toFixed(d == null ? 4 : d)).toString()) : '—';

  /* ---- 1. Scientific Markup Parser (\alpha..\Omega, _{sub}, ^{sup}, <sub>/<sup>) ---- */
  const TEX_MAP = {
    '\\alpha':'\u03b1', '\\beta':'\u03b2', '\\gamma':'\u03b3', '\\delta':'\u03b4', '\\epsilon':'\u03b5',
    '\\zeta':'\u03b6', '\\eta':'\u03b7', '\\theta':'\u03b8', '\\iota':'\u03b9', '\\kappa':'\u03ba',
    '\\lambda':'\u03bb', '\\mu':'\u03bc', '\\nu':'\u03bd', '\\xi':'\u03be', '\\pi':'\u03c0',
    '\\rho':'\u03c1', '\\sigma':'\u03c3', '\\tau':'\u03c4', '\\phi':'\u03c6', '\\chi':'\u03c7',
    '\\psi':'\u03c8', '\\omega':'\u03c9',
    '\\Alpha':'\u0391', '\\Beta':'\u0392', '\\Gamma':'\u0393', '\\Delta':'\u0394', '\\Theta':'\u0398',
    '\\Lambda':'\u039b', '\\Xi':'\u039e', '\\Pi':'\u03a0', '\\Sigma':'\u03a3', '\\Phi':'\u03a6',
    '\\Psi':'\u03a8', '\\Omega':'\u03a9',
    '\\pm':'\u00b1', '\\mp':'\u2213', '\\times':'\u00d7', '\\cdot':'\u00b7', '\\deg':'\u00b0',
    '\\dagger':'\u2020', '\\ddagger':'\u2021', '\\AA':'\u00c5', '\\infty':'\u221e',
    '\\le':'\u2264', '\\ge':'\u2265', '\\neq':'\u2260', '\\approx':'\u2248', '\\rightarrow':'\u2192'
  };
  const SUB_UNI = {'0':'\u2080','1':'\u2081','2':'\u2082','3':'\u2083','4':'\u2084','5':'\u2085','6':'\u2086','7':'\u2087','8':'\u2088','9':'\u2089','+':'\u208a','-':'\u208b','=':'\u208c','(':'\u208d',')':'\u208e','a':'\u2090','e':'\u2091','h':'\u2095','i':'\u1d62','k':'\u2096','l':'\u2097','m':'\u2098','n':'\u2099','o':'\u2092','p':'\u209a','r':'\u1d63','s':'\u209b','t':'\u209c','u':'\u1d64','v':'\u1d65','x':'\u2093'};
  const SUP_UNI = {'0':'\u2070','1':'\u00b9','2':'\u00b2','3':'\u00b3','4':'\u2074','5':'\u2075','6':'\u2076','7':'\u2077','8':'\u2078','9':'\u2079','+':'\u207a','-':'\u207b','=':'\u207c','(':'\u207d',')':'\u207e','n':'\u207f','i':'\u2071'};

  function replaceTexMacros(str){
    return String(str == null ? '' : str).replace(/\\[A-Za-z]+/g, m => TEX_MAP[m] || m);
  }

  function parseRichRuns(input){
    const s = replaceTexMacros(input);
    const runs = [];
    let buf = '';
    const flush = script => { if(buf){ runs.push({ text: buf, script }); buf = ''; } };
    for(let i = 0; i < s.length; i++){
      const ch = s[i];
      if((ch === '_' || ch === '^') && i + 1 < s.length){
        const kind = ch === '_' ? 'sub' : 'sup';
        flush('norm');
        if(s[i + 1] === '{'){
          const close = s.indexOf('}', i + 2);
          if(close > i + 1){
            runs.push({ text: s.slice(i + 2, close), script: kind });
            i = close;
            continue;
          }
        } else {
          runs.push({ text: s[i + 1], script: kind });
          i++;
          continue;
        }
      }
      if(ch === '<'){
        const mSub = s.slice(i).match(/^<sub>([\s\S]*?)<\/sub>/i);
        if(mSub){ flush('norm'); runs.push({ text: mSub[1], script: 'sub' }); i += mSub[0].length - 1; continue; }
        const mSup = s.slice(i).match(/^<sup>([\s\S]*?)<\/sup>/i);
        if(mSup){ flush('norm'); runs.push({ text: mSup[1], script: 'sup' }); i += mSup[0].length - 1; continue; }
      }
      buf += ch;
    }
    flush('norm');
    return runs;
  }

  function formatSciText(input){
    const runs = parseRichRuns(input);
    return runs.map(r => {
      if(r.script === 'norm') return r.text;
      const map = r.script === 'sub' ? SUB_UNI : SUP_UNI;
      let out = '';
      for(const c of r.text) out += (map[c] !== undefined ? map[c] : c);
      return out;
    }).join('');
  }

  function drawRichTextCanvas(ctx, rawText, x, y, opts){
    opts = opts || {};
    const fontSize = opts.fontSize || 12;
    const fontFamily = opts.fontFamily || 'Arial, sans-serif';
    const fontWeight = opts.fontWeight || '600';
    const align = opts.align || 'center';
    const runs = parseRichRuns(rawText);
    const setFont = sc => {
      const sz = sc === 'norm' ? fontSize : Math.max(7, Math.round(fontSize * 0.72));
      ctx.font = fontWeight + ' ' + sz + 'px ' + fontFamily;
    };
    let totalW = 0;
    const widths = runs.map(r => { setFont(r.script); const w = ctx.measureText(r.text).width; totalW += w; return w; });
    let curX = align === 'center' ? (x - totalW / 2) : (align === 'right' ? (x - totalW) : x);
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    if(opts.color) ctx.fillStyle = opts.color;
    runs.forEach((r, idx) => {
      setFont(r.script);
      const dy = r.script === 'sub' ? (fontSize * 0.22) : (r.script === 'sup' ? (-fontSize * 0.36) : 0);
      ctx.fillText(r.text, curX, y + dy);
      curX += widths[idx];
    });
    ctx.restore();
    return totalW;
  }

  /* ---- 2. Welch t-test + Holm-Bonferroni + Non-Overlapping Bracket Tiering ---- */
  function logGamma(z){
    const c = [76.18009172947146,-86.50532032941677,24.01409824083091,-1.231739572450155,0.001208650973866179,-0.000005395239384953];
    let x = z, y = z, tmp = x + 5.5; tmp -= (x + 0.5) * Math.log(tmp);
    let ser = 1.000000000190015; for(let j = 0; j < 6; j++) ser += c[j] / (++y);
    return -tmp + Math.log(2.5066282746310005 * ser / x);
  }
  function betacf(a, b, x){
    const MAXIT = 180, EPS = 3e-12, FPMIN = 1e-30;
    let qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - qab * x / qap;
    if(Math.abs(d) < FPMIN) d = FPMIN; d = 1 / d; let h = d;
    for(let m = 1; m <= MAXIT; m++){
      const m2 = 2 * m;
      let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
      d = 1 + aa * d; if(Math.abs(d) < FPMIN) d = FPMIN; c = 1 + aa / c; if(Math.abs(c) < FPMIN) c = FPMIN;
      d = 1 / d; h *= d * c;
      aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
      d = 1 + aa * d; if(Math.abs(d) < FPMIN) d = FPMIN; c = 1 + aa / c; if(Math.abs(c) < FPMIN) c = FPMIN;
      d = 1 / d; const del = d * c; h *= del; if(Math.abs(del - 1) < EPS) break;
    }
    return h;
  }
  function regBetaI(x, a, b){
    if(x <= 0) return 0; if(x >= 1) return 1;
    const bt = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
    return x < (a + 1) / (a + b + 2) ? bt * betacf(a, b, x) / a : 1 - bt * betacf(b, a, 1 - x) / b;
  }
  function welchTest(a, b){
    const n1 = a.length, n2 = b.length;
    if(n1 < 2 || n2 < 2) return { t: 0, df: 1, p: 1 };
    const m1 = a.reduce((s, v) => s + v, 0) / n1, m2 = b.reduce((s, v) => s + v, 0) / n2;
    const v1 = a.reduce((s, v) => s + (v - m1) * (v - m1), 0) / (n1 - 1);
    const v2 = b.reduce((s, v) => s + (v - m2) * (v - m2), 0) / (n2 - 1);
    const s1 = v1 / n1, s2 = v2 / n2, se = Math.sqrt(s1 + s2);
    if(se <= 1e-15) return { t: 0, df: n1 + n2 - 2, p: m1 === m2 ? 1 : 0 };
    const t = Math.abs(m1 - m2) / se;
    const df = Math.pow(s1 + s2, 2) / (Math.pow(s1, 2) / (n1 - 1) + Math.pow(s2, 2) / (n2 - 1));
    const p = Math.max(0, Math.min(1, regBetaI(df / (df + t * t), 0.5 * df, 0.5)));
    return { t, df, p };
  }

  function starsLabel(p, includeP){
    const s = p < 0.001 ? '***' : p < 0.01 ? '**' : p < 0.05 ? '*' : 'ns';
    return includeP && p < 0.05 ? (s + ' (' + (p < 1e-3 ? '<0.001' : p.toFixed(3)) + ')') : s;
  }

  function assignBracketTiers(brackets){
    const sorted = brackets.map((br, idx) => ({
      ...br,
      xLo: Math.min(br.x1, br.x2),
      xHi: Math.max(br.x1, br.x2),
      span: Math.abs(br.x2 - br.x1),
      origIdx: idx
    })).sort((a, b) => a.span - b.span || a.xLo - b.xLo);

    const tiers = []; // each tier tracks placed [xLo, xHi] intervals
    sorted.forEach(item => {
      let placedTier = -1;
      for(let t = 0; t < tiers.length; t++){
        const overlaps = tiers[t].some(iv => !(item.xHi <= iv[0] + 0.05 || item.xLo >= iv[1] - 0.05));
        if(!overlaps){ placedTier = t; tiers[t].push([item.xLo, item.xHi]); break; }
      }
      if(placedTier < 0){ placedTier = tiers.length; tiers.push([[item.xLo, item.xHi]]); }
      item.tier = placedTier;
    });
    return sorted;
  }

  function autoPairwiseBrackets(groupsData, opts){
    opts = opts || {};
    const k = groupsData.length;
    if(k < 2) throw new Error('Need at least 2 groups to compute significance brackets.');
    const rawPairs = [];
    for(let i = 0; i < k; i++){
      for(let j = i + 1; j < k; j++){
        const res = welchTest(groupsData[i].values, groupsData[j].values);
        rawPairs.push({
          i, j,
          g1: groupsData[i].name, g2: groupsData[j].name,
          x1: groupsData[i].x !== undefined ? groupsData[i].x : i,
          x2: groupsData[j].x !== undefined ? groupsData[j].x : j,
          rawP: res.p, t: res.t, df: res.df
        });
      }
    }
    // Holm-Bonferroni step-down adjusted p-values
    const m = rawPairs.length;
    const ord = rawPairs.map((r, idx) => ({ idx, p: r.rawP })).sort((a, b) => a.p - b.p);
    let maxAdj = 0;
    ord.forEach((o, rank) => {
      const adj = Math.min(1, (m - rank) * o.p);
      maxAdj = Math.max(maxAdj, adj);
      rawPairs[o.idx].adjP = maxAdj;
      rawPairs[o.idx].label = starsLabel(maxAdj, opts.includeP);
    });
    const filtered = opts.hideNs ? rawPairs.filter(p => p.adjP < 0.05) : rawPairs;
    return assignBracketTiers(filtered);
  }

  /* ---- 3. Chart.js Canvas Overlay Plugin (Significance Brackets + Asymmetric Error Bars) ---- */
  const cfg = {
    brackets: [],       // [{ x1, x2, label, tier }]
    errBars: [],        // [{ seriesIdx, up:[], down:[], capPx:8, color:'#1e293b', lineWidth:1.5 }]
    autoFormatLabels: false,
    bracketStepPx: 20
  };

  if(window.Chart && typeof window.Chart.register === 'function'){
    window.Chart.register({
      id: 'psTypoSigPro',
      afterDatasetsDraw(c){
        if(!c || !c.canvas || c.canvas.id !== 'mainChart') return;
        const xs = c.scales.x, ys = c.scales.y, ca = c.chartArea;
        if(!xs || !ys || !ca) return;
        const ctx = c.ctx;
        ctx.save();

        // A. Draw Asymmetric Error Bars (+up / -down)
        if(cfg.errBars.length){
          ctx.beginPath(); ctx.rect(ca.left, ca.top, ca.right - ca.left, ca.bottom - ca.top); ctx.clip();
          cfg.errBars.forEach(spec => {
            const ds = c.data.datasets[spec.seriesIdx];
            const meta = c.getDatasetMeta(spec.seriesIdx);
            if(!ds || !meta || meta.hidden || !Array.isArray(meta.data)) return;
            const cap = (spec.capPx || 8) / 2;
            ctx.strokeStyle = spec.color || ds.borderColor || '#1e293b';
            ctx.lineWidth = spec.lineWidth || 1.4;
            meta.data.forEach((el, i) => {
              const raw = ds.data[i];
              const yv = typeof raw === 'number' ? raw : Number(raw && raw.y);
              if(!Number.isFinite(yv)) return;
              const up = Number(spec.up[i]), dn = Number(spec.down[i]);
              const px = el.x;
              const yHi = ys.getPixelForValue(yv + (Number.isFinite(up) && up >= 0 ? up : 0));
              const yLo = ys.getPixelForValue(yv - (Number.isFinite(dn) && dn >= 0 ? dn : 0));
              ctx.beginPath();
              ctx.moveTo(px, yHi); ctx.lineTo(px, yLo);
              if(Number.isFinite(up) && up > 0){ ctx.moveTo(px - cap, yHi); ctx.lineTo(px + cap, yHi); }
              if(Number.isFinite(dn) && dn > 0){ ctx.moveTo(px - cap, yLo); ctx.lineTo(px + cap, yLo); }
              ctx.stroke();
            });
          });
          ctx.restore();
          ctx.save();
        }

        // B. Draw Significance Brackets cleanly across categorical or numeric positions
        if(cfg.brackets.length){
          const tiered = assignBracketTiers(cfg.brackets);
          const baseTopY = ca.top + 14;
          const step = cfg.bracketStepPx || 20;
          tiered.forEach(br => {
            const p1 = xs.getPixelForValue(br.x1);
            const p2 = xs.getPixelForValue(br.x2);
            if(!Number.isFinite(p1) || !Number.isFinite(p2)) return;
            const xL = Math.min(p1, p2), xR = Math.max(p1, p2);
            const yBar = Math.max(ca.top + 10, baseTopY + br.tier * step);
            const tick = 5;
            const expLight = window._psExportBgOverride && /^#f{3,6}$/i.test(String(window._psExportBgOverride).trim());
            const dk = !expLight && (window._psEffectiveDark ? window._psEffectiveDark() : document.body.getAttribute('data-theme') === 'dark');
            ctx.strokeStyle = dk ? '#e2e8f0' : '#0f172a';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(xL, yBar + tick);
            ctx.lineTo(xL, yBar);
            ctx.lineTo(xR, yBar);
            ctx.lineTo(xR, yBar + tick);
            ctx.stroke();
            drawRichTextCanvas(ctx, br.label || '*', 0.5 * (xL + xR), yBar - 3, {
              fontSize: 11, fontWeight: '700', color: br.label === 'ns' ? (dk ? '#94a3b8' : '#64748b') : (dk ? '#f8fafc' : '#0f172a')
            });
          });
        }
        ctx.restore();
      }
    });
  }

  /* ---- 4. Modal UI & Graph Title/Axis Application ---- */
  let modalBuilt = false, activeTab = 'typo';

  function applyChartLabels(titleStr, xStr, yStr){
    const fTitle = formatSciText(titleStr), fX = formatSciText(xStr), fY = formatSciText(yStr);
    if($('chartTitle') && titleStr !== undefined) $('chartTitle').value = fTitle;
    if(($('xAxisLabelInput') || $('xLabel')) && xStr !== undefined) ($('xAxisLabelInput') || $('xLabel')).value = fX;
    if(($('yAxisLabelInput') || $('yLabel')) && yStr !== undefined) ($('yAxisLabelInput') || $('yLabel')).value = fY;
    const g = (Array.isArray(window.graphs) && Number.isInteger(window.activeGraphIdx)) ? window.graphs[window.activeGraphIdx] : null;
    if(g){
      if(titleStr !== undefined) g.title = fTitle;
      if(xStr !== undefined){ g.xAxisLabel = fX; g.xLabel = fX; }
      if(yStr !== undefined){ g.yAxisLabel = fY; g.yLabel = fY; }
    }
    if(typeof window.plotGraph === 'function') window.plotGraph();
    if(window.chart && window.chart.options){
      if(window.chart.options.scales){
        if(window.chart.options.scales.x && window.chart.options.scales.x.title && xStr !== undefined) window.chart.options.scales.x.title.text = fX;
        if(window.chart.options.scales.y && window.chart.options.scales.y.title && yStr !== undefined) window.chart.options.scales.y.title.text = fY;
      }
      if(window.chart.options.plugins && window.chart.options.plugins.title && titleStr !== undefined) window.chart.options.plugins.title.text = fTitle;
      window.chart.update();
    }
    return { title: fTitle, x: fX, y: fY };
  }

  function ensureModal(){
    if(modalBuilt && $('psTypoProBack')) return;
    modalBuilt = true;
    const d = document.createElement('div');
    d.id = 'psTypoProBack';
    d.innerHTML =
      '<div id="psTypoProBox" role="dialog" aria-label="PlotStudio Publication Typography, Brackets & Error Bars Pro">' +
        '<div id="psTpHead"><span>PlotStudio Scientific Typography, Brackets &amp; Asymmetric Error Bars <span class="ps-tp-badge">_{sub}/^{sup}/Greek · Holm Brackets · +/- Whiskers</span></span><button id="psTpClose" type="button" title="Close">\u00d7</button></div>' +
        '<div id="psTpTabs">' +
          '<button class="ps-tp-tab active" data-tab="typo" type="button">Rich Typography &amp; Labels</button>' +
          '<button class="ps-tp-tab" data-tab="sig" type="button">Significance Brackets (*)</button>' +
          '<button class="ps-tp-tab" data-tab="err" type="button">Asymmetric Error Bars (+ / -)</button>' +
        '</div>' +
        '<div id="psTpBody">' +
          '<div class="ps-tp-pane active" data-pane="typo">' +
            '<div class="ps-tp-card">' +
              '<div class="ps-tp-grid">' +
                '<div class="ps-tp-fld"><label>Graph Title (supports _{sub}, ^{sup}, \\alpha..)</label><input id="psTpTitle" type="text" placeholder="e.g. CO_{2} Flux (\\Delta G^{\\ddagger})"></div>' +
                '<div class="ps-tp-fld"><label>X-Axis Title</label><input id="psTpX" type="text" placeholder="e.g. Time (10^{-3} s)"></div>' +
                '<div class="ps-tp-fld"><label>Y-Axis Title</label><input id="psTpY" type="text" placeholder="e.g. Absorbance I / I_{0}"></div>' +
              '</div>' +
              '<div class="ps-tp-syms" id="psTpSymBar"></div>' +
              '<div style="margin-top:8px;display:flex;gap:8px;align-items:center;flex-wrap:wrap">' +
                '<button id="psTpApplyLbl" type="button" class="btn primary">Apply Formatted Labels to Graph</button>' +
                '<span id="psTpPrev" style="font-size:12px;color:#0f766e;font-weight:600"></span>' +
              '</div>' +
            '</div>' +
          '</div>' +

          '<div class="ps-tp-pane" data-pane="sig">' +
            '<div class="ps-tp-card"><div class="ps-tp-grid">' +
              '<div class="ps-tp-fld"><label>Manual Add: Index / X1</label><input id="psTpBx1" type="number" value="0" step="1"></div>' +
              '<div class="ps-tp-fld"><label>Index / X2</label><input id="psTpBx2" type="number" value="1" step="1"></div>' +
              '<div class="ps-tp-fld"><label>Bracket Label (* / ** / *** / p=...)</label><input id="psTpBlbl" type="text" value="** (p=0.004)"></div>' +
              '<div class="ps-tp-fld"><button id="psTpAddBr" type="button" class="btn">Add Bracket</button></div>' +
            '</div>' +
            '<div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap">' +
              '<button id="psTpAutoBr" type="button" class="btn primary">Auto-Compute Holm Welch Brackets from Sheet</button>' +
              '<button id="psTpClrBr" type="button" class="btn">Clear All Brackets</button>' +
            '</div></div>' +
            '<div id="psTpBrTbl" class="ps-tp-tbl-wrap"></div>' +
          '</div>' +

          '<div class="ps-tp-pane" data-pane="err">' +
            '<div class="ps-tp-card"><div class="ps-tp-grid">' +
              '<div class="ps-tp-fld"><label>Target Plotted Series</label><select id="psTpEs"></select></div>' +
              '<div class="ps-tp-fld"><label>+Y Upper Error Column</label><select id="psTpEup"></select></div>' +
              '<div class="ps-tp-fld"><label>-Y Lower Error Column</label><select id="psTpEdn"></select></div>' +
              '<div class="ps-tp-fld"><label>Whisker Cap Width (px)</label><input id="psTpEcap" type="number" min="2" max="24" value="8"></div>' +
              '<div class="ps-tp-fld"><button id="psTpApplyErr" type="button" class="btn primary">Apply Asymmetric Error Bars</button></div>' +
              '<div class="ps-tp-fld"><button id="psTpClrErr" type="button" class="btn">Clear Error Bars</button></div>' +
            '</div></div>' +
          '</div>' +
        '</div>' +
        '<div id="psTpFoot">' +
          '<span id="psTpStatus" class="ps-tp-status">Ready — format scientific labels or overlay significance brackets directly onto canvas.</span>' +
        '</div>' +
      '</div>';
    document.body.appendChild(d);

    const syms = [['\\Delta','Delta'],['\\mu','mu'],['\\sigma','sigma'],['\\lambda','lambda'],['\\theta','theta'],['\\Omega','Omega'],['\\pm','+/-'],['\\deg','deg'],['_{2}','sub 2'],['^{-1}','sup -1']];
    let activeTypoInp = $('psTpY') || $('psTpTitle');
    ['psTpTitle','psTpX','psTpY'].forEach(id => { const el = $(id); if(el) ['focus','focusin','mousedown','click','input'].forEach(ev => el.addEventListener(ev, () => { activeTypoInp = el; })); });
    $('psTpSymBar').innerHTML = syms.map(([tok, hint]) => '<button type="button" data-tok="'+esc(tok)+'" title="'+esc(hint)+'">'+esc(formatSciText(tok))+' ('+esc(tok)+')</button>').join('');
    $('psTpSymBar').querySelectorAll('button').forEach(b => {
      b.onclick = () => {
        const ae = document.activeElement; if(ae && (ae.id==='psTpTitle'||ae.id==='psTpX'||ae.id==='psTpY')) activeTypoInp = ae;
        const inp = activeTypoInp || $('psTpY') || $('psTpTitle');
        if(typeof inp.selectionStart === 'number' && typeof inp.selectionEnd === 'number'){ const s = inp.selectionStart, e = inp.selectionEnd; inp.value = inp.value.slice(0, s) + b.dataset.tok + inp.value.slice(e); inp.focus(); inp.setSelectionRange(s + b.dataset.tok.length, s + b.dataset.tok.length); } else { inp.value += b.dataset.tok; }
        $('psTpPrev').textContent = 'Preview: ' + formatSciText(inp.value);
      };
    });

    $('psTpClose').onclick = () => d.classList.remove('open');
    d.addEventListener('mousedown', e => { if(e.target === d) d.classList.remove('open'); });
    document.querySelectorAll('#psTpTabs .ps-tp-tab').forEach(btn => {
      btn.onclick = () => {
        activeTab = btn.dataset.tab;
        document.querySelectorAll('#psTpTabs .ps-tp-tab').forEach(b => b.classList.toggle('active', b === btn));
        document.querySelectorAll('#psTpBody .ps-tp-pane').forEach(p => p.classList.toggle('active', p.dataset.pane === activeTab));
      };
    });

    function refreshBracketTable(){
      const tiered = assignBracketTiers(cfg.brackets);
      let htmlT = '<table class="ps-tp-tbl"><thead><tr><th>Tier</th><th>X1</th><th>X2</th><th>Label</th></tr></thead><tbody>';
      tiered.forEach(b => { htmlT += '<tr><td>'+(b.tier+1)+'</td><td>'+fmt(b.x1,2)+'</td><td>'+fmt(b.x2,2)+'</td><td><b>'+esc(b.label)+'</b></td></tr>'; });
      htmlT += '</tbody></table>';
      $('psTpBrTbl').innerHTML = tiered.length ? htmlT : '<div style="padding:8px;color:#64748b">No brackets added yet.</div>';
    }

    $('psTpApplyLbl').onclick = () => {
      const out = applyChartLabels($('psTpTitle').value, $('psTpX').value, $('psTpY').value);
      $('psTpPrev').textContent = 'Applied: ' + out.title + ' / ' + out.y;
      $('psTpStatus').textContent = 'Applied Unicode scientific formatting to graph title and axes.';
    };

    $('psTpAddBr').onclick = () => {
      const x1 = Number($('psTpBx1').value), x2 = Number($('psTpBx2').value);
      const lbl = $('psTpBlbl').value.trim() || '*';
      cfg.brackets.push({ x1, x2, label: formatSciText(lbl) });
      refreshBracketTable();
      if(window.chart) window.chart.draw();
      $('psTpStatus').textContent = 'Added significance bracket "' + lbl + '" on canvas.';
    };

    $('psTpAutoBr').onclick = () => {
      try{
        const cols = (window.columns || []).filter(c => c.type !== 'X' && c.type !== 'none');
        const groups = cols.map((c, idx) => ({
          name: c.longName || c.name,
          x: idx,
          values: c.values.map(Number).filter(Number.isFinite)
        })).filter(g => g.values.length >= 2);
        const tiered = autoPairwiseBrackets(groups, { includeP: true, hideNs: false });
        cfg.brackets = tiered;
        refreshBracketTable();
        if(window.chart) window.chart.draw();
        $('psTpStatus').textContent = 'Computed ' + tiered.length + ' Holm-Bonferroni bracket(s) cleanly.';
      }catch(e){ $('psTpStatus').textContent = 'Bracket notice: ' + e.message; }
    };

    $('psTpClrBr').onclick = () => {
      cfg.brackets = [];
      refreshBracketTable();
      if(window.chart) window.chart.draw();
      $('psTpStatus').textContent = 'Cleared all significance brackets.';
    };

    $('psTpApplyErr').onclick = () => {
      const cols = window.columns || [], nr = window.numRows || 0;
      const si = Number($('psTpEs').value) || 0;
      const upIdx = Number($('psTpEup').value), dnIdx = Number($('psTpEdn').value);
      const up = [], dn = [];
      for(let r = 0; r < nr; r++){
        up.push(upIdx >= 0 && cols[upIdx] ? parseFloat(cols[upIdx].values[r]) : 0);
        dn.push(dnIdx >= 0 && cols[dnIdx] ? parseFloat(cols[dnIdx].values[r]) : 0);
      }
      cfg.errBars = cfg.errBars.filter(x => x.seriesIdx !== si);
      cfg.errBars.push({ seriesIdx: si, up, down: dn, capPx: Number($('psTpEcap').value) || 8 });
      if(window.chart) window.chart.draw();
      $('psTpStatus').textContent = 'Applied asymmetric +Y/-Y error bars to Series ' + (si + 1) + '.';
    };

    $('psTpClrErr').onclick = () => {
      cfg.errBars = [];
      if(window.chart) window.chart.draw();
      $('psTpStatus').textContent = 'Cleared asymmetric error bars.';
    };

    ensureModal._sync = () => {
      if($('psTpTitle') && $('chartTitle')) $('psTpTitle').value = $('chartTitle').value || '';
      if($('psTpX') && ($('xAxisLabelInput') || $('xLabel'))) $('psTpX').value = ($('xAxisLabelInput') || $('xLabel')).value || '';
      if($('psTpY') && ($('yAxisLabelInput') || $('yLabel'))) $('psTpY').value = ($('yAxisLabelInput') || $('yLabel')).value || '';
      const dss = (window.chart && window.chart.data && window.chart.data.datasets) ? window.chart.data.datasets : [];
      if($('psTpEs')) $('psTpEs').innerHTML = dss.map((ds, i) => '<option value="'+i+'">'+esc(ds.label || ('Series '+(i+1)))+'</option>').join('');
      const cols = window.columns || [];
      const optC = '<option value="-1">(none)</option>' + cols.map((c, i) => '<option value="'+i+'">'+esc(c.longName || c.name)+'</option>').join('');
      if($('psTpEup')) $('psTpEup').innerHTML = optC;
      if($('psTpEdn')) $('psTpEdn').innerHTML = optC;
      refreshBracketTable();
    };
  }

  function open(opts){
    ensureModal();
    if(ensureModal._sync) ensureModal._sync();
    const tab = (opts && opts.tab) ? opts.tab : 'typo';
    const b = document.querySelector('#psTpTabs .ps-tp-tab[data-tab="'+tab+'"]');
    if(b) b.click();
    $('psTypoProBack').classList.add('open');
  }

  function installHooks(){
    const prevBtn = $('psGadgetsProBtn') || $('psWfProBtn') || $('psStatProBtn');
    if(prevBtn && prevBtn.parentElement && !$('psTypoSigBtn')){
      const b = document.createElement('button');
      b.type = 'button'; b.id = 'psTypoSigBtn'; b.className = 'btn';
      b.textContent = 'Sci Text & Brackets...';
      b.title = 'Scientific Sub/Superscripts, Holm Significance Brackets (*) & Asymmetric Error Bars';
      b.onclick = () => open({ tab: 'typo' });
      prevBtn.parentElement.appendChild(b);
    }
    const gMenu = $('graphTypeMenu');
    if(gMenu && !$('mGrTypoSigPro')){
      const gb = document.createElement('button');
      gb.type = 'button'; gb.id = 'mGrTypoSigPro';
      gb.textContent = 'Scientific Text, Brackets (*) & Error Bars...';
      gb.onclick = () => open({ tab: 'sig' });
      gMenu.appendChild(gb);
    }
    if(window._psFormat && typeof window._psFormat.add === 'function' && !window.__psTypoFormatAdded){
      window.__psTypoFormatAdded = true;
      window._psFormat.add('Scientific Labels (_{sub}/^{sup}/Greek)...', () => open({ tab: 'typo' }));
      window._psFormat.add('Significance Brackets (*) & +/- Error Bars...', () => open({ tab: 'sig' }));
    }
  }

  function init(){
    installHooks();
    setTimeout(installHooks, 180);
    if(typeof window.addEventListener === 'function') window.addEventListener('load', () => setTimeout(installHooks, 960));
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.PS_TYPO_SIG_PRO = {
    parseRichRuns, formatSciText, drawRichTextCanvas,
    welchTest, autoPairwiseBrackets, assignBracketTiers,
    applyChartLabels, getConfig: () => cfg,
    open, installHooks
  };
  window.psOriginR3Step02Init = init;

  if(window.PSX && PSX.bump){
    PSX.bump('v159', 269, 'PlotStudio Round 3 Step 2/10: Scientific Typography (Sub/Sup/Greek), Stacked Holm Significance Brackets & Asymmetric Error Bars');
  }
})();
