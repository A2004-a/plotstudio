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
          best={p:r.p,sse:r.sse,A:r.normalFree};
        } else {
          seeds.forEach(st=>{ try{ const r=lm(m.f,pr.x,pr.y,w,st,{lower:lo,upper:hi}); if(!best||r.sse<best.sse) best=r; }catch(_){} });
        }
        if(!best||!isFinite(best.sse)) return setStatus('Fit failed — try different start values or bounds.');
        const n=pr.x.length,k=m.P.length,df=Math.max(1,n-k), mse=best.sse/df, cov=inv(best.A), se=cov?cov.map((r,i)=>Math.sqrt(Math.max(0,r[i]*mse))):m.P.map(()=>NaN);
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
        const base=xx=>bl==='l'?best.p[0]+best.p[1]*xx:bl==='c'?best.p[0]:0, P=[]; for(let j=0;j<N;j++) P.push(best.p.slice(nb+j*np(sh),nb+(j+1)*np(sh))); const ar=P.map(q=>area(sh,q)), tot=ar.reduce((s,q)=>s+Math.abs(q),0)||1;
        P.sort((a,b)=>a[1]-b[1]); const ord=P.map(q=>q); const ar2=ord.map(q=>area(sh,q));
        const cx=[]; const mn=x[0], mx=x[n-1]; for(let i=0;i<400;i++) cx.push(mn+(mx-mn)*i/399);
        const tot_=cx.map(xx=>f(best.p,xx)), comps=ord.map(q=>cx.map(xx=>base(xx)+pk(sh,q,xx)));
        if($('mpW').checked){ const defs=[['Peak #',ord.map((_,i)=>i+1),'none'],['Centre',ord.map(q=>q[1]),'none'],['Height',ord.map(q=>q[0]),'none'],['FWHM',ord.map(q=>fwhm(sh,q)),'none'],['Area',ar2,'none'],['Area %',ar2.map(a=>100*Math.abs(a)/tot),'none'],['Fit X',cx,'X'],['Fit total',tot_]]; comps.forEach((c,i)=>defs.push(['Peak '+(i+1),c])); defs.push(['Residual',v.map((q,i)=>q-f(best.p,x[i])),'none']); H2.addCols(defs); }
        switchView('graph'); try{ if(chart) chart.destroy(); }catch(_){}
        const ds=[{label:columns[y].longName||columns[y].name,data:x.map((q,i)=>({x:q,y:v[i]})),backgroundColor:'#1f77b4',pointRadius:3.5},{label:'Fit (R² = '+r2.toFixed(4)+')',data:cx.map((q,i)=>({x:q,y:tot_[i]})),showLine:true,pointRadius:0,borderColor:'#111',borderWidth:2.2}];
        comps.forEach((c,i)=>ds.push({label:'Peak '+(i+1),data:cx.map((q,j)=>({x:q,y:c[j]})),showLine:true,pointRadius:0,borderWidth:1,borderColor:PAL[i%6],backgroundColor:PAL[i%6]+'33',fill:{target:{value:bl==='n'?0:Math.min(base(mn),base(mx))}}}));
        chart=new Chart($('mainChart').getContext('2d'),{type:'scatter',data:{datasets:ds},options:{responsive:true,maintainAspectRatio:false,animation:false,scales:{x:{type:'linear',title:{display:true,text:xi>=0?(columns[xi].longName||columns[xi].name):'Row'}},y:{type:'linear',title:{display:true,text:columns[y].longName||columns[y].name}}}}});
        const rows=ord.map((q,i)=>'<tr><td>'+(i+1)+'</td><td>'+(+q[1].toPrecision(6))+'</td><td>'+(+q[0].toPrecision(5))+'</td><td>'+(+fwhm(sh,q).toPrecision(5))+'</td><td>'+(+ar2[i].toPrecision(5))+'</td><td>'+(100*Math.abs(ar2[i])/tot).toFixed(1)+'%</td></tr>').join('');
        showStub('Multi-peak fit — '+N+' × '+({g:'Gaussian',l:'Lorentzian',pv:'pseudo-Voigt'})[sh],'<div style="font:12px Consolas,monospace"><table cellpadding="4" style="border-collapse:collapse"><tr><th>#</th><th>Centre</th><th>Height</th><th>FWHM</th><th>Area</th><th>Area %</th></tr>'+rows+'</table><br>R² = '+r2.toFixed(5)+', RMSE = '+Math.sqrt(mse).toPrecision(4)+', n = '+n+', parameters = '+k+'<br>Centre SE: '+P.map((q,i)=>{ const j=nb+best.p.length*0; return ''; }).join('')+best.p.map((_,i)=>i).filter(i=>i>=nb&&(i-nb)%np(sh)===1).map(i=>(+best.p[i].toPrecision(5))+' ± '+(isFinite(se[i])?(+se[i].toPrecision(2)):'n/a')).join(' | ')+'</div>');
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
/* ===== step 124 (plan 7/20): Data Reader & Screen Cursors — crosshair that snaps to the nearest data point of any visible series (hold Shift for free cursor), click to pin up to 6 points, Δx / Δy / slope / distance between the last two, copy or send pins to worksheet ===== */
(function(){
  const R=window._psAnalysis, H2=window._psHelpers; if(!R||!H2) return;
  const $=id=>document.getElementById(id);
  const st=window._psDR={on:false,hover:null,pins:[],free:false}; let box=null, bound=null;
  const fmt=v=>isFinite(v)?String(+Number(v).toPrecision(6)):'–';
  function val(c,di,j){ const ds=c.data.datasets[di], d=ds.data[j]; if(d===null||d===undefined) return null; if(typeof d==='object'&&d.x!==undefined) return {x:+d.x,y:+d.y}; const lab=c.data.labels&&c.data.labels[j], xv=parseFloat(lab); return {x:isFinite(xv)?xv:j,y:+d,lab}; }
  function nearest(c,mx,my){ let best=null; c.data.datasets.forEach((ds,di)=>{ if(!c.isDatasetVisible(di)||!ds.label) return; const m=c.getDatasetMeta(di); m.data.forEach((el,j)=>{ if(!el||isNaN(el.x)||isNaN(el.y)) return; const d=Math.hypot(el.x-mx,el.y-my); if(!best||d<best.d){ const v=val(c,di,j); if(v&&isFinite(v.y)) best={d,di,j,px:el.x,py:el.y,x:v.x,y:v.y,label:ds.label}; } }); }); return best; }
  function point(c,e){ const r=c.canvas.getBoundingClientRect(), mx=(e.clientX-r.left)*(c.canvas.width/r.width)/(c.currentDevicePixelRatio||window.devicePixelRatio||1), my=(e.clientY-r.top)*(c.canvas.height/r.height)/(c.currentDevicePixelRatio||window.devicePixelRatio||1), ca=c.chartArea; if(mx<ca.left||mx>ca.right||my<ca.top||my>ca.bottom) return null;
    if(e.shiftKey||st.free){ const sx=c.scales.x, sy=c.scales.y; if(sx&&sy&&sx.type!=='category') return {px:mx,py:my,x:sx.getValueForPixel(mx),y:sy.getValueForPixel(my),label:'free cursor'}; } return nearest(c,mx,my); }
  function ensureBox(){ if(box) return box; box=document.createElement('div'); box.id='psDRBox'; box.style.cssText='position:fixed;right:14px;bottom:44px;z-index:99998;background:rgba(20,24,32,.94);color:#eef;font:12px Consolas,monospace;padding:8px 10px;border-radius:8px;min-width:220px;max-width:300px;box-shadow:0 4px 18px #0006'; document.body.appendChild(box); box.onclick=ev=>{ const a=ev.target.getAttribute&&ev.target.getAttribute('data-a'); if(!a) return;
      if(a==='clr'){ st.pins=[]; } if(a==='off'){ stop(); return; } if(a==='free'){ st.free=!st.free; }
      if(a==='copy'){ const t=st.pins.map((p,i)=>'P'+(i+1)+'\t'+p.label+'\t'+fmt(p.x)+'\t'+fmt(p.y)).join('\n'); try{ navigator.clipboard.writeText(t); setStatus('Pinned points copied to the clipboard.'); }catch(_){ setStatus('Clipboard not available here.'); } }
      if(a==='ws'){ if(!st.pins.length) return setStatus('Pin some points first (click on the graph).'); H2.addCols([['Pin #',st.pins.map((_,i)=>i+1),'none'],['Pin X',st.pins.map(p=>p.x),'X'],['Pin Y',st.pins.map(p=>p.y)]],'Pinned points written to the worksheet.'); }
      refresh(); redraw(); }; return box; }
  function refresh(){ if(!box) return; const h=st.hover, p=st.pins, L=p.length>1?p[p.length-1]:null, K=p.length>1?p[p.length-2]:null;
    box.innerHTML='<div style="font-weight:bold;margin-bottom:4px">Data Reader <span style="opacity:.6;font-weight:normal">'+(st.free?'free':'snap')+'</span></div>'+
      '<div>'+(h?'<span style="color:#9cf">'+(h.label||'')+'</span><br>X = '+fmt(h.x)+'<br>Y = '+fmt(h.y):'move over the graph…')+'</div>'+
      (p.length?'<hr style="border:0;border-top:1px solid #fff3;margin:6px 0">'+p.map((q,i)=>'P'+(i+1)+': ('+fmt(q.x)+', '+fmt(q.y)+')').join('<br>'):'')+
      (L?'<div style="margin-top:4px;color:#fc8">Δx = '+fmt(L.x-K.x)+'<br>Δy = '+fmt(L.y-K.y)+'<br>slope = '+fmt((L.y-K.y)/(L.x-K.x))+'<br>distance = '+fmt(Math.hypot(L.x-K.x,L.y-K.y))+'</div>':'')+
      '<div style="margin-top:6px;display:flex;gap:5px;flex-wrap:wrap">'+['clr:Clear','free:Snap/Free','copy:Copy','ws:To sheet','off:Close'].map(s=>'<button data-a="'+s.split(':')[0]+'" style="font:11px Arial;padding:2px 6px;cursor:pointer">'+s.split(':')[1]+'</button>').join('')+'</div><div style="opacity:.55;margin-top:4px;font-size:10px">click = pin · Shift = free cursor · right-click = remove last pin</div>'; }
  function redraw(){ try{ if(chart) chart.draw(); }catch(_){} }
  function bind(){ const cv=$('mainChart'); if(!cv||bound===cv) return; if(bound){ bound.removeEventListener('mousemove',mv); bound.removeEventListener('click',ck); bound.removeEventListener('contextmenu',cm); } bound=cv; cv.addEventListener('mousemove',mv); cv.addEventListener('click',ck); cv.addEventListener('contextmenu',cm); }
  function mv(e){ if(!st.on||!chart) return; st.hover=point(chart,e); refresh(); redraw(); }
  function ck(e){ if(!st.on||!chart) return; const q=point(chart,e); if(!q) return; st.pins.push({x:q.x,y:q.y,label:q.label||'',px:q.px,py:q.py}); if(st.pins.length>6) st.pins.shift(); refresh(); redraw(); }
  function cm(e){ if(!st.on||!st.pins.length) return; e.preventDefault(); st.pins.pop(); refresh(); redraw(); }
  function stop(){ st.on=false; st.hover=null; if(box){ box.remove(); box=null; } redraw(); setStatus('Data Reader closed.'); }
  const plugin={id:'psDataReader',afterDatasetsDraw(c){ if(!st.on||c.canvas.id!=='mainChart') return; const ctx=c.ctx, ca=c.chartArea; ctx.save();
    const pin=(q,t,col)=>{ const sx=c.scales.x,sy=c.scales.y; let px=q.px,py=q.py; if(sx&&sy&&sx.type!=='category'&&q.x!==undefined&&isFinite(q.x)){ px=sx.getPixelForValue(q.x); py=sy.getPixelForValue(q.y); } if(!isFinite(px)||!isFinite(py)) return [px,py]; ctx.strokeStyle=col; ctx.fillStyle=col; ctx.lineWidth=1.4; ctx.beginPath(); ctx.arc(px,py,5,0,6.2832); ctx.stroke(); ctx.font='bold 11px Arial'; ctx.fillText(t,px+8,py-8); return [px,py]; };
    if(st.hover){ const h=st.hover; ctx.strokeStyle='rgba(120,120,120,.8)'; ctx.setLineDash([4,3]); ctx.beginPath(); ctx.moveTo(h.px,ca.top); ctx.lineTo(h.px,ca.bottom); ctx.moveTo(ca.left,h.py); ctx.lineTo(ca.right,h.py); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle='#e8a'; ctx.beginPath(); ctx.arc(h.px,h.py,4,0,6.2832); ctx.fill(); }
    const pos=st.pins.map((q,i)=>pin(q,'P'+(i+1),'#c0392b')); if(pos.length>1){ const a=pos[pos.length-2], b=pos[pos.length-1]; if(isFinite(a[0])&&isFinite(b[0])){ ctx.strokeStyle='#c0392b'; ctx.setLineDash([6,4]); ctx.beginPath(); ctx.moveTo(a[0],a[1]); ctx.lineTo(b[0],b[1]); ctx.stroke(); } } ctx.restore(); }};
  window.__libsReady&&window.__libsReady.then(ok=>{ if(ok&&window.Chart) Chart.register(plugin); });
  R.add('Data Reader & Cursors…',()=>{ if(!chart) return setStatus('Draw a graph first, then start the Data Reader.'); switchView('graph'); st.on=true; st.pins=[]; st.hover=null; bind(); ensureBox(); refresh(); redraw(); setStatus('Data Reader on: hover to read values, click to pin points, Shift for a free cursor.'); });
  try{ if(typeof MENUS!=='undefined'&&MENUS.Plot) MENUS.Plot.push(['Data Reader & Cursors…',()=>{ const f=(window._psAnalysisList||[]).find(x=>x.label.indexOf('Data Reader')===0); f&&f.fn(); }]); }catch(_){}
  document.addEventListener('keydown',e=>{ if(e.key==='Escape'&&st.on) stop(); });
  if(window.PSX&&PSX.bump) PSX.bump('v85',124,'Data Reader: snapping crosshair, pinned points, delta-x/y/slope/distance, free cursor, copy or send to worksheet');
})();
