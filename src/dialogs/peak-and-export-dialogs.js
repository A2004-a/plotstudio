/* ===== v21 step 1: Peak Analyzer (baseline, threshold, FWHM, area, graph markers, write to sheet) ===== */
(function(){
  const H=window.__psIcons; if(!H) return;
  const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const f4=v=>(v===undefined||v===null||isNaN(v))?'—':String(+Number(v).toPrecision(5));
  const cname=c=>c.longName||c.name;
  let last=null;
  window._psPeakMarks=null;

  /* Chart plugin: draws a ▼ and the peak number above every marked peak */
  Chart.register({id:'psPeakMarks',afterDatasetsDraw(c){
    const m=window._psPeakMarks; if(!m||c.canvas.id!=='mainChart'||!c.scales.x||!c.scales.y||!c.chartArea) return;
    if(c.scales.x.type==='category') return;
    if(window._psPeakBase && window._psPeakBase.getState && window._psPeakBase.getState().peaks.items.length) return;
    const expLight=window._psExportBgOverride&&/^#f{3,6}$/i.test(String(window._psExportBgOverride).trim());
    const dark=!expLight&&(window._psEffectiveDark?window._psEffectiveDark():document.body.getAttribute('data-theme')==='dark');
    const ctx=c.ctx, ca=c.chartArea; ctx.save(); ctx.font='bold 11px Arial'; ctx.textAlign='center';
    m.pts.forEach((p,i)=>{
      const px=c.scales.x.getPixelForValue(p.x), py=c.scales.y.getPixelForValue(p.y);
      if(!isFinite(px)||!isFinite(py)||px<ca.left||px>ca.right||py<ca.top||py>ca.bottom) return;
      ctx.fillStyle=dark?'#f87171':'#d33'; ctx.beginPath(); ctx.moveTo(px,py-4); ctx.lineTo(px-5,py-12); ctx.lineTo(px+5,py-12); ctx.closePath(); ctx.fill();
      ctx.fillStyle=dark?'#e2e8f0':'#111'; ctx.fillText(String(i+1),px,py-15);
    });
    ctx.restore();
  }});

  function analyze(o){
    const Y=columns[o.yi], X=o.xi>=0?columns[o.xi]:null, x=[], y=[], rows=[];
    const ex=window._excludedRowIndices;
    for(let r=0;r<numRows;r++){
      if(ex&&ex.has&&ex.has(r)) continue;
      const yv=parseFloat(Y.values[r]); if(isNaN(yv)) continue;
      let xv=r+1; if(X){ xv=parseFloat(X.values[r]); if(isNaN(xv)) continue; }
      x.push(xv); y.push(yv); rows.push(r);
    }
    const n=x.length; if(n<5) return {err:'Need at least 5 numeric points in column '+Y.name+'.'};
    /* X must increase for sensible widths */
    for(let i=1;i<n;i++) if(x[i]<x[i-1]) return {err:'X values must be in increasing order — sort the worksheet by the X column first.'};
    let s=y.slice();
    if(o.smooth>1){ const h=Math.floor(o.smooth/2); s=y.map((_,i)=>{ let t=0,k=0; for(let j=i-h;j<=i+h;j++) if(j>=0&&j<n){ t+=y[j]; k++; } return t/k; }); }
    let base=new Array(n).fill(0);
    if(o.base==='min'){ const m=__psMin([...s]); base.fill(m); }
    else if(o.base==='linear'){ const a=s[0], b=s[n-1]; base=x.map(v=>x[n-1]===x[0]?a:a+(b-a)*(v-x[0])/(x[n-1]-x[0])); }
    const yc=s.map((v,i)=>v-base[i]);
    const lo=__psMin([...yc]), hi=__psMax([...yc]), thr=o.pct/100*(hi-lo)+ (o.base==='none'?0:0);
    if(!(hi>lo)) return {err:'Column '+Y.name+' is flat — no peaks.'};
    const cand=[];
    for(let i=1;i<n-1;i++){
      if(yc[i]>yc[i-1]&&yc[i]>=yc[i+1]&&(yc[i]-lo)>=thr&&(o.base!=='none'||yc[i]>0)) cand.push(i);
    }
    cand.sort((a,b)=>yc[b]-yc[a]);
    const acc=[]; cand.forEach(i=>{ if(!acc.some(j=>Math.abs(j-i)<o.sep)) acc.push(i); });
    acc.sort((a,b)=>a-b);
    if(!acc.length) return {err:'No peaks found with these settings — try a lower height threshold.'};
    let tot=0;
    const pk=acc.map(p=>{
      let lv=p; while(lv>0&&yc[lv-1]<=yc[lv]) lv--;
      let rv=p; while(rv<n-1&&yc[rv+1]<=yc[rv]) rv++;
      const h=yc[p], half=yc[p]-(yc[p]-Math.max(yc[lv],yc[rv],lo))/2; /* half height above the higher valley */
      const hb=Math.max(yc[lv],yc[rv],lo), hh=hb+(h-hb)/2;
      let L=x[lv]; for(let i=p;i>lv;i--){ if(yc[i-1]<=hh){ L=x[i-1]+(x[i]-x[i-1])*(hh-yc[i-1])/(yc[i]-yc[i-1]||1); break; } }
      let R=x[rv]; for(let i=p;i<rv;i++){ if(yc[i+1]<=hh){ R=x[i]+(x[i+1]-x[i])*(yc[i]-hh)/(yc[i]-yc[i+1]||1); break; } }
      let area=0; for(let i=lv;i<rv;i++) area+=(x[i+1]-x[i])*((yc[i]-hb)+(yc[i+1]-hb))/2;
      area=Math.max(0,area); tot+=area;
      return {row:rows[p],x:x[p],y:y[p],h:h-0,hb:h-hb,fwhm:R-L,area};
    });
    pk.forEach(q=>{ q.pct=tot?q.area/tot*100:0; });
    return {pk,Y,X,n,tot};
  }

  function show(res,o){
    last=res; const pk=res.pk;
    const rows=pk.map((q,i)=>'<tr><td>'+(i+1)+'</td><td>'+f4(q.x)+'</td><td>'+f4(q.hb)+'</td><td>'+f4(q.fwhm)+'</td><td>'+f4(q.area)+'</td><td>'+f4(q.pct)+'</td></tr>').join('');
    showStub('Peak Analyzer — '+esc(cname(res.Y)),
      '<div style="overflow:auto;max-height:46vh"><table style="border-collapse:collapse;font:12px Arial;width:100%"><tr>'+
      ['#','Center X','Height','FWHM','Area','Area %'].map(h=>'<th style="border:1px solid var(--border,#aaa);padding:3px 6px;background:var(--panel-2,#eee)">'+h+'</th>').join('')+'</tr>'+
      rows.replace(/<td>/g,'<td style="border:1px solid var(--border,#ccc);padding:3px 6px;text-align:right">')+'</table></div>'+
      '<p class="small">'+pk.length+' peak(s). Height is measured above the higher neighbouring valley; FWHM at half of that height; area = trapezoid integral between valleys.</p>'+
      '<div style="display:flex;gap:6px;flex-wrap:wrap"><button type="button" class="btn" id="pkMark">Mark on graph</button><button type="button" class="btn primary" id="pkInteractive">🎛 Interactive Graph Picker</button><button type="button" class="btn" id="pkSheet">Write to worksheet</button><button type="button" class="btn" id="pkCopy">Copy table</button><button type="button" class="btn" id="pkClear">Clear marks</button></div>');
    setTimeout(()=>{
      const $=id=>document.getElementById(id); if(!$('pkMark')) return;
      $('pkMark').onclick=()=>{ window._psPeakMarks={pts:pk.map(q=>({x:q.x,y:q.y}))}; switchView('graph'); if(!chart) plotGraph(); else chart.draw(); setStatus('Marked '+pk.length+' peak(s) on the graph (needs numeric X: Line or Scatter).'); $('closeStub2')&&$('closeStub2').click(); };
      $('pkClear').onclick=()=>{ window._psPeakMarks=null; if(chart) chart.draw(); setStatus('Peak marks cleared.'); };
      if($('pkInteractive')) $('pkInteractive').onclick=()=>{ $('closeStub2')&&$('closeStub2').click(); if(window._psPeakBase) window._psPeakBase.open({ tab:'peaks', seedPts: pk.map(q=>({x:q.x, h:q.hb, w:q.fwhm})) }); };
      $('pkCopy').onclick=()=>{ const tx=['#\tCenter X\tHeight\tFWHM\tArea\tArea %'].concat(pk.map((q,i)=>[i+1,f4(q.x),f4(q.hb),f4(q.fwhm),f4(q.area),f4(q.pct)].join('\t'))).join('\n');
        if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(tx).then(()=>setStatus('Peak table copied.'),()=>setStatus('Clipboard blocked.')); else setStatus('Clipboard not available.'); };
      $('pkSheet').onclick=()=>{
        snapshotState(); const defs=[['PkNo',pk.map((_,i)=>i+1)],['PkX',pk.map(q=>q.x)],['PkH',pk.map(q=>q.hb)],['PkFWHM',pk.map(q=>q.fwhm)],['PkArea',pk.map(q=>q.area)]];
        while(numRows<pk.length){ columns.forEach(c=>c.values.push('')); numRows++; }
        defs.forEach(d=>{ const idx=columns.length; columns.push({name:colLetter(idx%26)+(idx>=26?Math.floor(idx/26):''),longName:d[0]+'('+res.Y.name+')',type:'Y',
          values:Array.from({length:numRows},(_,i)=>i<d[1].length?String(+Number(d[1][i]).toPrecision(8)):'')}); });
        renderSheet(); scheduleAutosave(); setStatus('Wrote '+pk.length+' peaks to 5 new columns.'); $('closeStub2')&&$('closeStub2').click(); };
    },30);
    const r0=pk.reduce((a,q)=>q.hb>a.hb?q:a,pk[0]).row; selAnchor=selFocus={ci:columns.indexOf(res.Y),ri:r0}; try{ renderSheet(); }catch(e){}
    setStatus('Peak Analyzer: '+pk.length+' peak(s) found in column '+res.Y.name+'.');
  }

  H.peaks=function(){
    if(!columns.length) return setStatus('No columns.');
    const f=selFocus||selAnchor; let yi=f&&columns[f.ci]?f.ci:columns.findIndex(c=>c.type==='Y'); if(yi<0) yi=0;
    let xi=columns.findIndex(c=>c.type==='X'); if(xi===yi) xi=-1;
    const opts=(sel)=>columns.map((c,i)=>'<option value="'+i+'"'+(i===sel?' selected':'')+'>'+esc(c.name+' — '+cname(c))+'</option>').join('');
    setTimeout(()=>{ const pb=document.getElementById('paOpenInteractive'); if(pb) pb.onclick=()=>{ const pm=document.getElementById('promptModal'); if(pm) pm.classList.remove('show'); if(window._psPeakBase) window._psPeakBase.open({ tab:'peaks' }); }; }, 25);
    showPrompt('Peak Analyzer',
      '<label>Y column<br><select class="num" style="width:100%" id="paY">'+opts(yi)+'</select></label><br><br>'+
      '<label>X column<br><select class="num" style="width:100%" id="paX"><option value="-1"'+(xi<0?' selected':'')+'>(row number)</option>'+opts(xi).replace(/selected/,'selected')+'</select></label><br><br>'+
      '<label>Baseline<br><select class="num" style="width:100%" id="paB"><option value="min">Subtract minimum</option><option value="linear">Straight line (first to last point)</option><option value="none">None (peaks above 0)</option></select></label><br><br>'+
      '<label>Minimum height (% of range)<br><input class="num" style="width:100%" id="paP" value="10"></label><br><br>'+
      '<label>Minimum spacing between peaks (points)<br><input class="num" style="width:100%" id="paS" value="3"></label><br><br>'+
      '<label>Smoothing window (points, 1 = off)<br><input class="num" style="width:100%" id="paW" value="1"></label>'+(window._psPeakBase?'<div style="margin-top:8px"><button type="button" class="btn" id="paOpenInteractive">⛰ Open Interactive Graph Peak &amp; Baseline Picker…</button></div>':''),
      ()=>{
        const g=id=>document.getElementById(id).value;
        const o={yi:+g('paY'),xi:+g('paX'),base:g('paB'),pct:parseFloat(g('paP')),sep:parseInt(g('paS')),smooth:parseInt(g('paW'))};
        if(!(o.pct>=0&&o.pct<=100)) return setStatus('Height % must be 0–100.');
        if(!(o.sep>=1)) return setStatus('Spacing must be 1 or more.');
        if(!(o.smooth>=1)) o.smooth=1;
        const res=analyze(o); if(res.err) return setStatus(res.err);
        setTimeout(()=>show(res,o),60);
      });
  };
})();
;
/* ===== v21 step 2: Export Graph dialog — PNG / JPEG / PDF / SVG, size, DPI scale, background ===== */
(function(){
  const H=window.__psIcons; if(!H) return;
  const $=id=>document.getElementById(id);
  const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

  function render(scale,bg,title){
    const cv=$('mainChart'), w=cv.width, h=cv.height, had=Object.prototype.hasOwnProperty.call(chart.options,'devicePixelRatio'), old=chart.options.devicePixelRatio;
    const base=window.devicePixelRatio||1;
    try{
      chart.options.devicePixelRatio=scale; chart.resize(); chart.update('none');
      const src=chart.canvas, tH=title?Math.round(34*scale):0;
      const o=document.createElement('canvas'); o.width=src.width; o.height=src.height+tH;
      const c=o.getContext('2d');
      if(bg!=='transparent'){ c.fillStyle=bg; c.fillRect(0,0,o.width,o.height); }
      if(title){ c.fillStyle='#111'; c.font='bold '+Math.round(16*scale)+'px Arial'; c.textAlign='center'; c.fillText(title,o.width/2,Math.round(24*scale)); }
      c.drawImage(src,0,tH);
      return o;
    } finally {
      if(had) chart.options.devicePixelRatio=old; else delete chart.options.devicePixelRatio;
      chart.resize(); chart.update('none');
    }
  }
  const b64bytes=s=>{ const bin=atob(s), u=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) u[i]=bin.charCodeAt(i); return u; };
  function makePdf(jpgBytes,iw,ih,page){
    let pw,ph;
    if(page==='fit'){ pw=iw*0.75; ph=ih*0.75; }
    else { const A=page==='a4'?[595.28,841.89]:[612,792]; const land=iw>ih; pw=land?A[1]:A[0]; ph=land?A[0]:A[1]; }
    const m=page==='fit'?0:36, k=Math.min((pw-2*m)/iw,(ph-2*m)/ih), dw=iw*k, dh=ih*k, dx=(pw-dw)/2, dy=(ph-dh)/2;
    const enc=new TextEncoder(), parts=[], off=[]; let len=0;
    const push=u=>{ parts.push(u); len+=u.length; };
    const str=s=>push(enc.encode(s));
    str('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    const obj=(n,body)=>{ off[n]=len; str(n+' 0 obj\n'+body+'\nendobj\n'); };
    obj(1,'<< /Type /Catalog /Pages 2 0 R >>');
    obj(2,'<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
    obj(3,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+pw.toFixed(2)+' '+ph.toFixed(2)+'] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>');
    off[4]=len; str('4 0 obj\n<< /Type /XObject /Subtype /Image /Width '+iw+' /Height '+ih+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpgBytes.length+' >>\nstream\n'); push(jpgBytes); str('\nendstream\nendobj\n');
    const cs='q '+dw.toFixed(2)+' 0 0 '+dh.toFixed(2)+' '+dx.toFixed(2)+' '+dy.toFixed(2)+' cm /Im0 Do Q';
    obj(5,'<< /Length '+cs.length+' >>\nstream\n'+cs+'\nendstream');
    const xr=len; str('xref\n0 6\n0000000000 65535 f \n'); for(let i=1;i<=5;i++) str(String(off[i]).padStart(10,'0')+' 00000 n \n');
    str('trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+xr+'\n%%EOF');
    const out=new Uint8Array(len); let p=0; parts.forEach(u=>{ out.set(u,p); p+=u.length; }); return out;
  }
  function save(blobOrUrl,name,type){
    const url=typeof blobOrUrl==='string'?blobOrUrl:URL.createObjectURL(blobOrUrl);
    triggerDownload(url,name); if(typeof blobOrUrl!=='string') setTimeout(()=>URL.revokeObjectURL(url),4000);
  }
  function doExport(o){
    if(!chart) return setStatus('Plot a graph first, then use Export Graph.');
    const ttl=($('chartTitle')&&$('chartTitle').value||'graph').trim(), name=ttl.replace(/[^\w\-]+/g,'_').slice(0,60)||'graph';
    const bg=o.fmt==='png'||o.fmt==='svg'?(o.bg==='transparent'?'transparent':o.bg):(o.bg==='transparent'?'#ffffff':o.bg);
    let cv;
    try{ cv=render(o.scale,bg,o.title?ttl:''); }catch(e){ return setStatus('Export failed: '+e.message); }
    const info=cv.width+'×'+cv.height+' px';
    if(o.fmt==='png'){ save(cv.toDataURL('image/png'),name+'.png'); setStatus('Exported PNG ('+info+').'); }
    else if(o.fmt==='jpeg'){ save(cv.toDataURL('image/jpeg',0.95),name+'.jpg'); setStatus('Exported JPEG ('+info+').'); }
    else if(o.fmt==='svg'){
      const d=cv.toDataURL('image/png'), svg='<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="'+cv.width/o.scale+'" height="'+cv.height/o.scale+'" viewBox="0 0 '+cv.width+' '+cv.height+'"><title>'+esc(ttl)+'</title><image width="'+cv.width+'" height="'+cv.height+'" xlink:href="'+d+'"/></svg>';
      save(new Blob([svg],{type:'image/svg+xml'}),name+'.svg'); setStatus('Exported SVG ('+info+'; the picture is embedded, not vector paths).');
    } else {
      const j=cv.toDataURL('image/jpeg',0.95).split(',')[1], pdf=makePdf(b64bytes(j),cv.width,cv.height,o.page);
      save(new Blob([pdf],{type:'application/pdf'}),name+'.pdf'); setStatus('Exported PDF ('+info+', page: '+o.page.toUpperCase()+').');
    }
  }
  H.export=function(){
    if(!chart) return setStatus('Plot a graph first, then use Export Graph.');
    const sel=(id,opts,v)=>'<select class="num" style="width:100%" id="'+id+'">'+opts.map(a=>'<option value="'+a[0]+'"'+(a[0]===v?' selected':'')+'>'+a[1]+'</option>').join('')+'</select>';
    showPrompt('Export Graph',
      '<label>Format<br>'+sel('exF',[['png','PNG (lossless)'],['jpeg','JPEG'],['pdf','PDF'],['svg','SVG (embedded picture)']],'png')+'</label><br><br>'+
      '<label>Resolution<br>'+sel('exS',[['1','1× (screen)'],['2','2× (sharp)'],['3','3× (print ~300 dpi)'],['4','4× (large)']],'2')+'</label><br><br>'+
      '<label>Background<br>'+sel('exB',[['#ffffff','White'],['transparent','Transparent (PNG/SVG)'],['#f4f4f4','Light gray'],['#111111','Black']],'#ffffff')+'</label><br><br>'+
      '<label>PDF page<br>'+sel('exP',[['fit','Fit to graph'],['a4','A4'],['letter','US Letter']],'a4')+'</label><br><br>'+
      '<label><input type="checkbox" id="exT"> Add the graph title above the plot</label>',
      ()=>{ const g=id=>$(id).value; doExport({fmt:g('exF'),scale:+g('exS'),bg:g('exB'),page:g('exP'),title:$('exT').checked}); });
  };
})();
;
/* ===== v21 step 3: Find & Replace panel (next/prev, replace, replace all, case, whole cell, regex, column-only) ===== */
(function(){
  const H=window.__psIcons; if(!H) return;
  const $=id=>document.getElementById(id);
  const css=document.createElement('style');
  css.textContent='#psFR{position:fixed;right:10px;bottom:34px;z-index:9000;width:300px;max-width:calc(100vw - 12px);background:#f4f4f4;border:2px solid #3a9bbd;box-shadow:0 4px 14px rgba(0,0,0,.35);font:12px Arial,sans-serif;color:#000}'+
  '#psFR .hd{background:#3a9bbd;color:#fff;padding:3px 8px;display:flex;align-items:center;justify-content:space-between;cursor:default}'+
  '#psFR .hd button{background:none;border:0;color:#fff;font-size:15px;cursor:pointer;min-height:0;padding:0 4px}'+
  '#psFR .bd{padding:8px;display:flex;flex-direction:column;gap:6px}'+
  '#psFR input[type=text]{width:100%;height:24px;font-size:12px;border:1px solid #8a8a8a;padding:0 4px;box-sizing:border-box;min-height:0}'+
  '#psFR .row{display:flex;gap:4px;flex-wrap:wrap}'+
  '#psFR .row button{flex:1;min-width:64px;height:24px;font-size:11px;border:1px solid #8a8a8a;border-radius:2px;background:linear-gradient(#fdfdfd,#e0e0e0);color:#000;cursor:pointer;min-height:0;padding:0 4px}'+
  '#psFR .row button:hover{background:#dcecfa}#psFR label{display:flex;align-items:center;gap:4px}#psFR .cnt{color:#333;min-height:15px}';
  document.head.appendChild(css);
  let panel=null;

  function matcher(){
    const q=$('frF').value, cs=$('frC').checked, wh=$('frW').checked, rx=$('frR').checked;
    if(!q) return null;
    let src=rx?q:q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    if(wh) src='^(?:'+src+')$';
    try{ return {re:new RegExp(src,cs?'':'i'), reG:new RegExp(src,cs?'g':'gi')}; }catch(e){ $('frN').textContent='Invalid pattern: '+e.message; return null; }
  }
  function hits(){
    const m=matcher(); if(!m) return [];
    const only=$('frL').checked, f=selFocus||selAnchor, col=f?f.ci:-1, out=[];
    for(let r=0;r<numRows;r++) for(let ci=0;ci<columns.length;ci++){
      if(only&&ci!==col) continue;
      const v=columns[ci].values[r]; if(m.re.test(String(v===undefined?'':v))) out.push({ci,ri:r});
    }
    return out;
  }
  function goto(ci,ri){
    selAnchor=selFocus={ci,ri};
    const w=$('sheetWrap'); if(w&&typeof sheetRowHeight!=='undefined'){ const t=ri*sheetRowHeight; if(t<w.scrollTop||t>w.scrollTop+w.clientHeight-2*sheetRowHeight) w.scrollTop=Math.max(0,t-w.clientHeight/2); }
    renderSheet();
    setTimeout(()=>{ const el=document.querySelector('#sheet input[data-ci="'+ci+'"][data-ri="'+ri+'"]'); if(el){ el.scrollIntoView({block:'nearest',inline:'nearest'}); } },30);
  }
  function step(dir){
    const h=hits(); if(!h.length){ $('frN').textContent='Not found.'; return setStatus('Find: not found.'); }
    const f=selFocus||{ci:-1,ri:-1}; let k;
    if(dir>0){ k=h.findIndex(x=>x.ri>f.ri||(x.ri===f.ri&&x.ci>f.ci)); if(k<0) k=0; }
    else { k=-1; for(let i=h.length-1;i>=0;i--){ const x=h[i]; if(x.ri<f.ri||(x.ri===f.ri&&x.ci<f.ci)){ k=i; break; } } if(k<0) k=h.length-1; }
    goto(h[k].ci,h[k].ri);
    $('frN').textContent='Match '+(k+1)+' of '+h.length+' — cell '+columns[h[k].ci].name+(h[k].ri+1);
    setStatus('Find: match '+(k+1)+' of '+h.length+'.');
  }
  const locked=()=>{ const w=$('sheetWrap'); return w&&w.classList.contains('psLocked'); };
  function repl(v,m,all){ return all?String(v).replace(m.reG,$('frT').value):String(v).replace(m.re,$('frT').value); }
  function replaceOne(){
    if(locked()) return setStatus('Worksheet is locked — unlock it first.');
    const m=matcher(); if(!m) return; const f=selFocus||selAnchor;
    if(f&&columns[f.ci]&&m.re.test(String(columns[f.ci].values[f.ri]??''))){
      snapshotState(); columns[f.ci].values[f.ri]=repl(columns[f.ci].values[f.ri]??'',m,true); renderSheet(); scheduleAutosave(); setStatus('Replaced in cell '+columns[f.ci].name+(f.ri+1)+'.');
    }
    step(1);
  }
  function replaceAll(){
    if(locked()) return setStatus('Worksheet is locked — unlock it first.');
    const m=matcher(); if(!m) return; const h=hits(); if(!h.length){ $('frN').textContent='Not found.'; return setStatus('Replace All: nothing found.'); }
    snapshotState(); h.forEach(x=>{ columns[x.ci].values[x.ri]=repl(columns[x.ci].values[x.ri]??'',m,true); });
    renderSheet(); scheduleAutosave(); $('frN').textContent='Replaced in '+h.length+' cell(s).'; setStatus('Replace All: changed '+h.length+' cell(s). Undo restores them.');
  }
  function open(withReplace){
    if(!panel){
      panel=document.createElement('div'); panel.id='psFR';
      panel.innerHTML='<div class="hd"><b>Find &amp; Replace</b><button type="button" id="frX" title="Close">✕</button></div><div class="bd">'+
        '<input type="text" id="frF" placeholder="Find what" autocomplete="off"><input type="text" id="frT" placeholder="Replace with" autocomplete="off">'+
        '<label><input type="checkbox" id="frC"> Match case</label><label><input type="checkbox" id="frW"> Whole cell only</label>'+
        '<label><input type="checkbox" id="frR"> Regular expression</label><label><input type="checkbox" id="frL"> Selected column only</label>'+
        '<div class="row"><button type="button" id="frP">◀ Prev</button><button type="button" id="frNx">Next ▶</button></div>'+
        '<div class="row"><button type="button" id="frRp">Replace</button><button type="button" id="frRa">Replace All</button></div><div class="cnt" id="frN"></div></div>';
      document.body.appendChild(panel);
      $('frX').onclick=()=>{ panel.style.display='none'; };
      $('frNx').onclick=()=>step(1); $('frP').onclick=()=>step(-1); $('frRp').onclick=replaceOne; $('frRa').onclick=replaceAll;
      panel.addEventListener('keydown',e=>{ if(e.key==='Enter'){ e.preventDefault(); step(e.shiftKey?-1:1); } else if(e.key==='Escape'){ panel.style.display='none'; } });
      ['frF','frC','frW','frR','frL'].forEach(id=>$(id).addEventListener('input',()=>{ const h=hits(); $('frN').textContent=$('frF').value?h.length+' match(es).':''; }));
    }
    panel.style.display='block'; $('frF').focus(); $('frF').select();
  }
  H.find=function(){ open(false); };
  document.addEventListener('keydown',e=>{ if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&!e.altKey&&e.key.toLowerCase()==='f'){ e.preventDefault(); open(false); } });
})();
