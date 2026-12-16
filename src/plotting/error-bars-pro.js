/* ===== step 104 (plan 1/20): Error Bars Pro — X, Y or both; SD / SEM / 95% CI / fixed / percent / column; plus-only, minus-only or both sides; shaded error band; works on column/bar charts too ===== */
(function(){
  const R=window._psAnalysis, H2=window._psHelpers; if(!R||!H2) return;
  const $=id=>document.getElementById(id), PAL=['#d62728','#1f77b4','#2ca02c','#9467bd','#ff7f0e','#333333'];
  const sets=()=>{ let o=window._psErrBars; if(!Array.isArray(o)) o=window._psErrBars=o?[o]:[]; return o; };
  function tq(df){ const z=1.959964; if(window.PSX&&PSX.stat&&typeof PSX.stat.qt==='function'){ try{ const v=PSX.stat.qt(0.975,df); if(isFinite(v)&&v>0) return v; }catch(_){} }
    return z+(z**3+z)/(4*df)+(5*z**5+16*z**3+3*z)/(96*df*df)+(3*z**7+19*z**5+17*z**3-15*z)/(384*df**3); }
  /* ---- drawing: pro sets are drawn here (linear AND category axes, one-sided bars, shaded band) ---- */
  function drawPro(c){
    const all=sets().filter(o=>o&&o.pro&&!o.hidden&&o.pts&&o.pts.length); const X=c.scales.x, ca=c.chartArea;
    if(!all.length||c.canvas.id!=='mainChart'||!X||!c.scales.y||!ca) return; const cat=X.type==='category', ctx=c.ctx;
    const fwd=(k,v)=>window._psAxisMasterFwd?window._psAxisMasterFwd(k,v,c):v;
    const dsRows=(()=>{ const ds=(c.data&&c.data.datasets&&c.data.datasets[0]); const arr=(ds&&(ds._psOrigScale||ds._psOrig||ds.data))||[]; const m=new Map(); arr.forEach((pt,i)=>{ if(pt&&typeof pt==='object'&&pt._r!==undefined) m.set(pt._r,i); }); return m; })();
    ctx.save(); ctx.beginPath(); ctx.rect(ca.left-8,ca.top-8,ca.right-ca.left+16,ca.bottom-ca.top+16); ctx.clip();
    all.forEach(o=>{
      const yKey=(o.yAxisID&&c.scales[o.yAxisID])?o.yAxisID:'y', Y=c.scales[yKey], isLogY=Y.type==='logarithmic', isLogX=!cat&&X.type==='logarithmic';
      const yPix=val=>{ if(isLogY&&!(val>0)) return NaN; return Y.getPixelForValue(fwd(yKey,val)); };
      const xPix=val=>{ if(isLogX&&!(val>0)) return NaN; return X.getPixelForValue(fwd('x',val)); };
      const px=p=>cat?X.getPixelForValue(dsRows.has(p.ci)?dsRows.get(p.ci):p.ci):xPix(p.x);
      if(o.band&&!cat){ const P=o.pts.filter(p=>p.ey1!=null).slice().sort((a,b)=>a.x-b.x); if(P.length>1){
        ctx.beginPath(); let started=false; P.forEach(p=>{ const x=px(p),hi=p.y+p.ey2,y=yPix(isLogY?Math.max(1e-12,hi):hi); if(isFinite(x)&&isFinite(y)){ started?ctx.lineTo(x,y):ctx.moveTo(x,y); started=true; } });
        for(let i=P.length-1;i>=0;i--){ const x=px(P[i]),lo=P[i].y-P[i].ey1,y=yPix(isLogY?Math.max(1e-12,lo):lo); if(isFinite(x)&&isFinite(y)) ctx.lineTo(x,y); } ctx.closePath();
        ctx.globalAlpha=o.bandAlpha||0.2; ctx.fillStyle=o.color; ctx.fill(); ctx.globalAlpha=1; } }
      ctx.strokeStyle=o.color; ctx.fillStyle=o.color; ctx.lineWidth=o.lw||1.5; ctx.setLineDash(o.dash==='dashed'?[6,4]:o.dash==='dotted'?[2,3]:[]);
      const cap=o.cap||0, cs=o.capStyle||'T', dots=[]; ctx.beginPath();
      const capAt=(x,y,vert)=>{ if(cs==='none'||!cap) return; if(cs==='dot'){ dots.push([x,y]); return; } if(vert){ ctx.moveTo(x-cap,y); ctx.lineTo(x+cap,y); } else { ctx.moveTo(x,y-cap); ctx.lineTo(x,y+cap); } };
      o.pts.forEach(p=>{ const x0=px(p), y0=yPix(p.y); if(!isFinite(x0)||!isFinite(y0)) return;
        if(p.ey1!=null){ if(p.ey1>0){ const low=p.y-p.ey1, a=yPix(isLogY&&!(low>0)?Math.max(1e-12,p.y*1e-4):low); if(isFinite(a)){ ctx.moveTo(x0,y0); ctx.lineTo(x0,a); if(!isLogY||low>0) capAt(x0,a,true); } }
                         if(p.ey2>0){ const b=yPix(p.y+p.ey2); if(isFinite(b)){ ctx.moveTo(x0,y0); ctx.lineTo(x0,b); capAt(x0,b,true); } } }
        if(!cat&&p.ex1!=null){ if(p.ex1>0){ const left=p.x-p.ex1, a=xPix(isLogX&&!(left>0)?Math.max(1e-12,p.x*1e-4):left); if(isFinite(a)){ ctx.moveTo(x0,y0); ctx.lineTo(a,y0); if(!isLogX||left>0) capAt(a,y0,false); } }
                                if(p.ex2>0){ const b=xPix(p.x+p.ex2); if(isFinite(b)){ ctx.moveTo(x0,y0); ctx.lineTo(b,y0); capAt(b,y0,false); } } } });
      ctx.stroke(); ctx.setLineDash([]); dots.forEach(d=>{ ctx.beginPath(); ctx.arc(d[0],d[1],Math.max(2,(o.lw||1.5)+1),0,6.2832); ctx.fill(); }); });
    ctx.restore();
    const lg=all.filter(o=>o.legend&&o.name); if(lg.length){ const dark=window._psEffectiveDark?window._psEffectiveDark():(document.body.getAttribute('data-theme')==='dark'); ctx.save(); ctx.font='12px Arial,sans-serif'; ctx.textBaseline='middle';
      const w=__psMax(lg.map(o=>ctx.measureText('\u00b1 '+o.name).width))+40, x0=ca.left+8;
      let y0=ca.top+8; const lr=c._psLegendBoxRect; if(lr && lr.x < x0 + w && lr.x + lr.w > x0 && lr.y < y0 + lg.length*18+8 && lr.y + lr.h > y0) y0 = Math.max(y0, lr.y + lr.h + 6);
      ctx.fillStyle=dark?'rgba(26,32,42,.90)':'rgba(255,255,255,.90)'; ctx.fillRect(x0,y0,w,lg.length*18+8); ctx.strokeStyle=dark?'#475569':'#94a3b8'; ctx.lineWidth=1; ctx.strokeRect(x0+.5,y0+.5,w,lg.length*18+8);
      lg.forEach((o,i)=>{ const yy=y0+13+i*18; ctx.strokeStyle=o.color; ctx.lineWidth=o.lw||1.5; ctx.beginPath(); ctx.moveTo(x0+16,yy-6); ctx.lineTo(x0+16,yy+6); ctx.moveTo(x0+11,yy-6); ctx.lineTo(x0+21,yy-6); ctx.moveTo(x0+11,yy+6); ctx.lineTo(x0+21,yy+6); ctx.stroke(); ctx.fillStyle=dark?'#e2e8f0':'#111827'; ctx.fillText('\u00b1 '+o.name,x0+30,yy); }); ctx.restore(); }
  }
  function install(){
    if(!window.Chart||install.done) return; install.done=true;
    let orig=null; try{ orig=Chart.registry.plugins.get('psErrBars'); }catch(_){}
    if(orig){ try{ Chart.unregister(orig); }catch(_){}
      Chart.register({id:'psErrBars',afterDatasetsDraw(c,a,o){ const all=window._psErrBars; if(!Array.isArray(all)) return orig.afterDatasetsDraw&&orig.afterDatasetsDraw(c,a,o);
        window._psErrBars=all.filter(s=>!(s&&s.pro)); try{ orig.afterDatasetsDraw&&orig.afterDatasetsDraw(c,a,o); } finally{ window._psErrBars=all; } }}); }
    Chart.register({id:'psErrPro',afterDatasetsDraw:drawPro});
  }
  if(window.Chart) install(); else if(window.__libsReady) window.__libsReady.then(install);
  /* ---- dialog ---- */
  function block(ax,label,on,colSel){
    return '<fieldset style="border:1px solid var(--border,#64748b);padding:6px 8px;margin:0 0 8px"><legend style="font-weight:700">'+label+'</legend>'+
      '<label>Error = <select class="num" id="ep'+ax+'S"><option value="sd">Standard deviation (SD)</option><option value="sem">Standard error (SEM)</option><option value="ci">95% confidence interval</option><option value="const">Fixed value</option><option value="pct">Percent of value</option><option value="col"'+(on?' selected':'')+'>Column (± per row)</option></select></label><br>'+
      '<label>Show <select class="num" id="ep'+ax+'D"><option value="both">both sides (±)</option><option value="plus">plus (+) only</option><option value="minus">minus (−) only</option></select></label><br>'+
      '<label>Plus column <select class="num" id="ep'+ax+'C">'+colSel+'</select></label><br>'+
      '<label>Minus column <select class="num" id="ep'+ax+'M"><option value="-1">same as plus</option>'+colSel+'</select></label><br>'+
      '<label>Value / % <input class="num" id="ep'+ax+'V" style="width:110px" placeholder="fixed or %"></label></fieldset>';
  }
  function errs(ax,d,vals){
    const s=$('ep'+ax+'S').value, dir=$('ep'+ax+'D').value, n=vals.length, num=v=>{ v=parseFloat(v); return isFinite(v)?Math.abs(v):NaN; };
    const colv=ci=>d.rows.map(r=>num(columns[ci].values[r])); let pl, mi;
    if(s==='col'){ pl=colv(+$('ep'+ax+'C').value); const m=+$('ep'+ax+'M').value; mi=m>=0?colv(m):pl; }
    else if(s==='const'){ const v=parseFloat($('ep'+ax+'V').value); if(!(v>=0)) return {err:'Type a fixed '+ax+' error (0 or more).'}; pl=vals.map(()=>v); mi=pl; }
    else if(s==='pct'){ const v=parseFloat($('ep'+ax+'V').value); if(!(v>=0)) return {err:'Type a '+ax+' percentage (0 or more).'}; pl=vals.map(q=>Math.abs(q)*v/100); mi=pl; }
    else { if(n<2) return {err:'Need at least 2 values for SD/SEM/CI.'}; const m=vals.reduce((a,b)=>a+b,0)/n, sd=Math.sqrt(vals.reduce((a,b)=>a+(b-m)**2,0)/(n-1));
      const e=s==='sd'?sd:s==='sem'?sd/Math.sqrt(n):tq(n-1)*sd/Math.sqrt(n); pl=vals.map(()=>e); mi=pl; }
    return {plus:dir==='minus'?pl.map(()=>0):pl, minus:dir==='plus'?mi.map(()=>0):mi};
  }
  R.add('Error Bars Pro…',()=>{
    const yi=H2.cur(); if(yi<0) return setStatus('Select the Y column first.'); const xi=H2.xcol(yi);
    const n1=H2.opts(Math.min(columns.length-1,yi+1)), n2=H2.opts(Math.min(columns.length-1,yi+2));
    showPrompt('Error Bars Pro (X, Y or both)',
      '<label>Y column<br><select class="num" style="width:100%" id="epY">'+H2.opts(yi)+'</select></label><br><br>'+
      '<label>X column<br><select class="num" style="width:100%" id="epX">'+H2.opts(xi,true).replace('value="'+xi+'"','value="'+xi+'" selected')+'</select></label><br><br>'+
      '<label>Draw <select class="num" id="epDir"><option value="y">Y error bars only</option><option value="x">X error bars only</option><option value="xy">Both X and Y</option></select></label><br><br>'+
      block('Y','Y errors (vertical)',false,n1)+block('X','X errors (horizontal)',false,n2)+
      '<fieldset style="border:1px solid var(--border,#64748b);padding:6px 8px;margin:0 0 8px"><legend style="font-weight:700">Style</legend>'+
      '<label>Name <input class="num" id="epN" value="Error bars '+(sets().length+1)+'" style="width:140px"></label> <label><input type="checkbox" id="epL" checked> legend</label><br>'+
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:4px"><label>Color <input type="color" id="epK" value="'+PAL[sets().length%PAL.length]+'"></label>'+
      '<label>Cap <input type="number" class="num" id="epP" value="5" min="0" max="30" style="width:55px"></label><label>Width <input type="number" class="num" id="epW" value="1.5" min="0.5" max="8" step="0.5" style="width:55px"></label>'+
      '<label>Ends <select class="num" id="epCS"><option value="T">T cap</option><option value="dot">dot</option><option value="none">none</option></select></label>'+
      '<label>Line <select class="num" id="epLn"><option value="solid">solid</option><option value="dashed">dashed</option><option value="dotted">dotted</option></select></label></div>'+
      '<label style="display:block;margin-top:4px"><input type="checkbox" id="epB"> Shaded Y error band (line/scatter)</label></fieldset>'+
      '<label>Apply <select class="num" id="epM"><option value="add">add as another set</option><option value="replace">replace all error bars</option></select></label>',
      ()=>{
        const y=+$('epY').value, x=+$('epX').value, d=H2.xy(y,x); if(d.x.length<1) return setStatus('No numeric data in that column.');
        const dir=$('epDir').value, ey=dir!=='x'?errs('Y',d,d.y):null, ex=dir!=='y'?errs('X',d,d.x):null;
        if(ey&&ey.err) return setStatus(ey.err); if(ex&&ex.err) return setStatus(ex.err);
        const pts=d.x.map((xv,i)=>{ const p={x:xv,y:d.y[i],ci:d.rows[i]}; if(ey){ p.ey1=ey.minus[i]; p.ey2=ey.plus[i]; } if(ex){ p.ex1=ex.minus[i]; p.ex2=ex.plus[i]; } return p; })
          .filter(p=>(p.ey1==null||(isFinite(p.ey1)&&isFinite(p.ey2)))&&(p.ex1==null||(isFinite(p.ex1)&&isFinite(p.ex2))));
        if(!pts.length) return setStatus('No valid error values found.');
        const set={pro:true,yAxisID:(window._axis2Cols&&window._axis2Cols.has(y))?'y1':'y',name:($('epN').value||'').trim(),pts,color:$('epK').value,cap:parseInt($('epP').value)||0,capStyle:$('epCS').value,lw:parseFloat($('epW').value)||1.5,dash:$('epLn').value,legend:$('epL').checked,band:$('epB').checked&&!!ey,hidden:false};
        if($('epM').value==='replace') window._psErrBars=[set]; else sets().push(set);
        switchView('graph'); if(!chart) plotGraph(); else chart.draw();
        setStatus((ey&&ex?'X and Y':ey?'Y':'X')+' error bars drawn for '+pts.length+' point(s)'+(chart&&chart.scales&&chart.scales.x&&chart.scales.x.type==='category'?' (column/bar chart: Y bars only)':'')+'. Manage them in Analysis › Manage Error Bars…'); });
  });
  if(window.PSX&&PSX.bump) PSX.bump('v65',104,'Error Bars Pro: X, Y or both; SD / SEM / 95% CI / fixed / % / column; plus-only or minus-only; shaded error band; works on column/bar charts');
})();
;
/* ===== step 105 (plan 2/20): Replicate Error Bars — mean ± SD / SEM / 95% CI / range across several replicate columns, per row; mean + error columns to worksheet; mean markers on the graph ===== */
(function(){
  const R=window._psAnalysis, H2=window._psHelpers; if(!R||!H2) return;
  const $=id=>document.getElementById(id), PAL=['#d62728','#1f77b4','#2ca02c','#9467bd','#ff7f0e','#333333'], cname=c=>c.longName||c.name;
  const sets=()=>{ let o=window._psErrBars; if(!Array.isArray(o)) o=window._psErrBars=o?[o]:[]; return o; };
  const esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  function tq(df){ const z=1.959964; if(window.PSX&&PSX.stat&&typeof PSX.stat.qt==='function'){ try{ const v=PSX.stat.qt(0.975,df); if(isFinite(v)&&v>0) return v; }catch(_){} }
    return z+(z**3+z)/(4*df)+(5*z**5+16*z**3+3*z)/(96*df*df)+(3*z**7+19*z**5+17*z**3-15*z)/(384*df**3); }
  /* mean markers (and optional connecting line) for replicate sets */
  function install(){ if(!window.Chart||install.done) return; install.done=true;
    Chart.register({id:'psRepMean',afterDatasetsDraw(c){
      const all=sets().filter(o=>o&&o.showMean&&!o.hidden&&o.pts&&o.pts.length), X=c.scales.x, ca=c.chartArea;
      if(!all.length||c.canvas.id!=='mainChart'||!X||!c.scales.y||!ca) return; const cat=X.type==='category', ctx=c.ctx;
      const fwd=(k,v)=>window._psAxisMasterFwd?window._psAxisMasterFwd(k,v,c):v;
      ctx.save(); ctx.beginPath(); ctx.rect(ca.left-8,ca.top-8,ca.right-ca.left+16,ca.bottom-ca.top+16); ctx.clip();
      all.forEach(o=>{ const yKey=(o.yAxisID&&c.scales[o.yAxisID])?o.yAxisID:'y', Y=c.scales[yKey];
        const P=o.pts.slice(); if(!cat&&o.joinLine) P.sort((a,b)=>a.x-b.x);
        const pos=P.map(p=>[X.getPixelForValue(cat?p.ci:fwd('x',p.x)),Y.getPixelForValue(fwd(yKey,p.y))]).filter(q=>isFinite(q[0])&&isFinite(q[1]));
        if(o.joinLine&&pos.length>1){ ctx.strokeStyle=o.color; ctx.lineWidth=o.lw||1.5; ctx.beginPath(); pos.forEach((q,i)=>i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1])); ctx.stroke(); }
        const r=o.mSize||4; pos.forEach(q=>{ ctx.beginPath(); const s=o.mShape||'circle';
          if(s==='square') ctx.rect(q[0]-r,q[1]-r,2*r,2*r); else if(s==='triangle'){ ctx.moveTo(q[0],q[1]-r*1.2); ctx.lineTo(q[0]+r*1.1,q[1]+r*.9); ctx.lineTo(q[0]-r*1.1,q[1]+r*.9); ctx.closePath(); }
          else if(s==='diamond'){ ctx.moveTo(q[0],q[1]-r*1.3); ctx.lineTo(q[0]+r*1.3,q[1]); ctx.lineTo(q[0],q[1]+r*1.3); ctx.lineTo(q[0]-r*1.3,q[1]); ctx.closePath(); }
          else ctx.arc(q[0],q[1],r,0,6.2832);
          ctx.fillStyle=o.mFill===false?((window._psEffectiveDark?window._psEffectiveDark():(document.body.getAttribute('data-theme')==='dark'))?'#1e242c':'#fff'):o.color; ctx.fill(); ctx.strokeStyle=o.color; ctx.lineWidth=1.2; ctx.stroke(); }); });
      ctx.restore(); }}); }
  if(window.Chart) install(); else if(window.__libsReady) window.__libsReady.then(install);
  R.add('Replicate Error Bars (mean ± SD/SEM/CI)…',()=>{
    if(columns.length<2) return setStatus('Need at least 2 numeric columns (replicates).');
    const cur=H2.cur(), xi=H2.xcol(cur>=0?cur:0);
    const checks=columns.map((c,i)=>i===xi?'':'<label style="display:block"><input type="checkbox" class="rpC" value="'+i+'"'+(c.type!=='X'?' checked':'')+'> '+esc(c.name+' — '+cname(c))+'</label>').join('');
    showPrompt('Replicate Error Bars',
      '<label>X column<br><select class="num" style="width:100%" id="rpX">'+H2.opts(xi,true).replace('value="'+xi+'"','value="'+xi+'" selected')+'</select></label><br><br>'+
      '<b>Replicate (Y) columns</b> — each row is averaged across the ticked columns<div style="max-height:130px;overflow:auto;border:1px solid var(--border,#64748b);padding:4px 6px;margin:4px 0 8px">'+checks+'</div>'+
      '<label>Error = <select class="num" id="rpE"><option value="sd">Standard deviation (SD)</option><option value="sem">Standard error (SEM)</option><option value="ci">95% confidence interval</option><option value="range">Range (min to max)</option></select></label> '+
      '<label>Show <select class="num" id="rpD"><option value="both">both sides</option><option value="plus">plus only</option><option value="minus">minus only</option></select></label><br><br>'+
      '<label><input type="checkbox" id="rpW" checked> Write Mean, Error and n columns to the worksheet</label><br>'+
      '<label><input type="checkbox" id="rpM" checked> Draw mean markers</label> <label><input type="checkbox" id="rpJ"> connect with a line</label> <label><input type="checkbox" id="rpB"> shaded band</label><br>'+
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:6px"><label>Color <input type="color" id="rpK" value="'+PAL[sets().length%PAL.length]+'"></label>'+
      '<label>Marker <select class="num" id="rpS"><option>circle</option><option>square</option><option>triangle</option><option>diamond</option></select></label>'+
      '<label>Size <input type="number" class="num" id="rpZ" value="4" min="1" max="14" style="width:55px"></label>'+
      '<label>Cap <input type="number" class="num" id="rpP" value="5" min="0" max="30" style="width:55px"></label>'+
      '<label>Name <input class="num" id="rpN" value="Mean ± error" style="width:120px"></label></div>',
      ()=>{
        const ycols=[].slice.call(document.querySelectorAll('.rpC')).filter(e=>e.checked).map(e=>+e.value); if(ycols.length<2) return setStatus('Tick at least 2 replicate columns.');
        const x=+$('rpX').value, kind=$('rpE').value, dir=$('rpD').value, nR=numRows, mean=[],err=[],cnt=[],lo=[],hi=[],xs=[];
        for(let r=0;r<nR;r++){ const v=ycols.map(ci=>parseFloat(columns[ci].values[r])).filter(isFinite), n=v.length;
          xs.push(x>=0?parseFloat(columns[x].values[r]):r+1); cnt.push(n);
          if(!n){ mean.push(NaN); err.push(NaN); lo.push(NaN); hi.push(NaN); continue; }
          const m=v.reduce((a,b)=>a+b,0)/n; mean.push(m);
          if(kind==='range'){ lo.push(m-__psMin(v)); hi.push(__psMax(v)-m); err.push((__psMax(v)-__psMin(v))/2); continue; }
          if(n<2){ err.push(NaN); lo.push(NaN); hi.push(NaN); continue; }
          const sd=Math.sqrt(v.reduce((a,b)=>a+(b-m)**2,0)/(n-1)), e=kind==='sd'?sd:kind==='sem'?sd/Math.sqrt(n):tq(n-1)*sd/Math.sqrt(n);
          err.push(e); lo.push(e); hi.push(e); }
        const pts=[]; for(let r=0;r<nR;r++){ if(!isFinite(mean[r])||!isFinite(xs[r])||!isFinite(lo[r])) continue;
          pts.push({x:xs[r],y:mean[r],ci:r,ey1:dir==='plus'?0:lo[r],ey2:dir==='minus'?0:hi[r]}); }
        if(!pts.length) return setStatus('No row has enough replicates (need 2 or more values per row).');
        const lbl=({sd:'SD',sem:'SEM',ci:'95% CI',range:'Range'})[kind];
        if($('rpW').checked) H2.addCols([['Mean',mean],[lbl,err],['n',cnt]]);
        const repOnY1 = !!(window._axis2Cols && ycols.length && ycols.every(ci => window._axis2Cols.has(ci)));
        const set={pro:true,yAxisID:repOnY1?'y1':'y',showMean:$('rpM').checked,joinLine:$('rpJ').checked,mShape:$('rpS').value,mSize:parseFloat($('rpZ').value)||4,name:($('rpN').value||'').trim(),pts,color:$('rpK').value,cap:parseInt($('rpP').value)||0,capStyle:'T',lw:1.5,dash:'solid',legend:true,band:$('rpB').checked,hidden:false};
        sets().push(set); switchView('graph'); if(!chart) plotGraph(); else chart.draw();
        setStatus('Mean ± '+lbl+' from '+ycols.length+' replicate columns: '+pts.length+' rows drawn'+(pts.length<mean.filter(isFinite).length?' (rows with fewer than 2 values skipped)':'')+'. Edit or delete in Analysis › Manage Error Bars…'); });
  });
  if(window.PSX&&PSX.bump) PSX.bump('v66',105,'Replicate Error Bars: mean ± SD / SEM / 95% CI / range across replicate columns, worksheet columns, mean markers, band');
})();
;
/* ===== step 106 (plan 3/20): Error Bar Manager — live per-set editor (color, width, caps, line style, side, ×k scale, band + opacity, mean markers, legend, visibility, duplicate, order, delete); also under Format ===== */
(function(){
  const R=window._psAnalysis, H2=window._psHelpers; if(!R||!H2) return;
  const $=id=>document.getElementById(id);
  const sets=()=>{ let o=window._psErrBars; if(!Array.isArray(o)) o=window._psErrBars=o?[o]:[]; return o; };
  const esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const sel=(id,v,opts)=>'<select class="num" id="'+id+'">'+opts.map(o=>'<option'+(o===v?' selected':'')+'>'+o+'</option>').join('')+'</select>';
  const redraw=()=>{ try{ if(chart) chart.draw(); }catch(_){} };
  function kind(o){ const y=o.pts.some(p=>p.ey1!=null), x=o.pts.some(p=>p.ex1!=null); return y&&x?'X+Y':x?'X':'Y'; }
  function applyShape(o,side,k){            /* rebuild error lengths from the stored originals */
    o.pts.forEach(p=>{ if(!p._o) p._o=[p.ey1,p.ey2,p.ex1,p.ex2];
      const f=(v,isPlus)=>v==null?v:(side==='plus'&&!isPlus?0:side==='minus'&&isPlus?0:v*k);
      p.ey1=f(p._o[0],false); p.ey2=f(p._o[1],true); p.ex1=f(p._o[2],false); p.ex2=f(p._o[3],true); });
    o.side=side; o.k=k; }
  function card(o,i){
    const pro=!!o.pro, mean=!!o.showMean;
    return '<fieldset data-i="'+i+'" style="border:1px solid var(--border,#64748b);padding:6px 8px;margin:0 0 8px"><legend style="font-weight:700">'+(i+1)+'. '+kind(o)+' · '+o.pts.length+' pts</legend>'+
      '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><label><input type="checkbox" data-f="show"'+(o.hidden?'':' checked')+'> show</label>'+
      '<input class="num" data-f="name" value="'+esc(o.name||'')+'" style="width:120px"><label><input type="checkbox" data-f="legend"'+(o.legend?' checked':'')+'> legend</label>'+
      '<input type="color" data-f="color" value="'+o.color+'"></div>'+
      '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:5px">'+
      '<label>Cap <input type="number" class="num" data-f="cap" value="'+(o.cap||0)+'" min="0" max="30" style="width:52px"></label>'+
      '<label>Width <input type="number" class="num" data-f="lw" value="'+(o.lw||1.5)+'" min="0.5" max="8" step="0.5" style="width:52px"></label>'+
      '<label>Ends <select class="num" data-f="cs"><option value="T">T cap</option><option value="dot">dot</option><option value="none">none</option></select></label>'+
      '<label>Line <select class="num" data-f="dash"><option>solid</option><option>dashed</option><option>dotted</option></select></label></div>'+
      (pro?'<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:5px"><label>Side <select class="num" data-f="side"><option value="both">both (±)</option><option value="plus">plus only</option><option value="minus">minus only</option></select></label>'+
      '<label>Error × <input type="number" class="num" data-f="k" value="'+(o.k||1)+'" min="0.1" max="20" step="0.1" style="width:60px"></label>'+
      '<label><input type="checkbox" data-f="band"'+(o.band?' checked':'')+'> band</label><label>opacity <input type="range" data-f="ba" min="5" max="60" value="'+Math.round((o.bandAlpha||0.2)*100)+'" style="width:70px"></label></div>':'<div style="font-size:11px;color:var(--ink-dim,#94a3b8);margin-top:4px">Older set: side / scale / band need a set made with Error Bars Pro.</div>')+
      (mean?'<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:5px"><label>Marker <select class="num" data-f="ms"><option>circle</option><option>square</option><option>triangle</option><option>diamond</option></select></label>'+
      '<label>Size <input type="number" class="num" data-f="mz" value="'+(o.mSize||4)+'" min="1" max="14" style="width:52px"></label><label><input type="checkbox" data-f="mf"'+(o.mFill===false?'':' checked')+'> filled</label><label><input type="checkbox" data-f="mj"'+(o.joinLine?' checked':'')+'> line</label></div>':'')+
      '<div style="display:flex;gap:6px;margin-top:6px"><button type="button" class="btn" data-a="up">↑</button><button type="button" class="btn" data-a="dn">↓</button><button type="button" class="btn" data-a="dup">Duplicate</button><button type="button" class="btn" data-a="del">Delete</button></div></fieldset>';
  }
  function open(){
    const S=sets(); if(!S.length) return setStatus('No error bars yet. Use Analysis › Error Bars Pro… or Replicate Error Bars… first.');
    showPrompt('Error Bar Manager (changes apply live)','<div id="ebmWrap" style="max-height:62vh;overflow:auto">'+S.map(card).join('')+'</div>',()=>{ redraw(); });
    setTimeout(()=>{ const w=$('ebmWrap'); if(!w) return;
      S.forEach((o,i)=>{ const f=w.querySelector('fieldset[data-i="'+i+'"]'); const set=(k,v)=>{ const e=f.querySelector('[data-f="'+k+'"]'); if(e) e.value=v; };
        set('cs',o.capStyle||'T'); set('dash',o.dash||'solid'); set('side',o.side||'both'); set('ms',o.mShape||'circle'); });
      const on=e=>{ const t=e.target, f=t.closest('fieldset[data-i]'); if(!f||!t.dataset.f) return; const o=sets()[+f.dataset.i]; if(!o) return; const k=t.dataset.f, v=t.type==='checkbox'?t.checked:t.value;
        if(k==='show') o.hidden=!v; else if(k==='name') o.name=String(v).trim(); else if(k==='legend') o.legend=v; else if(k==='color') o.color=v;
        else if(k==='cap') o.cap=parseInt(v)||0; else if(k==='lw') o.lw=parseFloat(v)||1.5; else if(k==='cs') o.capStyle=v; else if(k==='dash') o.dash=v;
        else if(k==='side'||k==='k'){ const sd=f.querySelector('[data-f="side"]').value, kk=parseFloat(f.querySelector('[data-f="k"]').value)||1; applyShape(o,sd,kk); }
        else if(k==='band') o.band=v; else if(k==='ba') o.bandAlpha=(+v)/100; else if(k==='ms') o.mShape=v; else if(k==='mz') o.mSize=parseFloat(v)||4; else if(k==='mf') o.mFill=v; else if(k==='mj') o.joinLine=v;
        redraw(); };
      w.addEventListener('input',on); w.addEventListener('change',on);
      w.addEventListener('click',e=>{ const b=e.target.closest('button[data-a]'); if(!b) return; const i=+b.closest('fieldset').dataset.i, A=sets(), a=b.dataset.a;
        if(a==='del') A.splice(i,1); else if(a==='up'&&i>0){ const t=A[i]; A[i]=A[i-1]; A[i-1]=t; } else if(a==='dn'&&i<A.length-1){ const t=A[i]; A[i]=A[i+1]; A[i+1]=t; }
        else if(a==='dup'){ const c=Object.assign({},A[i],{name:(A[i].name||'set')+' copy',pts:A[i].pts.map(p=>Object.assign({},p))}); A.splice(i+1,0,c); }
        redraw(); if(!A.length){ setStatus('All error bars removed.'); const m=$('promptOK')||document.querySelector('#promptModal .btn.primary'); } setTimeout(open,0); }); },40);
  }
  R.add('Error Bar Manager (live)…',open);
  try{ if(window._psFormat&&window._psFormat.add) window._psFormat.add('Error Bars…',open); }catch(_){}
  if(window.PSX&&PSX.bump) PSX.bump('v67',106,'Error Bar Manager: live per-set editing of color, caps, width, line style, side, scale ×k, band opacity, markers, order, duplicate, delete');
})();
;
/* ===== step 107 (plan 4/20): Bar Error Bars — error bars on grouped, stacked and horizontal column charts, per series (column ± / fixed / % / SD / SEM), outward / inward / both, caps, colour ===== */
(function(){
  const R=window._psAnalysis, H2=window._psHelpers; if(!R||!H2) return;
  const $=id=>document.getElementById(id), esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  window._psBarErr=window._psBarErr||null;
  const isBar=c=>c&&c.config&&c.config.type==='bar';
  function tq(df){ const z=1.959964; if(window.PSX&&PSX.stat&&typeof PSX.stat.qt==='function'){ try{ const v=PSX.stat.qt(0.975,df); if(isFinite(v)&&v>0) return v; }catch(_){} }
    return z+(z**3+z)/(4*df)+(5*z**5+16*z**3+3*z)/(96*df*df); }
  function errAt(cfg,data,j,cache){
    if(cfg.mode==='col'){ const c=columns[cfg.col]; if(!c) return NaN; const v=Math.abs(parseFloat(c.values[j])); return isFinite(v)?v:NaN; }
    if(cfg.mode==='const') return cfg.val;
    if(cfg.mode==='pct'){ const v=parseFloat(data[j]); return isFinite(v)?Math.abs(v)*cfg.val/100:NaN; }
    if(!cache.sd){ const a=data.map(parseFloat).filter(isFinite), n=a.length, m=a.reduce((x,y)=>x+y,0)/Math.max(n,1); cache.sd=n>1?Math.sqrt(a.reduce((x,y)=>x+(y-m)**2,0)/(n-1)):NaN; cache.n=n; }
    return cfg.mode==='sd'?cache.sd:cfg.mode==='sem'?cache.sd/Math.sqrt(cache.n):tq(cache.n-1)*cache.sd/Math.sqrt(cache.n);
  }
  function install(){ if(!window.Chart||install.done) return; install.done=true;
    Chart.register({id:'psBarErr',afterDatasetsDraw(c){
      const B=window._psBarErr; if(!B||!B.on||c.canvas.id!=='mainChart'||!isBar(c)) return; const ctx=c.ctx, horiz=c.options.indexAxis==='y';
      const _dk=window._psEffectiveDark?window._psEffectiveDark():(document.body.getAttribute('data-theme')==='dark'); ctx.save(); ctx.strokeStyle=(B.color&&B.color!=='#222222')?B.color:(_dk?'#e2e8f0':'#222'); ctx.lineWidth=B.lw||1.5; ctx.setLineDash(B.dash==='dashed'?[6,4]:B.dash==='dotted'?[2,3]:[]); ctx.beginPath();
      c.data.datasets.forEach((ds,di)=>{ const cfg=B.series&&B.series[di]; if(!cfg||cfg.mode==='none') return; const meta=c.getDatasetMeta(di); if(meta.hidden||!meta.data) return;
        const V=meta.vScale, cache={}; if(!V) return;
        meta.data.forEach((el,j)=>{ const v=parseFloat(ds.data[j]); if(!isFinite(v)) return; const e=errAt(cfg,ds.data,j,cache); if(!(e>=0)||!isFinite(e)) return;
          const px=horiz?el.x:el.y, cx=horiz?el.y:el.x; if(!isFinite(px)||!isFinite(cx)) return; const tip=V.getValueForPixel(px), s=v<0?-1:1;
          let a=tip, b=tip; if(B.dir==='both'){ a=tip-e; b=tip+e; } else if(B.dir==='in'){ a=tip-s*e; } else { b=tip+s*e; }
          const pa=V.getPixelForValue(a), pb=V.getPixelForValue(b); if(!isFinite(pa)||!isFinite(pb)) return; const cp=B.cap||0;
          if(horiz){ ctx.moveTo(pa,cx); ctx.lineTo(pb,cx); if(cp){ ctx.moveTo(pa,cx-cp); ctx.lineTo(pa,cx+cp); ctx.moveTo(pb,cx-cp); ctx.lineTo(pb,cx+cp); } }
          else { ctx.moveTo(cx,pa); ctx.lineTo(cx,pb); if(cp){ ctx.moveTo(cx-cp,pa); ctx.lineTo(cx+cp,pa); ctx.moveTo(cx-cp,pb); ctx.lineTo(cx+cp,pb); } } }); });
      ctx.stroke(); ctx.restore(); }}); }
  if(window.Chart) install(); else if(window.__libsReady) window.__libsReady.then(install);
  function open(){
    if(!chart||!isBar(chart)) return setStatus('Plot a Column / Bar, Stacked Bar or Horizontal Bar graph first, then open Bar Error Bars.');
    const B=window._psBarErr||{series:{}}, colOpts='<option value="-1">(choose column)</option>'+columns.map((c,i)=>'<option value="'+i+'">'+esc(c.name+' — '+(c.longName||c.name))+'</option>').join('');
    const rows=chart.data.datasets.map((ds,i)=>'<fieldset style="border:1px solid var(--border,#64748b);padding:5px 8px;margin:0 0 6px"><legend style="font-weight:700">'+esc(ds.label||('Series '+(i+1)))+'</legend>'+
      '<select class="num" id="beM'+i+'"><option value="none">no error bars</option><option value="col">Column (± per bar)</option><option value="sd">SD of series</option><option value="sem">SEM of series</option><option value="ci">95% CI of series</option><option value="const">Fixed value</option><option value="pct">Percent of bar</option></select> '+
      '<select class="num" id="beC'+i+'">'+colOpts+'</select> <input class="num" id="beV'+i+'" placeholder="value / %" style="width:80px"></fieldset>').join('');
    showPrompt('Bar Error Bars (grouped / stacked)','<div style="max-height:50vh;overflow:auto">'+rows+'</div>'+
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:6px"><label>Direction <select class="num" id="beD"><option value="out">outward only</option><option value="both">both (±)</option><option value="in">inward only</option></select></label>'+
      '<label>Cap <input type="number" class="num" id="beP" value="'+(B.cap!=null?B.cap:5)+'" min="0" max="30" style="width:55px"></label><label>Width <input type="number" class="num" id="beW" value="'+(B.lw||1.5)+'" min="0.5" max="8" step="0.5" style="width:55px"></label>'+
      '<label>Color <input type="color" id="beK" value="'+(B.color||'#222222')+'"></label><label>Line <select class="num" id="beL"><option>solid</option><option>dashed</option><option>dotted</option></select></label></div>'+
      '<label style="display:block;margin-top:6px"><input type="checkbox" id="beOff"> Remove bar error bars</label>',
      ()=>{
        if($('beOff').checked){ window._psBarErr=null; chart.draw(); return setStatus('Bar error bars removed.'); }
        const series={}; let any=false, bad='';
        chart.data.datasets.forEach((ds,i)=>{ const m=$('beM'+i).value; if(m==='none') return; const cfg={mode:m};
          if(m==='col'){ cfg.col=+$('beC'+i).value; if(cfg.col<0) bad='Choose an error column for "'+(ds.label||i+1)+'".'; }
          if(m==='const'||m==='pct'){ cfg.val=parseFloat($('beV'+i).value); if(!(cfg.val>=0)) bad='Type a value (0 or more) for "'+(ds.label||i+1)+'".'; }
          series[i]=cfg; any=true; });
        if(bad) return setStatus(bad); if(!any) return setStatus('Pick an error source for at least one series.');
        window._psBarErr={on:true,series,dir:$('beD').value,cap:parseInt($('beP').value)||0,lw:parseFloat($('beW').value)||1.5,color:$('beK').value,dash:$('beL').value};
        chart.draw(); setStatus('Bar error bars drawn for '+Object.keys(series).length+' series. They are included in PNG/SVG-from-canvas exports.'); });
  }
  R.add('Bar Error Bars (grouped / stacked)…',open);
  try{ if(window._psFormat&&window._psFormat.add) window._psFormat.add('Bar Error Bars…',open); }catch(_){}
  if(window.PSX&&PSX.bump) PSX.bump('v68',107,'Bar Error Bars: error bars on grouped, stacked and horizontal columns, per series (column / SD / SEM / CI / fixed / %), outward, inward or both');
})();
