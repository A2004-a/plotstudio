/* ===== step 118 (plan 1/20): Differentiate & Integrate Pro — 1st/2nd derivative (non-uniform spacing, optional Savitzky–Golay pre-smoothing), cumulative integral, area between X limits with optional end-point baseline, shaded graph on dual axes, results to worksheet ===== */
(function(){
  const R=window._psAnalysis, H2=window._psHelpers; if(!R||!H2) return;
  const $=id=>document.getElementById(id);
  function deriv(x,y){ const n=x.length, d=new Array(n); if(n<2) return y.map(()=>NaN);
    for(let i=0;i<n;i++){ const a=Math.max(0,i-1), b=Math.min(n-1,i+1); d[i]=(y[b]-y[a])/(x[b]-x[a]); } return d; }
  function cumInt(x,y){ const o=[0]; for(let i=1;i<x.length;i++) o.push(o[i-1]+(x[i]-x[i-1])*(y[i]+y[i-1])/2); return o; }
  function yAt(x,y,t){ for(let i=1;i<x.length;i++) if(t>=x[i-1]&&t<=x[i]){ const f=(t-x[i-1])/((x[i]-x[i-1])||1); return y[i-1]+f*(y[i]-y[i-1]); } return NaN; }
  function clip(x,y,a,b){ const px=[],py=[]; const ya=yAt(x,y,a), yb=yAt(x,y,b); if(isFinite(ya)){ px.push(a); py.push(ya); }
    for(let i=0;i<x.length;i++) if(x[i]>a&&x[i]<b){ px.push(x[i]); py.push(y[i]); } if(isFinite(yb)){ px.push(b); py.push(yb); } return {x:px,y:py}; }
  R.add('Differentiate & Integrate…',()=>{
    if(window.PSCalcUI) return window.PSCalcUI.open();
    const cur=H2.cur(), yi=cur>=0&&columns[cur].type!=='X'?cur:columns.findIndex(c=>c.type==='Y');
    showPrompt('Differentiate & Integrate',
      '<div style="display:flex;gap:10px;flex-wrap:wrap"><label>Y column <select class="num" id="diY">'+H2.opts(yi)+'</select></label><label>X column <select class="num" id="diX">'+H2.opts(H2.xcol(yi),true)+'</select></label></div><br>'+
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><label>Show <select class="num" id="diOp"><option value="d1">1st derivative</option><option value="d2">2nd derivative</option><option value="int">Cumulative integral</option><option value="all" selected>Derivative + integral</option></select></label>'+
      '<label>Pre-smooth <select class="num" id="diS"><option value="0">none</option><option value="5">Savitzky–Golay 5</option><option value="9">Savitzky–Golay 9</option><option value="15">Savitzky–Golay 15</option></select></label></div><br>'+
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><label>Area from X <input class="num" id="diA" style="width:80px" placeholder="start"></label><label>to X <input class="num" id="diB" style="width:80px" placeholder="end"></label>'+
      '<label><input type="checkbox" id="diBl"> subtract straight baseline between the limits</label></div><br><label><input type="checkbox" id="diW" checked> write X, derivative and integral columns to the worksheet</label>',
      ()=>{ const y=+$('diY').value, xi=+$('diX').value; let p=H2.xy(y,xi); if(p.x.length<3) return setStatus('Need at least 3 numeric points.');
        let idx=p.x.map((_,i)=>i).sort((a,b)=>p.x[a]-p.x[b]); let x=idx.map(i=>p.x[i]), v=idx.map(i=>p.y[i]);
        for(let i=1;i<x.length;i++) if(x[i]===x[i-1]) return setStatus('X values must be unique to differentiate or integrate.');
        const w=+$('diS').value; if(w&&v.length>w&&H2.savgol) v=H2.savgol(v,w,3);
        const op=$('diOp').value, d1=deriv(x,v), d2=deriv(x,d1), I=cumInt(x,v);
        let a=parseFloat($('diA').value), b=parseFloat($('diB').value); if(!isFinite(a)) a=x[0]; if(!isFinite(b)) b=x[x.length-1]; if(a>b){ const t=a;a=b;b=t; }
        const cl=clip(x,v,a,b); let area=0; if(cl.x.length>1){ let yy=cl.y; if($('diBl').checked){ const s=(cl.y[cl.y.length-1]-cl.y[0])/((cl.x[cl.x.length-1]-cl.x[0])||1); yy=cl.y.map((q,i)=>q-(cl.y[0]+s*(cl.x[i]-cl.x[0]))); } area=cumInt(cl.x,yy).pop(); }
        const yname=columns[y].longName||columns[y].name;
        if($('diW').checked){ const defs=[['X (sorted)',x,'X']]; if(op!=='int') defs.push([yname+' d/dx',d1]); if(op==='d2'||op==='all') defs.push([yname+' d²/dx²',d2]); if(op==='int'||op==='all') defs.push([yname+' ∫dx',I]); H2.addCols(defs); }
        const pts=(X,Y)=>X.map((q,i)=>({x:q,y:Y[i]})), ds=[{label:yname,data:pts(x,v),yAxisID:'y',borderColor:'#1f77b4',backgroundColor:'#1f77b4',showLine:true,pointRadius:0,borderWidth:2},
          {label:'Area '+(+area.toPrecision(5)),data:pts(cl.x,cl.y),yAxisID:'y',showLine:true,pointRadius:0,borderWidth:0,fill:'origin',backgroundColor:'rgba(31,119,180,.25)'}];
        if(op==='d1'||op==='all') ds.push({label:'d/dx',data:pts(x,d1),yAxisID:'y2',borderColor:'#d62728',showLine:true,pointRadius:0,borderWidth:1.6});
        if(op==='d2') ds.push({label:'d²/dx²',data:pts(x,d2),yAxisID:'y2',borderColor:'#9467bd',showLine:true,pointRadius:0,borderWidth:1.6});
        if(op==='int'||op==='all') ds.push({label:'∫ dx',data:pts(x,I),yAxisID:'y2',borderColor:'#2ca02c',borderDash:[6,4],showLine:true,pointRadius:0,borderWidth:1.6});
        switchView('graph'); try{ if(chart) chart.destroy(); }catch(_){}
        chart=new Chart($('mainChart').getContext('2d'),{type:'scatter',data:{datasets:ds},options:{responsive:true,maintainAspectRatio:false,animation:false,scales:{x:{type:'linear',title:{display:true,text:xi>=0?(columns[xi].longName||columns[xi].name):'Row'}},y:{position:'left',title:{display:true,text:yname}},y2:{position:'right',grid:{drawOnChartArea:false},title:{display:true,text:op==='int'?'∫ y dx':op==='d2'?'d²y/dx²':op==='d1'?'dy/dx':'dy/dx  /  ∫ y dx'}}}}});
        let mi=0,ma=0; d1.forEach((q,i)=>{ if(q>d1[ma]) ma=i; if(q<d1[mi]) mi=i; });
        setStatus('Area '+(+area.toPrecision(6))+' between X='+(+a.toPrecision(5))+' and '+(+b.toPrecision(5))+(w?' (smoothed, window '+w+')':'')+'; steepest rise '+(+d1[ma].toPrecision(4))+' at X='+(+x[ma].toPrecision(4))+', steepest fall '+(+d1[mi].toPrecision(4))+' at X='+(+x[mi].toPrecision(4))+'.'); });
  });
  try{ if(typeof MENUS!=='undefined'&&MENUS.Plot) MENUS.Plot.push(['Differentiate & Integrate…',()=>{ const f=(window._psAnalysisList||[]).find(x=>x.label==='Differentiate & Integrate…'); f&&f.fn(); }]); }catch(_){}
  if(window.PSX&&PSX.bump) PSX.bump('v79',118,'Differentiate & Integrate Pro: 1st/2nd derivative, cumulative integral, area between limits with baseline, shaded dual-axis graph');
})();
;
/* ===== step 119 (plan 2/20): Correlation Matrix — Pearson / Spearman / Kendall-free, p-values, stars, heatmap graph, matrix + p columns to worksheet ===== */
(function(){
  const R=window._psAnalysis, H2=window._psHelpers; if(!R||!H2) return;
  const $=id=>document.getElementById(id), esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  function lg(x){ const c=[76.18009172947146,-86.50532032941677,24.01409824083091,-1.231739572450155,0.001208650973866179,-0.000005395239384953]; let y=x,t=x+5.5; t-=(x+.5)*Math.log(t); let s=1.000000000190015; for(let j=0;j<6;j++) s+=c[j]/++y; return -t+Math.log(2.5066282746310005*s/x); }
  function bcf(x,a,b){ const FP=1e-300; let qab=a+b,qap=a+1,qam=a-1,c=1,d=1-qab*x/qap; if(Math.abs(d)<FP) d=FP; d=1/d; let h=d; for(let m=1;m<=300;m++){ const m2=2*m; let aa=m*(b-m)*x/((qam+m2)*(a+m2)); d=1+aa*d; if(Math.abs(d)<FP) d=FP; c=1+aa/c; if(Math.abs(c)<FP) c=FP; d=1/d; h*=d*c; aa=-(a+m)*(qab+m)*x/((a+m2)*(qap+m2)); d=1+aa*d; if(Math.abs(d)<FP) d=FP; c=1+aa/c; if(Math.abs(c)<FP) c=FP; d=1/d; const del=d*c; h*=del; if(Math.abs(del-1)<3e-12) break; } return h; }
  function ib(x,a,b){ if(x<=0) return 0; if(x>=1) return 1; const bt=Math.exp(lg(a+b)-lg(a)-lg(b)+a*Math.log(x)+b*Math.log(1-x)); return x<(a+1)/(a+b+2)?bt*bcf(x,a,b)/a:1-bt*bcf(1-x,b,a)/b; }
  const rank=a=>{ const o=a.map((v,i)=>[v,i]).sort((p,q)=>p[0]-q[0]), r=new Array(a.length); for(let i=0;i<o.length;){ let j=i; while(j<o.length-1&&o[j+1][0]===o[i][0]) j++; const k=(i+j)/2+1; for(let m=i;m<=j;m++) r[o[m][1]]=k; i=j+1; } return r; };
  function corr(a,b){ const n=a.length; let ma=0,mb=0; for(let i=0;i<n;i++){ ma+=a[i]; mb+=b[i]; } ma/=n; mb/=n; let sab=0,saa=0,sbb=0; for(let i=0;i<n;i++){ const u=a[i]-ma,v=b[i]-mb; sab+=u*v; saa+=u*u; sbb+=v*v; } const r=sab/Math.sqrt(saa*sbb); let p=NaN; if(n>2&&isFinite(r)){ const df=n-2, t=r*Math.sqrt(df/Math.max(1e-300,1-r*r)); p=Math.abs(r)>=1?0:ib(df/(df+t*t),df/2,.5); } return {r,p,n}; }
  const stars=p=>!(p>=0)?'':p<.001?'***':p<.01?'**':p<.05?'*':'';
  const color=r=>{ const t=Math.max(-1,Math.min(1,r)), a=Math.abs(t); return t>=0?'rgb('+Math.round(255-a*(255-178))+','+Math.round(255-a*(255-24))+','+Math.round(255-a*(255-43))+')':'rgb('+Math.round(255-a*(255-33))+','+Math.round(255-a*(255-102))+','+Math.round(255-a*(255-172))+')'; };
  R.add('Correlation Matrix (Pearson / Spearman)…',()=>{
    const sel=(typeof getSelectedYCols==='function'?getSelectedYCols():[]);
    const checks=columns.map((c,i)=>'<label style="display:block"><input type="checkbox" class="cmC" value="'+i+'"'+((sel.length?sel.indexOf(i)>=0:c.type!=='none')?' checked':'')+'> '+esc(c.name+' — '+(c.longName||c.name))+'</label>').join('');
    showPrompt('Correlation Matrix','<div style="max-height:130px;overflow:auto;border:1px solid #8884;padding:4px">'+checks+'</div><br>'+
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><label>Method <select class="num" id="cmM"><option value="p">Pearson r</option><option value="s">Spearman ρ</option></select></label><label>Missing <select class="num" id="cmP"><option value="pair">pairwise</option><option value="list">listwise</option></select></label>'+
      '<label><input type="checkbox" id="cmS" checked> stars</label><label><input type="checkbox" id="cmW" checked> write r and p to worksheet</label></div>',
      ()=>{ const cols=[].slice.call(document.querySelectorAll('.cmC')).filter(e=>e.checked).map(e=>+e.value); if(cols.length<2) return setStatus('Tick at least 2 numeric columns.');
        const spear=$('cmM').value==='s', list=$('cmP').value==='list', st=$('cmS').checked;
        const raw=cols.map(ci=>columns[ci].values.map(v=>{ const f=parseFloat(v); return isFinite(f)?f:NaN; }));
        const ok=r=>!list||raw.every(c=>!isNaN(c[r])), k=cols.length, M=[],P=[],N=[];
        for(let i=0;i<k;i++){ M.push([]);P.push([]);N.push([]); for(let j=0;j<k;j++){ const a=[],b=[]; for(let r=0;r<numRows;r++) if(ok(r)&&!isNaN(raw[i][r])&&!isNaN(raw[j][r])){ a.push(raw[i][r]); b.push(raw[j][r]); }
          if(a.length<3){ M[i].push(NaN);P[i].push(NaN);N[i].push(a.length); continue; } const c=corr(spear?rank(a):a,spear?rank(b):b); M[i].push(i===j?1:c.r); P[i].push(i===j?0:c.p); N[i].push(a.length); } }
        const names=cols.map(ci=>columns[ci].longName||columns[ci].name);
        if($('cmW').checked) H2.addCols(names.map((nm,j)=>['r: '+nm,M.map(row=>row[j]),'none']).concat(names.map((nm,j)=>['p: '+nm,P.map(row=>row[j]),'none'])));
        switchView('graph'); try{ if(chart) chart.destroy(); }catch(_){}
        chart=new Chart($('mainChart').getContext('2d'),{type:'scatter',data:{datasets:[{label:'',data:[]}]},options:{responsive:true,maintainAspectRatio:false,animation:false,plugins:{legend:{display:false},title:{display:true,text:(spear?'Spearman ρ':'Pearson r')+' correlation matrix'+(st?'   (* p<.05  ** p<.01  *** p<.001)':'')}},scales:{x:{display:false,min:0,max:1},y:{display:false,min:0,max:1}}},
          plugins:[{id:'psCorr',afterDraw(c){ const ca=c.chartArea, ctx=c.ctx, lab=Math.min(110,ca.width*.2), S=Math.min((ca.width-lab)/k,(ca.height-lab)/k), x0=ca.left+lab, y0=ca.top+lab*.2; ctx.save(); ctx.textAlign='center'; ctx.textBaseline='middle';
            const ink=getComputedStyle(document.body).color||'#222'; const sh=t=>t.length>14?t.slice(0,13)+'…':t;
            for(let i=0;i<k;i++){ ctx.fillStyle=ink; ctx.font='11px Arial'; ctx.textAlign='right'; ctx.fillText(sh(names[i]),x0-6,y0+(i+.5)*S); ctx.save(); ctx.translate(x0+(i+.5)*S,y0+k*S+8); ctx.rotate(Math.PI/4); ctx.textAlign='left'; ctx.fillText(sh(names[i]),0,0); ctx.restore();
              for(let j=0;j<k;j++){ ctx.fillStyle=isNaN(M[i][j])?'#ddd':color(M[i][j]); ctx.fillRect(x0+j*S,y0+i*S,S-1,S-1); if(!isNaN(M[i][j])){ ctx.fillStyle=Math.abs(M[i][j])>.65?'#fff':'#111'; ctx.textAlign='center'; ctx.font=Math.min(14,S/3.2)+'px Arial'; ctx.fillText(M[i][j].toFixed(2)+(st&&i!==j?stars(P[i][j]):''),x0+(j+.5)*S,y0+(i+.5)*S); } } }
            const gx=x0+k*S+14, gh=Math.min(k*S,180); for(let q=0;q<=gh;q++){ ctx.fillStyle=color(1-2*q/gh); ctx.fillRect(gx,y0+q,12,1); } ctx.fillStyle=ink; ctx.textAlign='left'; ctx.font='10px Arial'; ctx.fillText('+1',gx+16,y0+4); ctx.fillText('0',gx+16,y0+gh/2); ctx.fillText('−1',gx+16,y0+gh-2); ctx.restore(); }}]});
        let best=null; for(let i=0;i<k;i++) for(let j=i+1;j<k;j++) if(!isNaN(M[i][j])&&(!best||Math.abs(M[i][j])>Math.abs(best.r))) best={r:M[i][j],a:names[i],b:names[j],p:P[i][j]};
        setStatus((spear?'Spearman':'Pearson')+' matrix for '+k+' columns'+(best?'; strongest pair: '+best.a+' vs '+best.b+' (r = '+best.r.toFixed(3)+', p = '+(best.p<1e-4?'<0.0001':(+best.p.toPrecision(3)))+')':'')+'.'); });
  });
  try{ if(typeof MENUS!=='undefined'&&MENUS.Plot) MENUS.Plot.push(['Correlation Matrix…',()=>{ const f=(window._psAnalysisList||[]).find(x=>x.label.indexOf('Correlation Matrix')===0); f&&f.fn(); }]); }catch(_){}
  if(window.PSX&&PSX.bump) PSX.bump('v80',119,'Correlation Matrix: Pearson/Spearman, p-values, stars, heatmap with colour bar, pairwise or listwise, worksheet output');
})();
;
/* ===== step 120 (plan 3/20): PCA — correlation or covariance PCA (Jacobi eigen-solver), explained variance table with scree bars, biplot with loading arrows, scores + loadings to worksheet ===== */
(function(){
  const R=window._psAnalysis, H2=window._psHelpers; if(!R||!H2) return;
  const $=id=>document.getElementById(id), esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  function jacobi(A){ const n=A.length, V=A.map((_,i)=>A.map((_,j)=>i===j?1:0)); A=A.map(r=>r.slice());
    for(let sw=0;sw<100;sw++){ let off=0; for(let i=0;i<n;i++) for(let j=i+1;j<n;j++) off+=A[i][j]*A[i][j]; if(off<1e-22) break;
      for(let p=0;p<n-1;p++) for(let q=p+1;q<n;q++){ if(Math.abs(A[p][q])<1e-300) continue; const th=(A[q][q]-A[p][p])/(2*A[p][q]), t=Math.sign(th||1)/(Math.abs(th)+Math.sqrt(th*th+1)), c=1/Math.sqrt(t*t+1), s=t*c;
        for(let k=0;k<n;k++){ const a=A[k][p], b=A[k][q]; A[k][p]=c*a-s*b; A[k][q]=s*a+c*b; } for(let k=0;k<n;k++){ const a=A[p][k], b=A[q][k]; A[p][k]=c*a-s*b; A[q][k]=s*a+c*b; }
        for(let k=0;k<n;k++){ const a=V[k][p], b=V[k][q]; V[k][p]=c*a-s*b; V[k][q]=s*a+c*b; } } }
    const ev=A.map((r,i)=>r[i]), o=ev.map((_,i)=>i).sort((a,b)=>ev[b]-ev[a]); return {val:o.map(i=>ev[i]),vec:o.map(i=>V.map(r=>r[i]))}; }
  R.add('Principal Component Analysis (PCA)…',()=>{
    const sel=(typeof getSelectedYCols==='function'?getSelectedYCols():[]);
    const checks=columns.map((c,i)=>'<label style="display:block"><input type="checkbox" class="pcC" value="'+i+'"'+((sel.length?sel.indexOf(i)>=0:c.type==='Y')?' checked':'')+'> '+esc(c.name+' — '+(c.longName||c.name))+'</label>').join('');
    showPrompt('Principal Component Analysis','<div style="max-height:130px;overflow:auto;border:1px solid #8884;padding:4px">'+checks+'</div><br>'+
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><label>Based on <select class="num" id="pcM"><option value="cor">correlation matrix (standardised)</option><option value="cov">covariance matrix</option></select></label>'+
      '<label>Colour points by <select class="num" id="pcG"><option value="-1">(none)</option>'+columns.map((c,i)=>'<option value="'+i+'">'+esc(c.name+' — '+(c.longName||c.name))+'</option>').join('')+'</select></label>'+
      '<label><input type="checkbox" id="pcW" checked> write scores and loadings to worksheet</label></div>',
      ()=>{ const cols=[].slice.call(document.querySelectorAll('.pcC')).filter(e=>e.checked).map(e=>+e.value), k=cols.length; if(k<2) return setStatus('Tick at least 2 numeric columns.');
        const gi=+$('pcG').value, rows=[]; for(let r=0;r<numRows;r++){ const v=cols.map(ci=>parseFloat(columns[ci].values[r])); if(v.every(isFinite)) rows.push({r,v}); }
        const n=rows.length; if(n<k+1) return setStatus('Need more complete rows ('+n+') than columns ('+k+').');
        const mu=cols.map((_,j)=>rows.reduce((s,q)=>s+q.v[j],0)/n), sd=cols.map((_,j)=>Math.sqrt(rows.reduce((s,q)=>s+(q.v[j]-mu[j])**2,0)/(n-1))||1), std=$('pcM').value==='cor';
        const Z=rows.map(q=>q.v.map((x,j)=>(x-mu[j])/(std?sd[j]:1))), C=cols.map((_,a)=>cols.map((_,b)=>Z.reduce((s,z)=>s+z[a]*z[b],0)/(n-1)));
        const E=jacobi(C), tot=E.val.reduce((s,v)=>s+Math.max(0,v),0), pct=E.val.map(v=>100*Math.max(0,v)/tot);
        const sc=Z.map(z=>E.vec.map(ev=>z.reduce((s,x,j)=>s+x*ev[j],0))), names=cols.map(ci=>columns[ci].longName||columns[ci].name);
        if($('pcW').checked){ const full=(a,r)=>{ const o=new Array(numRows).fill(''); rows.forEach((q,i)=>o[q.r]=a[i]); return o; }; const m=Math.min(k,4);
          H2.addCols(Array.from({length:m},(_,c)=>['PC'+(c+1)+' score',full(sc.map(s=>s[c]))]).concat(Array.from({length:m},(_,c)=>['PC'+(c+1)+' loading',names.map((_,j)=>E.vec[c][j]),'none']))); }
        const groups={}, gl=[]; rows.forEach((q,i)=>{ const key=gi>=0?String(columns[gi].values[q.r]).trim():'data'; if(!groups[key]){ groups[key]=[]; gl.push(key); } groups[key].push({x:sc[i][0],y:sc[i][1]}); });
        const PAL=['#1f77b4','#d62728','#2ca02c','#ff7f0e','#9467bd','#8c564b','#e377c2','#17becf'];
        switchView('graph'); try{ if(chart) chart.destroy(); }catch(_){}
        const mx=__psMax(sc.map(s=>Math.hypot(s[0],s[1]))), L=E.vec.slice(0,2);
        chart=new Chart($('mainChart').getContext('2d'),{type:'scatter',data:{datasets:gl.map((g,i)=>({label:g,data:groups[g],backgroundColor:PAL[i%PAL.length]+'cc',borderColor:PAL[i%PAL.length],pointRadius:4}))},options:{responsive:true,maintainAspectRatio:false,animation:false,plugins:{title:{display:true,text:'PCA biplot ('+(std?'correlation':'covariance')+')'},legend:{display:gi>=0}},scales:{x:{type:'linear',title:{display:true,text:'PC1 ('+pct[0].toFixed(1)+'%)'}},y:{type:'linear',title:{display:true,text:'PC2 ('+pct[1].toFixed(1)+'%)'}}}},
          plugins:[{id:'psPca',afterDatasetsDraw(c){ const X=c.scales.x,Y=c.scales.y,ctx=c.ctx, sf=mx*.85/__psMax(names.map((_,j)=>Math.hypot(L[0][j],L[1][j]))||[1]), ox=X.getPixelForValue(0), oy=Y.getPixelForValue(0); ctx.save(); ctx.strokeStyle='rgba(0,0,0,.25)'; ctx.setLineDash([4,4]); ctx.beginPath(); ctx.moveTo(X.left,oy); ctx.lineTo(X.right,oy); ctx.moveTo(ox,Y.top); ctx.lineTo(ox,Y.bottom); ctx.stroke(); ctx.setLineDash([]);
            names.forEach((nm,j)=>{ const tx=X.getPixelForValue(L[0][j]*sf), ty=Y.getPixelForValue(L[1][j]*sf), a=Math.atan2(ty-oy,tx-ox); ctx.strokeStyle='#b22'; ctx.fillStyle='#b22'; ctx.lineWidth=1.5; ctx.beginPath(); ctx.moveTo(ox,oy); ctx.lineTo(tx,ty); ctx.stroke(); ctx.beginPath(); ctx.moveTo(tx,ty); ctx.lineTo(tx-9*Math.cos(a-.4),ty-9*Math.sin(a-.4)); ctx.lineTo(tx-9*Math.cos(a+.4),ty-9*Math.sin(a+.4)); ctx.fill(); ctx.font='12px Arial'; ctx.textAlign=tx>=ox?'left':'right'; ctx.fillText(nm,tx+(tx>=ox?6:-6),ty); }); ctx.restore(); }}]});
        let cum=0, rowsH=E.val.map((v,i)=>{ cum+=pct[i]; return '<tr><td>PC'+(i+1)+'</td><td>'+(+v.toPrecision(5))+'</td><td>'+pct[i].toFixed(2)+'%</td><td>'+cum.toFixed(2)+'%</td><td style="text-align:left"><span style="display:inline-block;height:9px;width:'+Math.round(pct[i]*2)+'px;background:#1f77b4"></span></td></tr>'; }).join('');
        const ld='<tr><th></th>'+E.vec.slice(0,Math.min(k,4)).map((_,c)=>'<th>PC'+(c+1)+'</th>').join('')+'</tr>'+names.map((nm,j)=>'<tr><td style="text-align:left">'+esc(nm)+'</td>'+E.vec.slice(0,Math.min(k,4)).map(v=>'<td>'+v[j].toFixed(3)+'</td>').join('')+'</tr>').join('');
        showStub('PCA — explained variance (scree) and loadings','<div style="overflow:auto;max-height:60vh;font:12px Consolas,monospace"><table style="border-collapse:collapse" cellpadding="3"><tr><th>PC</th><th>Eigenvalue</th><th>Variance</th><th>Cumulative</th><th>Scree</th></tr>'+rowsH+'</table><br><b>Loadings</b><table style="border-collapse:collapse" cellpadding="3">'+ld+'</table><p class="small">n = '+n+' complete rows. Kaiser rule (eigenvalue &gt; 1) keeps '+E.val.filter(v=>v>1).length+' component(s) on a correlation matrix.</p></div>');
        setStatus('PCA on '+k+' columns, n = '+n+': PC1 '+pct[0].toFixed(1)+'%, PC2 '+pct[1].toFixed(1)+'% (cumulative '+(pct[0]+pct[1]).toFixed(1)+'%).'); });
  });
  try{ if(typeof MENUS!=='undefined'&&MENUS.Plot) MENUS.Plot.push(['PCA Biplot…',()=>{ const f=(window._psAnalysisList||[]).find(x=>x.label.indexOf('Principal Component')===0); f&&f.fn(); }]); }catch(_){}
  if(window.PSX&&PSX.bump) PSX.bump('v81',120,'PCA: correlation/covariance, scree table, loadings, biplot with arrows, group colours, scores to worksheet');
})();
;
/* ===== step 121 (plan 4/20): Nonlinear Fit Pro — 4PL dose-response, Gaussian, Lorentzian, pseudo-Voigt, Boltzmann, logistic growth, Gompertz, Weibull, exp. decay; Levenberg–Marquardt with auto start values, SE, R², AICc, optional 1/σ² weights, curve + residuals ===== */
(function(){
  const R=window._psAnalysis, H2=window._psHelpers; if(!R||!H2) return;
  const $=id=>document.getElementById(id), esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const S=(a)=>({mn:__psMin(a),mx:__psMax(a)});
  const M={
    p4:{n:'4PL dose-response  d+(a−d)/(1+(x/c)^b)',P:['a (bottom)','b (slope)','c (EC50)','d (top)'],f:(p,x)=>p[3]+(p[0]-p[3])/(1+Math.pow(Math.max(x,1e-300)/p[2],p[1])),g:(x,y)=>{ const s=S(y), xm=x.slice().sort((a,b)=>a-b)[x.length>>1]; return [s.mn,1,Math.abs(xm)||1,s.mx]; }},
    gau:{n:'Gaussian  y0+A·exp(−(x−xc)²/2w²)',P:['y0','A','xc','w'],f:(p,x)=>p[0]+p[1]*Math.exp(-Math.pow(x-p[2],2)/(2*p[3]*p[3])),g:(x,y)=>{ const s=S(y),i=y.indexOf(s.mx),sx=S(x); return [s.mn,s.mx-s.mn,x[i],(sx.mx-sx.mn)/6||1]; }},
    lor:{n:'Lorentzian  y0+A·w²/((x−xc)²+w²)',P:['y0','A','xc','w'],f:(p,x)=>p[0]+p[1]*p[3]*p[3]/((x-p[2])**2+p[3]*p[3]),g:(x,y)=>{ const s=S(y),i=y.indexOf(s.mx),sx=S(x); return [s.mn,s.mx-s.mn,x[i],(sx.mx-sx.mn)/10||1]; }},
    pv:{n:'Pseudo-Voigt  y0+A[m·L+(1−m)·G]',P:['y0','A','xc','w','m (0–1)'],f:(p,x)=>{ const m=Math.min(1,Math.max(0,p[4])), d=(x-p[2])**2, w2=p[3]*p[3]; return p[0]+p[1]*(m*w2/(d+w2)+(1-m)*Math.exp(-d/(2*w2))); },g:(x,y)=>{ const s=S(y),i=y.indexOf(s.mx),sx=S(x); return [s.mn,s.mx-s.mn,x[i],(sx.mx-sx.mn)/8||1,.5]; }},
    bol:{n:'Boltzmann sigmoid  A2+(A1−A2)/(1+e^((x−x0)/dx))',P:['A1','A2','x0','dx'],f:(p,x)=>p[1]+(p[0]-p[1])/(1+Math.exp(Math.max(-700,Math.min(700,(x-p[2])/p[3])))),g:(x,y)=>{ const s=S(y),sx=S(x); return [y[0],y[y.length-1],(sx.mx+sx.mn)/2,(sx.mx-sx.mn)/10||1]; }},
    lgs:{n:'Logistic growth  K/(1+e^(−r(x−x0)))',P:['K','r','x0'],f:(p,x)=>p[0]/(1+Math.exp(Math.max(-700,Math.min(700,-p[1]*(x-p[2]))))),g:(x,y)=>{ const s=S(y),sx=S(x); return [s.mx*1.05,4/((sx.mx-sx.mn)||1),(sx.mx+sx.mn)/2]; }},
    gom:{n:'Gompertz  a·exp(−b·e^(−c·x))',P:['a','b','c'],f:(p,x)=>p[0]*Math.exp(-p[1]*Math.exp(Math.max(-700,Math.min(700,-p[2]*x)))),g:(x,y)=>{ const s=S(y),sx=S(x); return [s.mx*1.05,2,3/((sx.mx-sx.mn)||1)]; }},
    wei:{n:'Weibull CDF  a(1−exp(−(x/b)^c))',P:['a','b','c'],f:(p,x)=>p[0]*(1-Math.exp(-Math.pow(Math.max(x,0)/p[1],p[2]))),g:(x,y)=>{ const s=S(y),sx=S(x); return [s.mx*1.05,(sx.mx+sx.mn)/2||1,1.5]; }},
    exd:{n:'Exponential decay  y0+A·e^(−x/t)',P:['y0','A','t'],f:(p,x)=>p[0]+p[1]*Math.exp(-x/p[2]),g:(x,y)=>{ const s=S(y),sx=S(x); return [y[y.length-1],y[0]-y[y.length-1],(sx.mx-sx.mn)/3||1]; }}
  };
  function solve(A,b){ return window.psSolveLinearSys?window.psSolveLinearSys(A,b):null; }
  function inv(A){ return window.psInvertSymMatrix?window.psInvertSymMatrix(A):null; }
  function lm(f,x,y,w,p0,opts){
    if(typeof window.psLevenbergMarquardt==='function'){
      const r=window.psLevenbergMarquardt(f,p0,x,y,Object.assign({weights:w},opts||{}));
      return {p:r.p,sse:r.sse,it:r.iterations,A:r.normalFree,atBound:r.atBound,freeIdx:r.freeIdx};
    }
    return {p:p0.slice(),sse:Infinity,it:0,A:[]};
  }
  window._psNL={lm:lm,solve:solve,inv:inv};
  const parseBnd=(s,len)=>String(s||'').split(',').map(v=>{ const t=v.trim(); if(!t) return NaN; const n=parseFloat(t); return isFinite(n)?n:NaN; }).slice(0,len);
  R.add('Nonlinear Fit Pro (4PL, Gaussian, Lorentzian, Voigt…)…',()=>{
    const cur=H2.cur(), yi=cur>=0&&columns[cur].type!=='X'?cur:columns.findIndex(c=>c.type==='Y');
    showPrompt('Nonlinear Fit Pro','<div style="display:flex;gap:10px;flex-wrap:wrap"><label>Y <select class="num" id="nfY">'+H2.opts(yi)+'</select></label><label>X <select class="num" id="nfX">'+H2.opts(H2.xcol(yi),true)+'</select></label><label>σ column (optional) <select class="num" id="nfE"><option value="-1">(none — unweighted)</option>'+H2.opts(-2)+'</select></label></div><br>'+
      '<label>Model <select class="num" id="nfM">'+Object.keys(M).map(k=>'<option value="'+k+'">'+esc(M[k].n)+'</option>').join('')+'</select></label><br><br>'+
      '<label>Start values (optional, comma separated) <input class="num" id="nfS" style="width:100%" placeholder="auto"></label><br><br>'+
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><label>Lower bounds <input class="num" id="nfLo" style="width:100%" placeholder="e.g. 0, , 0"></label><label>Upper bounds <input class="num" id="nfHi" style="width:100%" placeholder="e.g. , 10, 1"></label></div><br>'+
      '<label><input type="checkbox" id="nfAnc" checked> anchor parameter box on graph</label> <label><input type="checkbox" id="nfC" checked> write fitted curve</label> <label><input type="checkbox" id="nfR" checked> write residuals</label>',
      ()=>{ const y=+$('nfY').value, xi=+$('nfX').value, ei=+$('nfE').value, m=M[$('nfM').value], pr=H2.xy(y,xi); if(pr.x.length<m.P.length+1) return setStatus('Need at least '+(m.P.length+1)+' points for this model.');
        const w=pr.rows.map(r=>{ if(ei<0) return 1; const s=parseFloat(columns[ei].values[r]); return s>0?1/(s*s):1; }); let p0=m.g(pr.x,pr.y); const sv=$('nfS').value.split(',').map(parseFloat); if(sv.length===p0.length&&sv.every(isFinite)) p0=sv;
        const lo=parseBnd($('nfLo').value,m.P.length), hi=parseBnd($('nfHi').value,m.P.length);
        if(m===M.pv){ if(!isFinite(lo[4])) lo[4]=0; if(!isFinite(hi[4])) hi[4]=1; }
        let best=null; const sx=S(pr.x);
        const seeds=[1,.5,2,.2,5].map((s,i)=>p0.map((v,j)=>{ let x0=(i===0||m.P[j].indexOf('m (')===0)?v:v*s; if(isFinite(lo[j])&&x0<lo[j]) x0=lo[j]; if(isFinite(hi[j])&&x0>hi[j]) x0=hi[j]; return x0; }));
        if(typeof window.psFitMultiStart==='function'){
          const r=window.psFitMultiStart(m.f,seeds,pr.x,pr.y,{weights:ei>=0?w:null,lower:lo,upper:hi,maxIter:400});
          best={p:r.p,sse:r.sse,A:r.normalFree,freeIdx:r.freeIdx,atBound:r.atBound};
        } else {
          seeds.forEach(st=>{ try{ const r=lm(m.f,pr.x,pr.y,w,st,{lower:lo,upper:hi}); if(!best||r.sse<best.sse) best=r; }catch(_){} });
        }
        if(!best||!isFinite(best.sse)) return setStatus('Fit failed — try different start values or bounds.');
        const n=pr.x.length,k=m.P.length, fIdx=(Array.isArray(best.freeIdx)&&best.freeIdx.length)?best.freeIdx:null, kFree=fIdx?fIdx.length:k, df=Math.max(1,n-kFree), mse=best.sse/df, cov=inv(best.A), se=m.P.map(()=>NaN);
        if(cov){ (fIdx||m.P.map((_,i)=>i)).forEach((pj,fi)=>{ if(cov[fi]&&cov[fi][fi]>=0) se[pj]=Math.sqrt(cov[fi][fi]*mse); }); }
        const resU=pr.x.map((x,i)=>pr.y[i]-m.f(best.p,x)), ssU=resU.reduce((s,v)=>s+v*v,0), my=pr.y.reduce((s,v)=>s+v,0)/n, sstU=pr.y.reduce((s,v)=>s+(v-my)**2,0)||1;
        const r2=1-ssU/sstU, ar2=1-(1-r2)*(n-1)/df, rmseU=Math.sqrt(ssU/df), aic=n*Math.log(best.sse/n+1e-300)+2*k, aicc=n-k-1>0?(aic+2*k*(k+1)/(n-k-1)):NaN;
        const cx=[],cy=[]; for(let i=0;i<300;i++){ const xx=sx.mn+(sx.mx-sx.mn)*i/299; cx.push(xx); cy.push(m.f(best.p,xx)); }
        if(window.psPauseLivePlot) window.psPauseLivePlot(1800);
        const defs=[]; if($('nfC').checked){ defs.push(['Fit X',cx,'X'],['Fit Y',cy]); } if($('nfR').checked){ const o=new Array(numRows).fill(''); pr.rows.forEach((r,i)=>o[r]=resU[i]); defs.push(['Residual',o,'none']); } if(defs.length) H2.addCols(defs);
        switchView('graph'); try{ if(chart) chart.destroy(); }catch(_){}
        const predictFn=x=>m.f(best.p,x);
        chart=new Chart($('mainChart').getContext('2d'),{type:'scatter',data:{datasets:[{label:columns[y].longName||columns[y].name,data:pr.x.map((x,i)=>({x,y:pr.y[i]})),backgroundColor:'#1f77b4',pointRadius:4},{label:m.n.split('  ')[0]+' fit (R² = '+r2.toFixed(4)+')',data:cx.map((x,i)=>({x,y:cy[i]})),showLine:true,pointRadius:0,borderColor:'#d62728',borderWidth:2.2,_isDynamicFit:true,_fitFn:predictFn,_fitN:300}]},options:{responsive:true,maintainAspectRatio:false,animation:false,scales:{x:{type:'linear',title:{display:true,text:xi>=0?(columns[xi].longName||columns[xi].name):'Row'}},y:{type:'linear',title:{display:true,text:columns[y].longName||columns[y].name}}}}});
        chart._psProtected=true;
        window._lastFit={xs:pr.x,ys:pr.y,ws:ei>=0?w:null,predictFn,type:$('nfM').value,modelLabel:m.n.split('  ')[0],r2,paramNames:m.P.map(p=>p.split(' ')[0]),params:best.p.slice(),se,kFree:k,stats:{n,k,dof:df,ssRes:ssU,ssResW:best.sse,r2,adjR2:ar2,rmse:rmseU,chi2Red:mse,aic,aicc}};
        window._lastFitModel={f:m.f,p:best.p.slice()};
        if(window.psRenderInlineResiduals) window.psRenderInlineResiduals(window._lastFit);
        if($('nfAnc')&&$('nfAnc').checked&&typeof window.psAddStatBox==='function'&&typeof window.psFormatAnchorBoxText==='function'){
          window.psAddStatBox(window.psFormatAnchorBoxText(window._lastFit),{fontSize:10.5});
        }
        if(window._psSyncLiveSig) window._psSyncLiveSig();
        const rows=m.P.map((nm,i)=>'<tr><td style="text-align:left">'+esc(nm)+'</td><td>'+(+best.p[i].toPrecision(6))+'</td><td>± '+(isFinite(se[i])?(+se[i].toPrecision(3)):'n/a')+'</td></tr>').join('');
        showStub('Nonlinear fit — '+m.n.split('  ')[0],'<div style="font:12px Consolas,monospace"><table cellpadding="4" style="border-collapse:collapse"><tr><th>Parameter</th><th>Value</th><th>SE</th></tr>'+rows+'</table><br>n = '+n+', df = '+df+'<br>R² = '+r2.toFixed(5)+', adj. R² = '+ar2.toFixed(5)+'<br>χ²_red = '+mse.toPrecision(4)+', RMSE = '+rmseU.toPrecision(4)+'<br>AICc = '+(isFinite(aicc)?aicc.toFixed(2):'n/a')+(ei>=0?'<br>weighted by 1/σ²':'')+'<br><canvas id="nfResidCv" width="360" height="120" style="margin-top:8px;border:1px solid #cbd5e1;border-radius:3px;width:100%;height:120px;display:block"></canvas></div>');
        setTimeout(()=>{
          const nfc=document.getElementById('nfResidCv');
          if(!nfc) return;
          const nctx=nfc.getContext('2d'), NW=nfc.width, NH=nfc.height, pdL=34, pdR=8, pdT=8, pdB=16, pw=NW-pdL-pdR, ph=NH-pdT-pdB;
          const xlo=__psMin(pr.x), xhi=__psMax(pr.x), xrg=(xhi-xlo)||1, rmx=Math.max(rmseU*2.2,__psMax(resU.map(Math.abs)),1e-12);
          nctx.clearRect(0,0,NW,NH); nctx.fillStyle='#f8fafc'; nctx.fillRect(0,0,NW,NH);
          nctx.strokeStyle='#94a3b8'; nctx.setLineDash([4,3]); const y0=pdT+ph/2; nctx.beginPath(); nctx.moveTo(pdL,y0); nctx.lineTo(pdL+pw,y0); nctx.stroke(); nctx.setLineDash([]);
          nctx.fillStyle='#1f6feb'; pr.x.forEach((xv,i)=>{ const px=pdL+((xv-xlo)/xrg)*pw, py=pdT+((rmx-resU[i])/(2*rmx))*ph; nctx.beginPath(); nctx.arc(px,py,2.8,0,Math.PI*2); nctx.fill(); });
          nctx.fillStyle='#334155'; nctx.font='9.5px Consolas,monospace'; nctx.fillText('Residuals',pdL+4,pdT+10);
        }, 40);
        setStatus(m.n.split('  ')[0]+' fit: R² = '+r2.toFixed(4)+', '+m.P.map((nm,i)=>nm.split(' ')[0]+' = '+(+best.p[i].toPrecision(4))).join(', ')+'.'); });
  });
  try{ if(typeof MENUS!=='undefined'&&MENUS.Plot) MENUS.Plot.push(['Nonlinear Fit Pro…',()=>{ const f=(window._psAnalysisList||[]).find(x=>x.label.indexOf('Nonlinear Fit Pro')===0); f&&f.fn(); }]); }catch(_){}
  if(window.PSX&&PSX.bump) PSX.bump('v82',121,'Nonlinear Fit Pro: 4PL, Gaussian, Lorentzian, pseudo-Voigt, Boltzmann, logistic, Gompertz, Weibull, exp. decay; LM, SE, R², AICc, weights');
})();
;
/* ===== step 122 (plan 5/20): Multi-Peak Fit — 1–6 Gaussian / Lorentzian / pseudo-Voigt peaks on a constant or linear baseline; automatic peak seeding; LM fit; per-peak centre, height, FWHM, area, % area with SE; shaded components + residual panel data ===== */
(function(){
  const R=window._psAnalysis, H2=window._psHelpers, NL=window._psNL; if(!R||!H2||!NL) return;
  const $=id=>document.getElementById(id), esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const PAL=['#d62728','#2ca02c','#ff7f0e','#9467bd','#8c564b','#e377c2'];
  const np=sh=>sh==='pv'?4:3;
  function pk(sh,q,x){ const A=q[0],c=q[1],w=Math.abs(q[2])||1e-9, d2=(x-c)*(x-c); if(sh==='g') return A*Math.exp(-d2/(2*w*w)); if(sh==='l') return A*w*w/(d2+w*w); const m=Math.min(1,Math.max(0,q[3])); return A*(m*w*w/(d2+w*w)+(1-m)*Math.exp(-d2/(2*w*w))); }
  const area=(sh,q)=>{ const A=q[0],w=Math.abs(q[2]); if(sh==='g') return A*w*Math.sqrt(2*Math.PI); if(sh==='l') return A*Math.PI*w; const m=Math.min(1,Math.max(0,q[3])); return A*w*(m*Math.PI+(1-m)*Math.sqrt(2*Math.PI)); };
  const fwhm=(sh,q)=>{ const w=Math.abs(q[2]); if(sh==='g') return 2.3548*w; if(sh==='l') return 2*w; const m=Math.min(1,Math.max(0,q[3])); return m*2*w+(1-m)*2.3548*w; };
  function seeds(x,y,N){ const n=y.length, sm=y.map((_,i)=>{ let s=0,c=0; for(let j=Math.max(0,i-2);j<=Math.min(n-1,i+2);j++){ s+=y[j]; c++; } return s/c; }), mn=__psMin(sm), c=[]; for(let i=1;i<n-1;i++) if(sm[i]>=sm[i-1]&&sm[i]>sm[i+1]) c.push(i);
    c.sort((a,b)=>sm[b]-sm[a]); const rng=__psMax(x)-__psMin(x), out=[]; c.forEach(i=>{ if(out.length<N&&out.every(j=>Math.abs(x[i]-x[j])>rng/(3*N+3))) out.push(i); }); while(out.length<N){ out.push(Math.round((out.length+1)*n/(N+1))); }
    return out.sort((a,b)=>x[a]-x[b]).map(i=>({A:Math.max(sm[i]-mn,1e-9),c:x[i],w:rng/(6*N+2)})); }
  R.add('Multi-Peak Fit (Gaussian / Lorentzian / Voigt)…',()=>{
    const cur=H2.cur(), yi=cur>=0&&columns[cur].type!=='X'?cur:columns.findIndex(c=>c.type==='Y');
    showPrompt('Multi-Peak Fit','<div style="display:flex;gap:10px;flex-wrap:wrap"><label>Y <select class="num" id="mpY">'+H2.opts(yi)+'</select></label><label>X <select class="num" id="mpX">'+H2.opts(H2.xcol(yi),true)+'</select></label></div><br>'+
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><label>Peaks <select class="num" id="mpN">'+[1,2,3,4,5,6].map(n=>'<option'+(n===2?' selected':'')+'>'+n+'</option>').join('')+'</select></label><label>Shape <select class="num" id="mpS"><option value="g">Gaussian</option><option value="l">Lorentzian</option><option value="pv">pseudo-Voigt</option></select></label><label>Baseline <select class="num" id="mpB"><option value="c">constant</option><option value="l">linear</option><option value="n">none (0)</option></select></label></div><br>'+
      '<label>Peak centres (optional, comma separated) <input class="num" id="mpC" style="width:100%" placeholder="auto-detect"></label><br><br><label><input type="checkbox" id="mpW" checked> write peak table and fitted curves to worksheet</label>',
      ()=>{ const N=+$('mpN').value, sh=$('mpS').value, bl=$('mpB').value, y=+$('mpY').value, xi=+$('mpX').value; let pr=H2.xy(y,xi); const nb=bl==='l'?2:bl==='c'?1:0, k=nb+N*np(sh); if(pr.x.length<k+2) return setStatus('Need at least '+(k+2)+' points for '+N+' peak(s).');
        const o=pr.x.map((_,i)=>i).sort((a,b)=>pr.x[a]-pr.x[b]), x=o.map(i=>pr.x[i]), v=o.map(i=>pr.y[i]); let sd=seeds(x,v,N); const uc=$('mpC').value.split(',').map(parseFloat).filter(isFinite); if(uc.length===N) sd=sd.map((s,i)=>{ const j=x.reduce((b,q,ix)=>Math.abs(q-uc[i])<Math.abs(x[b]-uc[i])?ix:b,0); return {A:Math.max(v[j]-__psMin(v),1e-9),c:uc[i],w:s.w}; });
        const f=(p,xx)=>{ let s=bl==='l'?p[0]+p[1]*xx:bl==='c'?p[0]:0; for(let j=0;j<N;j++) s+=pk(sh,p.slice(nb+j*np(sh),nb+(j+1)*np(sh)),xx); return s; };
        const p0=[]; if(bl!=='n') p0.push(__psMin(v)); if(bl==='l') p0.push(0); sd.forEach(s=>{ p0.push(s.A,s.c,s.w); if(sh==='pv') p0.push(.5); });
        const wt=x.map(()=>1); let best; try{ best=NL.lm(f,x,v,wt,p0); }catch(e){ return setStatus('Fit failed: '+e.message); } if(!best||!isFinite(best.sse)) return setStatus('Fit failed — try specifying peak centres.');
        const n=x.length, df=Math.max(1,n-k), mse=best.sse/df, cov=NL.inv(best.A), se=cov?cov.map((r,i)=>Math.sqrt(Math.max(0,r[i]*mse))):p0.map(()=>NaN), my=v.reduce((s,q)=>s+q,0)/n, r2=1-best.sse/(v.reduce((s,q)=>s+(q-my)*(q-my),0)||1);
        const base=xx=>bl==='l'?best.p[0]+best.p[1]*xx:bl==='c'?best.p[0]:0, P=[]; for(let j=0;j<N;j++) P.push({ p:best.p.slice(nb+j*np(sh),nb+(j+1)*np(sh)), cIdx:nb+j*np(sh)+1 });
        P.sort((a,b)=>a.p[1]-b.p[1]); const ord=P.map(q=>q.p), ar2=ord.map(q=>area(sh,q)), tot=ar2.reduce((s,q)=>s+Math.abs(q),0)||1;
        const cx=[]; const mn=x[0], mx=x[n-1]; for(let i=0;i<400;i++) cx.push(mn+(mx-mn)*i/399);
        const tot_=cx.map(xx=>f(best.p,xx)), comps=ord.map(q=>cx.map(xx=>base(xx)+pk(sh,q,xx)));
        if($('mpW').checked){ const defs=[['Peak #',ord.map((_,i)=>i+1),'none'],['Centre',ord.map(q=>q[1]),'none'],['Height',ord.map(q=>q[0]),'none'],['FWHM',ord.map(q=>fwhm(sh,q)),'none'],['Area',ar2,'none'],['Area %',ar2.map(a=>100*Math.abs(a)/tot),'none'],['Fit X',cx,'X'],['Fit total',tot_]]; comps.forEach((c,i)=>defs.push(['Peak '+(i+1),c])); defs.push(['Residual',v.map((q,i)=>q-f(best.p,x[i])),'none']); H2.addCols(defs); }
        switchView('graph'); try{ if(chart) chart.destroy(); }catch(_){}
        const ds=[{label:columns[y].longName||columns[y].name,data:x.map((q,i)=>({x:q,y:v[i]})),backgroundColor:'#1f77b4',pointRadius:3.5},{label:'Fit (R² = '+r2.toFixed(4)+')',data:cx.map((q,i)=>({x:q,y:tot_[i]})),showLine:true,pointRadius:0,borderColor:'#111',borderWidth:2.2}];
        comps.forEach((c,i)=>ds.push({label:'Peak '+(i+1),data:cx.map((q,j)=>({x:q,y:c[j]})),showLine:true,pointRadius:0,borderWidth:1,borderColor:PAL[i%6],backgroundColor:PAL[i%6]+'33',fill:{target:{value:bl==='n'?0:Math.min(base(mn),base(mx))}}}));
        chart=new Chart($('mainChart').getContext('2d'),{type:'scatter',data:{datasets:ds},options:{responsive:true,maintainAspectRatio:false,animation:false,scales:{x:{type:'linear',title:{display:true,text:xi>=0?(columns[xi].longName||columns[xi].name):'Row'}},y:{type:'linear',title:{display:true,text:columns[y].longName||columns[y].name}}}}});
        const rows=ord.map((q,i)=>{ const ci=P[i].cIdx; return '<tr><td>'+(i+1)+'</td><td>'+(+q[1].toPrecision(6))+' ± '+(isFinite(se[ci])?(+se[ci].toPrecision(2)):'n/a')+'</td><td>'+(+q[0].toPrecision(5))+'</td><td>'+(+fwhm(sh,q).toPrecision(5))+'</td><td>'+(+ar2[i].toPrecision(5))+'</td><td>'+(100*Math.abs(ar2[i])/tot).toFixed(1)+'%</td></tr>'; }).join('');
        showStub('Multi-peak fit — '+N+' × '+({g:'Gaussian',l:'Lorentzian',pv:'pseudo-Voigt'})[sh],'<div style="font:12px Consolas,monospace"><table cellpadding="4" style="border-collapse:collapse"><tr><th>#</th><th>Centre (± SE)</th><th>Height</th><th>FWHM</th><th>Area</th><th>Area %</th></tr>'+rows+'</table><br>R² = '+r2.toFixed(5)+', RMSE = '+Math.sqrt(mse).toPrecision(4)+', n = '+n+', parameters = '+k+'<br>Centre SE: '+P.map(o=>{ const i=o.cIdx; return (+best.p[i].toPrecision(5))+' ± '+(isFinite(se[i])?(+se[i].toPrecision(2)):'n/a'); }).join(' | ')+'</div>');
        setStatus('Multi-peak fit: '+N+' peak(s), R² = '+r2.toFixed(4)+'; centres '+ord.map(q=>+q[1].toPrecision(5)).join(', ')+'.'); });
  });
  try{ if(typeof MENUS!=='undefined'&&MENUS.Plot) MENUS.Plot.push(['Multi-Peak Fit…',()=>{ const f=(window._psAnalysisList||[]).find(x=>x.label.indexOf('Multi-Peak Fit')===0); f&&f.fn(); }]); }catch(_){}
  if(window.PSX&&PSX.bump) PSX.bump('v83',122,'Multi-Peak Fit: 1-6 Gaussian/Lorentzian/Voigt peaks, auto seeding, baseline, centre/height/FWHM/area/% table, shaded components');
})();
;
/* ===== step 123 (plan 6/20): Regression Diagnostics — polynomial fit (deg 1–5) with 4-panel diagnostic graph (residuals vs fitted, normal Q-Q, scale-location, leverage with Cook's D), Durbin–Watson, Jarque–Bera, influential points, columns to worksheet ===== */
(function(){
  const R=window._psAnalysis, H2=window._psHelpers, NL=window._psNL; if(!R||!H2||!NL) return;
  const $=id=>document.getElementById(id);
  function probit(p){ const q=p<.5?p:1-p, t=Math.sqrt(-2*Math.log(q)), z=t-(2.515517+.802853*t+.010328*t*t)/(1+1.432788*t+.189269*t*t+.001308*t*t*t); return p<.5?-z:z; }
  function panel(ctx,b,title,xs,ys,o){ o=o||{}; const fin=xs.map((v,i)=>isFinite(v)&&isFinite(ys[i])); let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity; xs.forEach((v,i)=>{ if(!fin[i]) return; x0=Math.min(x0,v); x1=Math.max(x1,v); y0=Math.min(y0,ys[i]); y1=Math.max(y1,ys[i]); }); if(o.yMin!==undefined) y0=Math.min(y0,o.yMin); if(o.sq){ x0=y0=Math.min(x0,y0); x1=y1=Math.max(x1,y1); } const px=(x1-x0)*.06||1, py=(y1-y0)*.08||1; x0-=px; x1+=px; y0-=py; y1+=py;
    const X=v=>b.x+30+(v-x0)/(x1-x0)*(b.w-40), Y=v=>b.y+22+(1-(v-y0)/(y1-y0))*(b.h-48); ctx.save(); ctx.strokeStyle='#8886'; ctx.lineWidth=1; ctx.strokeRect(b.x+30,b.y+22,b.w-40,b.h-48); ctx.fillStyle=getComputedStyle(document.body).color||'#222'; ctx.font='bold 12px Arial'; ctx.textAlign='center'; ctx.fillText(title,b.x+30+(b.w-40)/2,b.y+14); ctx.font='10px Arial'; ctx.fillText(o.xl||'',b.x+30+(b.w-40)/2,b.y+b.h-4); ctx.save(); ctx.translate(b.x+9,b.y+22+(b.h-48)/2); ctx.rotate(-Math.PI/2); ctx.fillText(o.yl||'',0,0); ctx.restore();
    ctx.textAlign='right'; [y0+py,(y0+y1)/2,y1-py].forEach(v=>{ ctx.fillText((+v.toPrecision(2))+'',b.x+28,Y(v)+3); }); ctx.textAlign='center'; [x0+px,(x0+x1)/2,x1-px].forEach(v=>{ ctx.fillText((+v.toPrecision(3))+'',X(v),b.y+b.h-14); });
    if(o.hline!==undefined){ ctx.strokeStyle='#999'; ctx.setLineDash([5,4]); ctx.beginPath(); ctx.moveTo(X(x0),Y(o.hline)); ctx.lineTo(X(x1),Y(o.hline)); ctx.stroke(); ctx.setLineDash([]); } if(o.diag){ ctx.strokeStyle='#d62728'; ctx.beginPath(); ctx.moveTo(X(x0),Y(x0)); ctx.lineTo(X(x1),Y(x1)); ctx.stroke(); }
    xs.forEach((v,i)=>{ if(!fin[i]) return; ctx.fillStyle=o.hot&&o.hot[i]?'#d62728':'#1f77b4'; ctx.beginPath(); ctx.arc(X(v),Y(ys[i]),o.hot&&o.hot[i]?4.5:3,0,6.2832); ctx.fill(); if(o.hot&&o.hot[i]){ ctx.fillStyle='#d62728'; ctx.textAlign='left'; ctx.fillText('#'+(i+1),X(v)+6,Y(ys[i])-4); } }); ctx.restore(); }
  R.add('Regression Diagnostics (4-panel)…',()=>{
    const cur=H2.cur(), yi=cur>=0&&columns[cur].type!=='X'?cur:columns.findIndex(c=>c.type==='Y');
    showPrompt('Regression Diagnostics','<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><label>Y <select class="num" id="rdY">'+H2.opts(yi)+'</select></label><label>X <select class="num" id="rdX">'+H2.opts(H2.xcol(yi),true)+'</select></label><label>Polynomial degree <select class="num" id="rdD">'+[1,2,3,4,5].map(d=>'<option>'+d+'</option>').join('')+'</select></label></div><br><label><input type="checkbox" id="rdW" checked> write fitted, residual, studentised residual, leverage and Cook\'s D to worksheet</label>',
      ()=>{ const y=+$('rdY').value, xi=+$('rdX').value, d=+$('rdD').value, pr=H2.xy(y,xi), n=pr.x.length, k=d+1; if(n<k+3) return setStatus('Need at least '+(k+3)+' points.');
        const mx=pr.x.reduce((s,v)=>s+v,0)/n, sx=Math.sqrt(pr.x.reduce((s,v)=>s+(v-mx)*(v-mx),0)/(n-1))||1, Z=pr.x.map(v=>{ const t=(v-mx)/sx; return Array.from({length:k},(_,j)=>Math.pow(t,j)); });
        const A=Array.from({length:k},(_,a)=>Array.from({length:k},(_,b)=>Z.reduce((s,r)=>s+r[a]*r[b],0))), bv=Array.from({length:k},(_,a)=>Z.reduce((s,r,i)=>s+r[a]*pr.y[i],0)), beta=NL.solve(A,bv), Ai=NL.inv(A); if(!beta||!Ai) return setStatus('Singular design — lower the degree.');
        const fit=Z.map(r=>r.reduce((s,v,j)=>s+v*beta[j],0)), res=pr.y.map((v,i)=>v-fit[i]), sse=res.reduce((s,v)=>s+v*v,0), s2=sse/(n-k), h=Z.map(r=>{ let q=0; for(let a=0;a<k;a++) for(let b=0;b<k;b++) q+=r[a]*Ai[a][b]*r[b]; return q; });
        const sr=res.map((e,i)=>e/Math.sqrt(s2*Math.max(1e-12,1-h[i]))), cook=sr.map((r,i)=>r*r*h[i]/(k*Math.max(1e-12,1-h[i]))), thr=4/n, my=pr.y.reduce((s,v)=>s+v,0)/n, r2=1-sse/(pr.y.reduce((s,v)=>s+(v-my)*(v-my),0)||1);
        let dwn=0; for(let i=1;i<n;i++) dwn+=(res[i]-res[i-1])**2; const dw=dwn/(sse||1), m3=res.reduce((s,v)=>s+v**3,0)/n, m4=res.reduce((s,v)=>s+v**4,0)/n, v2=sse/n, sk=m3/Math.pow(v2,1.5), ku=m4/(v2*v2), jb=n/6*(sk*sk+(ku-3)**2/4), jbp=Math.exp(-jb/2);
        const hot=cook.map((c,i)=>c>thr||Math.abs(sr[i])>3);
        if($('rdW').checked){ const o=a=>{ const t=new Array(numRows).fill(''); pr.rows.forEach((r,i)=>t[r]=a[i]); return t; }; H2.addCols([['Fitted',o(fit),'none'],['Residual',o(res),'none'],['Studentised resid.',o(sr),'none'],['Leverage',o(h),'none'],["Cook's D",o(cook),'none']]); }
        switchView('graph'); try{ if(chart) chart.destroy(); }catch(_){}
        const ord=sr.map((v,i)=>i).sort((a,b)=>sr[a]-sr[b]), qx=new Array(n), qy=new Array(n); ord.forEach((i,r)=>{ qx[i]=probit((r+1-.375)/(n+.25)); qy[i]=sr[i]; });
        chart=new Chart($('mainChart').getContext('2d'),{type:'scatter',data:{datasets:[{label:'',data:[]}]},options:{responsive:true,maintainAspectRatio:false,animation:false,plugins:{legend:{display:false}},scales:{x:{display:false},y:{display:false}}},
          plugins:[{id:'psDiag',afterDraw(c){ const ca=c.chartArea, ctx=c.ctx, w=ca.width/2, hh=ca.height/2, B=(i,j)=>({x:ca.left+i*w,y:ca.top+j*hh,w:w,h:hh});
            panel(ctx,B(0,0),'Residuals vs fitted',fit,res,{hline:0,xl:'fitted',yl:'residual',hot}); panel(ctx,B(1,0),'Normal Q-Q (studentised)',qx,qy,{diag:1,sq:1,xl:'theoretical quantiles',yl:'studentised residual',hot}); panel(ctx,B(0,1),'Scale-location',fit,sr.map(v=>Math.sqrt(Math.abs(v))),{xl:'fitted',yl:'√|studentised residual|',yMin:0,hot}); panel(ctx,B(1,1),'Leverage vs studentised residual',h,sr,{hline:0,xl:'leverage',yl:'studentised residual',hot}); }}]});
        const inf=hot.map((q,i)=>q?i+1:0).filter(Boolean);
        setStatus('Degree-'+d+' fit: R² = '+r2.toFixed(4)+', Durbin–Watson = '+dw.toFixed(2)+(dw<1.5?' (positive autocorrelation?)':dw>2.5?' (negative autocorrelation?)':' (≈ independent)')+', Jarque–Bera p = '+(jbp<1e-4?'<0.0001':jbp.toFixed(3))+(jbp<.05?' (residuals non-normal)':'')+'; influential points (red): '+(inf.length?inf.slice(0,12).join(', ')+(inf.length>12?'…':''):'none')+'.'); });
  });
  try{ if(typeof MENUS!=='undefined'&&MENUS.Plot) MENUS.Plot.push(['Regression Diagnostics…',()=>{ const f=(window._psAnalysisList||[]).find(x=>x.label.indexOf('Regression Diagnostics')===0); f&&f.fn(); }]); }catch(_){}
  if(window.PSX&&PSX.bump) PSX.bump('v84',123,'Regression Diagnostics: 4-panel residual / Q-Q / scale-location / leverage graph, Durbin-Watson, Jarque-Bera, Cook\'s D, studentised residuals');
})();
;
/* ===== step 124 + Pro Step 6/10: Persistent Dual Screen & Data Cursors (C1 / C2 ΔX, ΔY, Slope, Distance, ∫dx & Point Stepping / Masking) ===== */
(function(){
  const R=window._psAnalysis, H2=window._psHelpers;
  const $=id=>document.getElementById(id);
  const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const fmt=v=>isFinite(v)?(Math.abs(v)>=1e5||(Math.abs(v)>0&&Math.abs(v)<1e-3)?v.toExponential(3):String(+Number(v).toPrecision(6))):'–';
  const st=window._psDR={
    on:false, mode:'snap', activeSlot:0,
    cursors:[null, null], hover:null, pins:[], free:false, dragSlot:null, suppressClickUntil:0
  };
  let box=null, bound=null, dragHud=null;

  function relPos(c, e){
    const r=c.canvas.getBoundingClientRect();
    const kx=r.width?c.canvas.width/r.width:1, ky=r.height?c.canvas.height/r.height:1;
    const dpr=c.currentDevicePixelRatio||1;
    return { x:(e.clientX-r.left)*(kx/dpr), y:(e.clientY-r.top)*(ky/dpr) };
  }
  function isDataSeries(c, di){
    const ds=c&&c.data&&c.data.datasets&&c.data.datasets[di];
    return !!(ds && c.isDatasetVisible(di) && !ds._isDynamicFit && !ds._psBand && !/^(Trend|Fit|Custom fit|95% )/.test(ds.label||''));
  }
  function pointDataAt(c, di, j){
    const ds=c.data.datasets[di]; if(!ds||!ds.data||j<0||j>=ds.data.length) return null;
    const raw=ds.data[j]; if(raw===null||raw===undefined) return null;
    const xs=c.scales&&c.scales.x, ys=c.scales&&(ds.yAxisID&&c.scales[ds.yAxisID]||c.scales.y);
    let xv, yv, xlab='';
    if(typeof raw==='object'&&raw.x!==undefined){ xv=+raw.x; yv=+raw.y; }
    else {
      const lbl=c.data.labels&&c.data.labels[j];
      xlab=lbl!==undefined?String(lbl):'';
      const n=parseFloat(lbl);
      xv=(xs&&xs.type!=='category'&&isFinite(n))?n:j;
      yv=+raw;
    }
    if(!isFinite(yv)) return null;
    const rIdx=typeof window._psRowIdxOfPoint==='function'?window._psRowIdxOfPoint(c, di, j):-1;
    const meta=c.getDatasetMeta(di), el=meta&&meta.data&&meta.data[j];
    const px=(el&&isFinite(el.x))?el.x:(xs&&xs.getPixelForValue?xs.getPixelForValue(window._psFwdAxisVal?window._psFwdAxisVal('x',xv,c):xv):NaN);
    const py=(el&&isFinite(el.y))?el.y:(ys&&ys.getPixelForValue?ys.getPixelForValue(window._psFwdAxisVal?window._psFwdAxisVal(ds.yAxisID||'y',yv,c):yv):NaN);
    return { x:xv, y:yv, dsIdx:di, ptIdx:j, rowIdx:rIdx, label:ds.label||('Y'+(di+1)), xlab, px, py, free:false };
  }
  function nearestSnap(c, mx, my, restrictDs){
    let best=null;
    (c.data.datasets||[]).forEach((ds, di)=>{
      if(!isDataSeries(c, di)) return;
      if(restrictDs!==undefined&&restrictDs!==null&&di!==restrictDs) return;
      const m=c.getDatasetMeta(di);
      (m&&m.data||[]).forEach((el, j)=>{
        if(!el||el.skip||!isFinite(el.x)||!isFinite(el.y)) return;
        const d=Math.hypot(el.x-mx, el.y-my);
        if(!best||d<best.d){
          const q=pointDataAt(c, di, j);
          if(q) best=Object.assign({d}, q);
        }
      });
    });
    return best;
  }
  function freeAt(c, mx, my){
    const sx=c.scales&&c.scales.x, sy=c.scales&&c.scales.y;
    if(!sx||!sy||sx.type==='category'||sy.type==='category') return null;
    const tx=sx.getValueForPixel?sx.getValueForPixel(mx):NaN;
    const ty=sy.getValueForPixel?sy.getValueForPixel(my):NaN;
    if(!isFinite(tx)||!isFinite(ty)) return null;
    const x=window.PS83?PS83.inv('x', tx, c):tx;
    const y=window.PS83?PS83.inv('y', ty, c):ty;
    return { x, y, dsIdx:-1, ptIdx:-1, rowIdx:-1, label:'Screen Cursor', xlab:'', px:mx, py:my, free:true };
  }
  function pointFromEvent(c, e){
    if(!c||!c.chartArea) return null;
    const ca=c.chartArea, pos=relPos(c, e);
    if(pos.x<ca.left||pos.x>ca.right||pos.y<ca.top||pos.y>ca.bottom) return null;
    const useFree=st.free||st.mode==='free'||st.mode==='ruler';
    const wantFree=(e.shiftKey)?!useFree:useFree;
    if(wantFree){ const f=freeAt(c, pos.x, pos.y); if(f) return f; }
    return nearestSnap(c, pos.x, pos.y) || freeAt(c, pos.x, pos.y);
  }
  function resolvePixel(c, cur){
    if(!c||!cur||!c.scales||!c.scales.x||!c.scales.y) return {px:NaN, py:NaN};
    if(!cur.free&&cur.dsIdx>=0&&c.data.datasets[cur.dsIdx]){
      const ds=c.data.datasets[cur.dsIdx];
      let matchIdx=cur.ptIdx;
      if(cur.rowIdx>=0 && typeof window._psRowIdxOfPoint==='function'){
        const len=(ds.data||[]).length;
        if(matchIdx<0||matchIdx>=len||window._psRowIdxOfPoint(c, cur.dsIdx, matchIdx)!==cur.rowIdx){
          let found=-1;
          for(let k=0;k<len;k++) if(window._psRowIdxOfPoint(c, cur.dsIdx, k)===cur.rowIdx){ found=k; break; }
          if(found>=0) matchIdx=found;
        }
      }
      if(matchIdx>=0&&matchIdx<(ds.data||[]).length){
        const pt=pointDataAt(c, cur.dsIdx, matchIdx);
        if(pt&&isFinite(pt.px)&&isFinite(pt.py)){
          cur.x=pt.x; cur.y=pt.y; cur.ptIdx=pt.ptIdx; cur.rowIdx=pt.rowIdx; cur.label=pt.label; cur.xlab=pt.xlab;
          return {px:pt.px, py:pt.py};
        }
      }
    }
    const xs=c.scales.x, ds=cur.dsIdx>=0?c.data.datasets[cur.dsIdx]:null;
    const ys=(ds&&ds.yAxisID&&c.scales[ds.yAxisID])||c.scales.y;
    const tx=xs.type==='category'?cur.x:(window._psFwdAxisVal?window._psFwdAxisVal('x',cur.x,c):cur.x);
    const ty=ys.type==='category'?cur.y:(window._psFwdAxisVal?window._psFwdAxisVal((ds&&ds.yAxisID)||'y',cur.y,c):cur.y);
    return { px: xs.getPixelForValue(tx), py: ys.getPixelForValue(ty) };
  }
  function spanStats(c, c1, c2){
    if(!c||!c1||!c2) return null;
    const dx=c2.x-c1.x, dy=c2.y-c1.y;
    const lo=Math.min(c1.x, c2.x), hi=Math.max(c1.x, c2.x);
    const di=(c1.dsIdx>=0&&isDataSeries(c,c1.dsIdx))?c1.dsIdx:((c2.dsIdx>=0&&isDataSeries(c,c2.dsIdx))?c2.dsIdx:0);
    let area=NaN, nSpan=0; const rowsInSpan=[];
    if(isDataSeries(c, di)){
      const ds=c.data.datasets[di], pts=[];
      for(let j=0;j<(ds.data||[]).length;j++){
        const q=pointDataAt(c, di, j);
        if(q&&isFinite(q.x)&&isFinite(q.y)&&q.x>=lo-1e-12&&q.x<=hi+1e-12){
          pts.push(q);
          if(q.rowIdx>=0) rowsInSpan.push(q.rowIdx);
        }
      }
      pts.sort((a,b)=>a.x-b.x);
      nSpan=pts.length;
      if(pts.length>=2){
        let a=0; for(let k=1;k<pts.length;k++) a+=0.5*(pts[k].x-pts[k-1].x)*(pts[k].y+pts[k-1].y);
        area=a;
      }
    }
    return { dx, dy, slope: dx===0?NaN:dy/dx, dist: Math.hypot(dx, dy), area, nSpan, rowsInSpan };
  }
  function seedCursors(){
    const c=window.chart; if(!c||!c.data||!c.data.datasets) return;
    if(st.cursors[0]&&st.cursors[1]) return;
    for(let di=0;di<c.data.datasets.length;di++){
      if(!isDataSeries(c, di)) continue;
      const n=(c.data.datasets[di].data||[]).length;
      if(n>=2){
        const i0=Math.floor(n*0.25), i1=Math.min(n-1, Math.max(i0+1, Math.floor(n*0.75)));
        if(!st.cursors[0]) st.cursors[0]=pointDataAt(c, di, i0);
        if(!st.cursors[1]) st.cursors[1]=pointDataAt(c, di, i1);
        return;
      }
      if(n===1&&!st.cursors[0]){ st.cursors[0]=pointDataAt(c, di, 0); return; }
    }
  }
  function syncLegacyPins(){
    st.pins = st.cursors.filter(Boolean).map(q=>({x:q.x,y:q.y,label:q.label||'',px:q.px,py:q.py}));
  }
  function stepActive(deltaIdx){
    const c=window.chart; if(!c||!st.on) return;
    let cur=st.cursors[st.activeSlot];
    if(!cur||cur.free||cur.dsIdx<0){
      const di=(c.data.datasets||[]).findIndex((_,i)=>isDataSeries(c,i));
      if(di<0) return;
      cur=pointDataAt(c, di, 0);
      if(!cur) return;
    }
    const ds=c.data.datasets[cur.dsIdx], len=(ds&&ds.data&&ds.data.length)||0;
    if(!len) return;
    const nj=Math.max(0, Math.min(len-1, cur.ptIdx+deltaIdx));
    const next=pointDataAt(c, cur.dsIdx, nj);
    if(next){ st.cursors[st.activeSlot]=next; syncLegacyPins(); refresh(); redraw(); }
  }
  function switchSeries(dir){
    const c=window.chart; if(!c||!st.on) return;
    const vis=[]; (c.data.datasets||[]).forEach((_,di)=>{ if(isDataSeries(c,di)) vis.push(di); });
    if(!vis.length) return;
    const cur=st.cursors[st.activeSlot];
    const at=cur?vis.indexOf(cur.dsIdx):0;
    const nd=vis[(Math.max(0,at)+dir+vis.length)%vis.length];
    const targetX=cur?cur.x:undefined;
    let best=null;
    const ds=c.data.datasets[nd];
    for(let j=0;j<(ds.data||[]).length;j++){
      const q=pointDataAt(c, nd, j); if(!q) continue;
      const d=targetX===undefined?0:Math.abs(q.x-targetX);
      if(!best||d<best._dx){ best=Object.assign({_dx:d}, q); }
    }
    if(best){ delete best._dx; st.cursors[st.activeSlot]=best; syncLegacyPins(); refresh(); redraw(); }
  }
  function hitTestHandle(px, py){
    const c=window.chart; if(!st.on||!c) return null;
    for(let k=1;k>=0;k--){
      const cur=st.cursors[k]; if(!cur) continue;
      const p=resolvePixel(c, cur);
      if(isFinite(p.px)&&isFinite(p.py)){
        if(Math.hypot(p.px-px, p.py-py)<=13 || Math.abs(p.px-px)<=7) return k;
      }
    }
    return null;
  }
  function ensureBox(){
    if(box && box.isConnected) return box;
    box=document.createElement('div');
    box.id='psDRBox';
    box.innerHTML=
      '<div id="psDRHead"><span id="psDRTitle">⌖ Dual Cursors</span><button type="button" id="psDRClose" title="Close (Esc)">✕</button></div>'+
      '<div id="psDRBody"></div>';
    document.body.appendChild(box);
    const hd=$('psDRHead');
    hd.addEventListener('mousedown', e=>{
      if(e.target===$('psDRClose')) return;
      const r=box.getBoundingClientRect();
      dragHud={dx:e.clientX-r.left, dy:e.clientY-r.top};
      box.style.right='auto'; box.style.bottom='auto';
      box.style.left=r.left+'px'; box.style.top=r.top+'px';
    });
    window.addEventListener('mousemove', e=>{
      if(!dragHud||!box) return;
      box.style.left=Math.max(4,Math.min(innerWidth-box.offsetWidth-4, e.clientX-dragHud.dx))+'px';
      box.style.top=Math.max(28,Math.min(innerHeight-box.offsetHeight-4, e.clientY-dragHud.dy))+'px';
    });
    window.addEventListener('mouseup', ()=>{ dragHud=null; });
    $('psDRClose').onclick=()=>stop();
    box.addEventListener('click', ev=>{
      const a=ev.target&&ev.target.getAttribute&&ev.target.getAttribute('data-a');
      if(!a) return;
      if(a==='s0'||a==='s1'){ st.activeSlot=a==='s1'?1:0; refresh(); redraw(); return; }
      if(a==='mode'){ st.free=!st.free; st.mode=st.free?'free':'snap'; refresh(); redraw(); return; }
      if(a==='swap'){ const t=st.cursors[0]; st.cursors[0]=st.cursors[1]; st.cursors[1]=t; syncLegacyPins(); refresh(); redraw(); return; }
      if(a==='clr'){ st.cursors=[null,null]; syncLegacyPins(); refresh(); redraw(); return; }
      if(a==='stepL'){ stepActive(-1); return; }
      if(a==='stepR'){ stepActive(1); return; }
      if(a==='maskpt'){
        const cur=st.cursors[st.activeSlot];
        if(cur&&cur.rowIdx>=0&&typeof window._psApplyRowMaskSet==='function'){
          window._psApplyRowMaskSet([cur.rowIdx], 'mask', 'cursor C'+(st.activeSlot+1));
        } else if(window.setStatus) setStatus('Active cursor must be snapped to a data row to mask it.');
        return;
      }
      if(a==='maskspan'){
        const sp=spanStats(window.chart, st.cursors[0], st.cursors[1]);
        if(sp&&sp.rowsInSpan.length&&typeof window._psApplyRowMaskSet==='function'){
          window._psApplyRowMaskSet(sp.rowsInSpan, 'mask', 'cursor span C1..C2');
        } else if(window.setStatus) setStatus('Set both C1 & C2 on numeric points to mask a span.');
        return;
      }
      if(a==='pinbox'){
        const c1=st.cursors[0], c2=st.cursors[1], sp=spanStats(window.chart, c1, c2);
        if(!c1||!c2||!sp) return window.setStatus&&setStatus('Place both C1 and C2 to pin a ΔX/ΔY readout box.');
        const txt=`C1=(${fmt(c1.x)}, ${fmt(c1.y)})\nC2=(${fmt(c2.x)}, ${fmt(c2.y)})\nΔX = ${fmt(sp.dx)}   ΔY = ${fmt(sp.dy)}\nSlope = ${fmt(sp.slope)}${isFinite(sp.area)?`\n∫y dx = ${fmt(sp.area)} (n=${sp.nSpan})`:''}`;
        if(typeof window.psAddStatBox==='function'){
          window.psAddStatBox(txt, { fontSize: 10.5 });
          window.setStatus&&setStatus('Pinned ΔX/ΔY cursor readout box onto graph.');
        }
        return;
      }
      if(a==='copy'){
        const lines=st.cursors.map((q,i)=>q?`C${i+1}\t${q.label||''}\t${fmt(q.x)}\t${fmt(q.y)}`:null).filter(Boolean);
        const sp=spanStats(window.chart, st.cursors[0], st.cursors[1]);
        if(sp) lines.push(`Δ\t-\t${fmt(sp.dx)}\t${fmt(sp.dy)}\tslope=${fmt(sp.slope)}${isFinite(sp.area)?'\tarea='+fmt(sp.area):''}`);
        const txt=lines.join('\n')||(st.hover?`${fmt(st.hover.x)}\t${fmt(st.hover.y)}`:'');
        if(txt&&navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(()=>window.setStatus&&setStatus('Cursor measurements copied.'),()=>window.setStatus&&setStatus('Clipboard blocked.'));
        return;
      }
      if(a==='ws'){
        const valid=st.cursors.filter(Boolean);
        if(!valid.length) return window.setStatus&&setStatus('Place C1 / C2 first.');
        const cols=[['Cursor',valid.map((_,i)=>'C'+(i+1)),'none'],['Cursor X',valid.map(q=>q.x),'X'],['Cursor Y',valid.map(q=>q.y),'Y']];
        const sp=spanStats(window.chart, st.cursors[0], st.cursors[1]);
        if(sp) cols.push(['Delta (ΔX, ΔY, Slope, Area)',[sp.dx, sp.dy, sp.slope, sp.area],'none']);
        if(H2&&H2.addCols) H2.addCols(cols,'Cursor coordinates & deltas written to worksheet.');
      }
    });
    return box;
  }
  function refresh(){
    if(!box) return;
    const tEl=$('psDRTitle'), bEl=$('psDRBody'); if(!tEl||!bEl) return;
    const isFree=st.free||st.mode==='free'||st.mode==='ruler';
    tEl.textContent=st.mode==='ruler'?'⌖ Ruler (ΔX / ΔY)':(isFree?'⌖ Screen Cursors':'⌖ Data Cursors');
    const c1=st.cursors[0], c2=st.cursors[1], h=st.hover;
    const p2=(c1&&c2)?c2:(c1&&h&&h!==c1?h:null);
    const sp=(c1&&p2)?spanStats(window.chart, c1, p2):null;
    const fmtCur=(q, idx)=>{
      const act=st.activeSlot===idx;
      const cls=idx===0?'c1':'c2';
      const tag=idx===0?'C1':'C2';
      return `<div class="ps-dr-cur ${cls}${act?' active':''}" data-a="s${idx}">`
        +`<span class="ps-dr-badge ${cls}" data-a="s${idx}">${tag}</span>`
        +(q ? `<span class="ps-dr-vals" data-a="s${idx}">(${esc(q.xlab||fmt(q.x))}, ${fmt(q.y)})${q.rowIdx>=0?` <small>#${q.rowIdx+1}</small>`:''}</span>`
            : `<span class="ps-dr-dim" data-a="s${idx}">click graph to place</span>`)
        +`</div>`;
    };
    const deltaHtml = sp
      ? `<div class="ps-dr-delta">`
          +`<div><span>ΔX</span><b>${fmt(sp.dx)}</b></div>`
          +`<div><span>ΔY</span><b>${fmt(sp.dy)}</b></div>`
          +`<div><span>Slope</span><b>${fmt(sp.slope)}</b></div>`
          +`<div><span>Dist</span><b>${fmt(sp.dist)}</b></div>`
          +(isFinite(sp.area)?`<div><span>∫Y dx</span><b>${fmt(sp.area)}</b></div><div><span>Pts</span><b>${sp.nSpan}</b></div>`:'')
        +`</div>`
      : `<div class="ps-dr-hint">Click to pin C1 &amp; C2 · Drag handles · Arrows step points</div>`;
    const hHtml = h
      ? `<div class="ps-dr-hover">${esc((h.label||'').slice(0,22))}: X=${esc(h.xlab||fmt(h.x))}, Y=${fmt(h.y)}</div>`
      : '';
    bEl.innerHTML=fmtCur(c1,0)+fmtCur(c2,1)+deltaHtml+hHtml
      +`<div class="ps-dr-btns">`
        +`<button type="button" class="btn" data-a="stepL" title="Step active cursor left (←)">◀</button>`
        +`<button type="button" class="btn" data-a="stepR" title="Step active cursor right (→)">▶</button>`
        +`<button type="button" class="btn" data-a="mode">${isFree?'Free (Screen)':'Snap (Data)'}</button>`
        +`<button type="button" class="btn" data-a="swap" title="Swap C1 & C2">C1↔C2</button>`
        +`<button type="button" class="btn" data-a="maskpt" title="Mask active cursor row">⊘ Mask Pt</button>`
        +`<button type="button" class="btn" data-a="maskspan" title="Mask all rows between C1 and C2">⊘ Span</button>`
        +`<button type="button" class="btn" data-a="pinbox" title="Pin ΔX/ΔY summary box onto canvas">Pin Δ</button>`
        +`<button type="button" class="btn" data-a="copy">Copy</button>`
        +`<button type="button" class="btn" data-a="ws">Sheet</button>`
        +`<button type="button" class="btn" data-a="clr">Clear</button>`
      +`</div>`;
  }
  function redraw(){ try{ if(window.chart) window.chart.draw(); }catch(_){} }
  function bind(){
    const cv=$('mainChart'); if(!cv||bound===cv) return;
    if(bound){
      bound.removeEventListener('mousedown', md);
      bound.removeEventListener('mousemove', mv);
      bound.removeEventListener('click', ck);
      bound.removeEventListener('contextmenu', cm);
    }
    bound=cv;
    cv.addEventListener('mousedown', md);
    cv.addEventListener('mousemove', mv);
    cv.addEventListener('click', ck);
    cv.addEventListener('contextmenu', cm);
  }
  window.addEventListener('mouseup', ()=>{
    if(st.dragSlot!==null){
      st.dragSlot=null;
      st.suppressClickUntil=Date.now()+180;
      const cv=$('mainChart'); if(cv) cv.style.cursor='';
    }
  });
  window.addEventListener('keydown', e=>{
    if(!st.on) return;
    const tag=(document.activeElement&&document.activeElement.tagName)||'';
    if(/^(INPUT|TEXTAREA|SELECT)$/.test(tag)) return;
    const vg=$('view-graph'); if(!vg||!vg.classList.contains('active')) return;
    if(e.key==='Escape'){ stop(); if(window._psSetTool) window._psSetTool(null); return; }
    if(e.key==='ArrowLeft'){ e.preventDefault(); stepActive(-1); }
    else if(e.key==='ArrowRight'){ e.preventDefault(); stepActive(1); }
    else if(e.key==='ArrowUp'){ e.preventDefault(); switchSeries(-1); }
    else if(e.key==='ArrowDown'){ e.preventDefault(); switchSeries(1); }
    else if(e.key==='Tab'){ e.preventDefault(); st.activeSlot=st.activeSlot?0:1; refresh(); redraw(); }
  });
  function md(e){
    if(!st.on||!window.chart||e.button!==0) return;
    const p=relPos(window.chart, e);
    const slot=hitTestHandle(p.x, p.y);
    if(slot!==null){
      st.dragSlot=slot; st.activeSlot=slot;
      e.preventDefault(); e.stopPropagation();
      const cv=$('mainChart'); if(cv) cv.style.cursor='ew-resize';
      refresh(); redraw();
    }
  }
  function mv(e){
    if(!st.on||!window.chart) return;
    if(st.dragSlot!==null){
      const q=pointFromEvent(window.chart, e);
      if(q){ st.cursors[st.dragSlot]=q; st.hover=q; syncLegacyPins(); refresh(); redraw(); }
      return;
    }
    const q=pointFromEvent(window.chart, e);
    st.hover=q;
    if(q&&st.mode==='free'&&window.setStatus) setStatus('Screen Reader — X='+fmt(q.x)+'   Y='+fmt(q.y));
    refresh(); redraw();
  }
  function ck(e){
    if(!st.on||!window.chart) return;
    if(Date.now()<st.suppressClickUntil) return;
    if(['maskpts','selector','boxzoom','pan','roi','arrow','rect','ellipse','polyline'].includes(window._psTool)) return;
    const q=pointFromEvent(window.chart, e); if(!q) return;
    st.cursors[st.activeSlot]=q;
    if(st.activeSlot===0 && !st.cursors[1]) st.activeSlot=1;
    syncLegacyPins(); refresh(); redraw();
    if(st.mode==='free' && navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(fmt(q.x)+', '+fmt(q.y)).then(()=>window.setStatus&&setStatus('Copied ('+fmt(q.x)+', '+fmt(q.y)+')'),()=>{});
    }
  }
  function cm(e){
    if(!st.on||window._psTool==='polyline') return;
    if(e.altKey){ e.preventDefault(); st.cursors[st.activeSlot]=null; syncLegacyPins(); refresh(); redraw(); }
  }
  function open(opts){
    opts=opts||{};
    if(opts.toggleIfOpen && st.on){ stop(); return; }
    if(typeof window.switchView==='function') window.switchView('graph');
    if(!window.chart && typeof window.plotGraph==='function') window.plotGraph();
    if(!window.chart){ window.setStatus&&setStatus('Plot a graph first to use Data & Screen Cursors.'); return; }
    if(opts.mode){ st.mode=opts.mode; st.free=(opts.mode==='free'||opts.mode==='ruler'); }
    if(opts.clearPins){ st.cursors=[null,null]; st.activeSlot=0; }
    else if(opts.mode==='snap') seedCursors();
    st.on=true; st.hover=null;
    bind(); ensureBox(); syncLegacyPins(); refresh(); redraw();
    const qb=document.getElementById('psQuickCurBtn'); if(qb) qb.classList.add('on');
    if(window._psSetTool) window._psSetTool(opts.mode==='free'?'screen':(opts.mode==='ruler'?'ruler':'reader'));
    if(window.setStatus) setStatus('Dual Cursors ready: click or drag C1 & C2 handles (arrow keys step points, Esc closes).');
  }
  function stop(){
    st.on=false; st.hover=null; st.dragSlot=null;
    if(box){ box.remove(); box=null; }
    const qb=document.getElementById('psQuickCurBtn'); if(qb) qb.classList.remove('on');
    redraw();
    if(['reader','screen','ruler'].includes(window._psTool) && window._psSetTool) window._psSetTool(null);
    if(window.setStatus) setStatus('Cursors closed.');
  }
  function pinPoint(slot, di, j){
    const c=window.chart; if(!c) return;
    const q=pointDataAt(c, di, j); if(!q) return;
    open({ mode:'snap' });
    st.cursors[slot?1:0]=q; st.activeSlot=slot?1:0;
    syncLegacyPins(); refresh(); redraw();
  }
  const plugin={
    id:'psDataReader',
    afterDatasetsDraw(c){
      if(!st.on||!c||!c.canvas||c.canvas.id!=='mainChart'||window._psSkipSelectionHandles) return;
      const ctx=c.ctx, ca=c.chartArea; if(!ca) return;
      const dark=window._psEffectiveDark?window._psEffectiveDark():(document.body.getAttribute('data-theme')==='dark');
      const col1=dark?'#2dd4bf':'#0f766e', col2=dark?'#fbbf24':'#d97706';
      ctx.save();
      ctx.beginPath(); ctx.rect(ca.left, ca.top, ca.right-ca.left, ca.bottom-ca.top); ctx.clip();
      const c1=st.cursors[0], c2=st.cursors[1];
      const p1=c1?resolvePixel(c, c1):null, p2=c2?resolvePixel(c, c2):null;
      const ok1=p1&&isFinite(p1.px)&&isFinite(p1.py), ok2=p2&&isFinite(p2.px)&&isFinite(p2.py);
      if(ok1&&ok2){
        const lx=Math.min(p1.px, p2.px), rw=Math.abs(p2.px-p1.px);
        ctx.fillStyle=dark?'rgba(45,212,191,0.08)':'rgba(15,118,110,0.07)';
        ctx.fillRect(lx, ca.top, rw, ca.bottom-ca.top);
        ctx.strokeStyle=dark?'rgba(226,232,240,0.45)':'rgba(30,41,59,0.35)';
        ctx.lineWidth=1.1; ctx.setLineDash([4,3]);
        ctx.beginPath(); ctx.moveTo(p1.px, p1.py); ctx.lineTo(p2.px, p1.py); ctx.lineTo(p2.px, p2.py); ctx.stroke();
        ctx.strokeStyle=dark?'rgba(248,113,113,0.75)':'rgba(185,28,28,0.65)';
        ctx.beginPath(); ctx.moveTo(p1.px, p1.py); ctx.lineTo(p2.px, p2.py); ctx.stroke();
        ctx.setLineDash([]);
      }
      if(st.hover&&isFinite(st.hover.px)&&isFinite(st.hover.py)&&st.dragSlot===null){
        ctx.strokeStyle=dark?'rgba(148,163,184,0.45)':'rgba(100,116,139,0.42)';
        ctx.lineWidth=1; ctx.setLineDash([3,3]);
        ctx.beginPath(); ctx.moveTo(st.hover.px, ca.top); ctx.lineTo(st.hover.px, ca.bottom);
        ctx.moveTo(ca.left, st.hover.py); ctx.lineTo(ca.right, st.hover.py); ctx.stroke();
        ctx.setLineDash([]);
      }
      [[ok1?p1:null, col1, 'C1', 0], [ok2?p2:null, col2, 'C2', 1]].forEach(([pt, col, lbl, idx])=>{
        if(!pt) return;
        const active=st.activeSlot===idx;
        ctx.strokeStyle=col; ctx.lineWidth=active?1.8:1.3; ctx.setLineDash([5,3]);
        ctx.beginPath(); ctx.moveTo(pt.px, ca.top); ctx.lineTo(pt.px, ca.bottom);
        ctx.moveTo(ca.left, pt.py); ctx.lineTo(ca.right, pt.py); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle=dark?'#0f172a':'#ffffff';
        ctx.beginPath(); ctx.arc(pt.px, pt.py, 5.5, 0, Math.PI*2); ctx.fill();
        ctx.strokeStyle=col; ctx.lineWidth=2; ctx.stroke();
        ctx.fillStyle=col;
        ctx.fillRect(pt.px-10, ca.top+2, 20, 14);
        ctx.fillStyle=dark?'#0f172a':'#ffffff';
        ctx.font='bold 10px sans-serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
        ctx.fillText(lbl, pt.px, ca.top+9);
      });
      ctx.restore();
    }
  };
  window.__libsReady&&window.__libsReady.then(ok=>{ if(ok&&window.Chart) Chart.register(plugin); });
  if(R&&R.add){
    R.add('Data Reader & Dual ΔX/ΔY Cursors…', ()=>open({ mode:'snap' }));
  }
  try{ if(typeof MENUS!=='undefined'&&MENUS.Plot) MENUS.Plot.push(['Data Reader & Dual ΔX/ΔY Cursors…', ()=>open({ mode:'snap' })]); }catch(_){}
  window._psCursors={ open, close:stop, toggle:(o)=>st.on?stop():open(o), isOpen:()=>st.on, pinPoint, stepActive, hitTestHandle, getState:()=>st };
  if(window.PSX&&PSX.bump) PSX.bump('v85',124,'Persistent Dual C1/C2 Screen & Data Cursors with ΔX/ΔY/Slope/Integral, arrow stepping & point/span masking');
})();