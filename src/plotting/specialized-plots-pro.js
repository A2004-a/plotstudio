/* ===== PlotStudio Round 4 Step 5/10: Specialized Scientific Plots (Ternary, Piper, Taylor, Forest Meta) Pro (PS_SPECIAL_PLOTS_PRO) ===== */
(function(){
  if(window.PS_SPECIAL_PLOTS_PRO) return;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const fmt = (v, d) => Number.isFinite(v) ? (Math.abs(v) >= 1e5 || (Math.abs(v) > 0 && Math.abs(v) < 1e-3) ? v.toExponential(3) : Number(v.toFixed(d == null ? 3 : d)).toString()) : '—';
  const fmtP = p => !Number.isFinite(p) ? '—' : (p < 1e-4 ? '< 0.0001' : p.toFixed(4));

  function erf(x){
    const s = x < 0 ? -1 : 1; x = Math.abs(x);
    const t = 1 / (1 + 0.3275911 * x);
    const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
    return s * y;
  }
  const normCdf = z => 0.5 * (1 + erf(z / Math.SQRT2));
  function logGamma(z){
    const c = [76.18009172947146,-86.50532032941677,24.01409824083091,-1.231739572450155,0.001208650973866179,-0.000005395239384953];
    let x = z, y = z, tmp = x + 5.5; tmp -= (x + 0.5) * Math.log(tmp);
    let ser = 1.000000000190015; for(let j = 0; j < 6; j++) ser += c[j] / (++y);
    return -tmp + Math.log(2.5066282746310005 * ser / x);
  }
  function gammaUpperQ(a, x){
    if(x <= 0) return 1;
    if(x < a + 1){
      let ap = a, sum = 1 / a, del = sum;
      for(let n = 1; n <= 160; n++){ ap += 1; del *= x / ap; sum += del; if(Math.abs(del) < Math.abs(sum) * 1e-12) break; }
      return Math.max(0, Math.min(1, 1 - sum * Math.exp(-x + a * Math.log(x) - logGamma(a))));
    }
    let b = x + 1 - a, c = 1 / 1e-30, d = 1 / b, h = d;
    for(let i = 1; i <= 160; i++){
      const an = -i * (i - a); b += 2; d = an * d + b; if(Math.abs(d) < 1e-30) d = 1e-30;
      c = b + an / c; if(Math.abs(c) < 1e-30) c = 1e-30; d = 1 / d; const del = d * c; h *= del;
      if(Math.abs(del - 1) < 1e-12) break;
    }
    return Math.max(0, Math.min(1, Math.exp(-x + a * Math.log(x) - logGamma(a)) * h));
  }
  const chi2P = (x, df) => x <= 0 || df <= 0 ? 1 : gammaUpperQ(0.5 * df, 0.5 * x);

  /* ---- 1. TRUE EQUILATERAL BARYCENTRIC TERNARY ---- */
  function ternaryPro(aVec, bVec, cVec, opts){
    opts = opts || {};
    const pts = [];
    for(let i = 0; i < aVec.length; i++){
      const a = Math.max(0, Number(aVec[i])), b = Math.max(0, Number(bVec[i])), c = Math.max(0, Number(cVec[i]));
      const tot = a + b + c;
      if(Number.isFinite(tot) && tot > 1e-12){
        const fa = a / tot, fb = b / tot, fc = c / tot;
        const bx = fb + 0.5 * fc, by = (Math.sqrt(3) / 2) * fc;
        pts.push({ fa, fb, fc, bx, by });
      }
    }
    if(!pts.length) throw new Error('Ternary diagram requires at least 1 valid (A, B, C) row.');
    const cent = {
      fa: pts.reduce((s, p) => s + p.fa, 0) / pts.length,
      fb: pts.reduce((s, p) => s + p.fb, 0) / pts.length,
      fc: pts.reduce((s, p) => s + p.fc, 0) / pts.length
    };
    return {
      n: pts.length, pts, centroid: cent,
      labels: opts.labels || ['A (Left)', 'B (Right)', 'C (Top)']
    };
  }

  /* ---- 2. PIPER HYDROCHEMISTRY TRILINEAR DIAGRAM ---- */
  function piperPro(caArr, mgArr, nakArr, clArr, so4Arr, hco3Arr){
    const samples = [];
    for(let i = 0; i < caArr.length; i++){
      const ca = Math.max(0, Number(caArr[i])), mg = Math.max(0, Number(mgArr[i])), nak = Math.max(0, Number(nakArr[i]));
      const cl = Math.max(0, Number(clArr[i])), so4 = Math.max(0, Number(so4Arr[i])), hco3 = Math.max(0, Number(hco3Arr[i]));
      const cTot = ca + mg + nak, aTot = cl + so4 + hco3;
      if(cTot > 1e-12 && aTot > 1e-12){
        const fCa = ca / cTot, fMg = mg / cTot, fNak = nak / cTot;
        const fCl = cl / aTot, fSo4 = so4 / aTot, fHco3 = hco3 / aTot;
        // Diamond coordinates (x in [0,1], y in [0,1] across 60 deg axes: U = fNak, V = fSo4 + fCl)
        const dU = fNak, dV = fSo4 + fCl;
        let facies = 'Mixed Water';
        if(fCa + fMg >= 0.5 && fHco3 >= 0.5) facies = 'Ca-HCO3 (Freshwater)';
        else if(fNak >= 0.5 && fCl >= 0.5) facies = 'Na-Cl (Saline/Brine)';
        else if(fCa + fMg >= 0.5 && fSo4 + fCl >= 0.5) facies = 'Ca-Mg-Cl/SO4 (Permanent Hardness)';
        else if(fNak >= 0.5 && fHco3 >= 0.5) facies = 'Na-HCO3 (Alkali Bicarbonate)';
        samples.push({ fCa, fMg, fNak, fCl, fSo4, fHco3, dU, dV, facies });
      }
    }
    if(!samples.length) throw new Error('Piper diagram requires positive cation and anion sums.');
    return { n: samples.length, samples };
  }

  /* ---- 3. TAYLOR MODEL SKILL DIAGRAM ---- */
  function taylorPro(obs, models, names){
    const n = obs.length;
    if(n < 3) throw new Error('Taylor diagram needs at least 3 observed reference values.');
    const om = obs.reduce((a, b) => a + b, 0) / n;
    const sdObs = Math.sqrt(obs.reduce((s, v) => s + Math.pow(v - om, 2), 0) / (n - 1));
    if(sdObs <= 0) throw new Error('Reference observations have zero variance.');

    const evals = models.map((mod, mi) => {
      const mm = mod.reduce((a, b) => a + b, 0) / n;
      const sdMod = Math.sqrt(mod.reduce((s, v) => s + Math.pow(v - mm, 2), 0) / (n - 1));
      let cov = 0;
      for(let i = 0; i < n; i++) cov += (obs[i] - om) * (mod[i] - mm);
      cov /= (n - 1);
      const r = Math.max(-1, Math.min(1, cov / Math.max(1e-12, sdObs * sdMod)));
      const centeredRmsd = Math.sqrt(Math.max(0, sdObs * sdObs + sdMod * sdMod - 2 * sdObs * sdMod * r));
      const bias = mm - om;
      const sigHat = sdMod / sdObs;
      const skillS = (4 * Math.pow(1 + r, 4)) / ((Math.pow(sigHat + 1 / Math.max(1e-9, sigHat), 2)) * 16);
      return { name: (names && names[mi]) || ('Model ' + (mi + 1)), sdMod, normSd: sigHat, r, centeredRmsd, bias, skillS };
    });
    return { n, sdObs, models: evals };
  }

  /* ---- 4. META-ANALYSIS FOREST PLOT (FIXED & RANDOM EFFECTS DERSIMONIAN-LAIRD) ---- */
  function forestMetaPro(labels, effArr, seArr){
    const studies = [];
    for(let i = 0; i < effArr.length; i++){
      const y = Number(effArr[i]), se = Number(seArr[i]);
      if(Number.isFinite(y) && Number.isFinite(se) && se > 0){
        const w = 1 / (se * se);
        studies.push({ label: String((labels && labels[i]) || ('Study ' + (i + 1))), y, se, w, lo: y - 1.95996 * se, hi: y + 1.95996 * se });
      }
    }
    const k = studies.length;
    if(k < 2) throw new Error('Meta-analysis requires at least 2 studies with positive SE.');

    const sumW = studies.reduce((s, d) => s + d.w, 0);
    const sumW2 = studies.reduce((s, d) => s + d.w * d.w, 0);
    const feEst = studies.reduce((s, d) => s + d.w * d.y, 0) / sumW;
    const feSe = Math.sqrt(1 / sumW);
    const feCI = [feEst - 1.95996 * feSe, feEst + 1.95996 * feSe];
    const feP = 2 * (1 - normCdf(Math.abs(feEst / feSe)));

    // Cochran's Q, I^2, tau^2 (DerSimonian-Laird)
    const Q = studies.reduce((s, d) => s + d.w * Math.pow(d.y - feEst, 2), 0);
    const df = k - 1;
    const qPval = chi2P(Q, df);
    const i2Pct = Q > df ? 100 * (Q - df) / Q : 0;
    const C = sumW - sumW2 / sumW;
    const tau2 = Q > df && C > 0 ? (Q - df) / C : 0;

    let sumWre = 0, sumWreY = 0;
    studies.forEach(d => {
      d.wRe = 1 / (d.se * d.se + tau2);
      d.pctWeightFE = 100 * d.w / sumW;
      sumWre += d.wRe; sumWreY += d.wRe * d.y;
    });
    studies.forEach(d => d.pctWeightRE = 100 * d.wRe / sumWre);
    const reEst = sumWreY / sumWre;
    const reSe = Math.sqrt(1 / sumWre);
    const reCI = [reEst - 1.95996 * reSe, reEst + 1.95996 * reSe];
    const reP = 2 * (1 - normCdf(Math.abs(reEst / reSe)));

    return { k, studies, feEst, feSe, feCI, feP, reEst, reSe, reCI, reP, Q, df, qPval, i2Pct, tau2 };
  }

  /* ---- SVG Renderers ---- */
  function spPal(d){ return d ? {bg:'#181e27',face:'#1e2631',face2:'#132a28',ink:'#e2e8f0',sub:'#94a3b8',grid:'#475569',pt:'#4ade80',ptStroke:'#181e27',pooled:'#34d399'} : {bg:'#fff',face:'#f8fafc',face2:'#f0fdf4',ink:'#1e293b',sub:'#334155',grid:'#cbd5e1',pt:'#166534',ptStroke:'#fff',pooled:'#065f46'}; }
  function svgWrap(w, h, inner, dark){
    return '<svg viewBox="0 0 '+w+' '+h+'" width="'+w+'" height="'+h+'" xmlns="http://www.w3.org/2000/svg"><rect x="0" y="0" width="'+w+'" height="'+h+'" fill="'+(dark?'#181e27':'#fff')+'"/>'+inner+'</svg>';
  }

  function renderTernSvg(tn, opt){
    const d=!!(opt&&opt.dark), T=spPal(d), W = 450, H = 280, L = 210, x0 = (W - L) / 2, y0 = 232;
    const hTri = (Math.sqrt(3) / 2) * L;
    const px = (bx, by) => x0 + bx * L, py = (by) => y0 - by * L;
    let out = '<polygon points="'+x0+','+y0+' '+(x0+L)+','+y0+' '+(x0+0.5*L)+','+(y0-hTri).toFixed(1)+'" fill="'+T.face+'" stroke="'+T.ink+'" stroke-width="1.6"/>';
    for(let f = 0.2; f < 0.99; f += 0.2){
      out += '<line x1="'+px(0.5*f, (Math.sqrt(3)/2)*f).toFixed(1)+'" y1="'+py((Math.sqrt(3)/2)*f).toFixed(1)+'" x2="'+px(1-0.5*f, (Math.sqrt(3)/2)*f).toFixed(1)+'" y2="'+py((Math.sqrt(3)/2)*f).toFixed(1)+'" stroke="'+T.grid+'" stroke-dasharray="3,2"/>';
    }
    tn.pts.forEach(p => out += '<circle cx="'+px(p.bx,p.by).toFixed(1)+'" cy="'+py(p.by).toFixed(1)+'" r="4" fill="'+T.pt+'" stroke="'+T.ptStroke+'"/>');
    out += '<text x="'+(x0-8)+'" y="'+(y0+15)+'" font-size="10.5" font-weight="700" text-anchor="middle" fill="'+T.ink+'">'+esc(tn.labels[0])+'</text>';
    out += '<text x="'+(x0+L+8)+'" y="'+(y0+15)+'" font-size="10.5" font-weight="700" text-anchor="middle" fill="'+T.ink+'">'+esc(tn.labels[1])+'</text>';
    out += '<text x="'+(x0+0.5*L)+'" y="'+(y0-hTri-8).toFixed(1)+'" font-size="10.5" font-weight="700" text-anchor="middle" fill="'+T.ink+'">'+esc(tn.labels[2])+'</text>';
    return svgWrap(W, H, out, d);
  }

  function renderPiperSvg(pp, opt){
    const d=!!(opt&&opt.dark), T=spPal(d), W = 450, H = 280, L = 128, gap = 36;
    const hT = (Math.sqrt(3) / 2) * L;
    const xL = 32, xR = xL + L + gap, yBot = 252;
    let out = '<polygon points="'+xL+','+yBot+' '+(xL+L)+','+yBot+' '+(xL+0.5*L)+','+(yBot-hT).toFixed(1)+'" fill="'+T.face+'" stroke="'+T.sub+'" stroke-width="1.3"/>';
    out += '<polygon points="'+xR+','+yBot+' '+(xR+L)+','+yBot+' '+(xR+0.5*L)+','+(yBot-hT).toFixed(1)+'" fill="'+T.face+'" stroke="'+T.sub+'" stroke-width="1.3"/>';
    const dxC = xL + L + gap / 2, dyBot = yBot - 16, dW = 0.55 * L, dH = (Math.sqrt(3) / 2) * (dW * 2);
    out += '<polygon points="'+dxC+','+dyBot+' '+(dxC+dW)+','+(dyBot-0.5*dH).toFixed(1)+' '+dxC+','+(dyBot-dH).toFixed(1)+' '+(dxC-dW)+','+(dyBot-0.5*dH).toFixed(1)+'" fill="'+T.face2+'" stroke="'+(d?'#2dd4bf':'#0f766e')+'" stroke-width="1.4"/>';
    pp.samples.forEach(s => {
      const cx = xL + (s.fNak + 0.5 * s.fMg) * L, cy = yBot - (Math.sqrt(3) / 2) * s.fMg * L;
      const ax = xR + (s.fCl + 0.5 * s.fSo4) * L, ay = yBot - (Math.sqrt(3) / 2) * s.fSo4 * L;
      const dX = dxC + (s.dV - s.dU) * dW, dY = dyBot - (s.dU + s.dV) * 0.5 * dH;
      out += '<circle cx="'+cx.toFixed(1)+'" cy="'+cy.toFixed(1)+'" r="3.4" fill="'+(d?'#60a5fa':'#1d4ed8')+'"/>';
      out += '<circle cx="'+ax.toFixed(1)+'" cy="'+ay.toFixed(1)+'" r="3.4" fill="'+(d?'#f87171':'#dc2626')+'"/>';
      out += '<circle cx="'+dX.toFixed(1)+'" cy="'+dY.toFixed(1)+'" r="3.8" fill="'+T.pt+'"/>';
    });
    out += '<text x="'+(xL+0.5*L)+'" y="'+(yBot+15)+'" font-size="9.5" text-anchor="middle" fill="'+T.sub+'">Cations (Ca - Mg - Na+K)</text>';
    out += '<text x="'+(xR+0.5*L)+'" y="'+(yBot+15)+'" font-size="9.5" text-anchor="middle" fill="'+T.sub+'">Anions (HCO3 - SO4 - Cl)</text>';
    return svgWrap(W, H, out, d);
  }

  function renderTaylorSvg(ty, opt){
    const d=!!(opt&&opt.dark), T=spPal(d), W = 450, H = 280, cx = 56, cy = 242, maxSd = Math.max(ty.sdObs * 1.4, ...ty.models.map(m => m.sdMod * 1.15));
    const Rpx = 195;
    const rScale = s => (s / Math.max(1e-9, maxSd)) * Rpx;
    let out = '<path d="M'+cx+' '+cy+' L'+(cx+Rpx)+' '+cy+' A'+Rpx+' '+Rpx+' 0 0 0 '+cx+' '+(cy-Rpx)+' Z" fill="'+T.face+'" stroke="'+T.sub+'" stroke-width="1.3"/>';
    [0.2, 0.4, 0.6, 0.8, 0.9, 0.95].forEach(c => {
      const ang = Math.acos(c);
      out += '<line x1="'+cx+'" y1="'+cy+'" x2="'+(cx+Rpx*Math.cos(ang)).toFixed(1)+'" y2="'+(cy-Rpx*Math.sin(ang)).toFixed(1)+'" stroke="'+T.grid+'" stroke-dasharray="2,2"/>';
    });
    const rRef = rScale(ty.sdObs);
    out += '<circle cx="'+(cx+rRef).toFixed(1)+'" cy="'+cy+'" r="5" fill="'+T.ink+'"/>';
    const cols = ['#dc2626', '#1d4ed8', '#059669', '#7c3aed', '#d97706'];
    ty.models.forEach((m, i) => {
      const th = Math.acos(Math.max(0, Math.min(1, m.r))), rad = rScale(m.sdMod);
      const mx = cx + rad * Math.cos(th), my = cy - rad * Math.sin(th);
      out += '<circle cx="'+mx.toFixed(1)+'" cy="'+my.toFixed(1)+'" r="4.5" fill="'+cols[i % cols.length]+'"/>';
      out += '<text x="'+(mx+6).toFixed(1)+'" y="'+(my+3).toFixed(1)+'" font-size="9" fill="'+T.ink+'">'+esc(m.name)+'</text>';
    });
    out += '<text x="'+(W/2)+'" y="'+(H-8)+'" font-size="9.5" text-anchor="middle" fill="'+T.sub+'">Taylor Skill Diagram (Ref SD='+fmt(ty.sdObs,2)+')</text>';
    return svgWrap(W, H, out, d);
  }

  function renderForestSvg(fo, opt){
    const d=!!(opt&&opt.dark), T=spPal(d), W = 450, H = 280, pad = { l: 112, r: 22, t: 18, b: 36 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    const allX = fo.studies.flatMap(s => [s.lo, s.hi]).concat([fo.reCI[0], fo.reCI[1], 0]);
    const xLo = __psMin(allX), xHi = __psMax(allX), sp = Math.max(1e-9, xHi - xLo);
    const px = v => pad.l + ((v - (xLo - 0.08 * sp)) / (1.16 * sp)) * pw;
    const rowsTotal = fo.studies.length + 1;
    const rowH = ph / Math.max(2, rowsTotal);
    let out = '<rect x="'+pad.l+'" y="'+pad.t+'" width="'+pw+'" height="'+ph+'" fill="none" stroke="'+T.grid+'"/>';
    out += '<line x1="'+px(0).toFixed(1)+'" y1="'+pad.t+'" x2="'+px(0).toFixed(1)+'" y2="'+(pad.t+ph)+'" stroke="#64748b" stroke-dasharray="4,3"/>';
    fo.studies.forEach((s, i) => {
      const y = pad.t + (i + 0.5) * rowH;
      out += '<text x="'+(pad.l-5)+'" y="'+(y+3).toFixed(1)+'" font-size="9.5" text-anchor="end" fill="'+T.ink+'">'+esc(s.label)+'</text>';
      out += '<line x1="'+px(s.lo).toFixed(1)+'" y1="'+y.toFixed(1)+'" x2="'+px(s.hi).toFixed(1)+'" y2="'+y.toFixed(1)+'" stroke="'+T.sub+'" stroke-width="1.3"/>';
      const sz = Math.max(5, Math.min(11, 4 + s.pctWeightRE * 0.14));
      out += '<rect x="'+(px(s.y)-sz/2).toFixed(1)+'" y="'+(y-sz/2).toFixed(1)+'" width="'+sz.toFixed(1)+'" height="'+sz.toFixed(1)+'" fill="'+(d?'#60a5fa':'#1d4ed8')+'"/>';
    });
    const yD = pad.t + (fo.studies.length + 0.5) * rowH;
    out += '<text x="'+(pad.l-5)+'" y="'+(yD+3).toFixed(1)+'" font-size="9.5" font-weight="700" text-anchor="end" fill="'+T.pooled+'">Random Pooled</text>';
    out += '<polygon points="'+px(fo.reCI[0]).toFixed(1)+','+yD.toFixed(1)+' '+px(fo.reEst).toFixed(1)+','+(yD-6).toFixed(1)+' '+px(fo.reCI[1]).toFixed(1)+','+yD.toFixed(1)+' '+px(fo.reEst).toFixed(1)+','+(yD+6).toFixed(1)+'" fill="#059669"/>';
    out += '<text x="'+(pad.l+pw/2)+'" y="'+(H-8)+'" font-size="9.5" text-anchor="middle" fill="'+T.sub+'">Forest Plot (Pooled RE='+fmt(fo.reEst,3)+', I2='+fo.i2Pct.toFixed(1)+'%, Q p='+fmtP(fo.qPval)+')</text>';
    return svgWrap(W, H, out, d);
  }

  /* ---- Modal UI Construction ---- */
  let modalBuilt = false, activeTab = 'tern', lastResHtml = '', lastSvg = '', lastRenderFn = null;

  function ensureModal(){
    if(modalBuilt && $('psSpecPlotsBack')) return;
    modalBuilt = true;
    const d = document.createElement('div');
    d.id = 'psSpecPlotsBack';
    d.innerHTML =
      '<div id="psSpecPlotsBox" role="dialog" aria-label="PlotStudio Specialized Scientific Plots Pro">' +
        '<div id="psSpPlHead"><span>PlotStudio Specialized Domain Plots <span class="ps-sp2-badge">Equilateral Ternary · Piper Hydrochemistry · Taylor Model Skill · Meta-Analysis Forest</span></span><button id="psSpPlClose" type="button" title="Close">\u00d7</button></div>' +
        '<div id="psSpPlTabs">' +
          '<button class="ps-sp2-tab active" data-tab="tern" type="button">Barycentric Ternary</button>' +
          '<button class="ps-sp2-tab" data-tab="piper" type="button">Piper Hydrochemistry</button>' +
          '<button class="ps-sp2-tab" data-tab="taylor" type="button">Taylor Skill Diagram</button>' +
          '<button class="ps-sp2-tab" data-tab="forest" type="button">Meta-Analysis Forest</button>' +
        '</div>' +
        '<div id="psSpPlBody">' +
          '<div class="ps-sp2-pane active" data-pane="tern">' +
            '<div class="ps-sp2-card"><div class="ps-sp2-grid">' +
              '<div class="ps-sp2-fld"><label>Component A</label><select id="psSpTnA"></select></div>' +
              '<div class="ps-sp2-fld"><label>Component B</label><select id="psSpTnB"></select></div>' +
              '<div class="ps-sp2-fld"><label>Component C</label><select id="psSpTnC"></select></div>' +
              '<div class="ps-sp2-fld"><button id="psSpTnRun" type="button" class="btn primary" style="height:27px">Plot Ternary</button></div>' +
            '</div></div>' +
            '<div id="psSpTnKpis" class="ps-sp2-kpis"></div>' +
            '<div class="ps-sp2-split"><div id="psSpTnTbl" class="ps-sp2-tbl-wrap"></div><div id="psSpTnSvg" class="ps-sp2-svgbox"></div></div>' +
          '</div>' +

          '<div class="ps-sp2-pane" data-pane="piper">' +
            '<div class="ps-sp2-card"><div class="ps-sp2-grid">' +
              '<div class="ps-sp2-fld"><label>Cols: Ca,Mg,NaK,Cl,SO4,HCO3</label><input id="psSpPpCols" type="text" value="0, 1, 2, 3, 4, 5"></div>' +
              '<div class="ps-sp2-fld"><button id="psSpPpRun" type="button" class="btn primary" style="height:27px">Plot Piper Diagram</button></div>' +
            '</div></div>' +
            '<div id="psSpPpKpis" class="ps-sp2-kpis"></div>' +
            '<div class="ps-sp2-split"><div id="psSpPpTbl" class="ps-sp2-tbl-wrap"></div><div id="psSpPpSvg" class="ps-sp2-svgbox"></div></div>' +
          '</div>' +

          '<div class="ps-sp2-pane" data-pane="taylor">' +
            '<div class="ps-sp2-card"><div class="ps-sp2-grid">' +
              '<div class="ps-sp2-fld"><label>Observed Reference Col</label><select id="psSpTyRef"></select></div>' +
              '<div class="ps-sp2-fld"><label>Model Cols (comma indices)</label><input id="psSpTyMods" type="text" value="1, 2"></div>' +
              '<div class="ps-sp2-fld"><button id="psSpTyRun" type="button" class="btn primary" style="height:27px">Plot Taylor Diagram</button></div>' +
            '</div></div>' +
            '<div id="psSpTyKpis" class="ps-sp2-kpis"></div>' +
            '<div class="ps-sp2-split"><div id="psSpTyTbl" class="ps-sp2-tbl-wrap"></div><div id="psSpTySvg" class="ps-sp2-svgbox"></div></div>' +
          '</div>' +

          '<div class="ps-sp2-pane" data-pane="forest">' +
            '<div class="ps-sp2-card"><div class="ps-sp2-grid">' +
              '<div class="ps-sp2-fld"><label>Study Label Col</label><select id="psSpFoLbl"></select></div>' +
              '<div class="ps-sp2-fld"><label>Effect Size Col</label><select id="psSpFoEff"></select></div>' +
              '<div class="ps-sp2-fld"><label>Std Error Col</label><select id="psSpFoSe"></select></div>' +
              '<div class="ps-sp2-fld"><button id="psSpFoRun" type="button" class="btn primary" style="height:27px">Run Forest Meta</button></div>' +
            '</div></div>' +
            '<div id="psSpFoKpis" class="ps-sp2-kpis"></div>' +
            '<div class="ps-sp2-split"><div id="psSpFoTbl" class="ps-sp2-tbl-wrap"></div><div id="psSpFoSvg" class="ps-sp2-svgbox"></div></div>' +
          '</div>' +
        '</div>' +
        '<div id="psSpPlFoot">' +
          '<span id="psSpPlStatus" class="ps-sp2-status">Ready — choose specialized plot columns.</span>' +
          '<button id="psSpPlDockBtn" type="button" class="btn">📌 Dock to Graph</button>' +
          '<button id="psSpPlToLayoutBtn" type="button" class="btn">-&gt; Layout Shelf</button>' +
          '<button id="psSpPlReportBtn" type="button" class="btn">Report Sheet</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(d);

    $('psSpPlClose').onclick = () => d.classList.remove('open');
    d.addEventListener('mousedown', e => { if(e.target === d) d.classList.remove('open'); });
    document.querySelectorAll('#psSpPlTabs .ps-sp2-tab').forEach(btn => {
      btn.onclick = () => {
        activeTab = btn.dataset.tab;
        document.querySelectorAll('#psSpPlTabs .ps-sp2-tab').forEach(b => b.classList.toggle('active', b === btn));
        document.querySelectorAll('#psSpPlBody .ps-sp2-pane').forEach(p => p.classList.toggle('active', p.dataset.pane === activeTab));
      };
    });

    const getNumCol = ci => {
      const cols = window.columns || [], nr = window.numRows || 0;
      if(ci < 0 || ci >= cols.length) return [];
      const out = [];
      for(let r = 0; r < nr; r++) out.push(parseFloat(cols[ci].values[r]));
      return out;
    };
    const renderKpis = (id, pairs) => {
      $(id).innerHTML = pairs.map(([k, v, cls]) => '<div class="ps-sp2-kpi"><div class="k">'+esc(k)+'</div><div class="v '+(cls||'')+'">'+esc(v)+'</div></div>').join('');
    };

    $('psSpTnRun').onclick = () => {
      try{
        const cols = window.columns || [];
        const iA = Number($('psSpTnA').value), iB = Number($('psSpTnB').value), iC = Number($('psSpTnC').value);
        const tn = ternaryPro(getNumCol(iA), getNumCol(iB), getNumCol(iC), { labels: [cols[iA].longName||cols[iA].name, cols[iB].longName||cols[iB].name, cols[iC].longName||cols[iC].name] });
        renderKpis('psSpTnKpis', [
          ['Points Plotted', String(tn.n), 'ps-sp2-ok'],
          ['Mean A% / B% / C%', (100*tn.centroid.fa).toFixed(1)+'% / '+(100*tn.centroid.fb).toFixed(1)+'% / '+(100*tn.centroid.fc).toFixed(1)+'%']
        ]);
        let tbl = '<table class="ps-sp2-tbl"><thead><tr><th>#</th><th>%A</th><th>%B</th><th>%C</th></tr></thead><tbody>';
        tn.pts.forEach((p, i) => tbl += '<tr><td>'+(i+1)+'</td><td>'+(100*p.fa).toFixed(1)+'%</td><td>'+(100*p.fb).toFixed(1)+'%</td><td>'+(100*p.fc).toFixed(1)+'%</td></tr>');
        tbl += '</tbody></table>';
        const dk = document.body.getAttribute('data-theme')==='dark';
        lastRenderFn = o2 => renderTernSvg(tn, o2);
        lastResHtml = tbl; lastSvg = lastRenderFn({ dark: false });
        $('psSpTnTbl').innerHTML = tbl; $('psSpTnSvg').innerHTML = lastRenderFn({ dark: dk });
        $('psSpPlStatus').textContent = 'Plotted ' + tn.n + ' compositions on 60-deg equilateral ternary diagram.';
      }catch(e){ $('psSpPlStatus').textContent = 'Ternary notice: ' + e.message; }
    };

    $('psSpPpRun').onclick = () => {
      try{
        const idxs = ($('psSpPpCols').value || '').trim().split(/[,\s]+/).filter(Boolean).map(Number).filter(Number.isFinite);
        if(idxs.length < 6) throw new Error('Specify 6 column indices (Ca, Mg, NaK, Cl, SO4, HCO3).');
        const pp = piperPro(getNumCol(idxs[0]), getNumCol(idxs[1]), getNumCol(idxs[2]), getNumCol(idxs[3]), getNumCol(idxs[4]), getNumCol(idxs[5]));
        renderKpis('psSpPpKpis', [['Water Samples', String(pp.n), 'ps-sp2-ok'], ['Primary Facies', pp.samples[0].facies]]);
        let tbl = '<table class="ps-sp2-tbl"><thead><tr><th>#</th><th>Hydrochemical Facies</th><th>Na+K %</th><th>Cl+SO4 %</th></tr></thead><tbody>';
        pp.samples.forEach((s, i) => tbl += '<tr><td>'+(i+1)+'</td><td>'+esc(s.facies)+'</td><td>'+(100*s.fNak).toFixed(1)+'%</td><td>'+(100*(s.fCl+s.fSo4)).toFixed(1)+'%</td></tr>');
        tbl += '</tbody></table>';
        const dk = document.body.getAttribute('data-theme')==='dark';
        lastRenderFn = o2 => renderPiperSvg(pp, o2);
        lastResHtml = tbl; lastSvg = lastRenderFn({ dark: false });
        $('psSpPpTbl').innerHTML = tbl; $('psSpPpSvg').innerHTML = lastRenderFn({ dark: dk });
        $('psSpPlStatus').textContent = 'Piper diagram rendered for ' + pp.n + ' water samples.';
      }catch(e){ $('psSpPlStatus').textContent = 'Piper notice: ' + e.message; }
    };

    $('psSpTyRun').onclick = () => {
      try{
        const cols = window.columns || [];
        const obs = getNumCol(Number($('psSpTyRef').value)).filter(Number.isFinite);
        const modIdxs = ($('psSpTyMods').value || '').trim().split(/[,\s]+/).filter(Boolean).map(Number).filter(Number.isFinite);
        const mods = modIdxs.map(ci => getNumCol(ci).slice(0, obs.length));
        const names = modIdxs.map(ci => (cols[ci] && (cols[ci].longName || cols[ci].name)) || 'Model');
        const ty = taylorPro(obs, mods, names);
        const best = ty.models.slice().sort((a, b) => b.skillS - a.skillS)[0];
        renderKpis('psSpTyKpis', [['Reference SD', fmt(ty.sdObs, 3)], ['Top Skill Model', best.name + ' (S=' + best.skillS.toFixed(3) + ')', 'ps-sp2-ok']]);
        let tbl = '<table class="ps-sp2-tbl"><thead><tr><th>Model</th><th>Corr r</th><th>RMSD</th><th>Skill S</th></tr></thead><tbody>';
        ty.models.forEach(m => tbl += '<tr><td>'+esc(m.name)+'</td><td>'+m.r.toFixed(4)+'</td><td>'+fmt(m.centeredRmsd,3)+'</td><td>'+m.skillS.toFixed(4)+'</td></tr>');
        tbl += '</tbody></table>';
        const dk = document.body.getAttribute('data-theme')==='dark';
        lastRenderFn = o2 => renderTaylorSvg(ty, o2);
        lastResHtml = tbl; lastSvg = lastRenderFn({ dark: false });
        $('psSpTyTbl').innerHTML = tbl; $('psSpTySvg').innerHTML = lastRenderFn({ dark: dk });
        $('psSpPlStatus').textContent = 'Taylor diagram complete (' + ty.models.length + ' models evaluated).';
      }catch(e){ $('psSpPlStatus').textContent = 'Taylor notice: ' + e.message; }
    };

    $('psSpFoRun').onclick = () => {
      try{
        const cols = window.columns || [], nr = window.numRows || 0;
        const lIdx = Number($('psSpFoLbl').value), eIdx = Number($('psSpFoEff').value), sIdx = Number($('psSpFoSe').value);
        const lbls = (cols[lIdx] && cols[lIdx].values || []).slice(0, nr);
        const fo = forestMetaPro(lbls, getNumCol(eIdx), getNumCol(sIdx));
        renderKpis('psSpFoKpis', [
          ['Pooled RE [95%CI]', fmt(fo.reEst, 3) + ' [' + fmt(fo.reCI[0], 2) + ', ' + fmt(fo.reCI[1], 2) + ']', 'ps-sp2-ok'],
          ['Fixed Effect Est', fmt(fo.feEst, 3) + ' (p=' + fmtP(fo.feP) + ')'],
          ['Heterogeneity I^2', fo.i2Pct.toFixed(1) + '% (Q=' + fmt(fo.Q, 2) + ', p=' + fmtP(fo.qPval) + ')'],
          ['Between-Study tau^2', fmt(fo.tau2, 4)]
        ]);
        let tbl = '<table class="ps-sp2-tbl"><thead><tr><th>Study</th><th>Effect [95%CI]</th><th>RE Weight</th></tr></thead><tbody>';
        fo.studies.forEach(s => tbl += '<tr><td>'+esc(s.label)+'</td><td>'+fmt(s.y,3)+' ['+fmt(s.lo,2)+', '+fmt(s.hi,2)+']</td><td>'+s.pctWeightRE.toFixed(1)+'%</td></tr>');
        tbl += '</tbody></table>';
        const dk = document.body.getAttribute('data-theme')==='dark';
        lastRenderFn = o2 => renderForestSvg(fo, o2);
        lastResHtml = tbl; lastSvg = lastRenderFn({ dark: false });
        $('psSpFoTbl').innerHTML = tbl; $('psSpFoSvg').innerHTML = lastRenderFn({ dark: dk });
        $('psSpPlStatus').textContent = 'Meta-Analysis complete: Pooled RE=' + fmt(fo.reEst, 3) + ', I^2=' + fo.i2Pct.toFixed(1) + '%.';
      }catch(e){ $('psSpPlStatus').textContent = 'Forest Meta notice: ' + e.message; }
    };

    $('psSpPlDockBtn').onclick = () => {
      if(!lastRenderFn || !window.PSK || !window.PSK.dockSvg) return;
      window.PSK.dockSvg('spec_' + activeTab, activeTab.toUpperCase() + ' Diagram', lastRenderFn);
      d.classList.remove('open');
    };
    $('psSpPlToLayoutBtn').onclick = () => {
      if(!lastSvg || !window.PS_LAYOUT_COMPOSE_PRO) return;
      window.PS_LAYOUT_COMPOSE_PRO.addPanelSvg(lastSvg, activeTab.toUpperCase() + ' Plot');
      $('psSpPlStatus').textContent = 'Added ' + activeTab.toUpperCase() + ' SVG to Layout Composer Shelf.';
    };

    $('psSpPlReportBtn').onclick = () => {
      if(typeof window.psCreateReportSheet !== 'function') return;
      window.psCreateReportSheet({ title: 'Specialized Plot (' + activeTab.toUpperCase() + ')', category: 'SPECIAL PLOTS', html: (lastSvg || '') + (lastResHtml || '') });
      $('psSpPlStatus').textContent = 'Saved persistent Report Sheet.';
    };

    ensureModal._sync = () => {
      const cols = window.columns || [];
      const opts = cols.map((c, i) => '<option value="'+i+'">'+esc(c.longName || c.name)+' ('+c.type+')</option>').join('');
      [['psSpTnA',0],['psSpTnB',1],['psSpTnC',2],['psSpTyRef',0],['psSpFoLbl',0],['psSpFoEff',1],['psSpFoSe',2]].forEach(([id, def]) => {
        if($(id)){ $(id).innerHTML = opts; if(cols.length) $(id).value = String(Math.min(def, cols.length - 1)); }
      });
    };
  }

  function open(opts){
    ensureModal();
    if(ensureModal._sync) ensureModal._sync();
    const tab = (opts && opts.tab) ? opts.tab : 'tern';
    const b = document.querySelector('#psSpPlTabs .ps-sp2-tab[data-tab="'+tab+'"]');
    if(b) b.click();
    $('psSpecPlotsBack').classList.add('open');
  }

  function installHooks(){
    const prevBtn = $('psLayoutCompBtn') || $('psThermalProBtn') || $('psStatProBtn');
    if(prevBtn && prevBtn.parentElement && !$('psSpecPlotsBtn')){
      const b = document.createElement('button');
      b.type = 'button'; b.id = 'psSpecPlotsBtn'; b.className = 'btn';
      b.textContent = 'Ternary / Piper / Forest...';
      b.title = 'True 60-deg Barycentric Ternary, Piper Hydrochemistry, Taylor Skill & Meta-Analysis Forest Plot';
      b.onclick = () => open({ tab: 'tern' });
      prevBtn.parentElement.appendChild(b);
    }
    const graphDrop = ($('mGrPlotDet') && $('mGrPlotDet').parentElement) || document.querySelector('[data-menu="graph"] .m-drop');
    if(graphDrop && !$('mGrSpecPlotsPro')){
      const mb = document.createElement('button');
      mb.type = 'button'; mb.id = 'mGrSpecPlotsPro';
      mb.textContent = 'Specialized (Ternary / Piper / Taylor / Forest)...';
      mb.onclick = () => open({ tab: 'tern' });
      graphDrop.appendChild(mb);
    }
    if(window._psAnalysis && typeof window._psAnalysis.add === 'function' && !window.__psSpecPlotsMenuAdded){
      window.__psSpecPlotsMenuAdded = true;
      window._psAnalysis.add('Specialized Plots (Ternary, Piper, Taylor, Forest Meta)...', () => open({ tab: 'tern' }));
    }
  }

  function init(){
    installHooks();
    setTimeout(installHooks, 180);
    if(typeof window.addEventListener === 'function') window.addEventListener('load', () => setTimeout(installHooks, 960));
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.PS_SPECIAL_PLOTS_PRO = {
    ternaryPro, piperPro, taylorPro, forestMetaPro,
    open, installHooks
  };
  window.psOriginR4Step05Init = init;

  if(window.PSX && PSX.bump){
    PSX.bump('v172', 282, 'PlotStudio Round 4 Step 5/10: Specialized Plots Pro — True Barycentric Ternary, Piper, Taylor & Forest Meta-Analysis');
  }
})();
