/* ===== v21 step 11 (upgraded, step 98): Analysis › Error Bars — X, Y or both; plus/minus can differ ===== */
(function(){
  const R=window._psAnalysis, H2=window._psHelpers; if(!R||!H2) return;
  const $=id=>document.getElementById(id), PAL=['#d62728','#1f77b4','#2ca02c','#9467bd','#ff7f0e','#333333'];
  window._psErrBars=[];   /* list of error-bar sets: {name,pts,color,cap,capStyle,lw,dash,legend,hidden} */
  const getSets=()=>{ let o=window._psErrBars; if(!o) return []; if(!Array.isArray(o)){ o=window._psErrBars=[o]; } return o; };
  function drawSet(ctx,X,Y,o){
    ctx.strokeStyle=o.color; ctx.fillStyle=o.color; ctx.lineWidth=o.lw; ctx.setLineDash(o.dash==='dashed'?[6,4]:o.dash==='dotted'?[2,3]:[]);
    const cap=o.cap, cs=o.capStyle||'T', dots=[]; ctx.beginPath();
    const capAt=(x,y,vert)=>{ if(cs==='none'||!cap) return; if(cs==='dot'){ dots.push([x,y]); return; } if(vert){ ctx.moveTo(x-cap,y); ctx.lineTo(x+cap,y); } else { ctx.moveTo(x,y-cap); ctx.lineTo(x,y+cap); } };
    const isLogX=X&&X.type==='logarithmic', isLogY=Y&&Y.type==='logarithmic', xPosMin=isLogX?Math.max(1e-30,(X.min>0?X.min:1e-12)*0.25):0, yPosMin=isLogY?Math.max(1e-30,(Y.min>0?Y.min:1e-12)*0.25):0; o.pts.forEach(p=>{ if((isLogX&&!(p.x>0))||(isLogY&&!(p.y>0))) return;
      const ey1=p.ey1!=null?p.ey1:p.e, ey2=p.ey2!=null?p.ey2:p.e, px=X.getPixelForValue(p.x), py=Y.getPixelForValue(p.y);
      if(ey1!=null&&ey2!=null&&isFinite(ey1)&&isFinite(ey2)){
        let lo=p.y-ey1, hi=p.y+ey2, clipLo=false; if(isLogY){ if(!(hi>0)) hi=NaN; if(!(lo>0)){ lo=Math.min(p.y,Math.max(yPosMin,p.y*0.05)); clipLo=true; } } const a=isFinite(lo)?Y.getPixelForValue(lo):NaN, b=isFinite(hi)?Y.getPixelForValue(hi):NaN; if(isFinite(px)&&isFinite(a)&&isFinite(b)){ ctx.moveTo(px,a); ctx.lineTo(px,b); if(!clipLo) capAt(px,a,true); capAt(px,b,true); }
        /* drawn with log guard above */
      }
      if(p.ex1!=null&&p.ex2!=null&&isFinite(p.ex1)&&isFinite(p.ex2)){
        let lo=p.x-p.ex1, hi=p.x+p.ex2, clipLo=false; if(isLogX){ if(!(hi>0)) hi=NaN; if(!(lo>0)){ lo=Math.min(p.x,Math.max(xPosMin,p.x*0.05)); clipLo=true; } } const a=isFinite(lo)?X.getPixelForValue(lo):NaN, b=isFinite(hi)?X.getPixelForValue(hi):NaN; if(isFinite(py)&&isFinite(a)&&isFinite(b)){ ctx.moveTo(a,py); ctx.lineTo(b,py); if(!clipLo) capAt(a,py,false); capAt(b,py,false); }
        /* drawn with log guard above */
      }
    });
    ctx.stroke(); ctx.setLineDash([]);
    dots.forEach(d=>{ ctx.beginPath(); ctx.arc(d[0],d[1],Math.max(2,o.lw+1),0,6.2832); ctx.fill(); });
  }
  Chart.register({id:'psErrBars',afterDatasetsDraw(c){
    const sets=getSets().filter(o=>o&&!o.hidden&&o.pts&&o.pts.length); if(!sets.length||c.canvas.id!=='mainChart'||!c.scales.x||!c.scales.y||!c.chartArea||c.scales.x.type==='category') return;
    const ctx=c.ctx,ca=c.chartArea, X=c.scales.x, Y=c.scales.y; ctx.save(); ctx.beginPath(); ctx.rect(ca.left-6,ca.top-6,ca.right-ca.left+12,ca.bottom-ca.top+12); ctx.clip();
    sets.forEach(o=>{ const Yo=(o.col!=null&&window._axis2Cols&&window._axis2Cols.has(o.col)&&c.scales.y1)?c.scales.y1:Y; drawSet(ctx,X,Yo,o); }); ctx.restore();
    /* legend entries for sets that asked for one (drawn in the plot's top-right corner, so it is also in exports) */
    const lg=sets.filter(o=>o.legend&&o.name); if(!lg.length) return;
    ctx.save(); ctx.font='12px Arial,sans-serif'; ctx.textBaseline='middle';
    const bgOv=window._psExportBgOverride, dk=(bgOv&&bgOv!=='transparent'&&/^#[0-9a-f]{6}/i.test(bgOv))?(parseInt(bgOv.slice(1,3),16)*0.299+parseInt(bgOv.slice(3,5),16)*0.587+parseInt(bgOv.slice(5,7),16)*0.114)<128:(document.documentElement.getAttribute('data-theme')==='dark'||document.body.getAttribute('data-theme')==='dark'); const w=__psMax(lg.map(o=>ctx.measureText('\u00b1 '+o.name).width))+40, h=lg.length*18+8, x0=ca.right-w-6; let y0=ca.top+6; const lr=c._psLegendBoxRect; if(lr&&x0<lr.x+lr.w+4&&x0+w>lr.x-4&&y0<lr.y+lr.h+4&&y0+h>lr.y-4){ const tryY=lr.y+lr.h+6; if(tryY+h<=ca.bottom-2) y0=tryY; }
    ctx.fillStyle=dk?'rgba(24,30,39,.90)':'rgba(255,255,255,.88)'; ctx.fillRect(x0,y0,w,h); ctx.strokeStyle=dk?'#475569':'#bbb'; ctx.lineWidth=1; ctx.strokeRect(x0+.5,y0+.5,w,h);
    lg.forEach((o,i)=>{ const yy=y0+13+i*18; ctx.strokeStyle=o.color; ctx.lineWidth=o.lw; ctx.setLineDash(o.dash==='dashed'?[4,3]:o.dash==='dotted'?[2,2]:[]);
      ctx.beginPath(); ctx.moveTo(x0+16,yy-6); ctx.lineTo(x0+16,yy+6); if(o.capStyle!=='none'){ ctx.moveTo(x0+11,yy-6); ctx.lineTo(x0+21,yy-6); ctx.moveTo(x0+11,yy+6); ctx.lineTo(x0+21,yy+6); } ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle=dk?'#e2e8f0':'#111'; ctx.fillText('\u00b1 '+o.name,x0+30,yy); });
    ctx.restore();
  }});
  /* one axis' error settings -> HTML block */
  function block(ax,label,defOn,colSel){
    return '<fieldset style="border:1px solid #9fc4d6;padding:6px 8px;margin:0 0 8px"><legend style="font-weight:700">'+label+'</legend>'+
      '<label>Source <select class="num" id="eb'+ax+'S"><option value="none"'+(defOn?'':' selected')+'>None</option><option value="col"'+(defOn?' selected':'')+'>Column (± per row)</option><option value="const">Fixed value</option><option value="pct">Percent of value</option><option value="sd">Std deviation</option><option value="sem">Std error of mean</option></select></label><br>'+
      '<label>Plus (+) column <select class="num" id="eb'+ax+'C">'+colSel+'</select></label><br>'+
      '<label>Minus (−) column <select class="num" id="eb'+ax+'M"><option value="-1">same as plus (symmetric)</option>'+colSel+'</select></label><br>'+
      '<label>Value / percent <input class="num" id="eb'+ax+'V" placeholder="for fixed value or percent" style="width:150px"></label></fieldset>';
  }
  function errList(ax,d,vals){
    const s=$('eb'+ax+'S').value; if(s==='none') return null;
    const n=vals.length, num=v=>{ v=parseFloat(v); return isFinite(v)?Math.abs(v):NaN; };
    const colv=(ci)=>d.rows.map(r=>num(columns[ci].values[r]));
    let plus, minus;
    if(s==='col'){ plus=colv(+$('eb'+ax+'C').value); const m=+$('eb'+ax+'M').value; minus=m>=0?colv(m):plus; }
    else if(s==='const'){ const v=parseFloat($('eb'+ax+'V').value); if(!(v>=0)) return {err:'Type a fixed '+ax+' error value (0 or more).'}; plus=vals.map(()=>v); minus=plus; }
    else if(s==='pct'){ const v=parseFloat($('eb'+ax+'V').value); if(!(v>=0)) return {err:'Type a '+ax+' percentage (0 or more).'}; plus=vals.map(q=>Math.abs(q)*v/100); minus=plus; }
    else { const m=vals.reduce((a,b)=>a+b,0)/n, sd=Math.sqrt(vals.reduce((a,b)=>a+(b-m)**2,0)/Math.max(1,n-1)), e=s==='sem'?sd/Math.sqrt(n):sd; plus=vals.map(()=>e); minus=plus; }
    return {plus,minus};
  }
  R.add('Error Bars…',()=>{
    const yi=H2.cur(); if(yi<0) return setStatus('Select the Y column first.'); const xi=H2.xcol(yi);
    const nxt=H2.opts(Math.min(columns.length-1,yi+1)), nxt2=H2.opts(Math.min(columns.length-1,yi+2));
    showPrompt('Error Bars (X, Y or both)',
      '<label>Y column<br><select class="num" style="width:100%" id="ebY">'+H2.opts(yi)+'</select></label><br><br>'+
      '<label>X column<br><select class="num" style="width:100%" id="ebX">'+H2.opts(xi,true).replace('value="'+xi+'"','value="'+xi+'" selected')+'</select></label><br><br>'+
      block('Y','Y error bars (vertical)',true,nxt)+block('X','X error bars (horizontal)',false,nxt2)+
      '<fieldset style="border:1px solid #9fc4d6;padding:6px 8px;margin:0 0 8px"><legend style="font-weight:700">Style of this set</legend>'+
      '<label>Name <input class="num" id="ebN" value="Error bars '+(getSets().length+1)+'" style="width:150px"></label> <label><input type="checkbox" id="ebL" checked> show in legend</label><br>'+
      '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:4px"><label>Color <input type="color" id="ebK" value="'+PAL[getSets().length%PAL.length]+'"></label><label>Cap <input type="number" class="num" id="ebP" value="4" min="0" max="20" style="width:50px"></label><label>Width <input type="number" class="num" id="ebW" value="1.5" min="0.5" max="6" step="0.5" style="width:55px"></label></div>'+
      '<div style="display:flex;gap:10px;margin-top:4px;flex-wrap:wrap"><label>Line <select class="num" id="ebD"><option value="solid">solid</option><option value="dashed">dashed</option><option value="dotted">dotted</option></select></label><label>Ends <select class="num" id="ebCS"><option value="T">T cap</option><option value="dot">dot</option><option value="none">none</option></select></label></div></fieldset>'+
      '<label>When applying <select class="num" id="ebMode"><option value="add">Add as another set</option><option value="replace">Replace all existing sets</option></select></label><br><br>'+
      '<label><input type="checkbox" id="ebX0"> Remove ALL existing error bars instead</label>',
      ()=>{
        if($('ebX0').checked){ window._psErrBars=[]; if(chart) chart.draw(); return setStatus('All error bars removed.'); }
        const y=+$('ebY').value, x=+$('ebX').value, d=H2.xy(y,x); if(d.x.length<1) return setStatus('No numeric data in that column.');
        const ey=errList('Y',d,d.y), ex=errList('X',d,d.x);
        if(!ey&&!ex) return setStatus('Choose a source for Y errors, X errors, or both.');
        if(ey&&ey.err) return setStatus(ey.err); if(ex&&ex.err) return setStatus(ex.err);
        const pts=d.x.map((xv,i)=>{ const p={x:xv,y:d.y[i]}; if(ey){ p.ey1=ey.minus[i]; p.ey2=ey.plus[i]; } if(ex){ p.ex1=ex.minus[i]; p.ex2=ex.plus[i]; } return p; })
          .filter(p=>(p.ey1==null||(isFinite(p.ey1)&&isFinite(p.ey2)))&&(p.ex1==null||(isFinite(p.ex1)&&isFinite(p.ex2))));
        if(!pts.length) return setStatus('No valid error values found.');
        const set={name:($('ebN').value||'').trim(),pts,color:$('ebK').value,cap:parseInt($('ebP').value)||0,capStyle:$('ebCS').value,lw:parseFloat($('ebW').value)||1.5,dash:$('ebD').value,legend:$('ebL').checked,hidden:false,col:y};
        if($('ebMode').value==='replace') window._psErrBars=[set]; else getSets().push(set);
        switchView('graph'); if(!chart) plotGraph(); else chart.draw();
        setStatus((ey&&ex?'X and Y':ey?'Y':'X')+' error bars drawn for '+pts.length+' point(s) (numeric X axis needed: Line or Scatter). They also appear in exports.'); });
  });
  R.add('Manage Error Bars…',()=>{
    const sets=getSets(); if(!sets.length) return setStatus('No error bars yet. Use Analysis \u203a Error Bars\u2026 first.');
    const esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
    showPrompt('Manage Error Bars',
      sets.map((o,i)=>'<div style="display:flex;gap:8px;align-items:center;margin:0 0 8px;flex-wrap:wrap"><label><input type="checkbox" id="emV'+i+'"'+(o.hidden?'':' checked')+'> show</label>'+
        '<input type="color" id="emK'+i+'" value="'+o.color+'"><input class="num" id="emN'+i+'" value="'+esc(o.name||'')+'" style="width:120px">'+
        '<label><input type="checkbox" id="emL'+i+'"'+(o.legend?' checked':'')+'> legend</label><label><input type="checkbox" id="emR'+i+'"> delete</label>'+
        '<span style="color:#666;font-size:11px">'+o.pts.length+' pts</span></div>').join(''),
      ()=>{
        const keep=[]; sets.forEach((o,i)=>{ if($('emR'+i).checked) return; o.hidden=!$('emV'+i).checked; o.color=$('emK'+i).value; o.name=$('emN'+i).value.trim(); o.legend=$('emL'+i).checked; keep.push(o); });
        window._psErrBars=keep; if(chart) chart.draw(); setStatus('Error bar sets updated ('+keep.length+' left).'); });
  });
  /* ---- step 100: straight-line fit that uses BOTH X and Y errors (effective-variance weighting) ---- */
  R.add('Linear Fit with X & Y Errors…',()=>{
    const sets=[].concat(window._psErrBars||[]).filter(o=>o&&!o.hidden&&o.pts&&o.pts.length);
    if(!sets.length) return setStatus('Add error bars first (Analysis \u203a Error Bars\u2026), then run this fit.');
    const o=sets[sets.length-1];
    let P=o.pts.filter(q=>isFinite(q.x)&&isFinite(q.y));
    const sx=P.map(q=>q.ex1!=null?(q.ex1+q.ex2)/2:0), sy=P.map(q=>q.ey1!=null?(q.ey1+q.ey2)/2:(q.e!=null?q.e:0));
    const pos=sx.concat(sy).filter(v=>v>0), floor=pos.length?__psMin(pos)*1e-3:0;
    if(P.length<3||!floor) return setStatus('Need at least 3 points with non-zero X or Y errors.');
    const x=P.map(q=>q.x), y=P.map(q=>q.y), n=x.length;
    const fit=b=>{ const w=x.map((_,i)=>1/Math.max(sy[i]*sy[i]+b*b*sx[i]*sx[i],floor*floor));
      const W=w.reduce((a,c)=>a+c,0), xm=w.reduce((a,c,i)=>a+c*x[i],0)/W, ym=w.reduce((a,c,i)=>a+c*y[i],0)/W;
      let sxx=0,sxy=0; w.forEach((c,i)=>{ sxx+=c*(x[i]-xm)**2; sxy+=c*(x[i]-xm)*(y[i]-ym); });
      return {w,W,xm,ym,sxx,b:sxy/sxx,a:ym-sxy/sxx*xm}; };
    let f=fit(0), it=0; for(;it<100;it++){ const g=fit(f.b); if(Math.abs(g.b-f.b)<=1e-12*(Math.abs(f.b)+1e-300)){ f=g; break; } f=g; }
    const chi2=x.reduce((a,_,i)=>a+f.w[i]*(y[i]-f.a-f.b*x[i])**2,0), dof=n-2, red=chi2/dof, sc=Math.sqrt(Math.max(1,red));
    const seB=Math.sqrt(1/f.sxx), seA=Math.sqrt(1/f.W+f.xm*f.xm/f.sxx);
    const ss=y.reduce((a,v)=>a+(v-f.ym)**2,0), r2=1-y.reduce((a,v,i)=>a+(v-f.a-f.b*x[i])**2,0)/ss;
    const fmt=v=>Number(v).toPrecision(6);
    const rep='Linear fit y = a + b\u00b7x using X and Y errors ("'+(o.name||'error bars')+'", n = '+n+')\n'+
      'slope b = '+fmt(f.b)+' \u00b1 '+fmt(seB*sc)+'\nintercept a = '+fmt(f.a)+' \u00b1 '+fmt(seA*sc)+'\n'+
      '\u03c7\u00b2 = '+chi2.toFixed(3)+', dof = '+dof+', reduced \u03c7\u00b2 = '+red.toFixed(3)+'\nR\u00b2 = '+r2.toFixed(4)+
      (red>1?'\n(uncertainties scaled by \u221a(reduced \u03c7\u00b2) because the fit is worse than the error bars suggest)':'')+'\nconverged in '+(it+1)+' iteration(s)';
    try{ if(typeof psClearFitLines==='function') psClearFitLines(); }catch(_){}
    if(chart){ const fn=t=>f.a+f.b*t, lo=__psMin(x), hi=__psMax(x);
      chart.data.datasets.push({type:'line',label:'Linear fit (X & Y errors)',data:[{x:lo,y:fn(lo)},{x:hi,y:fn(hi)}],borderColor:'#a4372f',pointRadius:0,borderDash:[5,3],fill:false,_isDynamicFit:true,_fitFn:fn,_fitN:2}); chart.update(); }
    const fe=$('fitEq'); if(fe) fe.textContent='y = '+f.a.toFixed(5)+' + '+f.b.toFixed(5)+'\u00b7x   (X & Y errors, reduced \u03c7\u00b2 = '+red.toFixed(2)+')';
    switchView('graph'); setStatus('Fit with X & Y errors: slope = '+fmt(f.b)+' \u00b1 '+fmt(seB*sc));
    showPrompt('Fit with X & Y Errors','<pre style="white-space:pre-wrap;font:12px Consolas,Menlo,monospace;margin:0">'+rep.replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]))+'</pre>',()=>{});
  });
})();
