/* In-page benchmark and grid regression checks. Load in the running app (dev server) and call: await psBench() */
(function(){
  const raf = () => new Promise(r => requestAnimationFrame(r)), wait = ms => new Promise(r => setTimeout(r, ms));
  const status = () => document.getElementById('statMsg').textContent;
  async function imp(name, text){
    const i = document.getElementById('fileInputCsv'), d = new DataTransfer();
    d.items.add(new File([text], name)); i.files = d.files;
    setStatus(''); const t = performance.now(); i.dispatchEvent(new Event('change'));
    await wait(30); const ok = document.querySelector('#confirmModal.show .btn.primary'); if(ok) ok.click();
    while(!/^Imported/.test(status()) && performance.now() - t < 8000) await wait(10);
    await raf(); await raf(); return Math.round(performance.now() - t);
  }
  async function scroll(axis, step){
    const w = document.getElementById('sheetWrap'), t = []; w[axis] = 0; await raf(); await raf();
    let last = performance.now(); const t0 = last;
    while(performance.now() - t0 < 1200){ w[axis] += step; await raf(); const n = performance.now(); t.push(n - last); last = n; }
    t.sort((a, b) => a - b); return {fps: Math.round(1000 * t.length / (last - t0)), worstMs: Math.round(t[t.length - 1])};
  }
  function sync(f){ const t = performance.now(); f(); return +(performance.now() - t).toFixed(1); }
  const csv = (rows, cols) => { const L = [Array.from({length: cols}, (_, i) => 'c' + i).join()]; for(let r = 0; r < rows; r++){ const a = [r]; for(let c = 1; c < cols; c++) a.push((Math.sin(r / (400 * c)) + Math.random() * .2).toFixed(4)); L.push(a.join()); } return L.join('\n'); };
  const type = (el, v) => { el.focus(); el.value = v; el.dispatchEvent(new Event('input', {bubbles: true})); el.dispatchEvent(new Event('change', {bubbles: true})); };
  window.psBench = async function(){
    const out = {}, checks = {}; switchView('sheet');
    out.import200k = await imp('big.csv', csv(200000, 4)); await wait(300);
    out.scrollTall = await scroll('scrollTop', 700);
    out.snapshotMs = sync(snapshotState); out.plotMs = sync(plotGraph); out.renderMs = sync(renderSheet);
    const w = document.getElementById('sheetWrap'); w.scrollTop = 0; await raf(); await raf(); await wait(50);
    const u0 = __psUndo.undo.length, c = document.getElementById('cell_3_1'), was = columns[1].values[3];
    c.focus(); checks.clickDoesNotAddUndo = __psUndo.undo.length === u0;
    type(c, '777'); checks.editStored = columns[1].values[3] === '777'; checks.editAddsOneUndo = __psUndo.undo.length === u0 + 1;
    document.getElementById('tbUndo').click(); checks.undoRestores = columns[1].values[3] === was;
    document.getElementById('tbRedo').click(); checks.redoReapplies = columns[1].values[3] === '777';
    w.scrollTop = 1e9; await raf(); await raf(); await wait(50); checks.lastRowReachable = !!document.getElementById('cell_199999_0');
    out.importWide = await imp('wide.csv', csv(2000, 200)); await wait(300);
    out.scrollWideY = await scroll('scrollTop', 500); out.scrollWideX = await scroll('scrollLeft', 300);
    w.scrollLeft = 1e9; w.scrollTop = 0; await raf(); await raf(); await wait(50);
    const lc = document.getElementById('cell_0_199'); checks.lastColReachable = !!lc;
    const th = document.querySelector('#sheet th.colhead[data-ci="199"]');
    checks.cellsAlignedWithHeader = !!lc && Math.abs(lc.closest('td').getBoundingClientRect().left - th.getBoundingClientRect().left) < 1.5;
    checks.cellShowsRightValue = !!lc && lc.value === columns[199].values[0];
    out.nodes = document.querySelectorAll('*').length;
    out.failed = Object.keys(checks).filter(k => !checks[k]); out.checks = Object.keys(checks).length;
    return out;
  };
})();
