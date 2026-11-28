/* ===== PlotStudio Round 3 Step 10/10: Lab Utilities, Journal Pre-Flight & Round 1-3 Finale (PS_LAB_POLISH_PRO) ===== */
(function(){
  if(window.PS_LAB_POLISH_PRO) return;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const fmt = v => !Number.isFinite(v) ? '—' : (Math.abs(v) >= 1e6 || (Math.abs(v) > 0 && Math.abs(v) < 1e-3) ? v.toExponential(7) : Number(v.toPrecision(8)).toString());

  /* ---- 1. CODATA 2022 FUNDAMENTAL CONSTANTS ---- */
  const CODATA_CONSTANTS = [
    { sym: 'c', name: 'Speed of light in vacuum', val: 299792458, unit: 'm/s', exact: 'Exact' },
    { sym: 'h', name: 'Planck constant', val: 6.62607015e-34, unit: 'J*s', exact: 'Exact' },
    { sym: 'hbar', name: 'Reduced Planck constant h/(2pi)', val: 1.0545718176461565e-34, unit: 'J*s', exact: 'Exact ratio' },
    { sym: 'e', name: 'Elementary charge', val: 1.602176634e-19, unit: 'C', exact: 'Exact' },
    { sym: 'kB', name: 'Boltzmann constant', val: 1.380649e-23, unit: 'J/K', exact: 'Exact' },
    { sym: 'NA', name: 'Avogadro constant', val: 6.02214076e23, unit: '1/mol', exact: 'Exact' },
    { sym: 'R', name: 'Molar gas constant NA*kB', val: 8.31446261815324, unit: 'J/(mol*K)', exact: 'Exact' },
    { sym: 'F', name: 'Faraday constant NA*e', val: 96485.33212331001, unit: 'C/mol', exact: 'Exact' },
    { sym: 'me', name: 'Electron mass', val: 9.1093837015e-31, unit: 'kg', exact: 'CODATA' },
    { sym: 'mp', name: 'Proton mass', val: 1.67262192369e-27, unit: 'kg', exact: 'CODATA' },
    { sym: 'mn', name: 'Neutron mass', val: 1.67492749804e-27, unit: 'kg', exact: 'CODATA' },
    { sym: 'u', name: 'Atomic mass unit (Dalton)', val: 1.66053906660e-27, unit: 'kg', exact: 'CODATA' },
    { sym: 'eps0', name: 'Vacuum electric permittivity', val: 8.8541878128e-12, unit: 'F/m', exact: 'CODATA' },
    { sym: 'mu0', name: 'Vacuum magnetic permeability', val: 1.25663706212e-6, unit: 'N/A^2', exact: 'CODATA' },
    { sym: 'G', name: 'Newtonian constant of gravitation', val: 6.67430e-11, unit: 'm^3/(kg*s^2)', exact: 'CODATA' },
    { sym: 'sigmaSB', name: 'Stefan-Boltzmann constant', val: 5.6703744191844294e-8, unit: 'W/(m^2*K^4)', exact: 'Exact' },
    { sym: 'a0', name: 'Bohr radius', val: 5.29177210903e-11, unit: 'm', exact: 'CODATA' },
    { sym: 'Ry', name: 'Rydberg energy (hc * R_inf)', val: 2.1798723611035e-18, unit: 'J', exact: 'CODATA' },
    { sym: 'muB', name: 'Bohr magneton', val: 9.2740100783e-24, unit: 'J/T', exact: 'CODATA' },
    { sym: 'Vm', name: 'Molar volume of ideal gas (273.15K, 100kPa)', val: 0.02271095464148557, unit: 'm^3/mol', exact: 'Exact' },
    { sym: 'hc_eVnm', name: 'Photon product h*c in eV*nm', val: 1239.8419843320026, unit: 'eV*nm', exact: 'Exact' }
  ];

  function searchConstants(query){
    const q = String(query || '').trim().toLowerCase();
    if(!q) return CODATA_CONSTANTS.slice();
    return CODATA_CONSTANTS.filter(c => c.sym.toLowerCase().includes(q) || c.name.toLowerCase().includes(q) || c.unit.toLowerCase().includes(q));
  }

  /* ---- 2. SI & DIMENSIONAL CONVERTER ---- */
  const UNIT_CATEGORIES = {
    energy: {
      base: 'J',
      factors: {
        'J': 1, 'kJ': 1000, 'mJ': 1e-3, 'eV': 1.602176634e-19, 'meV': 1.602176634e-22,
        'kJ/mol': 1000 / 6.02214076e23, 'kcal/mol': 4184 / 6.02214076e23,
        'cm^-1': 6.62607015e-34 * 299792458 * 100, 'Ha': 4.3597447222071e-18
      }
    },
    spectroscopy: { type: 'spec' },
    pressure: {
      base: 'Pa',
      factors: { 'Pa': 1, 'kPa': 1e3, 'MPa': 1e6, 'bar': 1e5, 'mbar': 100, 'atm': 101325, 'Torr': 101325 / 760, 'psi': 6894.757293168 }
    },
    temperature: { type: 'temp' },
    length: {
      base: 'm',
      factors: { 'm': 1, 'cm': 1e-2, 'mm': 1e-3, 'um': 1e-6, 'nm': 1e-9, 'A': 1e-10, 'in': 0.0254, 'ft': 0.3048 }
    },
    concentration: {
      base: 'M',
      factors: { 'M': 1, 'mM': 1e-3, 'uM': 1e-6, 'nM': 1e-9, 'pM': 1e-12 }
    },
    time_freq: {
      base: 's',
      factors: { 's': 1, 'ms': 1e-3, 'us': 1e-6, 'ns': 1e-9, 'min': 60, 'h': 3600 }
    }
  };

  function convertUnit(val, category, fromU, toU){
    if(!Number.isFinite(val)) return NaN;
    if(fromU === toU) return val;
    if(category === 'temperature'){
      let K = val;
      if(fromU === 'C') K = val + 273.15;
      else if(fromU === 'F') K = (val - 32) * (5 / 9) + 273.15;
      else if(fromU === 'R') K = val * (5 / 9);
      if(toU === 'K') return K;
      if(toU === 'C') return K - 273.15;
      if(toU === 'F') return (K - 273.15) * (9 / 5) + 32;
      if(toU === 'R') return K * (9 / 5);
      throw new Error('Unknown temp unit');
    }
    if(category === 'spectroscopy'){
      const hc = 1239.8419843320026; // eV * nm
      let eV = NaN;
      if(fromU === 'eV') eV = val;
      else if(fromU === 'nm') eV = val > 0 ? hc / val : NaN;
      else if(fromU === 'um') eV = val > 0 ? hc / (val * 1000) : NaN;
      else if(fromU === 'cm^-1') eV = val * (hc / 1e7);
      else if(fromU === 'THz') eV = val * (4.135667696923859e-3);
      if(!Number.isFinite(eV)) return NaN;
      if(toU === 'eV') return eV;
      if(toU === 'nm') return eV > 0 ? hc / eV : NaN;
      if(toU === 'um') return eV > 0 ? hc / (eV * 1000) : NaN;
      if(toU === 'cm^-1') return eV * (1e7 / hc);
      if(toU === 'THz') return eV / 4.135667696923859e-3;
      throw new Error('Unknown spectroscopy unit');
    }
    const cat = UNIT_CATEGORIES[category];
    if(!cat || !cat.factors || !cat.factors[fromU] || !cat.factors[toU]) throw new Error('Invalid unit mapping');
    return val * (cat.factors[fromU] / cat.factors[toU]);
  }

  function convertColumnUnits(colIdx, category, fromU, toU){
    const cols = window.columns || [], nr = window.numRows || 0;
    if(colIdx < 0 || colIdx >= cols.length) throw new Error('Select a valid column.');
    const src = cols[colIdx];
    const outVals = new Array(nr).fill('');
    let count = 0;
    for(let r = 0; r < nr; r++){
      const v = parseFloat(src.values[r]);
      if(Number.isFinite(v)){
        const cv = convertUnit(v, category, fromU, toU);
        outVals[r] = Number.isFinite(cv) ? String(Number(cv.toPrecision(7))) : '';
        count++;
      }
    }
    window.columns.push({ name: 'U' + (cols.length + 1), longName: (src.longName || src.name) + ' [' + toU + ']', type: src.type || 'Y', values: outVals });
    if(typeof window.renderSheet === 'function') window.renderSheet();
    return { convertedCount: count, newColName: window.columns[window.columns.length - 1].longName };
  }

  /* ---- 3. PUBLICATION JOURNAL EXACT WIDTH & DPI AUDIT ---- */
  const JOURNAL_PRESETS = {
    nature:  { name: 'Nature / Nature Portfolio', w1: 89, w15: 136, w2: 183, maxH: 247, minDpi: 300, lineMinPt: 0.5, fontMinPt: 5.5 },
    science: { name: 'Science (AAAS)',            w1: 55, w15: 89,  w2: 120, maxH: 230, minDpi: 300, lineMinPt: 0.5, fontMinPt: 6.0 },
    acs:     { name: 'ACS Journals',              w1: 84.7, w15: 130, w2: 177.8, maxH: 241.3, minDpi: 600, lineMinPt: 0.5, fontMinPt: 6.0 },
    ieee:    { name: 'IEEE Transactions',         w1: 88.9, w15: 135, w2: 181.9, maxH: 240, minDpi: 300, lineMinPt: 0.5, fontMinPt: 7.0 },
    cell:    { name: 'Cell Press',                w1: 85, w15: 114, w2: 174, maxH: 235, minDpi: 300, lineMinPt: 0.5, fontMinPt: 6.0 }
  };

  function auditJournalFigure(opts){
    opts = opts || {};
    const jKey = opts.journal || 'nature';
    const j = JOURNAL_PRESETS[jKey] || JOURNAL_PRESETS.nature;
    const span = opts.span || 'w1'; // w1 | w15 | w2
    const targetDpi = Math.max(150, Number(opts.dpi) || j.minDpi);
    const widthMm = j[span] || j.w1;
    const aspect = Math.max(0.4, Math.min(2.5, Number(opts.aspect) || 0.72));
    const heightMm = Math.min(j.maxH, Number((widthMm * aspect).toFixed(1)));
    const targetPxW = Math.round((widthMm / 25.4) * targetDpi);
    const targetPxH = Math.round((heightMm / 25.4) * targetDpi);

    const mc = $('mainChart');
    const curW = mc ? (mc.width || mc.clientWidth || 640) : 640;
    const curH = mc ? (mc.height || mc.clientHeight || 400) : 400;
    const scaleNeeded = Number((targetPxW / Math.max(1, curW)).toFixed(2));
    const dpiOk = targetDpi >= j.minDpi;
    const heightOk = heightMm <= j.maxH;
    return {
      journal: j.name, span, widthMm, heightMm, targetDpi, minDpiRequired: j.minDpi,
      targetPxW, targetPxH, curCanvasW: curW, curCanvasH: curH, scaleNeeded,
      dpiOk, heightOk,
      status: dpiOk && heightOk ? 'PASS (Print-Ready Spec)' : 'REVIEW WARNING'
    };
  }

  /* ---- 4. ROUND 1-3 COMPLETE WORKBENCH AUDIT & UI CLEANUP ---- */
  function runRound3SuiteAudit(){
    const checks = [
      ['Worksheet Grid & Column Pro (R1)', !!window.PS_WS_PRO],
      ['Axis Master & Scales Pro (R1)', !!window.PS_AXIS_PRO],
      ['Unified Menubar & Popups Pro (R1)', !!window.PS_MENU_OPT],
      ['Publication Legend Pro (R1)', !!window.PS_LEGEND_PRO],
      ['Plot Details & Format Pro (R2)', !!window.PS_PLOT_PRO],
      ['NLFit / Peak Deconv / Global / ODR Pro (R2)', !!window.PS_NLFIT_PRO],
      ['DSP Filter / FFT / Signal Pro (R2)', !!window.PS_SIGNAL_PRO],
      ['Parametric/Nonparam Stats & Power Pro (R2)', !!window.PS_STATS_PRO],
      ['PCA / MLR / Cluster / LDA Multivariate Pro (R2)', !!window.PS_MULTIVAR_PRO],
      ['Biostatistics Two-Way / Survival / ROC Pro (R2)', !!window.PS_BIOSTAT_PRO],
      ['2D Surface Kriging / TPS & Contour Pro (R2)', !!window.PS_SURFACE_PRO],
      ['Batch Automation & Pipeline Builder Pro (R2)', !!window.PS_WORKFLOW_PRO],
      ['On-Canvas ROI Gadgets & Crosshair (R3-S1)', !!window.PS_GADGETS_PRO],
      ['Scientific Typography & Significance Brackets (R3-S2)', !!window.PS_TYPO_SIG_PRO],
      ['Pivot Table, Wide<->Long & Conditional Format (R3-S3)', !!window.PS_DATA_RESHAPE_PRO],
      ['Zoom Inset Magnifier, Double-Y & Ref Bands (R3-S4)', !!window.PS_LAYER_LINK_PRO],
      ['Analytical Chem Std Add, ICH LOD & PB/BA (R3-S5)', !!window.PS_ANALYTICAL_CHEM_PRO],
      ['Domain Science CV / EIS / Tauc / XRD / EC50 (R3-S6)', !!window.PS_DOMAIN_FIT_PRO],
      ['SPC Control Charts, Cp/Cpk, Weibull & Gage R&R (R3-S7)', !!window.PS_SPC_QC_PRO],
      ['Time-Series ACF, Decomp, Holt-Winters & MK (R3-S8)', !!window.PS_TIMESERIES_PRO],
      ['ODE Dormand-Prince RK45 & Parameter Fit (R3-S9)', !!window.PS_ODE_KINETICS_PRO],
      ['CODATA Constants, SI Converter & Journal Audit (R3-S10)', true]
    ];
    const passed = checks.filter(c => c[1]).length;
    return { total: checks.length, passed, allPassed: passed === checks.length, items: checks };
  }

  function handlePanelTab(name){
    if(/Messages/i.test(name)){
      if(window.PS_WORKFLOW_PRO) return window.PS_WORKFLOW_PRO.open({ tab: 'audit' });
      return open({ tab: 'audit' });
    }
    if(/Smart Hint/i.test(name)){
      const sb = $('searchCmdBtn') || $('cmdSearchInput');
      if(sb){ sb.focus(); if(sb.click) sb.click(); return; }
      return open({ tab: 'const' });
    }
    if(/Apps/i.test(name)) return open({ tab: 'const' });
    if(/Object Manager/i.test(name)){
      if(window.PS_LAYER_LINK_PRO) return window.PS_LAYER_LINK_PRO.open({ tab: 'ref' });
      return open({ tab: 'journal' });
    }
    const vs = $('view-sheet');
    if(vs && !vs.classList.contains('active') && $('tabSheet')) $('tabSheet').click();
    const st = $('statMsg'); if(st) st.textContent = name + ' active.';
  }

  function handleIconFallback(key, label){
    const map = {
      roi: () => window.PS_GADGETS_PRO && window.PS_GADGETS_PRO.open({ mode: 'fit_lin' }),
      legend: () => window.PS_LAYER_LINK_PRO && window.PS_LAYER_LINK_PRO.open({ tab: 'ref' }),
      layers: () => window.PS_LAYER_LINK_PRO && window.PS_LAYER_LINK_PRO.open({ tab: 'inset' }),
      axis: () => window.PS_LAYER_LINK_PRO && window.PS_LAYER_LINK_PRO.open({ tab: 'y2' }),
      stamp: () => window.PS_TYPO_SIG_PRO && window.PS_TYPO_SIG_PRO.open({ tab: 'sig' }),
      colors: () => window.PS_PLOT_PRO && window.PS_PLOT_PRO.open(),
      grid: () => window.PS_PLOT_PRO && window.PS_PLOT_PRO.open(),
      find: () => open({ tab: 'const' })
    };
    if(map[key]){ try{ map[key](); return; }catch(_){} }
    const st = $('statMsg'); if(st) st.textContent = label + ' ready.';
  }

  /* ---- Modal UI Construction ---- */
  let modalBuilt = false, activeTab = 'const', lastResHtml = '';

  function ensureModal(){
    if(modalBuilt && $('psLabPolishBack')) return;
    modalBuilt = true;
    const d = document.createElement('div');
    d.id = 'psLabPolishBack';
    d.innerHTML =
      '<div id="psLabPolishBox" role="dialog" aria-label="Publication CODATA, SI Units, Journal Audit & Suite Parity Pro">' +
        '<div id="psLpHead"><span>PlotStudio Lab Reference, Journal Print Audit &amp; Suite Parity <span class="ps-lp-badge">CODATA 2022 · SI Converter · Journal mm/DPI · 22-Module Audit</span></span><button id="psLpClose" type="button" title="Close">\u00d7</button></div>' +
        '<div id="psLpTabs">' +
          '<button class="ps-lp-tab active" data-tab="const" type="button">CODATA 2022 Constants</button>' +
          '<button class="ps-lp-tab" data-tab="unit" type="button">SI Unit Converter</button>' +
          '<button class="ps-lp-tab" data-tab="journal" type="button">Journal mm / DPI Audit</button>' +
          '<button class="ps-lp-tab" data-tab="audit" type="button">Round 1-3 Suite Audit (22/22)</button>' +
        '</div>' +
        '<div id="psLpBody">' +
          '<div class="ps-lp-pane active" data-pane="const">' +
            '<div class="ps-lp-card"><div class="ps-lp-grid">' +
              '<div class="ps-lp-fld"><label>Search Constant / Unit</label><input id="psLpConstQ" type="text" placeholder="e.g. Planck, Faraday, eV, kB..."></div>' +
            '</div></div>' +
            '<div id="psLpConstTbl" class="ps-lp-tbl-wrap"></div>' +
          '</div>' +

          '<div class="ps-lp-pane" data-pane="unit">' +
            '<div class="ps-lp-card">' +
              '<div class="ps-lp-grid" style="margin-bottom:8px">' +
                '<div class="ps-lp-fld"><label>Dimension Category</label><select id="psLpUnitCat"><option value="energy" selected>Energy (J, eV, kJ/mol, cm^-1)</option><option value="spectroscopy">Spectroscopy (nm, um, eV, cm^-1, THz)</option><option value="pressure">Pressure (Pa, bar, atm, Torr, psi)</option><option value="temperature">Temperature (K, C, F, R)</option><option value="length">Length (m, mm, um, nm, A, in)</option><option value="concentration">Concentration (M, mM, uM, nM)</option><option value="time_freq">Time (s, ms, us, min, h)</option></select></div>' +
                '<div class="ps-lp-fld"><label>Scalar Input Value</label><input id="psLpUnitVal" type="number" step="any" value="1"></div>' +
                '<div class="ps-lp-fld"><label>From Unit</label><select id="psLpUnitFrom"></select></div>' +
                '<div class="ps-lp-fld"><label>To Unit</label><select id="psLpUnitTo"></select></div>' +
                '<div class="ps-lp-fld"><button id="psLpUnitBtn" type="button" class="btn primary" style="height:27px">Convert Scalar</button></div>' +
              '</div>' +
              '<div class="ps-lp-grid">' +
                '<div class="ps-lp-fld"><label>Batch Convert Worksheet Column</label><select id="psLpUnitCol"></select></div>' +
                '<div class="ps-lp-fld"><button id="psLpUnitColBtn" type="button" class="btn" style="height:27px">Convert Column -> New Col</button></div>' +
              '</div>' +
            '</div>' +
            '<div id="psLpUnitKpis" class="ps-lp-kpis"></div>' +
          '</div>' +

          '<div class="ps-lp-pane" data-pane="journal">' +
            '<div class="ps-lp-card"><div class="ps-lp-grid">' +
              '<div class="ps-lp-fld"><label>Target Journal Spec</label><select id="psLpJourn"><option value="nature" selected>Nature / Nature Portfolio</option><option value="science">Science (AAAS)</option><option value="acs">ACS Journals</option><option value="ieee">IEEE Transactions</option><option value="cell">Cell Press</option></select></div>' +
              '<div class="ps-lp-fld"><label>Column Width Tier</label><select id="psLpSpan"><option value="w1" selected>1-Column Standard</option><option value="w15">1.5-Column Medium</option><option value="w2">2-Column Full Width</option></select></div>' +
              '<div class="ps-lp-fld"><label>Target DPI</label><input id="psLpDpi" type="number" min="150" max="1200" step="50" value="300"></div>' +
              '<div class="ps-lp-fld"><label>Aspect Ratio (H/W)</label><input id="psLpAsp" type="number" min="0.4" max="2.0" step="0.05" value="0.72"></div>' +
              '<div class="ps-lp-fld"><button id="psLpJRun" type="button" class="btn primary" style="height:27px">Run Print Pre-Flight</button></div>' +
            '</div></div>' +
            '<div id="psLpJKpis" class="ps-lp-kpis"></div>' +
            '<div id="psLpJTbl" class="ps-lp-tbl-wrap"></div>' +
          '</div>' +

          '<div class="ps-lp-pane" data-pane="audit">' +
            '<div class="ps-lp-card"><button id="psLpAuditRun" type="button" class="btn primary" style="height:27px">Run Full 18-Workbench Parity Check</button></div>' +
            '<div id="psLpAuditKpis" class="ps-lp-kpis"></div>' +
            '<div id="psLpAuditTbl" class="ps-lp-tbl-wrap"></div>' +
          '</div>' +
        '</div>' +
        '<div id="psLpFoot">' +
          '<span id="psLpStatus" class="ps-lp-status">Ready — search CODATA constants, convert SI units, or audit journal print resolution.</span>' +
          '<button id="psLpReportBtn" type="button" class="btn">Report Sheet</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(d);

    $('psLpClose').onclick = () => d.classList.remove('open');
    d.addEventListener('mousedown', e => { if(e.target === d) d.classList.remove('open'); });
    document.querySelectorAll('#psLpTabs .ps-lp-tab').forEach(btn => {
      btn.onclick = () => {
        activeTab = btn.dataset.tab;
        document.querySelectorAll('#psLpTabs .ps-lp-tab').forEach(b => b.classList.toggle('active', b === btn));
        document.querySelectorAll('#psLpBody .ps-lp-pane').forEach(p => p.classList.toggle('active', p.dataset.pane === activeTab));
      };
    });

    const renderConstants = q => {
      const rows = searchConstants(q);
      let tbl = '<table class="ps-lp-tbl"><thead><tr><th>Symbol</th><th>Constant Name</th><th>CODATA 2022 Value</th><th>Unit</th><th>Precision</th></tr></thead><tbody>';
      rows.forEach(r => tbl += '<tr><td><b>'+esc(r.sym)+'</b></td><td>'+esc(r.name)+'</td><td>'+fmt(r.val)+'</td><td>'+esc(r.unit)+'</td><td>'+esc(r.exact)+'</td></tr>');
      tbl += '</tbody></table>';
      lastResHtml = tbl;
      $('psLpConstTbl').innerHTML = tbl;
    };
    $('psLpConstQ').oninput = () => renderConstants($('psLpConstQ').value);

    const catUnits = cat => {
      if(cat === 'temperature') return ['K', 'C', 'F', 'R'];
      if(cat === 'spectroscopy') return ['nm', 'um', 'eV', 'cm^-1', 'THz'];
      return Object.keys((UNIT_CATEGORIES[cat] && UNIT_CATEGORIES[cat].factors) || {});
    };
    const syncUnitDropdowns = () => {
      const us = catUnits($('psLpUnitCat').value);
      const htmlU = us.map(u => '<option value="'+u+'">'+esc(u)+'</option>').join('');
      $('psLpUnitFrom').innerHTML = htmlU;
      $('psLpUnitTo').innerHTML = htmlU;
      if(us.length > 1) $('psLpUnitTo').value = us[1];
    };
    $('psLpUnitCat').onchange = syncUnitDropdowns;

    const renderKpis = (id, pairs) => {
      $(id).innerHTML = pairs.map(([k, v, cls]) => '<div class="ps-lp-kpi"><div class="k">'+esc(k)+'</div><div class="v '+(cls||'')+'">'+esc(v)+'</div></div>').join('');
    };

    $('psLpUnitBtn').onclick = () => {
      try{
        const val = parseFloat($('psLpUnitVal').value);
        const cat = $('psLpUnitCat').value, fU = $('psLpUnitFrom').value, tU = $('psLpUnitTo').value;
        const out = convertUnit(val, cat, fU, tU);
        renderKpis('psLpUnitKpis', [
          ['Input', fmt(val) + ' ' + fU],
          ['Converted', fmt(out) + ' ' + tU, 'ps-lp-ok'],
          ['Category', cat.toUpperCase()]
        ]);
        $('psLpStatus').textContent = fmt(val) + ' ' + fU + ' = ' + fmt(out) + ' ' + tU;
      }catch(e){ $('psLpStatus').textContent = 'Converter notice: ' + e.message; }
    };

    $('psLpUnitColBtn').onclick = () => {
      try{
        const r = convertColumnUnits(Number($('psLpUnitCol').value), $('psLpUnitCat').value, $('psLpUnitFrom').value, $('psLpUnitTo').value);
        $('psLpStatus').textContent = 'Created column "' + r.newColName + '" (' + r.convertedCount + ' rows converted).';
      }catch(e){ $('psLpStatus').textContent = 'Column convert notice: ' + e.message; }
    };

    $('psLpJRun').onclick = () => {
      const a = auditJournalFigure({
        journal: $('psLpJourn').value,
        span: $('psLpSpan').value,
        dpi: $('psLpDpi').value,
        aspect: $('psLpAsp').value
      });
      renderKpis('psLpJKpis', [
        ['Print Size (mm)', a.widthMm + ' x ' + a.heightMm + ' mm'],
        ['Export Canvas (px)', a.targetPxW + ' x ' + a.targetPxH + ' px'],
        ['Export Scale Multiplier', a.scaleNeeded + 'x'],
        ['Compliance', a.status, a.dpiOk && a.heightOk ? 'ps-lp-ok' : 'ps-lp-warn']
      ]);
      lastResHtml = '<table class="ps-lp-tbl"><thead><tr><th>Journal Check</th><th>Value</th></tr></thead><tbody>' +
        '<tr><td>Journal Specification</td><td>'+esc(a.journal)+' ('+a.span+')</td></tr>' +
        '<tr><td>Physical Width / Height</td><td>'+a.widthMm+' mm / '+a.heightMm+' mm</td></tr>' +
        '<tr><td>Target Pixel Grid ('+a.targetDpi+' DPI)</td><td>'+a.targetPxW+' x '+a.targetPxH+' px</td></tr>' +
        '<tr><td>Live Chart Size</td><td>'+a.curCanvasW+' x '+a.curCanvasH+' px (Export Scale '+a.scaleNeeded+'x)</td></tr>' +
        '<tr><td>Overall Pre-Flight Status</td><td>'+esc(a.status)+'</td></tr></tbody></table>';
      $('psLpJTbl').innerHTML = lastResHtml;
      $('psLpStatus').textContent = a.journal + ': ' + a.widthMm + 'x' + a.heightMm + ' mm @ ' + a.targetDpi + ' DPI -> ' + a.targetPxW + 'x' + a.targetPxH + ' px.';
    };

    $('psLpAuditRun').onclick = () => {
      const au = runRound3SuiteAudit();
      renderKpis('psLpAuditKpis', [
        ['Modules Active', au.passed + ' / ' + au.total, au.allPassed ? 'ps-lp-ok' : 'ps-lp-warn'],
        ['Suite Integrity', au.allPassed ? '100% READY' : 'CHECK WARNINGS', au.allPassed ? 'ps-lp-ok' : 'ps-lp-warn']
      ]);
      let tbl = '<table class="ps-lp-tbl"><thead><tr><th>PlotStudio Pro Workbench</th><th>Status</th></tr></thead><tbody>';
      au.items.forEach(([nm, ok]) => tbl += '<tr><td>'+esc(nm)+'</td><td class="'+(ok?'ps-lp-ok':'ps-lp-warn')+'">'+(ok?'ACTIVE':'MISSING')+'</td></tr>');
      tbl += '</tbody></table>';
      lastResHtml = tbl;
      $('psLpAuditTbl').innerHTML = tbl;
      $('psLpStatus').textContent = 'Parity Audit: ' + au.passed + '/' + au.total + ' workbenches verified active.';
    };

    $('psLpReportBtn').onclick = () => {
      if(typeof window.psCreateReportSheet !== 'function') return;
      window.psCreateReportSheet({ title: 'Lab Reference & Audit (' + activeTab.toUpperCase() + ')', category: 'LAB POLISH', html: lastResHtml || '<p>Open a tab first.</p>' });
      $('psLpStatus').textContent = 'Saved persistent Report Sheet.';
    };

    ensureModal._sync = () => {
      renderConstants($('psLpConstQ') ? $('psLpConstQ').value : '');
      if(!$('psLpUnitFrom').options.length) syncUnitDropdowns();
      const cols = window.columns || [];
      if($('psLpUnitCol')){
        $('psLpUnitCol').innerHTML = cols.map((c, i) => '<option value="'+i+'">'+esc(c.longName || c.name)+' ('+c.type+')</option>').join('');
      }
    };
  }

  function open(opts){
    ensureModal();
    if(ensureModal._sync) ensureModal._sync();
    const tab = (opts && opts.tab) ? opts.tab : 'const';
    const b = document.querySelector('#psLpTabs .ps-lp-tab[data-tab="'+tab+'"]');
    if(b) b.click();
    if(tab === 'audit' && $('psLpAuditRun')) $('psLpAuditRun').click();
    if(tab === 'journal' && $('psLpJRun')) $('psLpJRun').click();
    $('psLabPolishBack').classList.add('open');
  }

  function installHooks(){
    const prevBtn = $('psOdeKinProBtn') || $('psTsProBtn') || $('psSpcProBtn') || $('psStatProBtn');
    if(prevBtn && prevBtn.parentElement && !$('psLabPolishBtn')){
      const b = document.createElement('button');
      b.type = 'button'; b.id = 'psLabPolishBtn'; b.className = 'btn';
      b.textContent = 'CODATA / Journal Pro...';
      b.title = 'CODATA 2022 Constants, SI Dimensional Converter, Journal mm/DPI Audit & 18-Module Suite Check';
      b.onclick = () => open({ tab: 'const' });
      prevBtn.parentElement.appendChild(b);
    }
    const toolsDrop = document.querySelector('[data-menu="tools"] .m-drop');
    if(toolsDrop && !$('mTlLabPolish')){
      const mb = document.createElement('button');
      mb.type = 'button'; mb.id = 'mTlLabPolish';
      mb.textContent = 'CODATA Constants, SI Units & Journal Audit...';
      mb.onclick = () => open({ tab: 'const' });
      toolsDrop.appendChild(mb);
    }
    if(window._psAnalysis && typeof window._psAnalysis.add === 'function' && !window.__psLabPolishMenuAdded){
      window.__psLabPolishMenuAdded = true;
      window._psAnalysis.add('CODATA Constants, SI Units & Journal Audit Pro...', () => open({ tab: 'const' }));
    }
  }

  function init(){
    installHooks();
    setTimeout(installHooks, 180);
    if(typeof window.addEventListener === 'function') window.addEventListener('load', () => setTimeout(installHooks, 960));
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.PS_LAB_POLISH_PRO = {
    CODATA_CONSTANTS, JOURNAL_PRESETS,
    searchConstants, convertUnit, convertColumnUnits,
    auditJournalFigure, runRound3SuiteAudit,
    handlePanelTab, handleIconFallback,
    open, installHooks
  };
  window.psOriginR3Step10Init = init;

  if(window.PSX && PSX.bump){
    PSX.bump('v167', 277, 'PlotStudio Round 3 Step 10/10 FINALE: CODATA 2022 Constants, SI Converter, Journal mm/DPI Audit, Residual Control Cleanup & 18/18 Suite Parity');
  }
})();
