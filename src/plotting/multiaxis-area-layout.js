/* ===== step 125 (plan 8/20): Multi-Axis Layers — up to 3 independent Y axes (left, right, far right), per-series style (line / symbols / line+symbols / columns), per-axis log scale and colour-matched titles, and per-series X, Y or both error-bar columns ===== */
(function(){
  const R=window._psAnalysis, H2=window._psHelpers; if(!R||!H2) return;
  const $=id=>document.getElementById(id), esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const PAL=['#1f77b4','#d62728','#2ca02c','#ff7f0e','#9467bd','#8c564b','#e377c2','#17becf'];
  const ebPlugin={id:'psMultiEB',afterDatasetsDraw(c){ if(c.canvas.id!=='mainChart') return; const ctx=c.ctx; ctx.save(); c.data.datasets.forEach((ds,di)=>{ if(!ds._mEB||!c.isDatasetVisible(di)) return; const m=c.getDatasetMeta(di), sx=c.scales[m.xAxisID||'x'], sy=c.scales[m.yAxisID||'y']; ctx.strokeStyle=ds._col; ctx.lineWidth=1.3; ds.data.forEach((d,j)=>{ const el=m.data[j]; if(!el||isNaN(el.x)||isNaN(el.y)) return; const ye=ds._mEB.y[j], xe=ds._mEB.x[j], cap=4;
      if(ye>0){ const a=sy.getPixelForValue(d.y-ye), b=sy.getPixelForValue(d.y+ye); ctx.beginPath(); ctx.moveTo(el.x,a); ctx.lineTo(el.x,b); ctx.moveTo(el.x-cap,a); ctx.lineTo(el.x+cap,a); ctx.moveTo(el.x-cap,b); ctx.lineTo(el.x+cap,b); ctx.stroke(); }
      if(xe>0){ const a=sx.getPixelForValue(d.x-xe), b=sx.getPixelForValue(d.x+xe); ctx.beginPath(); ctx.moveTo(a,el.y); ctx.lineTo(b,el.y); ctx.moveTo(a,el.y-cap); ctx.lineTo(a,el.y+cap); ctx.moveTo(b,el.y-cap); ctx.lineTo(b,el.y+cap); ctx.stroke(); } }); }); ctx.restore(); }};
  window.__libsReady&&window.__libsReady.then(ok=>{ if(ok&&window.Chart) Chart.register(ebPlugin); });
  R.add('Multi-Axis Layers (up to 3 Y axes + error bars)…',()=>{
    const ys=columns.map((c,i)=>i).filter(i=>columns[i].type!=='X'), xi0=H2.xcol(-1), selY=(typeof getSelectedYCols==='function'?getSelectedYCols():[]);
    const eo='<option value="-1">–</option>'+columns.map((c,i)=>'<option value="'+i+'">'+esc(c.name)+'</option>').join('');
    const rows=ys.map((i,r)=>'<tr data-c="'+i+'"><td><input type="checkbox" class="maOn"'+((selY.length?selY.indexOf(i)>=0:r<2)?' checked':'')+'></td><td style="text-align:left">'+esc(columns[i].name+' — '+(columns[i].longName||columns[i].name))+'</td>'+
      '<td><select class="num maAx"><option value="0">Left</option><option value="1"'+(r===1?' selected':'')+'>Right</option><option value="2">Right 2</option></select></td>'+
      '<td><select class="num maSt"><option value="l">line</option><option value="s">symbols</option><option value="ls" selected>line+symbols</option><option value="c">columns</option></select></td>'+
      '<td><select class="num maYe">'+eo+'</select></td><td><select class="num maXe">'+eo+'</select></td></tr>').join('');
    showPrompt('Multi-Axis Layers','<label>X column <select class="num" id="maX">'+H2.opts(xi0,true)+'</select></label><div style="max-height:200px;overflow:auto;margin-top:6px"><table cellpadding="3" style="border-collapse:collapse;font-size:12px"><tr><th></th><th>Series</th><th>Y axis</th><th>Style</th><th>Y error (±)</th><th>X error (±)</th></tr>'+rows+'</table></div><br>'+
      '<label><input type="checkbox" id="maL0"> log Left</label> <label><input type="checkbox" id="maL1"> log Right</label> <label><input type="checkbox" id="maL2"> log Right 2</label>',
      ()=>{ const xi=+$('maX').value, trs=[].slice.call(document.querySelectorAll('tr[data-c]')).filter(t=>t.querySelector('.maOn').checked); if(!trs.length) return setStatus('Tick at least one series.');
        const ds=[], axT=[[],[],[]], axC=[null,null,null]; trs.forEach((t,k)=>{ const ci=+t.dataset.c, ax=+t.querySelector('.maAx').value, sty=t.querySelector('.maSt').value, ye=+t.querySelector('.maYe').value, xe=+t.querySelector('.maXe').value, col=PAL[k%PAL.length], nm=columns[ci].longName||columns[ci].name;
          const data=[],eY=[],eX=[]; for(let r=0;r<numRows;r++){ const y=parseFloat(columns[ci].values[r]), x=xi>=0?parseFloat(columns[xi].values[r]):r+1; if(!isFinite(x)||!isFinite(y)) continue; data.push({x,y}); eY.push(ye>=0?Math.abs(parseFloat(columns[ye].values[r]))||0:0); eX.push(xe>=0?Math.abs(parseFloat(columns[xe].values[r]))||0:0); }
          const ID=['y','y2','y3'][ax]; const d={label:nm,data,yAxisID:ID,borderColor:col,backgroundColor:sty==='c'?col+'aa':col,_col:col,order:sty==='c'?2:1}; if(sty==='c'){ d.type='bar'; d.barThickness=10; } else { d.showLine=sty!=='s'; d.pointRadius=sty==='l'?0:4; d.borderWidth=2; }
          if(ye>=0||xe>=0) d._mEB={y:eY,x:eX}; ds.push(d); axT[ax].push(nm); if(!axC[ax]) axC[ax]=col; });
        const scales={x:{type:'linear',title:{display:true,text:xi>=0?(columns[xi].longName||columns[xi].name):'Row'}}}; [0,1,2].forEach(a=>{ if(!axT[a].length) return; const ID=['y','y2','y3'][a]; scales[ID]={type:$('maL'+a).checked?'logarithmic':'linear',position:a?'right':'left',grid:{drawOnChartArea:a===0},title:{display:true,text:axT[a].join(', '),color:axC[a]},ticks:{color:axC[a]},border:{color:axC[a]}}; });
        switchView('graph'); try{ if(chart) chart.destroy(); }catch(_){}
        chart=new Chart($('mainChart').getContext('2d'),{type:'scatter',data:{datasets:ds},options:{responsive:true,maintainAspectRatio:false,animation:false,scales}});
        setStatus('Multi-axis graph: '+ds.length+' series on '+[0,1,2].filter(a=>axT[a].length).length+' Y axis(es)'+(ds.some(d=>d._mEB)?', with error bars':'')+'.'); });
  });
  try{ if(typeof MENUS!=='undefined'&&MENUS.Plot) MENUS.Plot.push(['Multi-Axis Layers…',()=>{ const f=(window._psAnalysisList||[]).find(x=>x.label.indexOf('Multi-Axis Layers')===0); f&&f.fn(); }]); }catch(_){}
  if(window.PSX&&PSX.bump) PSX.bump('v86',125,'Multi-Axis Layers: 3 independent Y axes, per-series style, per-axis log, colour-matched axes, X/Y error-bar columns per series');
})();
;
/* ===== step 126 (plan 9/20): Stacked Area Pro — stacked, 100 % and streamgraph (centred baseline) areas on a numeric X axis, band ordering, opacity, band labels at the thickest point, boundary lines, stacked values to worksheet ===== */
(function(){
  const R=window._psAnalysis, H2=window._psHelpers; if(!R||!H2) return;
  const $=id=>document.getElementById(id), esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const PAL=['#1f77b4','#ff7f0e','#2ca02c','#d62728','#9467bd','#8c564b','#e377c2','#7f7f7f','#bcbd22','#17becf'];
  R.add('Stacked Area Pro (stacked / 100% / stream)…',()=>{
    const sel=(typeof getSelectedYCols==='function'?getSelectedYCols():[]), xi0=H2.xcol(-1);
    const checks=columns.map((c,i)=>c.type==='X'?'':'<label style="display:block"><input type="checkbox" class="saC" value="'+i+'"'+((sel.length?sel.indexOf(i)>=0:c.type==='Y')?' checked':'')+'> '+esc(c.name+' — '+(c.longName||c.name))+'</label>').join('');
    showPrompt('Stacked Area Pro','<label>X column <select class="num" id="saX">'+H2.opts(xi0,true)+'</select></label><div style="max-height:130px;overflow:auto;border:1px solid #8884;padding:4px;margin:6px 0">'+checks+'</div>'+
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><label>Mode <select class="num" id="saM"><option value="st">Stacked</option><option value="pc">100% stacked</option><option value="sm">Streamgraph (centred)</option></select></label><label>Order <select class="num" id="saO"><option value="as">as in sheet</option><option value="big">largest at the bottom</option><option value="mid">largest in the middle</option></select></label><label>Opacity <input type="range" id="saA" min="30" max="100" value="80" style="width:90px"></label></div><br>'+
      '<label><input type="checkbox" id="saL" checked> label bands</label> <label><input type="checkbox" id="saB" checked> boundary lines</label> <label><input type="checkbox" id="saW"> write stacked tops to worksheet</label>',
      ()=>{ let cols=[].slice.call(document.querySelectorAll('.saC')).filter(e=>e.checked).map(e=>+e.value); if(cols.length<2) return setStatus('Tick at least 2 series.'); const xi=+$('saX').value, mode=$('saM').value;
        const rows=[]; for(let r=0;r<numRows;r++){ const x=xi>=0?parseFloat(columns[xi].values[r]):r+1; if(!isFinite(x)) continue; rows.push({x,v:cols.map(ci=>{ const y=parseFloat(columns[ci].values[r]); return isFinite(y)?Math.max(0,y):0; })}); } rows.sort((a,b)=>a.x-b.x); if(rows.length<2) return setStatus('Need at least 2 rows with numeric X.');
        const tot=cols.map((_,j)=>rows.reduce((s,q)=>s+q.v[j],0)); let ord=cols.map((_,j)=>j); const o=$('saO').value; if(o==='big') ord.sort((a,b)=>tot[b]-tot[a]); if(o==='mid'){ const s=ord.sort((a,b)=>tot[b]-tot[a]), out=[]; s.forEach((j,i)=>{ if(i%2) out.unshift(j); else out.push(j); }); ord=out; }
        const n=rows.length, xs=rows.map(q=>q.x), K=ord.length, lo=[],hi=[]; for(let j=0;j<K;j++){ lo.push(new Array(n)); hi.push(new Array(n)); }
        let ymin=Infinity,ymax=-Infinity; for(let i=0;i<n;i++){ const s=rows[i].v.reduce((a,b)=>a+b,0)||1, f=mode==='pc'?100/s:1; let base=mode==='sm'?-s/2:0; for(let k=0;k<K;k++){ const v=rows[i].v[ord[k]]*f; lo[k][i]=base; hi[k][i]=base+v; base+=v; } ymin=Math.min(ymin,lo[0][i]); ymax=Math.max(ymax,hi[K-1][i]); }
        if($('saW').checked) H2.addCols([['X',xs,'X']].concat(ord.map((j,k)=>['Top: '+(columns[cols[j]].longName||columns[cols[j]].name),hi[k]])));
        const alpha=+$('saA').value/100, showL=$('saL').checked, showB=$('saB').checked, names=ord.map(j=>columns[cols[j]].longName||columns[cols[j]].name);
        switchView('graph'); try{ if(chart) chart.destroy(); }catch(_){}
        chart=new Chart($('mainChart').getContext('2d'),{type:'scatter',data:{datasets:names.map((nm,k)=>({label:nm,data:[],backgroundColor:PAL[k%PAL.length],borderColor:PAL[k%PAL.length],pointStyle:'rect'}))},options:{responsive:true,maintainAspectRatio:false,animation:false,plugins:{legend:{labels:{usePointStyle:true}}},scales:{x:{type:'linear',min:xs[0],max:xs[n-1],title:{display:true,text:xi>=0?(columns[xi].longName||columns[xi].name):'Row'}},y:{type:'linear',min:mode==='pc'?0:ymin,max:mode==='pc'?100:ymax*1.04,title:{display:true,text:mode==='pc'?'Share (%)':mode==='sm'?'Stream (centred)':'Stacked total'}}}},
          plugins:[{id:'psStackArea',beforeDatasetsDraw(c){ const X=c.scales.x,Y=c.scales.y,ctx=c.ctx,ca=c.chartArea; ctx.save(); ctx.beginPath(); ctx.rect(ca.left,ca.top,ca.width,ca.height); ctx.clip();
            for(let k=0;k<K;k++){ if(!c.isDatasetVisible(k)) continue; ctx.beginPath(); for(let i=0;i<n;i++){ const px=X.getPixelForValue(xs[i]), py=Y.getPixelForValue(hi[k][i]); i?ctx.lineTo(px,py):ctx.moveTo(px,py); } for(let i=n-1;i>=0;i--) ctx.lineTo(X.getPixelForValue(xs[i]),Y.getPixelForValue(lo[k][i])); ctx.closePath(); ctx.globalAlpha=alpha; ctx.fillStyle=PAL[k%PAL.length]; ctx.fill(); ctx.globalAlpha=1;
              if(showB){ ctx.strokeStyle='rgba(255,255,255,.85)'; ctx.lineWidth=1; ctx.beginPath(); for(let i=0;i<n;i++){ const px=X.getPixelForValue(xs[i]), py=Y.getPixelForValue(hi[k][i]); i?ctx.lineTo(px,py):ctx.moveTo(px,py); } ctx.stroke(); }
              if(showL){ let bi=0,bt=-1; for(let i=0;i<n;i++){ const t=hi[k][i]-lo[k][i]; if(t>bt){ bt=t; bi=i; } } const px=X.getPixelForValue(xs[bi]), py=Y.getPixelForValue((hi[k][bi]+lo[k][bi])/2); if(Math.abs(Y.getPixelForValue(lo[k][bi])-Y.getPixelForValue(hi[k][bi]))>14){ ctx.fillStyle='#fff'; ctx.strokeStyle='rgba(0,0,0,.45)'; ctx.lineWidth=3; ctx.font='bold 12px Arial'; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.strokeText(names[k],Math.min(Math.max(px,ca.left+40),ca.right-40),py); ctx.fillText(names[k],Math.min(Math.max(px,ca.left+40),ca.right-40),py); } } }
            ctx.restore(); }}]});
        setStatus((({st:'Stacked',pc:'100% stacked',sm:'Streamgraph'})[mode])+' area: '+K+' bands, '+n+' X points'+(o!=='as'?', reordered':'')+'.'); });
  });
  try{ if(typeof MENUS!=='undefined'&&MENUS.Plot) MENUS.Plot.push(['Stacked Area Pro…',()=>{ const f=(window._psAnalysisList||[]).find(x=>x.label.indexOf('Stacked Area Pro')===0); f&&f.fn(); }]); }catch(_){}
  if(window.PSX&&PSX.bump) PSX.bump('v87',126,'Stacked Area Pro: stacked, 100% and streamgraph, band ordering, opacity, band labels, boundaries, worksheet output');
})();
;
/* ===== step 127 (plan 10/20): ANOVA Post-hoc with Compact Letters — Tukey–Kramer HSD or Games–Howell (unequal variances) using a numerical studentized-range distribution, p-value table, compact letter display on a mean ± SEM/SD bar graph with points ===== */
(function(){
  const R=window._psAnalysis, H2=window._psHelpers; if(!R||!H2) return;
  const $=id=>document.getElementById(id), esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const PAL=['#1f77b4','#d62728','#2ca02c','#ff7f0e','#9467bd','#8c564b','#e377c2','#17becf'];
  function lg(x){ const c=[76.18009172947146,-86.50532032941677,24.01409824083091,-1.231739572450155,0.001208650973866179,-0.000005395239384953]; let y=x,t=x+5.5; t-=(x+.5)*Math.log(t); let s=1.000000000190015; for(let j=0;j<6;j++) s+=c[j]/++y; return -t+Math.log(2.5066282746310005*s/x); }
  function erfc(x){ const z=Math.abs(x), t=1/(1+.5*z), r=t*Math.exp(-z*z-1.26551223+t*(1.00002368+t*(.37409196+t*(.09678418+t*(-.18628806+t*(.27886807+t*(-1.13520398+t*(1.48851587+t*(-.82215223+t*.17087277))))))))); return x>=0?r:2-r; }
  const Phi=z=>.5*erfc(-z/Math.SQRT2), phi=z=>Math.exp(-z*z/2)/2.5066282746310002;
  const ZG=(function(){ const a=[],N=160; for(let i=0;i<=N;i++) a.push(-8+16*i/N); return a; })();
  function inner(q,k){ const h=ZG[1]-ZG[0]; let s=0; ZG.forEach((z,i)=>{ const f=phi(z)*Math.pow(Math.max(0,Phi(z)-Phi(z-q)),k-1), w=(i===0||i===ZG.length-1)?1:(i%2?4:2); s+=w*f; }); return k*s*h/3; }
  function ptukey(q,k,df){ if(!(q>0)) return 0; if(!isFinite(df)||df>2000) return Math.min(1,inner(q,k)); const m=200, lo=df<8?1e-3:Math.max(1e-3,1-9/Math.sqrt(2*df)), hi=df<8?4.5:1+10/Math.sqrt(2*df), h=(hi-lo)/m, c=Math.log(2)+(df/2)*Math.log(df/2)-lg(df/2); let s=0; for(let i=0;i<=m;i++){ const sv=lo+i*h, f=Math.exp(c+(df-1)*Math.log(sv)-df*sv*sv/2), w=(i===0||i===m)?1:(i%2?4:2); s+=w*f*inner(q*sv,k); } return Math.min(1,Math.max(0,s*h/3)); }
  const mean=a=>a.reduce((x,y)=>x+y,0)/a.length, vr=a=>{ const m=mean(a); return a.reduce((s,v)=>s+(v-m)*(v-m),0)/(a.length-1); };
  function letters(G,sig){ const K=G.length; let cols=[Array.from({length:K},(_,i)=>i)]; for(let i=0;i<K;i++) for(let j=i+1;j<K;j++) if(sig[i][j]){ const nc=[]; cols.forEach(c=>{ if(c.indexOf(i)>=0&&c.indexOf(j)>=0){ nc.push(c.filter(x=>x!==i)); nc.push(c.filter(x=>x!==j)); } else nc.push(c); }); cols=nc.filter((c,a)=>c.length&&!nc.some((d,b)=>b!==a&&d.length>=c.length&&c.every(x=>d.indexOf(x)>=0)&&(d.length>c.length||b<a))); }
    const ord=G.map((g,i)=>i).sort((a,b)=>G[b].m-G[a].m); cols.sort((a,b)=>__psMin(a.map(x=>ord.indexOf(x)))-__psMin(b.map(x=>ord.indexOf(x)))); return G.map((_,i)=>cols.map((c,ci)=>c.indexOf(i)>=0?String.fromCharCode(97+ci):'').join('')); }
  R.add('ANOVA Post-hoc with Letters (Tukey / Games–Howell)…',()=>{
    const sel=(typeof getSelectedYCols==='function'?getSelectedYCols():[]);
    const checks=columns.map((c,i)=>'<label style="display:block"><input type="checkbox" class="phC" value="'+i+'"'+((sel.length?sel.indexOf(i)>=0:c.type!=='none')?' checked':'')+'> '+esc(c.name+' — '+(c.longName||c.name))+'</label>').join('');
    showPrompt('ANOVA Post-hoc with Compact Letters','<label>Data <select class="num" id="phM"><option value="cols">One group per ticked column</option><option value="group">Group by category column</option></select></label><div style="max-height:100px;overflow:auto;border:1px solid #8884;padding:4px;margin:6px 0" id="phCols">'+checks+'</div><div id="phG" style="display:none"><label>Value <select class="num" id="phY">'+H2.opts(1)+'</select></label> <label>Category <select class="num" id="phCg">'+H2.opts(0)+'</select></label></div>'+
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:6px"><label>Test <select class="num" id="phT"><option value="tk">Tukey–Kramer HSD</option><option value="gh">Games–Howell (unequal variances)</option></select></label><label>α <select class="num" id="phA"><option>0.05</option><option>0.01</option><option>0.10</option></select></label><label>Bars <select class="num" id="phE"><option value="sem">mean ± SEM</option><option value="sd">mean ± SD</option></select></label></div><br><label><input type="checkbox" id="phW" checked> write pairwise table to worksheet</label>',
      ()=>{ const mode=$('phM').value; let G=[]; if(mode==='group'){ const y=columns[+$('phY').value], g=columns[+$('phCg').value], mp={}, od=[]; for(let r=0;r<numRows;r++){ const v=parseFloat(y.values[r]), k=String(g.values[r]).trim(); if(!isFinite(v)||!k) continue; if(!mp[k]){ mp[k]=[]; od.push(k); } mp[k].push(v); } G=od.map(k=>({name:k,v:mp[k]})); } else [].slice.call(document.querySelectorAll('.phC')).filter(e=>e.checked).forEach(e=>{ const c=columns[+e.value], v=c.values.map(parseFloat).filter(isFinite); if(v.length) G.push({name:c.longName||c.name,v}); });
        G=G.filter(g=>g.v.length>=2); if(G.length<3) return setStatus('Need at least 3 groups with 2+ values each.'); G.forEach(g=>{ g.n=g.v.length; g.m=mean(g.v); g.s2=vr(g.v); g.sd=Math.sqrt(g.s2); g.sem=g.sd/Math.sqrt(g.n); });
        const K=G.length, N=G.reduce((s,g)=>s+g.n,0), dfW=N-K, mse=G.reduce((s,g)=>s+(g.n-1)*g.s2,0)/dfW, gm=G.reduce((s,g)=>s+g.m*g.n,0)/N, F=(G.reduce((s,g)=>s+g.n*(g.m-gm)**2,0)/(K-1))/mse, test=$('phT').value, al=+$('phA').value, prs=[], sig=G.map(()=>G.map(()=>false));
        for(let i=0;i<K;i++) for(let j=i+1;j<K;j++){ const a=G[i],b=G[j], d=Math.abs(a.m-b.m); let q,df; if(test==='tk'){ q=d/Math.sqrt(mse/2*(1/a.n+1/b.n)); df=dfW; } else { const va=a.s2/a.n, vb=b.s2/b.n; q=d/Math.sqrt((va+vb)/2); df=(va+vb)**2/(va*va/(a.n-1)+vb*vb/(b.n-1)); } const p=Math.max(0,1-ptukey(q,K,df)); prs.push({i,j,d:a.m-b.m,q,df,p}); if(p<al){ sig[i][j]=sig[j][i]=true; } }
        const L=letters(G,sig); if($('phW').checked) H2.addCols([['Group A',prs.map(p=>G[p.i].name),'none'],['Group B',prs.map(p=>G[p.j].name),'none'],['Mean diff',prs.map(p=>p.d),'none'],['q',prs.map(p=>p.q),'none'],['df',prs.map(p=>p.df),'none'],['p',prs.map(p=>p.p),'none']]);
        const useSd=$('phE').value==='sd'; G.forEach(g=>g.e=useSd?g.sd:g.sem); let top=-Infinity,bot=0; G.forEach(g=>{ top=Math.max(top,g.m+g.e,__psMax(g.v)); bot=Math.min(bot,g.m-g.e,__psMin(g.v)); }); let sd=7; const rnd=()=>{ sd=(sd*16807)%2147483647; return sd/2147483647; };
        switchView('graph'); try{ if(chart) chart.destroy(); }catch(_){}
        chart=new Chart($('mainChart').getContext('2d'),{type:'bar',data:{labels:G.map(g=>g.name),datasets:[{label:'g',data:G.map(()=>null)}]},options:{responsive:true,maintainAspectRatio:false,animation:false,plugins:{legend:{display:false},title:{display:true,text:'One-way ANOVA F('+(K-1)+', '+dfW+') = '+(+F.toPrecision(4))+' — '+({tk:'Tukey–Kramer',gh:'Games–Howell'})[test]+' groups (α = '+al+'; shared letter = not different)'}},scales:{y:{min:bot<0?bot*1.15:0,max:top+(top-bot)*.14,title:{display:true,text:'Mean ± '+(useSd?'SD':'SEM')}}}},
          plugins:[{id:'psLetters',afterDatasetsDraw(c){ const X=c.scales.x,Y=c.scales.y,ctx=c.ctx,cw=X.width/K,half=cw*.3; ctx.save(); G.forEach((g,i)=>{ const cx=X.getPixelForValue(i), y0=Y.getPixelForValue(0), ym=Y.getPixelForValue(g.m); ctx.globalAlpha=.55; ctx.fillStyle=PAL[i%8]; ctx.fillRect(cx-half,Math.min(y0,ym),half*2,Math.abs(y0-ym)); ctx.globalAlpha=1; ctx.fillStyle='rgba(20,20,20,.55)'; g.v.forEach(v=>{ ctx.beginPath(); ctx.arc(cx+(rnd()-.5)*half*1.3,Y.getPixelForValue(v),2.5,0,6.2832); ctx.fill(); });
            const a=Y.getPixelForValue(g.m-g.e), b=Y.getPixelForValue(g.m+g.e); ctx.strokeStyle='#111'; ctx.lineWidth=1.8; ctx.beginPath(); ctx.moveTo(cx,a); ctx.lineTo(cx,b); ctx.moveTo(cx-6,a); ctx.lineTo(cx+6,a); ctx.moveTo(cx-6,b); ctx.lineTo(cx+6,b); ctx.stroke(); ctx.fillStyle='#111'; ctx.font='bold 15px Arial'; ctx.textAlign='center'; ctx.textBaseline='bottom'; ctx.fillText(L[i],cx,Y.getPixelForValue(Math.max(g.m+g.e,__psMax(g.v)))-6); }); ctx.restore(); }}]});
        const nsig=prs.filter(p=>p.p<al).length; setTimeout(()=>showStub('Post-hoc results — '+({tk:'Tukey–Kramer',gh:'Games–Howell'})[test],'<div style="font:12px Consolas,monospace;overflow:auto;max-height:55vh"><b>Letters:</b> '+G.map((g,i)=>esc(g.name)+' = <b>'+L[i]+'</b>').join(' · ')+'<br><br><table cellpadding="3" style="border-collapse:collapse"><tr><th>A</th><th>B</th><th>diff</th><th>q</th><th>p</th><th></th></tr>'+prs.map(p=>'<tr><td>'+esc(G[p.i].name)+'</td><td>'+esc(G[p.j].name)+'</td><td>'+(+p.d.toPrecision(4))+'</td><td>'+p.q.toFixed(2)+'</td><td>'+(p.p<1e-4?'<0.0001':p.p.toFixed(4))+'</td><td>'+(p.p<al?'*':'')+'</td></tr>').join('')+'</table></div>'),50);
        setStatus('ANOVA F = '+(+F.toPrecision(4))+', '+nsig+' of '+prs.length+' pairs differ at α = '+al+'; letters: '+G.map((g,i)=>L[i]).join(' ')+'.'); });
    setTimeout(()=>{ const m=$('phM'); if(m) m.onchange=()=>{ $('phG').style.display=m.value==='group'?'block':'none'; $('phCols').style.display=m.value==='group'?'none':'block'; }; },30);
  });
  window._psPT=ptukey;
  try{ if(typeof MENUS!=='undefined'&&MENUS.Statistics) MENUS.Statistics.push(['ANOVA Post-hoc with Letters…',()=>{ const f=(window._psAnalysisList||[]).find(x=>x.label.indexOf('ANOVA Post-hoc')===0); f&&f.fn(); }]); }catch(_){}
  if(window.PSX&&PSX.bump) PSX.bump('v88',127,'ANOVA Post-hoc: Tukey-Kramer and Games-Howell with studentized range, compact letter display on bars + points');
})();
;
/* ===== step 128 (plan 11/20): Kaplan–Meier Survival — real product-limit curves by group, Greenwood log-log 95 % CI bands, censor ticks, median survival, number-at-risk table under the axis, multi-group log-rank test, results to worksheet (replaces the former Survival stub) ===== */
(function(){
  const R=window._psAnalysis, H2=window._psHelpers, NL=window._psNL; if(!R||!H2||!NL) return;
  const $=id=>document.getElementById(id), esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const PAL=['#1f77b4','#d62728','#2ca02c','#ff7f0e','#9467bd','#8c564b'];
  function lg(x){ const c=[76.18009172947146,-86.50532032941677,24.01409824083091,-1.231739572450155,0.001208650973866179,-0.000005395239384953]; let y=x,t=x+5.5; t-=(x+.5)*Math.log(t); let s=1.000000000190015; for(let j=0;j<6;j++) s+=c[j]/++y; return -t+Math.log(2.5066282746310005*s/x); }
  function gq(a,x){ if(x<=0) return 1; if(x<a+1){ let s=1/a,t=s; for(let n=1;n<500;n++){ t*=x/(a+n); s+=t; if(Math.abs(t)<Math.abs(s)*1e-14) break; } return 1-s*Math.exp(-x+a*Math.log(x)-lg(a)); } let b=x+1-a,c=1e300,d=1/b,h=d; for(let i=1;i<500;i++){ const an=-i*(i-a); b+=2; d=an*d+b; if(Math.abs(d)<1e-300) d=1e-300; c=b+an/c; if(Math.abs(c)<1e-300) c=1e-300; d=1/d; const del=d*c; h*=del; if(Math.abs(del-1)<1e-14) break; } return Math.exp(-x+a*Math.log(x)-lg(a))*h; }
  const isEv=(v,ev1)=>{ const s=String(v).trim().toLowerCase(), f=parseFloat(s); let e; if(isFinite(f)) e=f>0; else e=['true','yes','event','dead','died','death','y'].indexOf(s)>=0; return ev1?e:!e; };
  function km(T,E){ const idx=T.map((_,i)=>i).sort((a,b)=>T[a]-T[b]); let n=T.length, S=1, gv=0; const pts=[{t:0,S:1,lo:1,hi:1,n:n}], cens=[], times=[...new Set(T)].sort((a,b)=>a-b); let k=0, nat=n;
    times.forEach(t=>{ let d=0,c=0; while(k<idx.length&&T[idx[k]]===t){ if(E[idx[k]]) d++; else c++; k++; } if(d>0){ gv+=d/(nat*(nat-d)||1e-300); S*=1-d/nat; let lo=NaN,hi=NaN; if(S>0&&S<1){ const se=Math.sqrt(gv)/Math.abs(Math.log(S)); lo=Math.pow(S,Math.exp(1.96*se)); hi=Math.pow(S,Math.exp(-1.96*se)); } else if(S===1){ lo=hi=1; } else { lo=hi=0; } pts.push({t,S,lo,hi,n:nat,d}); } if(c>0) cens.push({t,S}); nat-=d+c; }); return {pts,cens}; }
  const at=(pts,t)=>{ let s=pts[0]; for(const p of pts){ if(p.t<=t) s=p; else break; } return s; };
  R.add('Kaplan–Meier Survival & Log-rank…',()=>{
    const opts=H2.opts(0), nopt='<option value="-1">(single group)</option>'+columns.map((c,i)=>'<option value="'+i+'">'+esc(c.name+' — '+(c.longName||c.name))+'</option>').join('');
    showPrompt('Kaplan–Meier Survival','<div style="display:flex;gap:10px;flex-wrap:wrap"><label>Time <select class="num" id="kmT">'+H2.opts(0)+'</select></label><label>Event <select class="num" id="kmE">'+H2.opts(1)+'</select></label><label>Group <select class="num" id="kmG">'+nopt+'</select></label></div><br>'+
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><label>Event is coded <select class="num" id="kmC"><option value="1">1 / true / event (0 = censored)</option><option value="0">0 = event (1 = censored)</option></select></label><label><input type="checkbox" id="kmCI" checked> 95% CI bands</label><label><input type="checkbox" id="kmK" checked> censor ticks</label><label><input type="checkbox" id="kmR" checked> at-risk table</label><label><input type="checkbox" id="kmW"> write step tables to worksheet</label></div>',
      ()=>{ const ti=+$('kmT').value, ei=+$('kmE').value, gi=+$('kmG').value, ev1=$('kmC').value==='1', map={}, ord=[];
        for(let r=0;r<numRows;r++){ const t=parseFloat(columns[ti].values[r]); if(!isFinite(t)||t<0||String(columns[ei].values[r]).trim()==='') continue; const g=gi>=0?String(columns[gi].values[r]).trim():'All'; if(!g) continue; if(!map[g]){ map[g]={T:[],E:[]}; ord.push(g); } map[g].T.push(t); map[g].E.push(isEv(columns[ei].values[r],ev1)); }
        if(!ord.length||ord.length>6) return setStatus(ord.length?'Up to 6 groups are supported ('+ord.length+' found).':'No valid time/event rows found.'); const res=ord.map(g=>Object.assign({name:g,n:map[g].T.length,ev:map[g].E.filter(Boolean).length},km(map[g].T,map[g].E))); if(!res.some(g=>g.ev>0)) return setStatus('No events in the data — nothing to estimate.');
        res.forEach(g=>{ const m=g.pts.find(p=>p.S<=.5); g.med=m?m.t:NaN; });
        let lr=null; if(res.length>1){ const all=[...new Set([].concat(...ord.map(g=>map[g].T)))].sort((a,b)=>a-b), K=res.length, O=new Array(K).fill(0), Ex=new Array(K).fill(0), V=Array.from({length:K},()=>new Array(K).fill(0));
          all.forEach(t=>{ const nj=ord.map(g=>map[g].T.filter(x=>x>=t).length), dj=ord.map(g=>map[g].T.filter((x,i)=>x===t&&map[g].E[i]).length), n=nj.reduce((a,b)=>a+b,0), d=dj.reduce((a,b)=>a+b,0); if(d===0||n<2) return; for(let i=0;i<K;i++){ O[i]+=dj[i]; Ex[i]+=d*nj[i]/n; for(let j=0;j<K;j++) V[i][j]+=d*(n-d)/(n-1)*nj[i]/n*((i===j?1:0)-nj[j]/n); } });
          const k1=K-1, Vs=V.slice(0,k1).map(r=>r.slice(0,k1)), Vi=NL.inv(Vs); if(Vi){ const dv=O.slice(0,k1).map((o,i)=>o-Ex[i]); let chi=0; for(let i=0;i<k1;i++) for(let j=0;j<k1;j++) chi+=dv[i]*Vi[i][j]*dv[j]; lr={chi,df:k1,p:gq(k1/2,chi/2),O,Ex}; } }
        if($('kmW').checked){ const defs=[]; res.forEach(g=>{ defs.push([g.name+' time',g.pts.map(p=>p.t),'X'],[g.name+' S(t)',g.pts.map(p=>p.S)],[g.name+' lo',g.pts.map(p=>p.lo)],[g.name+' hi',g.pts.map(p=>p.hi)]); }); H2.addCols(defs); }
        const stair=(pts,key)=>{ const o=[]; pts.forEach((p,i)=>{ if(i) o.push({x:p.t,y:pts[i-1][key]}); o.push({x:p.t,y:p[key]}); }); return o; }, tmax=__psMax([].concat(...ord.map(g=>map[g].T))), showCI=$('kmCI').checked, showR=$('kmR').checked, nG=res.length;
        const ds=[]; res.forEach((g,i)=>{ const col=PAL[i%6]; const line=stair(g.pts,'S'); line.push({x:tmax,y:g.pts[g.pts.length-1].S}); ds.push({label:g.name+' (n='+g.n+', events='+g.ev+(isFinite(g.med)?', median='+(+g.med.toPrecision(4)):', median not reached')+')',data:line,showLine:true,pointRadius:0,borderWidth:2.2,borderColor:col,backgroundColor:col}); if($('kmK').checked) ds.push({label:'',data:g.cens.map(c=>({x:c.t,y:c.S})),pointStyle:'crossRot',pointRadius:6,borderColor:col,borderWidth:1.6,showLine:false,hidden:false}); });
        switchView('graph'); try{ if(chart) chart.destroy(); }catch(_){}
        const ticks=(()=>{ const st=Math.pow(10,Math.floor(Math.log10(tmax/5)))*([1,2,5,10].find(m=>tmax/(m*Math.pow(10,Math.floor(Math.log10(tmax/5))))<=7)||10), a=[]; for(let t=0;t<=tmax+1e-9;t+=st) a.push(+t.toPrecision(10)); return a; })();
        chart=new Chart($('mainChart').getContext('2d'),{type:'scatter',data:{datasets:ds},options:{responsive:true,maintainAspectRatio:false,animation:false,layout:{padding:{bottom:showR?18+nG*15:4}},plugins:{legend:{labels:{filter:i=>!!i.text}},title:{display:!!lr,text:lr?'Log-rank χ²('+lr.df+') = '+lr.chi.toFixed(3)+', p = '+(lr.p<1e-4?'<0.0001':lr.p.toFixed(4)):''}},scales:{x:{type:'linear',min:0,max:tmax,title:{display:true,text:columns[ti].longName||columns[ti].name}},y:{type:'linear',min:0,max:1.02,title:{display:true,text:'Survival probability'}}}},
          plugins:[{id:'psKM',beforeDatasetsDraw(c){ if(!showCI) return; const X=c.scales.x,Y=c.scales.y,ctx=c.ctx; ctx.save(); res.forEach((g,i)=>{ const p=g.pts.filter(q=>isFinite(q.lo)); if(p.length<2) return; ctx.fillStyle=PAL[i%6]+'26'; ctx.beginPath(); p.forEach((q,k)=>{ if(k) ctx.lineTo(X.getPixelForValue(q.t),Y.getPixelForValue(p[k-1].hi)); ctx.lineTo(X.getPixelForValue(q.t),Y.getPixelForValue(q.hi)); }); ctx.lineTo(X.getPixelForValue(tmax),Y.getPixelForValue(p[p.length-1].hi)); ctx.lineTo(X.getPixelForValue(tmax),Y.getPixelForValue(p[p.length-1].lo)); for(let k=p.length-1;k>=0;k--){ ctx.lineTo(X.getPixelForValue(p[k].t),Y.getPixelForValue(p[k].lo)); if(k) ctx.lineTo(X.getPixelForValue(p[k].t),Y.getPixelForValue(p[k-1].lo)); } ctx.closePath(); ctx.fill(); }); ctx.restore(); },
            afterDraw(c){ if(!showR) return; const X=c.scales.x,ctx=c.ctx,y0=c.chartArea.bottom+34; ctx.save(); ctx.font='11px Arial'; ctx.fillStyle=getComputedStyle(document.body).color||'#222'; ctx.textAlign='right'; ctx.fillText('Number at risk',c.chartArea.left-6,y0-6); res.forEach((g,i)=>{ ctx.fillStyle=PAL[i%6]; ctx.textAlign='right'; ctx.fillText(g.name.slice(0,12),c.chartArea.left-6,y0+9+i*15); ctx.textAlign='center'; ticks.forEach(t=>{ ctx.fillText(map[g.name].T.filter(x=>x>=t).length,X.getPixelForValue(t),y0+9+i*15); }); }); ctx.restore(); }}]});
        const rows=res.map((g,i)=>'<tr><td style="color:'+PAL[i%6]+'">'+esc(g.name)+'</td><td>'+g.n+'</td><td>'+g.ev+'</td><td>'+(isFinite(g.med)?+g.med.toPrecision(5):'not reached')+'</td>'+(lr?'<td>'+(+lr.Ex[i].toFixed(2))+'</td>':'')+'</tr>').join('');
        showStub('Kaplan–Meier results','<div style="font:12px Consolas,monospace"><table cellpadding="4" style="border-collapse:collapse"><tr><th>Group</th><th>n</th><th>Events</th><th>Median</th>'+(lr?'<th>Expected</th>':'')+'</tr>'+rows+'</table>'+(lr?'<br>Log-rank χ² = '+lr.chi.toFixed(4)+', df = '+lr.df+', p = '+(lr.p<1e-4?'<0.0001':lr.p.toFixed(5)):'')+'<p class="small">Product-limit estimate; Greenwood log-log 95% confidence bands; censoring ticks (+).</p></div>');
        setStatus('Kaplan–Meier: '+res.length+' group(s), '+res.reduce((s,g)=>s+g.n,0)+' subjects'+(lr?'; log-rank p = '+(lr.p<1e-4?'<0.0001':lr.p.toFixed(4)):'')+'.'); });
  });
  try{ const f=()=>{ const it=(window._psAnalysisList||[]).find(x=>x.label.indexOf('Kaplan')===0); it&&it.fn(); }; const b=$('aSurvival'); if(b) b.onclick=()=>{ switchView('sheet'); f(); }; if(typeof MENUS!=='undefined'&&MENUS.Statistics) MENUS.Statistics.push(['Kaplan–Meier Survival…',f]); }catch(_){}
  if(window.PSX&&PSX.bump) PSX.bump('v89',128,'Kaplan-Meier: product-limit by group, Greenwood CI, censor ticks, median, at-risk table, log-rank test');
})();
;
/* ===== step 129 (plan 12/20): Bootstrap Sampling (replaces the former stub) — mean, median, SD, trimmed mean, difference of means/medians, Pearson r, regression slope; 500–50 000 resamples with seed, bootstrap SE and bias, percentile and BCa confidence intervals, histogram of the bootstrap distribution ===== */
(function(){
  const R=window._psAnalysis, H2=window._psHelpers; if(!R||!H2) return;
  const $=id=>document.getElementById(id), esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  function erfc(x){ const z=Math.abs(x), t=1/(1+.5*z), r=t*Math.exp(-z*z-1.26551223+t*(1.00002368+t*(.37409196+t*(.09678418+t*(-.18628806+t*(.27886807+t*(-1.13520398+t*(1.48851587+t*(-.82215223+t*.17087277))))))))); return x>=0?r:2-r; }
  const Phi=z=>.5*erfc(-z/Math.SQRT2), phi=z=>Math.exp(-z*z/2)/2.5066282746310002;
  function probit(p){ if(p<=1e-12) return -7; if(p>=1-1e-12) return 7; const q=p<.5?p:1-p, t=Math.sqrt(-2*Math.log(q)); let z=t-(2.515517+.802853*t+.010328*t*t)/(1+1.432788*t+.189269*t*t+.001308*t*t*t); z=p<.5?-z:z; for(let i=0;i<3;i++) z-=(Phi(z)-p)/phi(z); return z; }
  function rng(seed){ let a=seed>>>0; return ()=>{ a|=0; a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
  const mean=a=>a.reduce((s,v)=>s+v,0)/a.length, med=a=>{ const s=a.slice().sort((x,y)=>x-y), n=s.length; return n%2?s[(n-1)/2]:(s[n/2-1]+s[n/2])/2; }, sdv=a=>{ const m=mean(a); return Math.sqrt(a.reduce((s,v)=>s+(v-m)*(v-m),0)/(a.length-1)); }, tmean=a=>{ const s=a.slice().sort((x,y)=>x-y), k=Math.floor(s.length*.1), t=s.slice(k,s.length-k); return mean(t); };
  function pear(x,y){ const n=x.length, mx=mean(x), my=mean(y); let a=0,b=0,c=0; for(let i=0;i<n;i++){ a+=(x[i]-mx)*(y[i]-my); b+=(x[i]-mx)**2; c+=(y[i]-my)**2; } return a/Math.sqrt(b*c); }
  function slope(x,y){ const n=x.length, mx=mean(x), my=mean(y); let a=0,b=0; for(let i=0;i<n;i++){ a+=(x[i]-mx)*(y[i]-my); b+=(x[i]-mx)**2; } return a/b; }
  const STAT={mean:{n:'Mean',k:1,f:a=>mean(a)},median:{n:'Median',k:1,f:a=>med(a)},sd:{n:'Standard deviation',k:1,f:a=>sdv(a)},tm:{n:'10% trimmed mean',k:1,f:a=>tmean(a)},dm:{n:'Difference of means (A − B)',k:2,ind:1,f:(a,b)=>mean(a)-mean(b)},dmed:{n:'Difference of medians (A − B)',k:2,ind:1,f:(a,b)=>med(a)-med(b)},r:{n:'Pearson r (A vs B, paired rows)',k:2,f:pear},sl:{n:'Regression slope (B on A, paired rows)',k:2,f:(a,b)=>slope(a,b)}};
  R.add('Bootstrap Sampling (CI, BCa)…',()=>{
    showPrompt('Bootstrap Sampling','<div style="display:flex;gap:10px;flex-wrap:wrap"><label>Column A <select class="num" id="bsA">'+H2.opts(1)+'</select></label><label>Column B (two-column statistics) <select class="num" id="bsB">'+H2.opts(2)+'</select></label></div><br>'+
      '<label>Statistic <select class="num" id="bsS">'+Object.keys(STAT).map(k=>'<option value="'+k+'">'+STAT[k].n+'</option>').join('')+'</select></label><br><br>'+
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><label>Resamples <select class="num" id="bsN"><option>1000</option><option selected>5000</option><option>10000</option><option>50000</option></select></label><label>Confidence <select class="num" id="bsC"><option value="0.95">95%</option><option value="0.99">99%</option><option value="0.90">90%</option></select></label><label>Seed <input class="num" id="bsD" value="12345" style="width:80px"></label></div><br><label><input type="checkbox" id="bsW"> write first 5000 replicates to worksheet</label>',
      ()=>{ const S=STAT[$('bsS').value], ai=+$('bsA').value, bi=+$('bsB').value; if(S.k===2&&ai===bi) return setStatus('Choose two different columns for a two-column statistic.');
        const A=[],B=[]; if(S.k===1||S.ind){ columns[ai].values.forEach(v=>{ const f=parseFloat(v); if(isFinite(f)) A.push(f); }); if(S.k===2) columns[bi].values.forEach(v=>{ const f=parseFloat(v); if(isFinite(f)) B.push(f); }); } else for(let r=0;r<numRows;r++){ const a=parseFloat(columns[ai].values[r]), b=parseFloat(columns[bi].values[r]); if(isFinite(a)&&isFinite(b)){ A.push(a); B.push(b); } }
        if(A.length<3||(S.k===2&&B.length<3)) return setStatus('Need at least 3 numeric values per column.'); const nB=+$('bsN').value, conf=+$('bsC').value, rnd=rng(parseInt($('bsD').value)||1), est=S.k===1?S.f(A):S.f(A,B);
        const pick=(x,n)=>{ const o=new Array(n); for(let i=0;i<n;i++) o[i]=x[Math.floor(rnd()*n)]; return o; }, reps=new Array(nB);
        for(let b=0;b<nB;b++){ if(S.k===1) reps[b]=S.f(pick(A,A.length)); else if(S.ind) reps[b]=S.f(pick(A,A.length),pick(B,B.length)); else { const idx=new Array(A.length).fill(0).map(()=>Math.floor(rnd()*A.length)); reps[b]=S.f(idx.map(i=>A[i]),idx.map(i=>B[i])); } }
        const ok=reps.filter(isFinite), sorted=ok.slice().sort((a,b)=>a-b), M=sorted.length, q=p=>{ const h=(M-1)*p, lo=Math.floor(h), hi=Math.ceil(h); return sorted[lo]+(sorted[hi]-sorted[lo])*(h-lo); }, al=(1-conf)/2, bm=mean(ok), se=sdv(ok);
        const jack=[]; if(S.k===1) A.forEach((_,i)=>jack.push(S.f(A.filter((__,j)=>j!==i)))); else if(S.ind){ A.forEach((_,i)=>jack.push(S.f(A.filter((__,j)=>j!==i),B))); B.forEach((_,i)=>jack.push(S.f(A,B.filter((__,j)=>j!==i)))); } else A.forEach((_,i)=>jack.push(S.f(A.filter((__,j)=>j!==i),B.filter((__,j)=>j!==i))));
        const jm=mean(jack.filter(isFinite)), num=jack.reduce((s,v)=>s+(jm-v)**3,0), den=jack.reduce((s,v)=>s+(jm-v)**2,0), acc=den>0?num/(6*Math.pow(den,1.5)):0, below=ok.filter(v=>v<est).length/M, z0=probit(Math.min(1-1e-9,Math.max(1e-9,below)));
        const adj=p=>{ const zp=probit(p), a=Phi(z0+(z0+zp)/(1-acc*(z0+zp))); return q(Math.min(1,Math.max(0,a))); }, pc=[q(al),q(1-al)], bca=[adj(al),adj(1-al)];
        if($('bsW').checked) H2.addCols([['Bootstrap replicate',reps.slice(0,5000),'none']]);
        const nb=40, lo=sorted[0], hi=sorted[M-1], w=(hi-lo)/nb||1, cnt=new Array(nb).fill(0); ok.forEach(v=>{ cnt[Math.min(nb-1,Math.floor((v-lo)/w))]++; });
        switchView('graph'); try{ if(chart) chart.destroy(); }catch(_){}
        chart=new Chart($('mainChart').getContext('2d'),{type:'bar',data:{labels:cnt.map((_,i)=>+(lo+(i+.5)*w).toPrecision(4)),datasets:[{label:'bootstrap distribution',data:cnt,backgroundColor:'#1f77b4aa',borderWidth:0,categoryPercentage:1,barPercentage:1}]},options:{responsive:true,maintainAspectRatio:false,animation:false,plugins:{legend:{display:false},title:{display:true,text:S.n+' — '+nB+' resamples; estimate '+(+est.toPrecision(5))+', BCa '+Math.round(conf*100)+'% CI ['+(+bca[0].toPrecision(4))+', '+(+bca[1].toPrecision(4))+']'}},scales:{x:{title:{display:true,text:S.n}},y:{title:{display:true,text:'count'}}}},
          plugins:[{id:'psBoot',afterDatasetsDraw(c){ const ctx=c.ctx,ca=c.chartArea, px=v=>ca.left+(v-lo)/(hi-lo||1)*ca.width, line=(v,col,dash,t)=>{ ctx.strokeStyle=col; ctx.setLineDash(dash); ctx.lineWidth=2; ctx.beginPath(); ctx.moveTo(px(v),ca.top); ctx.lineTo(px(v),ca.bottom); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle=col; ctx.font='11px Arial'; ctx.textAlign='center'; ctx.fillText(t,px(v),ca.top+10); }; ctx.save(); line(est,'#111',[],'estimate'); line(bca[0],'#d62728',[6,4],'BCa'); line(bca[1],'#d62728',[6,4],'BCa'); line(pc[0],'#2ca02c',[2,4],'pct'); line(pc[1],'#2ca02c',[2,4],'pct'); ctx.restore(); }}]});
        const f=v=>+v.toPrecision(5); showStub('Bootstrap results — '+S.n,'<div style="font:12px Consolas,monospace"><table cellpadding="4" style="border-collapse:collapse"><tr><td>Estimate (observed)</td><td>'+f(est)+'</td></tr><tr><td>Bootstrap mean</td><td>'+f(bm)+'</td></tr><tr><td>Bias</td><td>'+f(bm-est)+'</td></tr><tr><td>Bootstrap SE</td><td>'+f(se)+'</td></tr><tr><td>Percentile '+Math.round(conf*100)+'% CI</td><td>['+f(pc[0])+', '+f(pc[1])+']</td></tr><tr><td>BCa '+Math.round(conf*100)+'% CI</td><td>['+f(bca[0])+', '+f(bca[1])+']</td></tr><tr><td>z0 / acceleration</td><td>'+z0.toFixed(3)+' / '+acc.toFixed(4)+'</td></tr><tr><td>n (A'+(S.k===2?' / B':'')+')</td><td>'+A.length+(S.k===2?' / '+B.length:'')+'</td></tr></table><p class="small">'+M+' valid resamples, seed '+esc($('bsD').value)+(S.ind?'; groups resampled independently':S.k===2?'; rows resampled in pairs':'')+'.</p></div>');
        setStatus(S.n+' = '+f(est)+', bootstrap SE '+f(se)+', BCa '+Math.round(conf*100)+'% CI ['+f(bca[0])+', '+f(bca[1])+'].'); });
  });
  try{ const f=()=>{ const it=(window._psAnalysisList||[]).find(x=>x.label.indexOf('Bootstrap Sampling')===0); it&&it.fn(); }; const b=$('appBootstrap'); if(b) b.onclick=()=>{ switchView('sheet'); f(); }; if(typeof MENUS!=='undefined'&&MENUS.Statistics) MENUS.Statistics.push(['Bootstrap Sampling…',f]); }catch(_){}
  if(window.PSX&&PSX.bump) PSX.bump('v90',129,'Bootstrap: mean/median/SD/trimmed/differences/r/slope, seeded resampling, SE, bias, percentile and BCa CI, histogram');
})();
;
/* ===== step 130 (plan 13/20): Gardner–Altman Estimation Plot (replaces the former stub) — raw points for two groups (independent or paired with connecting lines) beside the mean-difference axis with a bootstrap distribution, 95 % CI bar, aligned so zero sits at the reference mean; Cohen's d / Hedges' g ===== */
(function(){
  const R=window._psAnalysis, H2=window._psHelpers; if(!R||!H2) return;
  const $=id=>document.getElementById(id), esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  function rng(seed){ let a=seed>>>0; return ()=>{ a|=0; a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
  const mean=a=>a.reduce((s,v)=>s+v,0)/a.length, vr=a=>{ const m=mean(a); return a.reduce((s,v)=>s+(v-m)*(v-m),0)/(a.length-1); };
  function nice(lo,hi,n){ const r=hi-lo||1, st0=r/n, p=Math.pow(10,Math.floor(Math.log10(st0))), f=st0/p, st=(f<1.5?1:f<3?2:f<7?5:10)*p, o=[]; for(let v=Math.ceil(lo/st)*st;v<=hi+st*1e-9;v+=st) o.push(+v.toPrecision(10)); return o; }
  R.add('Gardner–Altman Estimation Plot…',()=>{
    showPrompt('Gardner–Altman Estimation Plot','<div style="display:flex;gap:10px;flex-wrap:wrap"><label>Reference group (A) <select class="num" id="gaA">'+H2.opts(1)+'</select></label><label>Comparison group (B) <select class="num" id="gaB">'+H2.opts(2)+'</select></label></div><br>'+
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><label>Design <select class="num" id="gaP"><option value="ind">independent groups</option><option value="pair">paired (same rows)</option></select></label><label>CI <select class="num" id="gaC"><option value="0.95">95%</option><option value="0.99">99%</option><option value="0.90">90%</option></select></label><label>Resamples <select class="num" id="gaN"><option>2000</option><option selected>5000</option><option>10000</option></select></label></div>',
      ()=>{ const ai=+$('gaA').value, bi=+$('gaB').value; if(ai===bi) return setStatus('Choose two different columns.'); const paired=$('gaP').value==='pair', conf=+$('gaC').value, nB=+$('gaN').value, rnd=rng(2024);
        let A=[],B=[]; if(paired){ for(let r=0;r<numRows;r++){ const a=parseFloat(columns[ai].values[r]), b=parseFloat(columns[bi].values[r]); if(isFinite(a)&&isFinite(b)){ A.push(a); B.push(b); } } } else { A=columns[ai].values.map(parseFloat).filter(isFinite); B=columns[bi].values.map(parseFloat).filter(isFinite); }
        if(A.length<2||B.length<2) return setStatus('Each group needs at least 2 numbers.'); const dobs=mean(B)-mean(A), reps=[];
        for(let b=0;b<nB;b++){ if(paired){ let s=0; for(let i=0;i<A.length;i++){ const k=Math.floor(rnd()*A.length); s+=B[k]-A[k]; } reps.push(s/A.length); } else { let sa=0,sb=0; for(let i=0;i<A.length;i++) sa+=A[Math.floor(rnd()*A.length)]; for(let i=0;i<B.length;i++) sb+=B[Math.floor(rnd()*B.length)]; reps.push(sb/B.length-sa/A.length); } }
        reps.sort((a,b)=>a-b); const q=p=>reps[Math.min(nB-1,Math.max(0,Math.round((nB-1)*p)))], al=(1-conf)/2, ci=[q(al),q(1-al)];
        const nA=A.length,nb=B.length, sp=Math.sqrt(((nA-1)*vr(A)+(nb-1)*vr(B))/(nA+nb-2)), d=dobs/sp, g=d*(1-3/(4*(nA+nb)-9));
        const bw=1.06*Math.sqrt(vr(reps))*Math.pow(nB,-.2)||1, gx=[],gy=[], G=70, lo=reps[0],hi=reps[nB-1]; for(let i=0;i<=G;i++){ const x=lo+(hi-lo)*i/G; let s=0; for(let k=0;k<nB;k+=5) s+=Math.exp(-.5*((x-reps[k])/bw)**2); gx.push(x); gy.push(s); } const gm=__psMax(gy);
        const all=A.concat(B), dmin=__psMin(all), dmax=__psMax(all), refm=mean(A), yMin=Math.min(dmin,refm+lo)-(dmax-dmin)*.05, yMax=Math.max(dmax,refm+hi)+(dmax-dmin)*.05;
        switchView('graph'); try{ if(chart) chart.destroy(); }catch(_){}
        chart=new Chart($('mainChart').getContext('2d'),{type:'scatter',data:{datasets:[{label:'',data:[]}]},options:{responsive:true,maintainAspectRatio:false,animation:false,layout:{padding:{right:50,bottom:22}},plugins:{legend:{display:false},title:{display:true,text:'Mean difference (B − A) = '+(+dobs.toPrecision(4))+',  '+Math.round(conf*100)+'% CI ['+(+ci[0].toPrecision(3))+', '+(+ci[1].toPrecision(3))+']   Hedges g = '+g.toFixed(2)}},scales:{x:{display:false,min:0,max:1},y:{min:yMin,max:yMax,title:{display:true,text:'Value'}}}},
          plugins:[{id:'psGA',afterDraw(c){ const ctx=c.ctx,ca=c.chartArea,Y=c.scales.y,W=ca.width,x0=ca.left, xa=x0+W*.14, xb=x0+W*.40, jr=W*.055, ink=getComputedStyle(document.body).color||'#222', rr=rng(7); ctx.save(); ctx.textAlign='center'; ctx.fillStyle=ink; ctx.font='12px Arial';
            const pa=A.map(v=>[xa+(rr()-.5)*2*jr,Y.getPixelForValue(v)]), pb=B.map(v=>[xb+(rr()-.5)*2*jr,Y.getPixelForValue(v)]);
            if(paired){ ctx.strokeStyle='rgba(120,120,120,.55)'; ctx.lineWidth=1; pa.forEach((p,i)=>{ ctx.beginPath(); ctx.moveTo(p[0],p[1]); ctx.lineTo(pb[i][0],pb[i][1]); ctx.stroke(); }); }
            [[pa,'#1f77b4'],[pb,'#d62728']].forEach(([P,col])=>{ ctx.fillStyle=col+'cc'; P.forEach(p=>{ ctx.beginPath(); ctx.arc(p[0],p[1],3.6,0,6.2832); ctx.fill(); }); });
            [[A,xa],[B,xb]].forEach(([D,x])=>{ const m=mean(D), s=Math.sqrt(vr(D)), ym=Y.getPixelForValue(m); ctx.strokeStyle='#111'; ctx.lineWidth=2.4; ctx.beginPath(); ctx.moveTo(x+jr*1.3,ym); ctx.lineTo(x+jr*2.1,ym); ctx.stroke(); ctx.lineWidth=1.6; ctx.beginPath(); ctx.moveTo(x+jr*1.7,Y.getPixelForValue(m-s)); ctx.lineTo(x+jr*1.7,Y.getPixelForValue(m+s)); ctx.stroke(); });
            ctx.fillStyle=ink; ctx.fillText((columns[ai].longName||columns[ai].name)+' (n='+nA+')',xa,ca.bottom+14); ctx.fillText((columns[bi].longName||columns[bi].name)+' (n='+nb+')',xb,ca.bottom+14);
            const xd=x0+W*.72, mw=W*.14, off=Y.getPixelForValue(refm); ctx.strokeStyle='rgba(90,90,90,.7)'; ctx.setLineDash([5,4]); ctx.beginPath(); ctx.moveTo(xa+jr*1.3,off); ctx.lineTo(xd+mw,off); ctx.stroke(); ctx.beginPath(); ctx.moveTo(xb+jr*1.3,Y.getPixelForValue(mean(B))); ctx.lineTo(xd+mw,Y.getPixelForValue(mean(B))); ctx.stroke(); ctx.setLineDash([]);
            ctx.fillStyle='rgba(31,119,180,.28)'; ctx.strokeStyle='#1f77b4'; ctx.lineWidth=1.2; ctx.beginPath(); gx.forEach((x,i)=>{ const py=Y.getPixelForValue(refm+x), px=xd+gy[i]/gm*mw; i?ctx.lineTo(px,py):ctx.moveTo(px,py); }); for(let i=G;i>=0;i--) ctx.lineTo(xd,Y.getPixelForValue(refm+gx[i])); ctx.closePath(); ctx.fill(); ctx.stroke();
            ctx.strokeStyle='#111'; ctx.lineWidth=2.2; ctx.beginPath(); ctx.moveTo(xd-4,Y.getPixelForValue(refm+ci[0])); ctx.lineTo(xd-4,Y.getPixelForValue(refm+ci[1])); ctx.stroke(); ctx.fillStyle='#111'; ctx.beginPath(); ctx.arc(xd-4,Y.getPixelForValue(refm+dobs),4.5,0,6.2832); ctx.fill();
            const tk=nice(Math.min(lo,-.0001),Math.max(hi,.0001),5), xr=ca.right+4; ctx.strokeStyle=ink; ctx.lineWidth=1; ctx.beginPath(); ctx.moveTo(xr,Y.getPixelForValue(refm+tk[0])); ctx.lineTo(xr,Y.getPixelForValue(refm+tk[tk.length-1])); ctx.stroke(); ctx.fillStyle=ink; ctx.font='11px Arial'; ctx.textAlign='left'; tk.forEach(t=>{ const py=Y.getPixelForValue(refm+t); ctx.beginPath(); ctx.moveTo(xr,py); ctx.lineTo(xr+4,py); ctx.stroke(); ctx.fillText(+t.toPrecision(3),xr+7,py+3); });
            ctx.textAlign='center'; ctx.font='12px Arial'; ctx.fillText('Mean difference',xd+mw/2-10,ca.bottom+14); ctx.restore(); }}]});
        setStatus('Estimation plot: B − A = '+(+dobs.toPrecision(4))+', '+Math.round(conf*100)+'% bootstrap CI ['+(+ci[0].toPrecision(4))+', '+(+ci[1].toPrecision(4))+'], Cohen d = '+d.toFixed(2)+', Hedges g = '+g.toFixed(2)+(paired?' (paired, n = '+nA+')':'')+'.'); });
  });
  try{ const f=()=>{ const it=(window._psAnalysisList||[]).find(x=>x.label.indexOf('Gardner')===0); it&&it.fn(); }; const b=$('appGardner'); if(b) b.onclick=()=>{ switchView('sheet'); f(); }; if(typeof MENUS!=='undefined'&&MENUS.Plot) MENUS.Plot.push(['Gardner–Altman Estimation Plot…',f]); }catch(_){}
  if(window.PSX&&PSX.bump) PSX.bump('v91',130,'Gardner-Altman estimation plot: raw data, bootstrap mean-difference distribution with CI aligned to the reference mean, paired lines, Hedges g');
})();
;
/* ===== step 131 (plan 14/20): Zoom Inset — magnified inset of any X (and optional Y) window of the current graph, with source rectangle and connector lines on the main plot; drag the inset to move it, choose corner, size and border; included in PNG exports ===== */
(function(){
  const R=window._psAnalysis, H2=window._psHelpers; if(!R||!H2) return;
  const $=id=>document.getElementById(id);
  const st=window._psInset={on:false,x0:0,x1:1,y0:NaN,y1:NaN,fx:.56,fy:.06,w:.38,h:.34,rect:true,lines:true,drag:null};
  let bound=null;
  const nf=v=>{ if(!isFinite(v)) return ''; const a=Math.abs(v); return (a!==0&&(a>=1e5||a<1e-3))?v.toExponential(1):String(+Number(v).toPrecision(4)); };
  function css(c,e){ const r=c.canvas.getBoundingClientRect(), k=(c.canvas.width/r.width)/(c.currentDevicePixelRatio||window.devicePixelRatio||1); return [(e.clientX-r.left)*k,(e.clientY-r.top)*k]; }
  function rect(c){ const ca=c.chartArea, w=Math.max(60,ca.width*st.w), h=Math.max(50,ca.height*st.h); return {x:ca.left+st.fx*ca.width,y:ca.top+st.fy*ca.height,w,h}; }
  function resolveXRange(c){
    const sx=c.scales&&c.scales.x;
    if(!sx) return null;
    if(sx.type!=='category') return { X0:st.x0, X1:st.x1 };
    const Lb=(c.data.labels||[]).map(v=>parseFloat(v));
    if(Lb.length>1&&Lb.every(isFinite)){
      const toIdx=v=>{ const n=Lb.length; if(v<=Lb[0]) return (v-Lb[0])/((Lb[1]-Lb[0])||1); if(v>=Lb[n-1]) return n-1+(v-Lb[n-1])/((Lb[n-1]-Lb[n-2])||1); for(let i=0;i<n-1;i++){ if(v>=Lb[i]&&v<=Lb[i+1]) return i+(v-Lb[i])/((Lb[i+1]-Lb[i])||1); } return NaN; };
      return { X0:toIdx(st.x0), X1:toIdx(st.x1) };
    }
    return { X0:st.x0, X1:st.x1 };
  }
  function series(c){
    const out=[];
    (c.data.datasets||[]).forEach((ds,i)=>{
      if(!c.isDatasetVisible(i)) return;
      if(ds.yAxisID&&ds.yAxisID!=='y') return;
      const meta=c.getDatasetMeta(i);
      const parsed=meta&&meta._parsed;
      let pts=[];
      if(parsed&&parsed.length){
        pts=parsed.filter(p=>p&&isFinite(p.x)&&isFinite(p.y)).map(p=>({x:p.x,y:p.y}));
      } else if(Array.isArray(ds.data)){
        ds.data.forEach((v,idx)=>{
          if(v&&typeof v==='object'&&isFinite(v.x)&&isFinite(v.y)) pts.push({x:v.x,y:v.y});
          else if(typeof v==='number'&&isFinite(v)) pts.push({x:idx,y:v});
        });
      }
      if(pts.length) out.push({ds,meta,pts});
    });
    return out;
  }
  function drawInsetShape(ctx, shape, cx, cy, rad){
    if(shape==='rect'||shape==='square'){ ctx.beginPath(); ctx.rect(cx-rad,cy-rad,rad*2,rad*2); ctx.fill(); ctx.stroke(); }
    else if(shape==='triangle'){ ctx.beginPath(); ctx.moveTo(cx,cy-rad*1.15); ctx.lineTo(cx+rad,cy+rad*0.85); ctx.lineTo(cx-rad,cy+rad*0.85); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    else if(shape==='rectRot'||shape==='diamond'){ ctx.beginPath(); ctx.moveTo(cx,cy-rad*1.2); ctx.lineTo(cx+rad*1.2,cy); ctx.lineTo(cx,cy+rad*1.2); ctx.lineTo(cx-rad*1.2,cy); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    else if(shape==='cross'){ ctx.beginPath(); ctx.moveTo(cx-rad,cy); ctx.lineTo(cx+rad,cy); ctx.moveTo(cx,cy-rad); ctx.lineTo(cx,cy+rad); ctx.stroke(); }
    else if(shape==='crossRot'){ ctx.beginPath(); ctx.moveTo(cx-rad*0.8,cy-rad*0.8); ctx.lineTo(cx+rad*0.8,cy+rad*0.8); ctx.moveTo(cx+rad*0.8,cy-rad*0.8); ctx.lineTo(cx-rad*0.8,cy+rad*0.8); ctx.stroke(); }
    else { ctx.beginPath(); ctx.arc(cx,cy,rad,0,6.2832); ctx.fill(); ctx.stroke(); }
  }
  const plugin={id:'psInset',afterDraw(c){
    if(!st.on||c.canvas.id!=='mainChart'||!c.chartArea||!c.scales.x||!c.scales.y) return;
    if(bound!==c.canvas) bind();
    const xr=resolveXRange(c); if(!xr||!isFinite(xr.X0)||!isFinite(xr.X1)||xr.X1<=xr.X0) return;
    const X0=xr.X0, X1=xr.X1;
    const S=series(c); if(!S.length) return;
    const ctx=c.ctx, X=c.scales.x, Y=c.scales.y, ca=c.chartArea, r=rect(c);
    let y0=st.y0, y1=st.y1;
    if(!isFinite(y0)||!isFinite(y1)){
      y0=Infinity; y1=-Infinity;
      S.forEach(s=>s.pts.forEach(p=>{ if(p.x>=X0&&p.x<=X1){ y0=Math.min(y0,p.y); y1=Math.max(y1,p.y); } }));
      if(!(y1>=y0)) return;
      const pad=(y1-y0)*0.09||1; y0=isFinite(st.y0)?st.y0:(y0-pad); y1=isFinite(st.y1)?st.y1:(y1+pad);
    }
    const sx=v=>r.x+(v-X0)/(X1-X0)*r.w, sy=v=>r.y+r.h-(v-y0)/(y1-y0)*r.h;
    const ink=getComputedStyle(document.body).getPropertyValue('--ink').trim()||'#1e293b';
    const isDark=document.body.getAttribute('data-theme')==='dark';
    ctx.save();
    ctx.beginPath(); ctx.rect(ca.left,ca.top,ca.width,ca.height); ctx.clip();

    const sxl=X.getPixelForValue(X0), sxr=X.getPixelForValue(X1), syt=Y.getPixelForValue(y1), syb=Y.getPixelForValue(y0);
    const rl=Math.min(sxl,sxr), rr=Math.max(sxl,sxr), rt=Math.min(syt,syb), rb=Math.max(syt,syb);
    if(st.rect!==false){
      ctx.strokeStyle='#b91c1c'; ctx.lineWidth=1.2; ctx.setLineDash([4,3]);
      ctx.strokeRect(rl,rt,rr-rl,rb-rt); ctx.setLineDash([]);
    }
    if(st.lines!==false){
      const icx=r.x+r.w/2, icy=r.y+r.h/2, rcx=(rl+rr)/2, rcy=(rt+rb)/2, dx=icx-rcx, dy=icy-rcy;
      let seg;
      if(Math.abs(dx)*ca.height>Math.abs(dy)*ca.width) seg=dx>0?[[rr,rt,r.x,r.y],[rr,rb,r.x,r.y+r.h]]:[[rl,rt,r.x+r.w,r.y],[rl,rb,r.x+r.w,r.y+r.h]];
      else seg=dy>0?[[rl,rb,r.x,r.y],[rr,rb,r.x+r.w,r.y]]:[[rl,rt,r.x,r.y+r.h],[rr,rt,r.x+r.w,r.y+r.h]];
      ctx.strokeStyle='rgba(185,28,28,0.48)'; ctx.lineWidth=1; ctx.beginPath();
      seg.forEach(g=>{ ctx.moveTo(g[0],g[1]); ctx.lineTo(g[2],g[3]); }); ctx.stroke();
    }

    // Crisp opaque inset box + subtle shadow
    ctx.save();
    ctx.shadowColor='rgba(0,0,0,0.14)'; ctx.shadowBlur=6; ctx.shadowOffsetY=2;
    ctx.fillStyle=isDark?'#1e242c':'rgba(255,255,255,0.98)';
    ctx.fillRect(r.x,r.y,r.w,r.h);
    ctx.restore();

    ctx.save(); ctx.beginPath(); ctx.rect(r.x,r.y,r.w,r.h); ctx.clip();
    S.forEach(s=>{
      const col=typeof s.ds.borderColor==='string'?s.ds.borderColor:(typeof s.ds.backgroundColor==='string'?s.ds.backgroundColor:'#1f77b4');
      const p=s.pts.slice().sort((a,b)=>a.x-b.x);
      if(s.ds.showLine!==false&&s.ds.type!=='bar'&&!s.ds._noInsetLine){
        ctx.strokeStyle=col; ctx.lineWidth=Math.max(0.8,(s.ds.borderWidth||2)*0.9);
        if(Array.isArray(s.ds.borderDash)&&s.ds.borderDash.length) ctx.setLineDash(s.ds.borderDash); else ctx.setLineDash([]);
        ctx.beginPath(); let m=false;
        p.forEach(q=>{ if(q.x<X0-(X1-X0)||q.x>X1+(X1-X0)){ m=false; return; } const px=sx(q.x), py=sy(q.y); m?ctx.lineTo(px,py):ctx.moveTo(px,py); m=true; });
        ctx.stroke(); ctx.setLineDash([]);
      }
      const pr=(typeof s.ds.pointRadius==='number')?s.ds.pointRadius:3;
      if(pr>0){
        const pFill=typeof s.ds.pointBackgroundColor==='string'?s.ds.pointBackgroundColor:col;
        const pEdge=typeof s.ds.pointBorderColor==='string'?s.ds.pointBorderColor:col;
        const shape=typeof s.ds.pointStyle==='string'?s.ds.pointStyle:'circle';
        ctx.fillStyle=pFill; ctx.strokeStyle=pEdge; ctx.lineWidth=Math.max(1,s.ds.pointBorderWidth||1.2);
        const rad=Math.max(1.5,Math.min(pr,4.5));
        p.forEach(q=>{ if(q.x>=X0&&q.x<=X1) drawInsetShape(ctx,shape,sx(q.x),sy(q.y),rad); });
      }
    });
    ctx.restore();

    // Inset frame + inward ticks + values
    ctx.strokeStyle=ink; ctx.lineWidth=1.2; ctx.strokeRect(r.x+0.5,r.y+0.5,r.w,r.h);
    ctx.beginPath();
    [0.25,0.5,0.75].forEach(t=>{
      const tx=r.x+t*r.w, ty=r.y+r.h-t*r.h;
      ctx.moveTo(tx,r.y+r.h); ctx.lineTo(tx,r.y+r.h-3); ctx.moveTo(tx,r.y); ctx.lineTo(tx,r.y+3);
      ctx.moveTo(r.x,ty); ctx.lineTo(r.x+3,ty); ctx.moveTo(r.x+r.w,ty); ctx.lineTo(r.x+r.w-3,ty);
    });
    ctx.stroke();
    ctx.fillStyle=ink; ctx.font='9.5px Arial,sans-serif';
    ctx.textAlign='left'; ctx.textBaseline='top'; ctx.fillText(nf(st.x0),r.x+1,r.y+r.h+2);
    ctx.textAlign='right'; ctx.fillText(nf(st.x1),r.x+r.w-1,r.y+r.h+2);
    ctx.textBaseline='middle'; ctx.textAlign='right'; ctx.fillText(nf(y1),r.x-3,r.y+6); ctx.fillText(nf(y0),r.x-3,r.y+r.h-6);

    // Subtle resize handle grip in bottom-right corner (hidden during SVG/PNG clean export)
    if(!window._psSkipSelectionHandles){
      ctx.fillStyle='#2c6e9e';
      ctx.fillRect(r.x+r.w-6,r.y+r.h-6,6,6);
    }
    ctx.restore();
  }};

  window.__libsReady&&window.__libsReady.then(ok=>{ if(ok&&window.Chart&&!Chart.registry.plugins.get('psInset')) Chart.register(plugin); });
  if(window.Chart&&Chart.registry&&!Chart.registry.plugins.get('psInset')) try{ Chart.register(plugin); }catch(_){}
  function redraw(){ try{ if(chart) chart.draw(); }catch(_){} }

  function bind(){
    const cv=$('mainChart'); if(!cv||bound===cv) return; bound=cv;
    cv.addEventListener('mousedown',e=>{
      if(!st.on||!chart||e.shiftKey||e.altKey) return;
      if(window._psTool&&window._psTool!=='pointer') return;
      const [mx,my]=css(chart,e), r=rect(chart);
      const onResize=(mx>=r.x+r.w-10 && mx<=r.x+r.w+4 && my>=r.y+r.h-10 && my<=r.y+r.h+4);
      const inBox=(mx>=r.x && mx<=r.x+r.w && my>=r.y && my<=r.y+r.h);
      if(!onResize && !inBox) return;
      e.stopImmediatePropagation(); e.preventDefault();
      st.drag = onResize
        ? { mode:'resize', mx0:mx, my0:my, w0:st.w, h0:st.h }
        : { mode:'move', dx:mx-r.x, dy:my-r.y };
    }, true);
    cv.addEventListener('dblclick',e=>{
      if(!st.on||!chart) return;
      const [mx,my]=css(chart,e), r=rect(chart);
      if(mx>=r.x && mx<=r.x+r.w && my>=r.y && my<=r.y+r.h){
        e.stopImmediatePropagation(); e.preventDefault();
        openInsetDialog();
      }
    }, true);
    cv.addEventListener('mousemove',e=>{
      if(!st.on||!chart||st.drag||(window._psTool&&window._psTool!=='pointer')) return;
      const [mx,my]=css(chart,e), r=rect(chart);
      if(mx>=r.x+r.w-10 && mx<=r.x+r.w+4 && my>=r.y+r.h-10 && my<=r.y+r.h+4) cv.style.cursor='nwse-resize';
      else if(mx>=r.x && mx<=r.x+r.w && my>=r.y && my<=r.y+r.h) cv.style.cursor='move';
    });
    window.addEventListener('mousemove',e=>{
      if(!st.drag||!chart||!chart.chartArea) return;
      const [mx,my]=css(chart,e), ca=chart.chartArea;
      if(st.drag.mode==='resize'){
        st.w=Math.max(0.15,Math.min(0.75,st.drag.w0+(mx-st.drag.mx0)/Math.max(1,ca.width)));
        st.h=Math.max(0.15,Math.min(0.75,st.drag.h0+(my-st.drag.my0)/Math.max(1,ca.height)));
      } else {
        st.fx=Math.min(1-st.w,Math.max(0,(mx-st.drag.dx-ca.left)/Math.max(1,ca.width)));
        st.fy=Math.min(1-st.h,Math.max(0,(my-st.drag.dy-ca.top)/Math.max(1,ca.height)));
      }
      redraw();
    });
    window.addEventListener('mouseup',()=>{
      if(!st.drag) return;
      st.drag=null;
      try{ if(window.syncActiveGraphFromUI) syncActiveGraphFromUI(); if(window.scheduleAutosave) scheduleAutosave(); }catch(_){}
    });
  }

  function openInsetDialog(){
    if(!chart||!chart.scales||!chart.scales.x||!chart.scales.y) return setStatus('Zoom inset needs a plotted graph first.');
    const X=chart.scales.x, span=(X.max-X.min)||1, a=X.min+span*0.35, b=X.min+span*0.65;
    showPrompt('Zoom Inset (Magnifier)',
      '<label><input type="checkbox" id="ziEn" checked> Show zoom inset</label><br><br>'+
      '<div style="display:flex;gap:10px;flex-wrap:wrap"><label>Zoom X from <input class="num" id="ziA" style="width:90px" value="'+nf(st.on?st.x0:a)+'"></label><label>to <input class="num" id="ziB" style="width:90px" value="'+nf(st.on?st.x1:b)+'"></label></div><br>'+
      '<div style="display:flex;gap:10px;flex-wrap:wrap"><label>Y from (blank = auto) <input class="num" id="ziC" style="width:80px" value="'+(st.on&&isFinite(st.y0)?nf(st.y0):'')+'"></label><label>to <input class="num" id="ziD" style="width:80px" value="'+(st.on&&isFinite(st.y1)?nf(st.y1):'')+'"></label></div><br>'+
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><label>Corner <select class="num" id="ziP"><option value="tl">top-left</option><option value="tr" selected>top-right</option><option value="bl">bottom-left</option><option value="br">bottom-right</option></select></label><label>Size <select class="num" id="ziS"><option value=".28">small</option><option value=".38" selected>medium</option><option value=".50">large</option></select></label></div><br>'+
      '<div style="display:flex;gap:12px"><label><input type="checkbox" id="ziRc"'+(st.rect!==false?' checked':'')+'> Source box</label><label><input type="checkbox" id="ziLn"'+(st.lines!==false?' checked':'')+'> Connector lines</label></div>'+
      '<p class="small">Drag inside the inset to reposition; drag its bottom-right blue grip to resize; double-click inset to edit.</p>',
      ()=>{
        if(window.snapshotState) snapshotState();
        if(!$('ziEn').checked){ st.on=false; redraw(); if(window.syncActiveGraphFromUI)syncActiveGraphFromUI(); return setStatus('Zoom inset removed.'); }
        const x0=parseFloat($('ziA').value), x1=parseFloat($('ziB').value);
        if(!isFinite(x0)||!isFinite(x1)||x0===x1) return setStatus('Enter a valid X window.');
        st.x0=Math.min(x0,x1); st.x1=Math.max(x0,x1);
        const c=parseFloat($('ziC').value), d=parseFloat($('ziD').value);
        st.y0=isFinite(c)&&isFinite(d)?Math.min(c,d):NaN; st.y1=isFinite(c)&&isFinite(d)?Math.max(c,d):NaN;
        const s=+$('ziS').value, p=$('ziP').value;
        st.w=s; st.h=s*0.88; st.fx=p[1]==='l'?0.05:1-s-0.04; st.fy=p[0]==='t'?0.05:1-st.h-0.04;
        st.rect=!!$('ziRc').checked; st.lines=!!$('ziLn').checked;
        st.on=true; bind(); redraw();
        if(window.syncActiveGraphFromUI) syncActiveGraphFromUI();
        if(window.scheduleAutosave) scheduleAutosave();
        setStatus('Zoom inset enabled for X = '+nf(st.x0)+' … '+nf(st.x1)+'.');
      });
  }
  window._psInsetUI={open:openInsetDialog, rect:rect, redraw:redraw};
  R.add('Zoom Inset…', openInsetDialog);
  try{ if(typeof MENUS!=='undefined'&&MENUS.Plot) MENUS.Plot.push(['Zoom Inset…',()=>{ const f=(window._psAnalysisList||[]).find(x=>x.label==='Zoom Inset…'); f&&f.fn(); }]); }catch(_){}
  if(window.PSX&&PSX.bump) PSX.bump('v92',131,'Zoom Inset: magnified X/Y window with source box and connectors, draggable, four corners, three sizes, in exports');
})();
;
/* ===== step 132 (plan 15/20): Page Layout — combine up to 6 of your graphs into one figure (1×2, 2×1, 2×2, 1×3, 3×1, 2×3, 3×2) on an A4 / Letter / square page, panel letters (a)(b)(c), optional page title, PNG download at 150 or 300 dpi ===== */
(function(){
  const R=window._psAnalysis, H2=window._psHelpers; if(!R||!H2) return;
  const $=id=>document.getElementById(id), esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const LAY={'1x2':[1,2],'2x1':[2,1],'2x2':[2,2],'1x3':[1,3],'3x1':[3,1],'2x3':[2,3],'3x2':[3,2]};
  const PAGE={a4l:[297,210,'A4 landscape'],a4p:[210,297,'A4 portrait'],ll:[279,216,'Letter landscape'],lp:[216,279,'Letter portrait'],sq:[200,200,'Square 200 mm']};
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  R.add('Page Layout (multi-graph figure)…',()=>{
    if(!graphs||graphs.length<1) return setStatus('Create at least one graph first.');
    const gopt=i=>graphs.map((g,k)=>'<option value="'+k+'"'+(k===i?' selected':'')+'>'+esc(g.name||('Graph'+(k+1)))+'</option>').join('');
    showPrompt('Page Layout','<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><label>Grid (rows × columns) <select class="num" id="plL">'+Object.keys(LAY).map(k=>'<option value="'+k+'"'+(k==='2x2'?' selected':'')+'>'+k.replace('x',' × ')+'</option>').join('')+'</select></label><label>Page <select class="num" id="plP">'+Object.keys(PAGE).map(k=>'<option value="'+k+'">'+PAGE[k][2]+'</option>').join('')+'</select></label><label>Resolution <select class="num" id="plD"><option value="150">150 dpi</option><option value="300">300 dpi</option></select></label></div><br>'+
      '<div id="plG" style="display:grid;grid-template-columns:1fr 1fr;gap:6px">'+[0,1,2,3,4,5].map(i=>'<label>Panel '+String.fromCharCode(97+i)+' <select class="num plS" style="width:100%"><option value="-1">(empty)</option>'+gopt(i<graphs.length?i:-1)+'</select></label>').join('')+'</div><br>'+
      '<label>Page title <input class="num" id="plT" style="width:100%" placeholder="optional"></label><br><br><label><input type="checkbox" id="plLb" checked> panel letters (a), (b)…</label> <label><input type="checkbox" id="plBd" checked> thin panel borders</label>',
      async()=>{ const L=LAY[$('plL').value], rows=L[0], cols=L[1], pg=PAGE[$('plP').value], dpi=+$('plD').value, sel=[].slice.call(document.querySelectorAll('.plS')).map(s=>+s.value).slice(0,rows*cols), title=$('plT').value.trim(), lab=$('plLb').checked, bd=$('plBd').checked;
        if(!sel.some(v=>v>=0)) return setStatus('Pick at least one graph for a panel.'); const W=Math.round(pg[0]/25.4*dpi), Hh=Math.round(pg[1]/25.4*dpi), pgc=document.createElement('canvas'); pgc.width=W; pgc.height=Hh; const ctx=pgc.getContext('2d'); ctx.fillStyle='#fff'; ctx.fillRect(0,0,W,Hh);
        const m=Math.round(dpi*.25), top=title?Math.round(dpi*.45):m, cw=(W-2*m)/cols, ch=(Hh-top-m)/rows, orig=activeGraphIdx; setStatus('Rendering '+sel.filter(v=>v>=0).length+' panel(s)…'); switchView('graph');
        if(title){ ctx.fillStyle='#111'; ctx.font='bold '+Math.round(dpi*.2)+'px Arial'; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText(title,W/2,top/2); }
        for(let i=0;i<sel.length;i++){ if(sel[i]<0) continue; try{ loadGraph(sel[i]); }catch(e){ continue; } await wait(260); const r=Math.floor(i/cols), c=i%cols, x=m+c*cw, y=top+r*ch, pad=Math.round(dpi*.04), aw=cw-2*pad, ah=ch-2*pad; const cv=(window.PSExport&&window.PSExport.capturePanelCanvas)?window.PSExport.capturePanelCanvas(Math.round(aw),Math.round(ah),{bg:'#ffffff'}):$('mainChart'); if(!cv||!cv.width) continue; const k=Math.min(aw/cv.width,ah/cv.height), dw=cv.width*k, dh=cv.height*k, dx=x+pad+(aw-dw)/2, dy=y+pad+(ah-dh)/2;
          ctx.fillStyle='#fff'; ctx.fillRect(dx,dy,dw,dh); ctx.drawImage(cv,dx,dy,dw,dh); if(bd){ ctx.strokeStyle='#bbb'; ctx.lineWidth=1; ctx.strokeRect(x+pad/2,y+pad/2,cw-pad,ch-pad); } if(lab){ ctx.fillStyle='#111'; ctx.font='bold '+Math.round(dpi*.17)+'px Arial'; ctx.textAlign='left'; ctx.textBaseline='top'; ctx.fillText('('+String.fromCharCode(97+i)+')',x+pad*1.6,y+pad*1.2); } }
        try{ loadGraph(orig); }catch(_){} window._psPageCanvas=pgc; const url=pgc.toDataURL('image/png');
        showStub('Page layout — '+pg[2]+', '+dpi+' dpi ('+W+' × '+Hh+' px)','<div style="text-align:center"><img src="'+url+'" style="max-width:100%;max-height:58vh;border:1px solid #8886;background:#fff"><br><br><a download="PlotStudio_page_'+$('plL').value+'.png" href="'+url+'" style="padding:6px 14px;background:#1f77b4;color:#fff;border-radius:6px;text-decoration:none">⬇ Download PNG</a></div>');
        setStatus('Page layout built: '+sel.filter(v=>v>=0).length+' panel(s) on '+pg[2]+' at '+dpi+' dpi.'); });
  });
  try{ if(typeof MENUS!=='undefined'&&MENUS.File) MENUS.File.push(['Page Layout (multi-graph figure)…',()=>{ const f=(window._psAnalysisList||[]).find(x=>x.label.indexOf('Page Layout')===0); f&&f.fn(); }]); else if(typeof MENUS!=='undefined'&&MENUS.Plot) MENUS.Plot.push(['Page Layout (multi-graph figure)…',()=>{ const f=(window._psAnalysisList||[]).find(x=>x.label.indexOf('Page Layout')===0); f&&f.fn(); }]); }catch(_){}
  if(window.PSX&&PSX.bump) PSX.bump('v93',132,'Page Layout: multi-graph figure on A4/Letter/square, 7 grids, panel letters, title, 150/300 dpi PNG');
})();
