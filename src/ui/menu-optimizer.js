(function psMenuOptimizerInit(){
  const $ = id => document.getElementById(id);
  const mb = $('menubar');
  if(!mb) return;

  const activeSubDrops = [];
  function closeSubMenus(){
    while(activeSubDrops.length){
      const { drop, trig } = activeSubDrops.pop();
      if(drop) drop.classList.remove('open');
      if(trig) trig.classList.remove('ps-sub-open');
    }
    document.querySelectorAll('.ps-subdrop.open').forEach(d=>d.classList.remove('open'));
    document.querySelectorAll('.ps-sub-open').forEach(b=>b.classList.remove('ps-sub-open'));
  }

  function closeEverything(){
    document.querySelectorAll('#menubar .m-item.open').forEach(m=>m.classList.remove('open'));
    closeSubMenus();
    document.dispatchEvent(new Event('ps-close-menus'));
  }

  /* Viewport-clamped fixed placer: guarantees menus NEVER extend off bottom/right edges */
  function placeFixedDrop(anchorRect, drop, preferSide){
    if(!drop) return;
    drop.classList.remove('mobile-fixed-drop');
    drop.style.position = 'fixed';
    drop.style.zIndex = '100050';
    drop.style.right = 'auto';
    drop.style.bottom = 'auto';
    drop.style.maxHeight = '';
    const vw = window.innerWidth || 1280, vh = window.innerHeight || 800;
    const w = Math.min(Math.max(drop.offsetWidth || 225, 205), vw - 12);
    const h = drop.scrollHeight || drop.offsetHeight || 200;

    if(preferSide){
      let left = anchorRect.right - 2;
      if(left + w > vw - 6) left = Math.max(4, anchorRect.left - w + 2);
      const roomBelow = vh - anchorRect.top - 8;
      let top = anchorRect.top;
      if(h > roomBelow) top = Math.max(6, vh - Math.min(h, vh - 16) - 8);
      drop.style.left = Math.round(left) + 'px';
      drop.style.top = Math.round(top) + 'px';
      drop.style.maxHeight = Math.max(140, vh - top - 8) + 'px';
      return;
    }

    const below = vh - anchorRect.bottom - 8;
    const above = anchorRect.top - 8;
    const openUp = (below < 210 && above > below && h > below);
    const maxH = Math.max(150, Math.min(vh * 0.78, openUp ? above : below));
    drop.style.maxHeight = Math.round(maxH) + 'px';
    const visH = Math.min(h, maxH);
    const top = openUp ? Math.max(6, anchorRect.top - visH - 2) : (anchorRect.bottom + 1);
    const left = Math.max(4, Math.min(anchorRect.left, vw - w - 6));
    drop.style.left = Math.round(left) + 'px';
    drop.style.top = Math.round(top) + 'px';
  }

  /* Create or update flyout submenu trigger holding real DOM buttons cleanly */
  function makeSubmenu(id, labelHtml, childNodes){
    const prevDrop = $(id + '_drop');
    if(prevDrop) prevDrop.remove();
    const sub = document.createElement('div');
    sub.className = 'ps-subdrop';
    sub.id = id + '_drop';
    childNodes.forEach(node=>{ if(node) sub.appendChild(node); });
    document.body.appendChild(sub);

    const trig = document.createElement('button');
    trig.type = 'button';
    trig.id = id;
    trig.className = 'ps-subtrig';
    trig.innerHTML = labelHtml + '<span class="ps-arr">▸</span>';

    let hoverT = 0;
    const openSub = focusFirst=>{
      clearTimeout(hoverT);
      closeSubMenus();
      trig.classList.add('ps-sub-open');
      sub.classList.add('open');
      activeSubDrops.push({ drop: sub, trig });
      placeFixedDrop(trig.getBoundingClientRect(), sub, true);
      if(focusFirst){ const fb = sub.querySelector('button'); if(fb && fb.focus) fb.focus(); }
    };
    trig.addEventListener('mouseenter', ()=>{ if((window.innerWidth||1280) > 720) openSub(false); });
    trig.addEventListener('click', ev=>{
      ev.stopPropagation();
      if(sub.classList.contains('open')) closeSubMenus();
      else openSub(false);
    });
    trig.addEventListener('keydown', ev=>{
      if(ev.key === 'ArrowRight'){ ev.preventDefault(); ev.stopPropagation(); openSub(true); }
    });
    sub.addEventListener('keydown', ev=>{
      if(ev.key === 'ArrowLeft' || ev.key === 'Escape'){
        ev.preventDefault(); ev.stopPropagation();
        closeSubMenus();
        if(trig.focus) trig.focus();
      }
    });
    trig.addEventListener('mouseleave', ()=>{
      clearTimeout(hoverT);
      hoverT = setTimeout(()=>{
        try{ if(!sub.matches(':hover') && !trig.matches(':hover')){ sub.classList.remove('open'); trig.classList.remove('ps-sub-open'); } }catch(_){}
      }, 160);
    });
    sub.addEventListener('mouseleave', ()=>{
      clearTimeout(hoverT);
      hoverT = setTimeout(()=>{
        try{ if(!trig.matches(':hover')){ sub.classList.remove('open'); trig.classList.remove('ps-sub-open'); } }catch(_){}
      }, 160);
    });
    sub.addEventListener('click', ev=>{
      if(ev.target && ev.target.closest('button:not(.ps-subtrig)')) closeEverything();
    });
    return trig;
  }

  function trimLabel(btn, map){
    if(!btn) return btn;
    if(btn.id && map[btn.id]) btn.textContent = map[btn.id];
    return btn;
  }
  function hr(){ return document.createElement('hr'); }

  /* Rebuilding a menu used to discard every button it did not know by name (38 analysis tools among them).
     Remember what was there, then file whatever lost its place under a matching submenu. */
  const kept = [];
  function keepButtons(drop){ drop.querySelectorAll('button').forEach(b=>{ if(!b.classList.contains('ps-subtrig')) kept.push([drop, b]); }); }
  function refile(drop, groups, moreId){
    const seen = new Set(), text = b=>b.textContent.replace(/\s+new$/i, '').trim();
    const lost = kept.filter(([d, b])=>d === drop && !b.isConnected && text(b)).map(x=>x[1]).filter(b=>!seen.has(b.id || text(b)) && seen.add(b.id || text(b)));
    lost.forEach(b=>b.querySelectorAll('.tag').forEach(t=>{ if(/new/i.test(t.textContent)) t.remove(); }));
    if(!lost.length) return [];
    const last = {re:/./, id:moreId, label:'⋯ More tools…'};
    groups.concat(last).forEach(g=>{
      const mine = lost.filter(b=>!b.isConnected && g.re.test(text(b))); if(!mine.length) return;
      if(g.into && $(g.into + '_drop')){ $(g.into + '_drop').appendChild(hr()); mine.forEach(b=>$(g.into + '_drop').appendChild(b)); }
      else { const s = makeSubmenu(g.id, g.label, mine); const before = g.before && $(g.before); if(before && before.parentElement === drop) before.before(s); else drop.appendChild(s); }
    });
    return lost;
  }
  function mkActionBtn(id, text, onclick){
    let b = $(id);
    if(!b){
      b = document.createElement('button');
      b.type = 'button'; b.id = id; b.textContent = text;
      b.onclick = ()=>{ closeEverything(); if(typeof onclick==='function') onclick(); };
    }
    return b;
  }

  /* ---- 1. Build Unified Top-Level Edit Menu right after File (eliminating duplicate placeholder stub) ---- */
  function setupEditMenu(){
    const fileItem = mb.querySelector('.m-item[data-menu="file"]');
    let editTop = mb.querySelector('.m-item[data-menu="edit-top"]');
    if(!editTop && fileItem){
      editTop = document.createElement('div');
      editTop.className = 'm-item';
      editTop.setAttribute('data-menu', 'edit-top');
      editTop.innerHTML = '<button type="button" class="m-btn">Edit</button><div class="m-drop"></div>';
      fileItem.after(editTop);
    }
    const edDrop = editTop && editTop.querySelector('.m-drop');
    if(edDrop && !edDrop.dataset.optDone){
      edDrop.dataset.optDone = '1';
      const u = $('mUndo'), r = $('mRedo'), ps = $('mPasteSpecial'), fr = $('mFindReplace'), sp = $('mSearchProject');
      if(u){ edDrop.appendChild(u); }
      if(r){ edDrop.appendChild(r); }
      edDrop.appendChild(hr());
      if(ps){ ps.textContent = '📋 Paste Special…  Ctrl+Shift+V'; edDrop.appendChild(ps); }
      if(fr){ fr.textContent = '🔍 Find & Replace…'; edDrop.appendChild(fr); }
      if(sp){ sp.textContent = '🔎 Search Project…  Ctrl+Shift+F'; edDrop.appendChild(sp); }
      edDrop.appendChild(hr());
      edDrop.appendChild(mkActionBtn('mEditHistPanel', '↩ Undo History Panel…', ()=>{
        const mEdit = window.MENUS && window.MENUS.Edit;
        const hit = Array.isArray(mEdit) && mEdit.find(x=>Array.isArray(x)&&/Undo History|Preferences/i.test(x[0]));
        if($('psuPanel')) $('psuPanel').classList.toggle('show');
        else if(hit) hit[1]();
      }));
      edDrop.appendChild(mkActionBtn('mEditPrefs', '⚙ Preferences & Graph Setup…', ()=>{
        if(window._psGraphSetup && window._psGraphSetup.open) window._psGraphSetup.open();
      }));
    }
    /* Hide stale duplicate placeholder Edit stub since real Edit .m-item is promoted cleanly */
    [...mb.querySelectorAll('.m-stub')].forEach(b=>{
      if(b.dataset.en==='Edit' || b.textContent.trim()==='Edit'){
        b.style.display = 'none';
        b.dataset.psSuperseded = '1';
      }
    });
  }

  /* ---- 2. Optimize File Menu (23 rows -> 10 sleek rows + Import/Export/Template submenus) ---- */
  function optimizeFileMenu(){
    const drop = mb.querySelector('.m-item[data-menu="file"] .m-drop');
    if(!drop || drop.dataset.optDone) return;
    drop.dataset.optDone = '1';

    const labelMap = {
      mNewProject: '🗋 New Project',
      mNewSheet: '🗋 New Worksheet',
      mImportWizard: '🧙 Import Wizard…',
      mImportFolder: '📁 Import Folder…',
      mImportCsv: '📄 CSV / ASCII / Text…',
      mImportXlsx: '📊 Spreadsheet (.xlsx / .xls)…',
      mImportCloud: '☁ URL / Drive / Sheets…',
      mImportOdbc: '🗄 Database / SQL / JSON…',
      mImportSci: '🧪 Matrix .mat / NumPy .npy…',
      mSaveProject: '💾 Save Project (.json)',
      mLoadProject: '📂 Open Project (.json)…',
      mVersionHistory: '🕘 Version History…',
      mExportPng: '📷 Graph as PNG',
      mExportSquare: '🟩 Square PNG (1:1)',
      mExportA4: '📄 A4 High-Res PNG',
      mExportSvg: '🖼 Graph as SVG (Vector)',
      mExportPdf: '📕 Graph as PDF',
      mExportCsv: '📄 Worksheet as CSV',
      mExportXlsx: '📗 Workbook (.xlsx)…',
      mExportReport: '📝 Generate Report (HTML/PDF)…',
      mPageLayoutFile: '🧩 Multi-Graph Page Layout…',
      mSaveTemplate: '🎨 Save Graph as Template…',
      mApplyTemplate: '🎨 Apply Graph Template…'
    };
    Object.keys(labelMap).forEach(id=>trimLabel($(id), labelMap));

    const np = $('mNewProject'), ns = $('mNewSheet');
    const sv = $('mSaveProject'), ld = $('mLoadProject'), vh = $('mVersionHistory');
    const impSub = makeSubmenu('mFileImportSub', '📥 Import Data…', [
      $('mImportWizard'), $('mImportFolder'), hr(),
      $('mImportCsv'), $('mImportXlsx'), $('mImportCloud'), $('mImportOdbc'), $('mImportSci')
    ]);
    const expSub = makeSubmenu('mFileExportSub', '📤 Export & Print…', [
      $('mExportPng'), $('mExportSquare'), $('mExportA4'), $('mExportSvg'), $('mExportPdf'), hr(),
      $('mExportCsv'), $('mExportXlsx'), $('mExportReport'), $('mPageLayoutFile')
    ]);
    const tplSub = makeSubmenu('mFileTplSub', '🎨 Templates…', [
      $('mSaveTemplate'), $('mApplyTemplate')
    ]);

    keepButtons(drop); drop.innerHTML = '';
    [np, ns, hr(), impSub, hr(), sv, ld, vh, hr(), expSub, tplSub].forEach(n=>{ if(n) drop.appendChild(n); });
    refile(drop, [{re:/Templates Gallery/, into:'mFileTplSub'}], 'mFileMoreSub');
  }

  /* ---- 3. Optimize Worksheet Menu (25 rows -> 11 crisp rows + Columns/Rows & Wrangling submenus) ---- */
  function optimizeWorksheetMenu(){
    const drop = mb.querySelector('.m-item[data-menu="edit"] .m-drop');
    if(!drop || drop.dataset.optDone) return;
    drop.dataset.optDone = '1';

    const labelMap = {
      mAddCol: '＋ Add Column',
      mAddRow: '＋ Add 10 Rows',
      mSetFormula: 'ƒ(x) Set Column Values…  Ctrl+Q',
      mApplyFunction: 'ƒ Apply Math Function…',
      mMatrixSheet: '▦ New Matrix Sheet…',
      mXYZToMatrix: '🌐 XYZ Gridding → Matrix…',
      mNamedRange: '🏷 Named Ranges…',
      mFillCol: '🔢 Fill Column With…',
      mStackCols: '📚 Stack Columns (Wide → Long)…',
      mUnstackCol: '🔀 Unstack / Split by Group…',
      mMaskCond: '⊘ Mask / Filter Rows…',
      mSheetStatsRow: '☑ Summary Row (Mean ± SD / N)',
      mSortCol: '⇅ Sort by Column…',
      mInsertCol: '＋ Insert Column at Position…',
      mDupCol: '⧉ Duplicate Column…',
      mDelColPos: '－ Delete Column at Position…',
      mDelCol: '－ Delete Last Column',
      mInsertRow: '＋ Insert Row at Position…',
      mDelRowPos: '－ Delete Row at Position…',
      mDelRow: '－ Delete Last Row'
    };
    Object.keys(labelMap).forEach(id=>trimLabel($(id), labelMap));

    const ac = $('mAddCol'), ar = $('mAddRow');
    const crSub = makeSubmenu('mWsColRowSub', '📐 Insert / Delete Cols & Rows…', [
      $('mInsertCol'), $('mDupCol'), $('mDelColPos'), $('mDelCol'), hr(),
      $('mInsertRow'), $('mDelRowPos'), $('mDelRow')
    ]);
    const fx = $('mSetFormula'), af = $('mApplyFunction');
    const mtxSub = makeSubmenu('mWsMatrixSub', '▦ Matrix & Gridding…', [
      $('mMatrixSheet'), $('mXYZToMatrix'), $('mNamedRange')
    ]);
    const wrSub = makeSubmenu('mWsWrangleSub', '🔧 Fill, Stack, Unstack & Mask…', [
      $('mFillCol'), $('mStackCols'), $('mUnstackCol'), hr(),
      $('mMaskCond'), $('mSortCol')
    ]);
    const statsR = $('mSheetStatsRow');

    keepButtons(drop); drop.innerHTML = '';
    [ac, ar, crSub, hr(), fx, af, mtxSub, hr(), wrSub, statsR].forEach(n=>{ if(n) drop.appendChild(n); });
    refile(drop, [{re:/Matrix/, into:'mWsMatrixSub'}, {re:/./, into:'mWsWrangleSub'}], 'mWsMoreSub');
  }

  /* ---- 4. Optimize Graph Menu (categorized Plot types + Axis Master & Layout quick links) ---- */
  function optimizeGraphMenu(){
    const drop = $('graphTypeMenu');
    if(!drop) return;
    const rawBtns = [...drop.querySelectorAll('button[data-gtype]')];
    if(!rawBtns.length) return;
    const layoutBtn = $('mLayoutPage');

    const grp1 = [], grp2 = [], grp3 = [], grp4 = [];
    rawBtns.forEach(b=>{
      const gt = b.dataset.gtype || '';
      if(['line','scatter','lineScatter','step','errorbar','errorbarPerPoint','panels','bubble'].includes(gt)) grp1.push(b);
      else if(['bar','barh','stackedBar','box','histogram','pareto','violin','waterfall','qq'].includes(gt)) grp2.push(b);
      else if(['pie','doughnut','polar','radar','ternary-ish'].includes(gt)) grp3.push(b);
      else grp4.push(b);
    });

    const sub1 = makeSubmenu('mGrLineSub', '📈 Line, Scatter & Panels…', grp1);
    const sub2 = makeSubmenu('mGrBarSub', '📊 Bar, Box, Dist & Pareto…', grp2);
    const sub3 = makeSubmenu('mGrRadSub', '🥧 Pie, Polar & Radar…', grp3);
    const sub4 = makeSubmenu('mGr3dSub', '🌐 3D, Heatmap & Contour…', grp4.length ? grp4 : [mkActionBtn('mGrHeatFallback','Heatmap',()=>{ const sel=$('chartTypeSelect'); if(sel){ sel.value='heatmap'; } if(typeof switchView==='function') switchView('graph'); if(typeof plotGraph==='function') plotGraph(); })]);

    keepButtons(drop); drop.innerHTML = '';
    drop.appendChild(mkActionBtn('mGrPlotNow', '▶ Plot / Refresh Graph', ()=>{ if(typeof switchView==='function') switchView('graph'); if(typeof plotGraph==='function') plotGraph(); }));
    drop.appendChild(mkActionBtn('mGrAxisPro', '📐 Axis Master Pro (Scales/Breaks)…', ()=>{ if(window.PS_AXIS_PRO) window.PS_AXIS_PRO.open('y'); }));
    drop.appendChild(mkActionBtn('mGrPlotDet', '🎛 Unified Plot Details…', ()=>{ const b=$('psPlotDetailsQuickBtn'); if(b) b.click(); }));
    drop.appendChild(hr());
    [sub1, sub2, sub3, sub4].forEach(s=>drop.appendChild(s));
    if(layoutBtn){ layoutBtn.textContent = '🗂 Page Layout (Multi-Graph)…'; drop.appendChild(hr()); drop.appendChild(layoutBtn); }
  }

  /* ---- 5. Optimize Analysis Menu (organized Fitting / Signal / Statistics / Image submenus) ---- */
  function optimizeAnalysisMenu(){
    const drop = mb.querySelector('.m-item[data-menu="analysis"] .m-drop');
    if(!drop || drop.dataset.optDone) return;
    drop.dataset.optDone = '1';

    const labelMap = {
      aStats: 'Σ Descriptive Statistics',
      aLinFit: '📈 Linear Fit',
      aPolyFit: '📈 Polynomial Fit (deg 2)',
      aSmooth: '〜 Smooth (Moving Average)',
      aFFT: '🌊 FFT Magnitude Spectrum',
      aPeaks: '⛰ Peak Find',
      aPeakTable: '⛰ Peak Table (FWHM / Area)…',
      aBaseline: '📉 Baseline Subtraction…',
      aCorr: '⛭ Correlation Matrix',
      aOutliers: '⚠ Outlier Detection (IQR)',
      aTtest: '⚖ Welch t-Test (2 Cols)',
      aAnova: 'Σ² One-Way ANOVA',
      aAnova2: 'Σ² Two-Way ANOVA',
      aSurvival: '🧬 Kaplan–Meier Survival…',
      aImage: '🖼 Image Processing Suite…'
    };
    Object.keys(labelMap).forEach(id=>trimLabel($(id), labelMap));

    const fitSub = makeSubmenu('mAnFitSub', '📈 Curve Fitting & Models…', [
      $('aLinFit'), $('aPolyFit'), hr(),
      mkActionBtn('mAnNlsf', '🧮 Nonlinear Curve Fit (10 Models)…', ()=>{ const x=(window._psAnalysisList||[]).find(i=>/Curve Fit/.test(i.label)); if(x) x.fn(); }),
      mkActionBtn('mAnAic', '⚖ Compare Fit Models (AICc)…', ()=>{ const x=(window._psAnalysisList||[]).find(i=>/AICc/.test(i.label)); if(x) x.fn(); }),
      mkActionBtn('mAnInv', '🎯 Inverse Prediction (Find X)…', ()=>{ const x=(window._psAnalysisList||[]).find(i=>/Inverse Prediction/.test(i.label)); if(x) x.fn(); })
    ]);
    const sigSub = makeSubmenu('mAnSigSub', '🌊 Signal, Peaks & Baseline…', [
      $('aSmooth'), $('aFFT'), $('aPeaks'), $('aPeakTable'), $('aBaseline'),
      mkActionBtn('mAnPeakPick', '🎛 Interactive Peak Picker & Baseline…', ()=>{ if(window._psPeakBase) window._psPeakBase.open({ tab:'peaks' }); })
    ]);
    const statSub = makeSubmenu('mAnStatSub', '📊 Statistical Hypothesis Tests…', [
      $('aTtest'), $('aAnova'), $('aAnova2'), hr(),
      $('aCorr'), $('aOutliers'), $('aSurvival')
    ]);

    const stBtn = $('aStats'), imgBtn = $('aImage');
    keepButtons(drop); drop.innerHTML = '';
    const imgRule = hr(); imgRule.id = 'mAnImgRule';
    [stBtn, hr(), fitSub, sigSub, statSub, imgRule, imgBtn].forEach(n=>{ if(n) drop.appendChild(n); });
    refile(drop, [
      {re:/Cross-Validate|Multi-Peak|Dose|Calibration/, into:'mAnFitSub'},
      {re:/Smoothing|Interpolate|Spectral|Spectrogram|Autocorr|Convolution|Wavelet/, into:'mAnSigSub'},
      {re:/Regression|Ridge/, id:'mAnRegSub', label:'📈 Regression Models…', before:'mAnImgRule'},
      {re:/Principal|k-means|Clustering|ROC/, id:'mAnMultiSub', label:'🧭 Multivariate, Clustering & ROC…', before:'mAnImgRule'},
      {re:/Forecast|Trend|Changepoint/, id:'mAnFcSub', label:'🔮 Time Series & Forecast…', before:'mAnImgRule'},
      {re:/Agreement|Reliability/, id:'mAnAgrSub', label:'🤝 Agreement & Reliability…', before:'mAnImgRule'},
      {re:/Monte Carlo|ODE/, id:'mAnSimSub', label:'🎲 Simulation & ODE…', before:'mAnImgRule'},
      {re:/./, into:'mAnStatSub'}
    ], 'mAnMoreSub');
  }

  /* ---- 6. Optimize Automation Menu ---- */
  function optimizeAutomationMenu(){
    const drop = mb.querySelector('.m-item[data-menu="tools"] .m-drop');
    if(!drop || drop.dataset.optDone) return;
    drop.dataset.optDone = '1';

    const labelMap = {
      mScriptConsole: '💻 Script Console (Sandboxed JS)',
      mPythonConsole: '🐍 Python Console (Pyodide)',
      mMacroConsole: '⌨ Macro Console (Column Math)…',
      mUserFunctions: 'ƒ User Functions (Custom)…',
      mBatch: '📦 Batch Plot Overlay (Y vs X)',
      mBatchGrid: '▦ Batch Plot Grid (Small Multiples)',
      mAutoBuilder: '⚡ Auto Builder (Chains)…',
      mAutoRun: '▶ Run Saved Automation…',
      tErrLog: '🩺 Error Log & Diagnostics…'
    };
    Object.keys(labelMap).forEach(id=>trimLabel($(id), labelMap));
  }

  /* ---- 7. Optimize Apps Menu (single-line, compact + quick utilities) ---- */
  function optimizeAppsMenu(){
    const drop = mb.querySelector('.m-item[data-menu="apps"] .m-drop');
    if(!drop || drop.dataset.optDone) return;
    drop.dataset.optDone = '1';
    const labelMap = {
      appBootstrap: '🎲 Bootstrap Sampling…',
      appGardner: '📊 Gardner–Altman Plot…',
      appSteel: '⚖ Steel–Dwass Nonparametric…',
      appPulse: '⚡ Pulse Peak Fit…'
    };
    Object.keys(labelMap).forEach(id=>trimLabel($(id), labelMap));
    drop.appendChild(hr());
    drop.appendChild(mkActionBtn('appCmdSearch', '⌘ Command Finder…', ()=>{
      const b = [...mb.querySelectorAll('.m-stub')].find(x=>/Commands/.test(x.textContent));
      if(b) b.click(); else if($('omSearch')) $('omSearch').focus();
    }));
  }

  /* ---- Hook All .m-item Openers to Fixed Viewport Clamping (Capture Phase overrides legacy opener cleanly) ---- */
  function hookMenuOpeners(){
    mb.querySelectorAll('.m-item').forEach(item=>{
      const btn = item.querySelector(':scope > .m-btn');
      const drop = item.querySelector(':scope > .m-drop');
      if(!btn || !drop || btn.dataset.psOptClick) return;
      btn.dataset.psOptClick = '1';
      btn.addEventListener('click', e=>{
        e.preventDefault();
        e.stopImmediatePropagation();
        const wasOpen = item.classList.contains('open');
        closeEverything();
        if(!wasOpen){
          item.classList.add('open');
          placeFixedDrop(btn.getBoundingClientRect(), drop, false);
        }
      }, true);
    });
  }

  /* ---- Responsive Overflow Collapse for ALL Menubar Buttons (both .m-item & .m-stub) ---- */
  let ovfMoreBtn = null, ovfPop = null, lastLayoutW = -1, lastCandCount = -1;
  window._psResolveMenuAnchorRect = function(anchor, rawRect){
    if(window._psOvfAnchorRect && (window._psOvfAnchorEl === anchor || !rawRect || rawRect.left < -100 || rawRect.top < -100 || rawRect.width === 0 || (anchor && anchor.classList && anchor.classList.contains('ps-menu-ovf')))){
      return window._psOvfAnchorRect;
    }
    if(anchor && ((rawRect && (rawRect.left < -100 || rawRect.top < -100 || rawRect.width === 0)) || (anchor.classList && anchor.classList.contains('ps-menu-ovf')))){
      if(ovfMoreBtn){
        const mr = ovfMoreBtn.getBoundingClientRect();
        if(mr && mr.width > 0 && mr.left >= -20) return mr;
      }
      return { left: 16, right: 180, top: 28, bottom: 30, width: 80, height: 24 };
    }
    return rawRect;
  };
  function closeOvfPop(){ if(ovfPop){ if(ovfPop.isConnected) ovfPop.remove(); ovfPop = null; } if(ovfMoreBtn) ovfMoreBtn.classList.remove('on'); }
  document.addEventListener('ps-close-menus', closeOvfPop);
  function layoutMenubar(forceClose){
    /* Hide step 138's old #psMoreBtn so only one unified overflow button shows */
    const oldMore = $('psMoreBtn'); if(oldMore){ oldMore.style.display = 'none'; oldMore.dataset.psSuperseded = '1'; }
    [...mb.querySelectorAll('.ps-ovf')].forEach(x=>x.classList.remove('ps-ovf'));
    if(!ovfMoreBtn){
      ovfMoreBtn = document.createElement('button');
      ovfMoreBtn.id = 'psUniMoreBtn';
      ovfMoreBtn.className = 'm-stub';
      ovfMoreBtn.type = 'button';
      ovfMoreBtn.textContent = 'More ▾';
      ovfMoreBtn.style.display = 'none';
      const srch = $('omSearch');
      mb.insertBefore(ovfMoreBtn, srch || null);
      ovfMoreBtn.onclick = ev=>{
        ev.stopPropagation();
        if(ovfPop && !ovfPop.isConnected){ ovfPop = null; ovfMoreBtn.classList.remove('on'); }
        if(ovfPop){ closeOvfPop(); return; }
        closeEverything();
        const hidden = [...mb.querySelectorAll('.ps-menu-ovf')];
        if(!hidden.length) return;
        ovfPop = document.createElement('div');
        ovfPop.id = 'psMorePop';
        ovfPop.className = 'psPop';
        ovfPop.style.cssText = 'position:fixed;z-index:100050;padding:3px;min-width:185px;border-radius:4px;box-shadow:0 8px 24px rgba(0,0,0,.24);';
        hidden.forEach(el=>{
          const trigger = el.classList.contains('m-item') ? el.querySelector(':scope > .m-btn') : el;
          if(!trigger || trigger.dataset.psSuperseded === '1') return;
          const label = trigger.textContent.trim();
          if(!label) return;
          const isCmdPal = (el.dataset.en === '⌘ Commands' || /Commands/.test(label));
          const b = document.createElement('div');
          b.className = 'psPI';
          b.style.cssText = 'padding:5px 12px;cursor:pointer;white-space:nowrap;font-size:12px;border-radius:3px;display:flex;align-items:center;justify-content:space-between;gap:14px;';
          const spanTxt = document.createElement('span'); spanTxt.textContent = label;
          const spanHint = document.createElement('span'); spanHint.style.cssText = 'font-size:10px;opacity:0.6;'; spanHint.textContent = isCmdPal ? 'Ctrl+K' : '▸';
          b.appendChild(spanTxt); b.appendChild(spanHint);
          b.onclick = e2=>{
            e2.stopPropagation();
            const r = ovfMoreBtn.getBoundingClientRect();
            const rectCopy = { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
            closeOvfPop();
            if(el.classList.contains('m-item')){
              const drop = el.querySelector(':scope > .m-drop');
              if(drop){
                el.classList.add('open');
                placeFixedDrop(rectCopy, drop, false);
              }
            } else {
              window._psOvfAnchorEl = trigger;
              window._psOvfAnchorRect = rectCopy;
              try{
                trigger.click();
              } finally {
                setTimeout(()=>{
                  if(window._psOvfAnchorEl === trigger){
                    window._psOvfAnchorEl = null;
                    window._psOvfAnchorRect = null;
                  }
                }, 0);
              }
            }
          };
          ovfPop.appendChild(b);
        });
        document.body.appendChild(ovfPop);
        ovfMoreBtn.classList.add('on');
        placeFixedDrop(ovfMoreBtn.getBoundingClientRect(), ovfPop, false);
      };
    }

    const srch = $('omSearch');
    const cands = [...mb.children].filter(el=>
      el !== srch && el !== ovfMoreBtn && el !== oldMore && el.id !== 'psMoreBtn' && el.dataset.psSuperseded !== '1' &&
      (el.classList.contains('m-item') || el.classList.contains('m-stub'))
    );
    const availW = mb.clientWidth;
    if(!(availW > 0)) return;
    if((window.innerWidth || 1280) > 720){
      lastLayoutW = availW;
      lastCandCount = cands.length;
      cands.forEach(el=>el.classList.remove('ps-menu-ovf'));
      closeOvfPop();
      const second = window.psMenuIsSecondary ? cands.filter(window.psMenuIsSecondary) : [];
      second.forEach(el=>el.classList.add('ps-menu-ovf'));
      if(ovfMoreBtn) ovfMoreBtn.style.display = second.length ? '' : 'none';
      if(srch){ srch.style.display = ''; if(srch.parentNode === mb && mb.lastElementChild !== srch) mb.appendChild(srch); }
      return;
    }
    if(!forceClose && Math.abs(availW - lastLayoutW) < 2 && cands.length === lastCandCount){
      return;
    }
    lastLayoutW = availW;
    lastCandCount = cands.length;

    closeOvfPop();
    cands.forEach(el=>el.classList.remove('ps-menu-ovf'));
    if(srch) srch.style.display = '';
    ovfMoreBtn.style.display = 'none';

    if(mb.scrollWidth > availW + 1){
      ovfMoreBtn.style.display = '';
      /* Collapse lower-priority secondary stubs first, then trailing core items if ultra-narrow */
      const order = [
        ...cands.filter(el=>el.classList.contains('m-stub')).reverse(),
        ...cands.filter(el=>el.classList.contains('m-item') && !['file','edit-top','edit'].includes(el.getAttribute('data-menu'))).reverse(),
        ...cands.filter(el=>el.classList.contains('m-item') && ['edit'].includes(el.getAttribute('data-menu')))
      ];
      for(const el of order){
        if(mb.scrollWidth <= mb.clientWidth + 1) break;
        el.classList.add('ps-menu-ovf');
      }
      if(mb.scrollWidth > mb.clientWidth + 1 && srch) srch.style.display = 'none';
    }
  }
  if(typeof ResizeObserver === 'function'){
    let roRaf = 0;
    try{
      new ResizeObserver(()=>{
        if(Math.abs((mb.clientWidth || 0) - lastLayoutW) < 2) return;
        if(roRaf) cancelAnimationFrame(roRaf);
        roRaf = requestAnimationFrame(()=>{ roRaf = 0; layoutMenubar(false); });
      }).observe(mb);
    }catch(_){}
  }

  /* Hook buildGraphTypeUI so dynamic rebuilds keep categorized submenus */
  if(typeof window.__psBuildGT === 'function' && !window.__psBuildGT.__psOptWrapped){
    const origGT = window.__psBuildGT;
    const wrappedGT = function(){ origGT.apply(this, arguments); optimizeGraphMenu(); hookMenuOpeners(); };
    wrappedGT.__psOptWrapped = true;
    window.__psBuildGT = wrappedGT;
  }

  function applyAll(){
    setupEditMenu();
    optimizeFileMenu();
    const lateFolder = $('mImportFolder');
    if(lateFolder) lateFolder.textContent = '📁 Import Folder…';
    optimizeWorksheetMenu();
    optimizeGraphMenu();
    optimizeAnalysisMenu();
    optimizeAutomationMenu();
    optimizeAppsMenu();
    hookMenuOpeners();
    layoutMenubar();
  }

  applyAll();
  setTimeout(applyAll, 150);
  setTimeout(layoutMenubar, 1000);
  window.addEventListener('load', ()=>{ applyAll(); setTimeout(applyAll, 900); });
  window.addEventListener('resize', ()=>{ closeEverything(); closeOvfPop(); layoutMenubar(true); });
  document.addEventListener('click', e=>{
    if(!e.target || !e.target.closest || (!e.target.closest('#menubar') && !e.target.closest('.ps-subdrop') && !e.target.closest('#psUniMoreBtn'))){
      closeEverything(); closeOvfPop();
    }
  });
  document.addEventListener('keydown', e=>{
    if(e.key === 'Escape'){ closeEverything(); closeOvfPop(); }
  });

  window.PS_MENU_OPT = { makeSubmenu, applyAll, layoutMenubar, placeFixedDrop, closeEverything };
  if(window.PSX && PSX.bump){
    PSX.bump('v149', 259, 'Menu & Menubar Overlap Optimization: viewport-clamped fixed menus across File, Edit, Worksheet, Graph, Analysis, Automation, and Apps with cascading submenus, desktop touch-height guard, unified overflow More button, dark-mode popup consistency, and z-index stacking hierarchy.');
  }
})();
