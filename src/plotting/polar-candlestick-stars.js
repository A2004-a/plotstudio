/* ===== step 113 (plan 10/20): Peak Analyzer — baseline (none / linear / constant / iterative polynomial), smoothing, peak finding by height + prominence + spacing, position · height · FWHM · area · centroid, shaded graph, results table to worksheet ===== */
(function(){
  const R=window._psAnalysis, H2=window._psHelpers; if(!R||!H2) return;
  const $=id=>document.getElementById(id), fm=v=>String(+Number(v).toPrecision(5));
  function inv(A){ const k=A.length, M=A.map((r,i)=>r.concat(Array.from({length:k},(_,j)=>i===j?1:0)));
    for(let c=0;c<k;c++){ let pv=c; for(let r=c+1;r<k;r++) if(Math.abs(M[r][c])>Math.abs(M[pv][c])) pv=r; if(Math.abs(M[pv][c])<1e-300) return null; [M[c],M[pv]]=[M[pv],M[c]]; const d=M[c][c]; for(let j=0;j<2*k;j++) M[c][j]/=d;
      for(let r=0;r<k;r++) if(r!==c){ const m=M[r][c]; for(let j=0;j<2*k;j++) M[r][j]-=m*M[c][j]; } } return M.map(r=>r.slice(k)); }
  function polyBase(x,y,deg,iters){ const n=x.length, xm=(x[0]+x[n-1])/2, xs=(x[n-1]-x[0])/2||1, u=x.map(t=>(t-xm)/xs), p=deg+1; let w=y.slice(), fit=y.slice();
    for(let it=0;it<iters;it++){ const A=Array.from({length:p},(_,i)=>Array.from({length:p},(_,j)=>u.reduce((s,t)=>s+t**(i+j),0))), Ai=inv(A); if(!Ai) break;
      const rhs=Array.from({length:p},(_,i)=>u.reduce((s,t,k)=>s+t**i*w[k],0)), b=Ai.map(r=>r.reduce((s,v,j)=>s+v*rhs[j],0));
      fit=u.map(t=>b.reduce((s,c,j)=>s+c*t**j,0)); w=w.map((v,k)=>Math.min(v,fit[k])); } return fit; }
  function smooth(a,w){ if(w<3) return a.slice(); const h=(w-1)>>1, n=a.length; return a.map((_,i)=>{ let s=0,c=0; for(let j=Math.max(0,i-h);j<=Math.min(n-1,i+h);j++){ s+=a[j]; c++; } return s/c; }); }
  function analyze(x,y,o){
    const n=x.length; let base=new Array(n).fill(0);
    if(o.base==='linear'){ const m=(y[n-1]-y[0])/(x[n-1]-x[0]||1); base=x.map(t=>y[0]+m*(t-x[0])); } else if(o.base==='const'){ const mn=__psMin(y); base=base.map(()=>mn); } else if(o.base==='poly') base=polyBase(x,y,o.deg,25);
    const c=y.map((v,i)=>v-base[i]), sm=smooth(c,o.sw), mx=__psMax(sm), mnv=__psMin(sm), span=(mx-mnv)||1, cand=[];
    for(let i=1;i<n-1;i++) if(sm[i]>sm[i-1]&&sm[i]>=sm[i+1]&&sm[i]-mnv>=o.th/100*span) cand.push(i);
    const res=[];
    cand.forEach(i=>{ let l=i, lmin=sm[i]; for(let j=i-1;j>=0;j--){ if(sm[j]>sm[i]) break; if(sm[j]<lmin){ lmin=sm[j]; l=j; } }
      let r=i, rmin=sm[i]; for(let j=i+1;j<n;j++){ if(sm[j]>sm[i]) break; if(sm[j]<rmin){ rmin=sm[j]; r=j; } }
      const prom=sm[i]-Math.max(lmin,rmin); if(prom<o.pr/100*span) return;
      let L=i; while(L>0&&sm[L-1]<=sm[L]&&L>l) L--; let Rr=i; while(Rr<n-1&&sm[Rr+1]<=sm[Rr]&&Rr<r) Rr++;
      const hgt=sm[i], half=hgt/2; let xl=x[L], xr=x[Rr];
      for(let j=i;j>0;j--){ if(sm[j-1]<=half){ xl=x[j-1]+(half-sm[j-1])/((sm[j]-sm[j-1])||1)*(x[j]-x[j-1]); break; } if(j===1) xl=x[0]; }
      for(let j=i;j<n-1;j++){ if(sm[j+1]<=half){ xr=x[j]+(sm[j]-half)/((sm[j]-sm[j+1])||1)*(x[j+1]-x[j]); break; } if(j===n-2) xr=x[n-1]; }
      let area=0,cx=0; for(let j=L;j<Rr;j++){ const a=(c[j]+c[j+1])/2*(x[j+1]-x[j]); area+=a; cx+=a*(x[j]+x[j+1])/2; }
      res.push({i,L,R:Rr,x:x[i],h:hgt,fwhm:xr-xl,xl,xr,half,area,cen:area?cx/area:x[i],prom}); });
    const keep=[]; res.sort((a,b)=>b.h-a.h).forEach(p=>{ if(!keep.some(q=>Math.abs(q.x-p.x)<o.dist)) keep.push(p); }); keep.sort((a,b)=>a.x-b.x);
    const tot=keep.reduce((s,p)=>s+Math.abs(p.area),0)||1; keep.forEach((p,k)=>{ p.k=k+1; p.pct=Math.abs(p.area)/tot*100; });
    return {base,c,sm,peaks:keep};
  }
  R.add('Peak Analyzer (baseline, FWHM, area)…',()=>{
    const cur=H2.cur(); if(cur<0) return setStatus('Select the Y column first.'); const xi=H2.xcol(cur);
    showPrompt('Peak Analyzer',
      '<label>Y column<br><select class="num" style="width:100%" id="pkY">'+H2.opts(cur)+'</select></label><br><br><label>X column<br><select class="num" style="width:100%" id="pkX">'+H2.opts(xi,true).replace('value="'+xi+'"','value="'+xi+'" selected')+'</select></label><br><br>'+
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><label>Baseline <select class="num" id="pkB"><option value="poly">Iterative polynomial</option><option value="linear">Straight line (end to end)</option><option value="const">Constant (minimum)</option><option value="none">None (already flat)</option></select></label><label>Poly degree <input type="number" class="num" id="pkD" value="2" min="1" max="6" style="width:55px"></label></div><br>'+
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><label>Smoothing window (points) <input type="number" class="num" id="pkS" value="5" min="1" max="101" style="width:60px"></label><label>Min height % of range <input type="number" class="num" id="pkT" value="10" min="0" max="100" style="width:60px"></label><label>Min prominence % <input type="number" class="num" id="pkP" value="5" min="0" max="100" style="width:60px"></label><label>Min spacing (X units) <input type="number" class="num" id="pkSp" value="0" min="0" style="width:70px"></label></div><br>'+
      '<div style="display:flex;gap:12px;flex-wrap:wrap"><label><input type="checkbox" id="pkW" checked> write results table to worksheet</label><label><input type="checkbox" id="pkC"> write baseline-corrected Y column</label></div>',
      ()=>{ const y=+$('pkY').value, x=+$('pkX').value, d=H2.xy(y,x); if(d.x.length<7) return setStatus('Need at least 7 numeric points.');
        const idx=d.x.map((_,i)=>i).sort((a,b)=>d.x[a]-d.x[b]), xs=idx.map(i=>d.x[i]), ys=idx.map(i=>d.y[i]);
        const o={base:$('pkB').value,deg:Math.max(1,Math.min(6,parseInt($('pkD').value)||2)),sw:Math.max(1,parseInt($('pkS').value)||1),th:parseFloat($('pkT').value)||0,pr:parseFloat($('pkP').value)||0,dist:parseFloat($('pkSp').value)||0};
        const A=analyze(xs,ys,o), P=A.peaks; if(!P.length) return setStatus('No peaks found — lower the height or prominence thresholds, or reduce smoothing.');
        if($('pkW').checked) H2.addCols([['Peak #',P.map(p=>p.k)],['Position',P.map(p=>p.x)],['Height',P.map(p=>p.h)],['FWHM',P.map(p=>p.fwhm)],['Area',P.map(p=>p.area)],['Area %',P.map(p=>p.pct)],['Centroid',P.map(p=>p.cen)],['Prominence',P.map(p=>p.prom)]]);
        if($('pkC').checked){ const full=new Array(numRows).fill(NaN); d.rows.forEach((r,k)=>{ full[r]=ys.length?A.c[idx.indexOf(k)]:NaN; }); H2.addCols([['Baseline-corrected',full]]); }
        switchView('graph'); try{ if(chart) chart.destroy(); }catch(_){}
        const ink=getComputedStyle(document.body).getPropertyValue('--ink-dim')||'#555';
        chart=new Chart($('mainChart').getContext('2d'),{type:'scatter',data:{datasets:[{label:'data',type:'line',data:xs.map((v,i)=>({x:v,y:ys[i]})),borderColor:'#1f77b4',borderWidth:1.6,pointRadius:0,fill:false},{label:'baseline',type:'line',data:xs.map((v,i)=>({x:v,y:A.base[i]})),borderColor:'#888',borderDash:[6,4],borderWidth:1.4,pointRadius:0,fill:false}]},
          options:{responsive:true,maintainAspectRatio:false,animation:false,plugins:{legend:{display:true,labels:{color:ink}}},scales:{x:{type:'linear',title:{display:true,text:columns[x]?(columns[x].longName||columns[x].name):'Row',color:ink},ticks:{color:ink}},y:{title:{display:true,text:columns[y].longName||columns[y].name,color:ink},ticks:{color:ink}}}},
          plugins:[{id:'psPeaks',afterDatasetsDraw(c){ const X=c.scales.x,Y=c.scales.y,ctx=c.ctx,ca=c.chartArea; ctx.save(); ctx.beginPath(); ctx.rect(ca.left,ca.top-14,ca.right-ca.left,ca.bottom-ca.top+14); ctx.clip();
            P.forEach((p,k)=>{ ctx.beginPath(); for(let j=p.L;j<=p.R;j++){ const px=X.getPixelForValue(xs[j]),py=Y.getPixelForValue(ys[j]); j===p.L?ctx.moveTo(px,py):ctx.lineTo(px,py); } for(let j=p.R;j>=p.L;j--) ctx.lineTo(X.getPixelForValue(xs[j]),Y.getPixelForValue(A.base[j])); ctx.closePath(); ctx.globalAlpha=.25; ctx.fillStyle=['#ff7f0e','#2ca02c','#9467bd','#d62728','#17becf'][k%5]; ctx.fill(); ctx.globalAlpha=1;
              const by=A.base[p.i], hy=Y.getPixelForValue(by+p.half), tx=X.getPixelForValue(p.xl), rx=X.getPixelForValue(p.xr); ctx.strokeStyle='#222'; ctx.lineWidth=1.2; ctx.beginPath(); ctx.moveTo(tx,hy); ctx.lineTo(rx,hy); ctx.stroke();
              const tp=X.getPixelForValue(p.x), ty=Y.getPixelForValue(by+p.h); ctx.fillStyle='#222'; ctx.beginPath(); ctx.moveTo(tp,ty-4); ctx.lineTo(tp-4,ty-11); ctx.lineTo(tp+4,ty-11); ctx.closePath(); ctx.fill(); ctx.font='11px Arial,sans-serif'; ctx.textAlign='center'; ctx.fillText('#'+p.k+'  '+fm(p.x),tp,ty-15); });
            ctx.restore(); }}]});
        const rows='<table style="border-collapse:collapse;font:12px Consolas,monospace"><tr>'+['#','Position','Height','FWHM','Area','Area %','Centroid'].map(h=>'<th style="border:1px solid #9fc4d6;padding:2px 6px">'+h+'</th>').join('')+'</tr>'+P.map(p=>'<tr>'+[p.k,fm(p.x),fm(p.h),fm(p.fwhm),fm(p.area),p.pct.toFixed(1),fm(p.cen)].map(v=>'<td style="border:1px solid #9fc4d6;padding:2px 6px;text-align:right">'+v+'</td>').join('')+'</tr>').join('')+'</table>';
        setStatus(P.length+' peak(s) found. Positions: '+P.map(p=>fm(p.x)).join(', ').slice(0,160));
        setTimeout(()=>showPrompt('Peak Analyzer — results ('+P.length+' peaks)','<div style="overflow:auto;max-height:55vh">'+rows+'</div><div class="small" style="margin-top:6px">Height is above the baseline; FWHM by linear interpolation on the smoothed curve; area is trapezoidal over the peak base on the baseline-corrected data.</div>',()=>{}),60); });
  });
  if(window.PSX&&PSX.bump) PSX.bump('v74',113,'Peak Analyzer: baseline (poly/linear/const), smoothing, peak finding by height/prominence/spacing, position·height·FWHM·area·centroid, shaded graph, results table');
})();
;
/* ===== step 114 (plan 11/20): Smooth & Interpolate Pro — Savitzky–Golay, LOWESS, Gaussian kernel, moving average; natural cubic spline, PCHIP (monotone), linear interpolation; preview graph and worksheet output ===== */
(function(){
  const R=window._psAnalysis, H2=window._psHelpers; if(!R||!H2) return;
  const $=id=>document.getElementById(id);
  function solve(A,b){ const k=b.length, M=A.map((r,i)=>r.concat([b[i]])); for(let c=0;c<k;c++){ let pv=c; for(let r=c+1;r<k;r++) if(Math.abs(M[r][c])>Math.abs(M[pv][c])) pv=r; if(Math.abs(M[pv][c])<1e-14) return null; [M[c],M[pv]]=[M[pv],M[c]]; for(let r=c+1;r<k;r++){ const m=M[r][c]/M[c][c]; for(let j=c;j<=k;j++) M[r][j]-=m*M[c][j]; } }
    const x=new Array(k); for(let i=k-1;i>=0;i--){ let s=M[i][k]; for(let j=i+1;j<k;j++) s-=M[i][j]*x[j]; x[i]=s/M[i][i]; } return x; }
  function wlocal(x,y,i,idx,w,deg){ /* weighted local polynomial value at x[i] */
    const p=deg+1, A=Array.from({length:p},()=>new Array(p).fill(0)), b=new Array(p).fill(0);
    idx.forEach((j,k)=>{ const u=x[j]-x[i], wt=w[k], pw=[1]; for(let q=1;q<2*p;q++) pw.push(pw[q-1]*u); for(let a=0;a<p;a++){ b[a]+=wt*pw[a]*y[j]; for(let c=0;c<p;c++) A[a][c]+=wt*pw[a+c]; } });
    const s=solve(A,b); return s?s[0]:y[i]; }
  function sg(x,y,win,deg){ const n=x.length, h=(win-1)>>1; return x.map((_,i)=>{ let lo=Math.max(0,i-h), hi=Math.min(n-1,i+h); while(hi-lo+1<win&&(lo>0||hi<n-1)){ if(lo>0) lo--; if(hi-lo+1<win&&hi<n-1) hi++; } const idx=[]; for(let j=lo;j<=hi;j++) idx.push(j); return wlocal(x,y,i,idx,idx.map(()=>1),Math.min(deg,idx.length-1)); }); }
  function lowess(x,y,f){ const n=x.length, k=Math.max(3,Math.min(n,Math.ceil(f*n))); let rw=new Array(n).fill(1), out=y.slice();
    for(let it=0;it<3;it++){ out=x.map((_,i)=>{ const dist=x.map((t,j)=>[Math.abs(t-x[i]),j]).sort((a,b)=>a[0]-b[0]).slice(0,k), dm=dist[k-1][0]||1e-12; const idx=dist.map(d=>d[1]), w=dist.map((d,m)=>{ const u=d[0]/dm, t=u>=1?0:(1-u**3)**3; return t*rw[idx[m]]; }); if(w.reduce((a,b)=>a+b,0)<1e-12) return y[i]; return wlocal(x,y,i,idx,w,1); });
      const res=y.map((v,i)=>Math.abs(v-out[i])), s=res.slice().sort((a,b)=>a-b), med=s[n>>1]||1e-12; rw=res.map(r=>{ const u=r/(6*med); return u>=1?0:(1-u*u)**2; }); } return out; }
  function gauss(x,y,sig){ return x.map((xi,i)=>{ let s=0,w=0; for(let j=0;j<x.length;j++){ const d=(x[j]-xi)/sig; if(Math.abs(d)>5) continue; const k=Math.exp(-.5*d*d); s+=k*y[j]; w+=k; } return w?s/w:y[i]; }); }
  function movavg(y,win){ const h=(win-1)>>1, n=y.length; return y.map((_,i)=>{ let s=0,c=0; for(let j=Math.max(0,i-h);j<=Math.min(n-1,i+h);j++){ s+=y[j]; c++; } return s/c; }); }
  function natSpline(x,y){ const n=x.length, h=[],al=[0]; for(let i=0;i<n-1;i++) h.push(x[i+1]-x[i]); for(let i=1;i<n-1;i++) al.push(3*((y[i+1]-y[i])/h[i]-(y[i]-y[i-1])/h[i-1]));
    const l=[1],mu=[0],z=[0]; for(let i=1;i<n-1;i++){ l.push(2*(x[i+1]-x[i-1])-h[i-1]*mu[i-1]); mu.push(h[i]/l[i]); z.push((al[i]-h[i-1]*z[i-1])/l[i]); } const c=new Array(n).fill(0),b=new Array(n).fill(0),d=new Array(n).fill(0);
    for(let j=n-2;j>=0;j--){ c[j]=z[j]-(mu[j]||0)*c[j+1]; b[j]=(y[j+1]-y[j])/h[j]-h[j]*(c[j+1]+2*c[j])/3; d[j]=(c[j+1]-c[j])/(3*h[j]); }
    return t=>{ let i=0,lo=0,hi=n-2; while(lo<=hi){ const m=(lo+hi)>>1; if(x[m]<=t){ i=m; lo=m+1; } else hi=m-1; } const u=t-x[i]; return y[i]+b[i]*u+c[i]*u*u+d[i]*u*u*u; }; }
  function pchip(x,y){ const n=x.length, h=[],dl=[]; for(let i=0;i<n-1;i++){ h.push(x[i+1]-x[i]); dl.push((y[i+1]-y[i])/h[i]); } const m=new Array(n).fill(0);
    for(let i=1;i<n-1;i++){ if(dl[i-1]*dl[i]>0){ const w1=2*h[i]+h[i-1], w2=h[i]+2*h[i-1]; m[i]=(w1+w2)/(w1/dl[i-1]+w2/dl[i]); } }
    const e=(h0,h1,d0,d1)=>{ let v=((2*h0+h1)*d0-h0*d1)/(h0+h1); if(v*d0<=0) v=0; else if(d0*d1<=0&&Math.abs(v)>3*Math.abs(d0)) v=3*d0; return v; };
    if(n>2){ m[0]=e(h[0],h[1],dl[0],dl[1]); m[n-1]=e(h[n-2],h[n-3],dl[n-2],dl[n-3]); } else { m[0]=m[1]=dl[0]; }
    return t=>{ let i=0,lo=0,hi=n-2; while(lo<=hi){ const q=(lo+hi)>>1; if(x[q]<=t){ i=q; lo=q+1; } else hi=q-1; } const u=(t-x[i])/h[i], u2=u*u, u3=u2*u; return (2*u3-3*u2+1)*y[i]+(u3-2*u2+u)*h[i]*m[i]+(-2*u3+3*u2)*y[i+1]+(u3-u2)*h[i]*m[i+1]; }; }
  R.add('Smooth & Interpolate Pro…',()=>{
    const cur=H2.cur(); if(cur<0) return setStatus('Select the Y column first.'); const xi=H2.xcol(cur);
    showPrompt('Smooth & Interpolate Pro',
      '<label>Y column<br><select class="num" style="width:100%" id="siY">'+H2.opts(cur)+'</select></label><br><br><label>X column<br><select class="num" style="width:100%" id="siX">'+H2.opts(xi,true).replace('value="'+xi+'"','value="'+xi+'" selected')+'</select></label><br><br>'+
      '<label>Method <select class="num" id="siM"><optgroup label="Smoothing"><option value="sg">Savitzky–Golay</option><option value="lowess">LOWESS (robust local linear)</option><option value="gauss">Gaussian kernel</option><option value="ma">Moving average</option></optgroup><optgroup label="Interpolation"><option value="spline">Cubic spline (natural)</option><option value="pchip">PCHIP (monotone, no overshoot)</option><option value="lin">Linear</option></optgroup></select></label><br><br>'+
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><label>Window (points, odd) <input type="number" class="num" id="siW" value="11" min="3" max="201" style="width:60px"></label><label>Poly order <input type="number" class="num" id="siD" value="3" min="1" max="6" style="width:50px"></label><label>LOWESS span <input type="number" class="num" id="siF" value="0.3" min="0.05" max="1" step="0.05" style="width:60px"></label><label>Kernel σ (X units) <input type="number" class="num" id="siG" value="1" min="0" step="any" style="width:70px"></label></div><br>'+
      '<label>Interpolation: output points <input type="number" class="num" id="siN" value="300" min="10" max="5000" style="width:70px"></label><br><br><label><input type="checkbox" id="siWr" checked> write result columns to worksheet</label>',
      ()=>{ const y=+$('siY').value, x=+$('siX').value, d=H2.xy(y,x); if(d.x.length<4) return setStatus('Need at least 4 numeric points.');
        const idx=d.x.map((_,i)=>i).sort((a,b)=>d.x[a]-d.x[b]); let xs=[],ys=[]; idx.forEach(i=>{ if(xs.length&&d.x[i]===xs[xs.length-1]){ return; } xs.push(d.x[i]); ys.push(d.y[i]); });
        const m=$('siM').value; let rx=xs, ry, label;
        let win=Math.max(3,parseInt($('siW').value)||11); if(win%2===0) win++; const deg=Math.max(1,parseInt($('siD').value)||3);
        if(m==='sg'){ if(deg>=win) return setStatus('Poly order must be smaller than the window.'); ry=sg(xs,ys,win,deg); label='Savitzky–Golay (window '+win+', order '+deg+')'; }
        else if(m==='lowess'){ const f=parseFloat($('siF').value)||.3; ry=lowess(xs,ys,f); label='LOWESS (span '+f+')'; }
        else if(m==='gauss'){ const s=parseFloat($('siG').value); if(!(s>0)) return setStatus('Kernel σ must be positive.'); ry=gauss(xs,ys,s); label='Gaussian kernel (σ = '+s+')'; }
        else if(m==='ma'){ ry=movavg(ys,win); label='Moving average (window '+win+')'; }
        else { const N=Math.max(10,Math.min(5000,parseInt($('siN').value)||300)), f=m==='spline'?natSpline(xs,ys):m==='pchip'?pchip(xs,ys):(t=>{ let i=0,lo=0,hi=xs.length-2; while(lo<=hi){ const q=(lo+hi)>>1; if(xs[q]<=t){ i=q; lo=q+1; } else hi=q-1; } return ys[i]+(ys[i+1]-ys[i])*(t-xs[i])/(xs[i+1]-xs[i]); });
          rx=Array.from({length:N},(_,i)=>xs[0]+(xs[xs.length-1]-xs[0])*i/(N-1)); ry=rx.map(f); label=({spline:'Cubic spline',pchip:'PCHIP',lin:'Linear'})[m]+' interpolation ('+N+' points)'; }
        if($('siWr').checked) H2.addCols(m==='spline'||m==='pchip'||m==='lin'?[['Interp X',rx],['Interp Y',ry]]:[['Smoothed X',rx],['Smoothed Y',ry]]);
        switchView('graph'); try{ if(chart) chart.destroy(); }catch(_){}
        const ink=getComputedStyle(document.body).getPropertyValue('--ink-dim')||'#555';
        chart=new Chart($('mainChart').getContext('2d'),{type:'scatter',data:{datasets:[{label:'original data',data:xs.map((v,i)=>({x:v,y:ys[i]})),backgroundColor:'#1f77b480',borderColor:'#1f77b4',pointRadius:3},{label:label,type:'line',data:rx.map((v,i)=>({x:v,y:ry[i]})),borderColor:'#d62728',borderWidth:2.4,pointRadius:0,fill:false}]},
          options:{responsive:true,maintainAspectRatio:false,animation:false,plugins:{legend:{labels:{color:ink}}},scales:{x:{type:'linear',title:{display:true,text:columns[x]?(columns[x].longName||columns[x].name):'Row',color:ink},ticks:{color:ink}},y:{title:{display:true,text:columns[y].longName||columns[y].name,color:ink},ticks:{color:ink}}}}});
        let rms=''; if(rx===xs){ rms=' Residual RMS = '+(+Math.sqrt(ys.reduce((s,v,i)=>s+(v-ry[i])**2,0)/ys.length).toPrecision(4))+'.'; }
        setStatus(label+': '+ry.length+' points.'+rms); });
  });
  if(window.PSX&&PSX.bump) PSX.bump('v75',114,'Smooth & Interpolate Pro: Savitzky–Golay, LOWESS, Gaussian kernel, moving average; cubic spline, PCHIP, linear interpolation');
})();
;
/* ===== step 115 (plan 12/20): Polar, Wind Rose and Ternary plots — polar line/scatter/area with degrees or radians, stacked wind rose (8/16/36 sectors × speed bins, % frequency), ternary (A+B+C=100%) with grid ===== */
(function(){
  const R=window._psAnalysis, H2=window._psHelpers; if(!R||!H2) return;
  const $=id=>document.getElementById(id), esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const nm=ci=>columns[ci]?(columns[ci].longName||columns[ci].name):'';
  const nice=v=>{ if(!(v>0)) return 1; const e=Math.pow(10,Math.floor(Math.log10(v))), f=v/e; return (f<=1?1:f<=2?2:f<=2.5?2.5:f<=5?5:10)*e; };
  const BINC=['#c6dbef','#6baed6','#2171b5','#08306b','#ff7f0e','#d62728'];
  function geom(c){ const ca=c.chartArea, cx=(ca.left+ca.right)/2, cy=(ca.top+ca.bottom)/2, r=Math.min(ca.right-ca.left,ca.bottom-ca.top)/2-28; return {cx,cy,r}; }
  /* ---------- polar ---------- */
  const _tk=()=>window._psInkSet?window._psInkSet():(()=>{const dk=document.body.getAttribute('data-theme')==='dark';return{dark:dk,ink:dk?'#e2e8f0':'#222',dim:dk?'#94a3b8':'#444',paper:dk?'#1e242c':'#fff',grid:dk?'rgba(148,163,184,0.34)':'#bbb',faint:dk?'rgba(148,163,184,0.4)':'#ccc'};})();
  function drawPolar(c,o){ const T=_tk(), {cx,cy,r}=geom(c), ctx=c.ctx, rmax=o.rmax, ang=a=>{ let t=o.deg?a*Math.PI/180:a; t=o.dir*t; return (o.zero==='N'?Math.PI/2:0)-t; };
    const P=(a,v)=>[cx+Math.cos(ang(a))*r*v/rmax, cy-Math.sin(ang(a))*r*v/rmax]; ctx.save(); ctx.strokeStyle=T.grid; ctx.lineWidth=1; ctx.fillStyle=T.dim; ctx.font='11px Arial,sans-serif';
    for(let k=1;k<=5;k++){ ctx.beginPath(); ctx.arc(cx,cy,r*k/5,0,6.2832); ctx.stroke(); ctx.textAlign='left'; ctx.fillText(String(+(rmax*k/5).toPrecision(3)),cx+3,cy-r*k/5+11); }
    const step=o.deg?30:Math.PI/6; for(let a=0;a<(o.deg?360:2*Math.PI)-1e-9;a+=step){ const p=P(a,rmax), q=P(a,rmax*1.08); ctx.beginPath(); ctx.moveTo(cx,cy); ctx.lineTo(p[0],p[1]); ctx.stroke(); ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText(o.deg?Math.round(a)+'°':(+(a/Math.PI).toFixed(2))+'π',q[0],q[1]); }
    o.series.forEach((s,i)=>{ const col=['#1f77b4','#d62728','#2ca02c','#ff7f0e'][i%4]; ctx.beginPath(); s.pts.forEach((p,j)=>{ const q=P(p[0],p[1]); j?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1]); }); if(o.fill){ ctx.closePath(); ctx.globalAlpha=.25; ctx.fillStyle=col; ctx.fill(); ctx.globalAlpha=1; } if(o.line){ ctx.strokeStyle=col; ctx.lineWidth=2; ctx.stroke(); }
      if(o.marks){ ctx.fillStyle=col; s.pts.forEach(p=>{ const q=P(p[0],p[1]); ctx.beginPath(); ctx.arc(q[0],q[1],3.2,0,6.2832); ctx.fill(); }); } ctx.fillStyle=col; ctx.textAlign='left'; ctx.fillText(s.name,c.chartArea.left+8,c.chartArea.top+12+i*14); });
    ctx.restore(); }
  /* ---------- wind rose ---------- */
  function drawRose(c,o){ const T=_tk(), {cx,cy,r}=geom(c), ctx=c.ctx, ns=o.sectors, w=2*Math.PI/ns; ctx.save(); ctx.strokeStyle=T.grid; ctx.fillStyle=T.dim; ctx.font='11px Arial,sans-serif'; ctx.lineWidth=1;
    for(let k=1;k<=4;k++){ ctx.beginPath(); ctx.arc(cx,cy,r*k/4,0,6.2832); ctx.stroke(); ctx.textAlign='left'; ctx.fillText((o.rmax*k/4).toFixed(o.rmax<4?1:0)+'%',cx+3,cy-r*k/4+11); }
    const lab=['N','NE','E','SE','S','SW','W','NW']; lab.forEach((t,i)=>{ const a=i*Math.PI/4, x=cx+Math.sin(a)*(r+14), y=cy-Math.cos(a)*(r+14); ctx.beginPath(); ctx.moveTo(cx,cy); ctx.lineTo(cx+Math.sin(a)*r,cy-Math.cos(a)*r); ctx.stroke(); ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText(t,x,y); });
    for(let s=0;s<ns;s++){ let acc=0; const a0=s*w-w/2, a1=s*w+w/2; o.bins.forEach((b,bi)=>{ const v=o.freq[s][bi]; if(!v) return; const r0=r*acc/o.rmax, r1=r*(acc+v)/o.rmax; acc+=v;
        ctx.beginPath(); ctx.arc(cx,cy,r1,a0-Math.PI/2+0.01,a1-Math.PI/2-0.01); ctx.arc(cx,cy,r0,a1-Math.PI/2-0.01,a0-Math.PI/2+0.01,true); ctx.closePath(); ctx.fillStyle=BINC[bi%BINC.length]; ctx.fill(); ctx.strokeStyle=T.ink; ctx.lineWidth=.7; ctx.stroke(); }); }
    ctx.textAlign='left'; ctx.textBaseline='middle'; o.bins.forEach((b,i)=>{ const y=c.chartArea.top+12+i*16; ctx.fillStyle=BINC[i%BINC.length]; ctx.fillRect(c.chartArea.left+8,y-6,14,12); ctx.fillStyle=T.ink; ctx.fillText(b.label,c.chartArea.left+28,y); }); ctx.restore(); }
  /* ---------- ternary ---------- */
  function drawTern(c,o){ const T=_tk(), {cx,cy,r}=geom(c), ctx=c.ctx, H=r*1.55, S=H/0.866, top=[cx,cy-H*0.55], L=[cx-S/2,cy+H*0.45], Rr=[cx+S/2,cy+H*0.45];
    const P=(a,b,cc)=>{ const t=a+b+cc||1; a/=t; b/=t; cc/=t; return [a*top[0]+b*L[0]+cc*Rr[0], a*top[1]+b*L[1]+cc*Rr[1]]; }; ctx.save(); ctx.font='11px Arial,sans-serif'; ctx.fillStyle=T.dim; ctx.strokeStyle=T.grid; ctx.lineWidth=1;
    for(let k=1;k<10;k++){ const f=k/10; [[P(f,1-f,0),P(f,0,1-f)],[P(1-f,f,0),P(0,f,1-f)],[P(1-f,0,f),P(0,1-f,f)]].forEach(l=>{ ctx.beginPath(); ctx.moveTo(l[0][0],l[0][1]); ctx.lineTo(l[1][0],l[1][1]); ctx.stroke(); });
      if(k%2===0){ let p=P(f,1-f,0); ctx.textAlign='right'; ctx.fillText(Math.round(f*100),p[0]-5,p[1]); p=P(0,f,1-f); ctx.textAlign='center'; ctx.fillText(Math.round(f*100),p[0],p[1]+13); p=P(1-f,0,f); ctx.textAlign='left'; ctx.fillText(Math.round(f*100),p[0]+5,p[1]); } }
    ctx.strokeStyle=T.ink; ctx.lineWidth=1.8; ctx.beginPath(); ctx.moveTo(top[0],top[1]); ctx.lineTo(L[0],L[1]); ctx.lineTo(Rr[0],Rr[1]); ctx.closePath(); ctx.stroke(); ctx.font='bold 12px Arial,sans-serif'; ctx.fillStyle=T.ink; ctx.textAlign='center';
    ctx.fillText(o.names[0]+' (%)',top[0],top[1]-12); ctx.textAlign='right'; ctx.fillText(o.names[1]+' (%)',L[0]+10,L[1]+28); ctx.textAlign='left'; ctx.fillText(o.names[2]+' (%)',Rr[0]-10,Rr[1]+28);
    ctx.fillStyle=o.color+'CC'; ctx.strokeStyle=T.paper; ctx.lineWidth=.8; o.pts.forEach(p=>{ const q=P(p[0],p[1],p[2]); ctx.beginPath(); ctx.arc(q[0],q[1],o.size,0,6.2832); ctx.fill(); ctx.stroke(); }); ctx.restore(); }
  function mk(draw,o){ switchView('graph'); try{ if(chart) chart.destroy(); }catch(_){}
    chart=new Chart($('mainChart').getContext('2d'),{type:'scatter',data:{datasets:[{data:[],pointRadius:0}]},options:{responsive:true,maintainAspectRatio:false,animation:false,layout:{padding:10},plugins:{legend:{display:false},tooltip:{enabled:false}},scales:{x:{display:false,min:0,max:1},y:{display:false,min:0,max:1}}},plugins:[{id:'psRadial',afterDraw(c){ draw(c,o); }}]}); }
  R.add('Polar / Wind Rose / Ternary…',()=>{
    const cur=H2.cur(); const opts=n=>H2.opts(Math.min(columns.length-1,Math.max(0,n)));
    showPrompt('Polar / Wind Rose / Ternary',
      '<label>Plot <select class="num" id="rdT"><option value="polar">Polar (angle, radius)</option><option value="rose">Wind rose (direction, speed)</option><option value="tern">Ternary (A, B, C)</option></select></label><br><br>'+
      '<label><span id="rdL1">Angle column</span><br><select class="num" style="width:100%" id="rdA">'+opts(cur-1)+'</select></label><br><br>'+
      '<label><span id="rdL2">Radius column</span><br><select class="num" style="width:100%" id="rdB">'+opts(cur)+'</select></label><br><br>'+
      '<div id="rdC3" style="display:none"><label>C column<br><select class="num" style="width:100%" id="rdC">'+opts(cur+1)+'</select></label><br><br></div>'+
      '<div id="rdP" style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><label>Angle unit <select class="num" id="rdU"><option value="deg">degrees</option><option value="rad">radians</option></select></label><label>Zero at <select class="num" id="rdZ"><option value="E">East (math)</option><option value="N">North (compass)</option></select></label><label>Direction <select class="num" id="rdD"><option value="1">counter-clockwise</option><option value="-1">clockwise</option></select></label><label><input type="checkbox" id="rdLn" checked> line</label><label><input type="checkbox" id="rdMk" checked> markers</label><label><input type="checkbox" id="rdFl"> fill</label></div>'+
      '<div id="rdR" style="display:none;gap:10px;flex-wrap:wrap;align-items:center"><label>Sectors <select class="num" id="rdS"><option>8</option><option selected>16</option><option>36</option></select></label><label>Speed bins <input type="number" class="num" id="rdN" value="4" min="1" max="6" style="width:55px"></label></div>'+
      '<div id="rdTn" style="display:none;gap:10px;flex-wrap:wrap;align-items:center"><label>Color <input type="color" id="rdK" value="#d62728"></label><label>Point size <input type="number" class="num" id="rdZs" value="4" min="1" max="12" style="width:55px"></label></div>',
      ()=>{ const t=$('rdT').value, a=+$('rdA').value, b=+$('rdB').value;
        if(t==='polar'){ const deg=$('rdU').value==='deg', pts=[]; for(let r=0;r<numRows;r++){ const A=parseFloat(columns[a].values[r]), B=parseFloat(columns[b].values[r]); if(isFinite(A)&&isFinite(B)) pts.push([A,B]); } if(!pts.length) return setStatus('No numeric (angle, radius) pairs.');
          const rmax=nice(__psMax(pts.map(p=>Math.abs(p[1]))));
          mk(drawPolar,{deg,zero:$('rdZ').value,dir:+$('rdD').value,line:$('rdLn').checked,marks:$('rdMk').checked,fill:$('rdFl').checked,rmax,series:[{name:nm(b),pts}]}); setStatus('Polar plot: '+pts.length+' points, r up to '+rmax+'.'); }
        else if(t==='rose'){ const ns=parseInt($('rdS').value), nb=Math.max(1,parseInt($('rdN').value)||4), d=[],sp=[]; for(let r=0;r<numRows;r++){ const A=parseFloat(columns[a].values[r]), B=parseFloat(columns[b].values[r]); if(isFinite(A)&&isFinite(B)){ d.push(((A%360)+360)%360); sp.push(B); } } if(!d.length) return setStatus('No numeric (direction, speed) pairs.');
          const mxs=__psMax(sp), step=nice(mxs/nb*1.0001), bins=Array.from({length:nb},(_,i)=>({lo:i*step,hi:i===nb-1?Infinity:(i+1)*step})); bins.forEach(q=>q.label=q.hi===Infinity?'≥ '+q.lo:q.lo+' – '+q.hi);
          const freq=Array.from({length:ns},()=>new Array(nb).fill(0)); d.forEach((A,i)=>{ const s=Math.floor(((A+180/ns)%360)/(360/ns))%ns; let bi=bins.findIndex(q=>sp[i]>=q.lo&&sp[i]<q.hi); if(bi<0) bi=nb-1; freq[s][bi]+=100/d.length; });
          const tot=__psMax(freq.map(f=>f.reduce((x,y)=>x+y,0))), rmax=nice(tot*1.05);
          mk(drawRose,{sectors:ns,bins,freq,rmax}); setStatus('Wind rose: '+d.length+' observations, '+ns+' sectors, max sector '+tot.toFixed(1)+'%.'); }
        else { const cc=+$('rdC').value, pts=[]; for(let r=0;r<numRows;r++){ const A=parseFloat(columns[a].values[r]), B=parseFloat(columns[b].values[r]), C=parseFloat(columns[cc].values[r]); if(isFinite(A)&&isFinite(B)&&isFinite(C)&&A>=0&&B>=0&&C>=0&&A+B+C>0) pts.push([A,B,C]); } if(!pts.length) return setStatus('No rows with non-negative A, B, C values.');
          mk(drawTern,{names:[nm(a),nm(b),nm(cc)],pts,color:$('rdK').value,size:parseFloat($('rdZs').value)||4}); setStatus('Ternary plot: '+pts.length+' points (each row normalized so A+B+C = 100%).'); } });
    setTimeout(()=>{ const T=$('rdT'); if(!T) return; T.onchange=()=>{ const t=T.value; $('rdP').style.display=t==='polar'?'flex':'none'; $('rdR').style.display=t==='rose'?'flex':'none'; $('rdTn').style.display=t==='tern'?'flex':'none'; $('rdC3').style.display=t==='tern'?'block':'none';
      $('rdL1').textContent=t==='tern'?'A column (top)':t==='rose'?'Direction column (degrees)':'Angle column'; $('rdL2').textContent=t==='tern'?'B column (bottom-left)':t==='rose'?'Speed column':'Radius column'; }; },30);
  });
  if(window.PSX&&PSX.bump) PSX.bump('v76',115,'Polar, wind rose and ternary plots');
})();
;
/* ===== step 116 (plan 13/20): Candlestick / OHLC stock charts — Open-High-Low-Close from worksheet columns, up/down colours, volume panel, moving averages, Bollinger bands, hover read-out ===== */
(function(){
  const R=window._psAnalysis, H2=window._psHelpers; if(!R||!H2) return;
  const $=id=>document.getElementById(id), nm=ci=>columns[ci]?(columns[ci].longName||columns[ci].name):'';
  const sma=(a,n)=>a.map((_,i)=>{ if(i<n-1) return NaN; let s=0; for(let j=i-n+1;j<=i;j++) s+=a[j]; return s/n; });
  const sdv=(a,n)=>a.map((_,i)=>{ if(i<n-1) return NaN; let m=0; for(let j=i-n+1;j<=i;j++) m+=a[j]; m/=n; let s=0; for(let j=i-n+1;j<=i;j++) s+=(a[j]-m)**2; return Math.sqrt(s/n); });
  R.add('Candlestick / OHLC Chart…',()=>{
    const cur=H2.cur(), xi=H2.xcol(cur>=0?cur:0), o=n=>H2.opts(Math.max(0,Math.min(columns.length-1,n))), base=Math.max(0,(xi>=0?xi:0)+1);
    const pick=(id,lab,n,none)=>'<label>'+lab+' <select class="num" id="'+id+'">'+(none?'<option value="-1">(none)</option>':'')+o(n)+'</select></label>';
    showPrompt('Candlestick / OHLC Chart',
      pick('ohD','Date / label column',xi>=0?xi:0,false).replace('<select class="num" id="ohD">','<select class="num" id="ohD"><option value="-1">(row number)</option>')+'<br><br>'+
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">'+pick('ohO','Open',base,false)+pick('ohH','High',base+1,false)+pick('ohL','Low',base+2,false)+pick('ohC','Close',base+3,false)+pick('ohV','Volume',base+4,true)+'</div><br>'+
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><label>Style <select class="num" id="ohS"><option value="candle">Candlestick</option><option value="ohlc">OHLC bars</option></select></label><label>Up <input type="color" id="ohU" value="#2ca02c"></label><label>Down <input type="color" id="ohDn" value="#d62728"></label><label><input type="checkbox" id="ohHol"> hollow up-candles</label></div><br>'+
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><label>SMA 1 <input type="number" class="num" id="ohM1" value="0" min="0" max="500" style="width:60px"></label><label>SMA 2 <input type="number" class="num" id="ohM2" value="0" min="0" max="500" style="width:60px"></label><label><input type="checkbox" id="ohB"> Bollinger (20, 2σ)</label></div>',
      ()=>{ const dc=+$('ohD').value, io=+$('ohO').value, ih=+$('ohH').value, il=+$('ohL').value, ic=+$('ohC').value, iv=+$('ohV').value, rows=[];
        for(let r=0;r<numRows;r++){ const O=parseFloat(columns[io].values[r]), Hh=parseFloat(columns[ih].values[r]), L=parseFloat(columns[il].values[r]), C=parseFloat(columns[ic].values[r]); if(![O,Hh,L,C].every(isFinite)) continue;
          rows.push({o:O,h:Hh,l:L,c:C,v:iv>=0?parseFloat(columns[iv].values[r]):NaN,t:dc>=0?String(columns[dc].values[r]):String(r+1)}); }
        if(rows.length<2) return setStatus('Need at least 2 rows with numeric Open, High, Low and Close.');
        const bad=rows.filter(q=>q.h<Math.max(q.o,q.c)-1e-9||q.l>Math.min(q.o,q.c)+1e-9).length, n=rows.length, closes=rows.map(q=>q.c), st=$('ohS').value, up=$('ohU').value, dn=$('ohDn').value, hol=$('ohHol').checked;
        const m1=parseInt($('ohM1').value)||0, m2=parseInt($('ohM2').value)||0, boll=$('ohB').checked, hasV=iv>=0&&rows.some(q=>isFinite(q.v)), vmax=hasV?__psMax(rows.map(q=>isFinite(q.v)?q.v:0)):0;
        const s1=m1>1?sma(closes,m1):null, s2=m2>1?sma(closes,m2):null, bm=boll&&n>=20?sma(closes,20):null, bs=bm?sdv(closes,20):null;
        let lo=__psMin(rows.map(q=>q.l)), hi=__psMax(rows.map(q=>q.h)); if(bm){ bm.forEach((m,i)=>{ if(isFinite(m)){ lo=Math.min(lo,m-2*bs[i]); hi=Math.max(hi,m+2*bs[i]); } }); } const span=hi-lo||1, ymin=lo-span*(hasV?0.3:0.05), ymax=hi+span*0.05;
        switchView('graph'); try{ if(chart) chart.destroy(); }catch(_){}
        const ink=getComputedStyle(document.body).getPropertyValue('--ink-dim')||'#555', f=v=>+Number(v).toPrecision(6);
        chart=new Chart($('mainChart').getContext('2d'),{type:'scatter',data:{datasets:[{label:'OHLC',data:rows.map((q,i)=>({x:i,y:q.c})),pointRadius:0,pointHoverRadius:0,showLine:false}]},
          options:{responsive:true,maintainAspectRatio:false,animation:false,interaction:{mode:'nearest',axis:'x',intersect:false},
            plugins:{legend:{display:false},tooltip:{callbacks:{title:it=>rows[it[0].dataIndex].t,label:it=>{ const q=rows[it.dataIndex]; return ['O '+f(q.o)+'  H '+f(q.h),'L '+f(q.l)+'  C '+f(q.c)].concat(isFinite(q.v)?['Vol '+f(q.v)]:[]); }}}},
            scales:{x:{type:'linear',min:-1,max:n,ticks:{color:ink,maxTicksLimit:10,callback:v=>Number.isInteger(v)&&rows[v]?rows[v].t:''},grid:{display:false},title:{display:true,text:dc>=0?nm(dc):'Row',color:ink}},y:{min:ymin,max:ymax,title:{display:true,text:'Price',color:ink},ticks:{color:ink,callback:v=>v>=lo-span*0.02?f(v):''}}}},
          plugins:[{id:'psOhlc',afterDatasetsDraw(c){ const X=c.scales.x,Y=c.scales.y,ca=c.chartArea,ctx=c.ctx, sp=Math.abs(X.getPixelForValue(1)-X.getPixelForValue(0)), bw=Math.max(1,Math.min(sp*0.7,30)); ctx.save(); ctx.beginPath(); ctx.rect(ca.left,ca.top,ca.right-ca.left,ca.bottom-ca.top); ctx.clip();
            if(hasV){ const vh=(ca.bottom-ca.top)*0.22; rows.forEach((q,i)=>{ if(!isFinite(q.v)) return; const x=X.getPixelForValue(i), h=q.v/vmax*vh; ctx.globalAlpha=.35; ctx.fillStyle=q.c>=q.o?up:dn; ctx.fillRect(x-bw/2,ca.bottom-h,bw,h); ctx.globalAlpha=1; }); }
            if(bm){ ctx.beginPath(); let started=false; for(let i=0;i<n;i++){ if(!isFinite(bm[i])) continue; const x=X.getPixelForValue(i), y=Y.getPixelForValue(bm[i]+2*bs[i]); started?ctx.lineTo(x,y):ctx.moveTo(x,y); started=true; } for(let i=n-1;i>=0;i--){ if(!isFinite(bm[i])) continue; ctx.lineTo(X.getPixelForValue(i),Y.getPixelForValue(bm[i]-2*bs[i])); } ctx.closePath(); ctx.globalAlpha=.12; ctx.fillStyle='#1f77b4'; ctx.fill(); ctx.globalAlpha=1; }
            rows.forEach((q,i)=>{ const x=X.getPixelForValue(i), yo=Y.getPixelForValue(q.o), yc=Y.getPixelForValue(q.c), yh=Y.getPixelForValue(q.h), yl=Y.getPixelForValue(q.l), col=q.c>=q.o?up:dn; ctx.strokeStyle=col; ctx.fillStyle=col; ctx.lineWidth=1.3;
              ctx.beginPath(); ctx.moveTo(x,yh); ctx.lineTo(x,yl); if(st==='ohlc'){ ctx.moveTo(x-bw/2,yo); ctx.lineTo(x,yo); ctx.moveTo(x,yc); ctx.lineTo(x+bw/2,yc); ctx.stroke(); }
              else { const paper=(window._psInkSet?window._psInkSet().paper:'#fff'); ctx.stroke(); const top=Math.min(yo,yc), h=Math.max(1,Math.abs(yo-yc)); if(hol&&q.c>=q.o){ ctx.fillStyle=paper; ctx.fillRect(x-bw/2,top,bw,h); ctx.strokeRect(x-bw/2,top,bw,h); } else { ctx.fillRect(x-bw/2,top,bw,h); } } });
            [[s1,m1,'#ff7f0e'],[s2,m2,'#9467bd'],[bm,20,'#1f77b4']].forEach(a=>{ if(!a[0]) return; ctx.beginPath(); let st2=false; a[0].forEach((v,i)=>{ if(!isFinite(v)) return; const x=X.getPixelForValue(i), y=Y.getPixelForValue(v); st2?ctx.lineTo(x,y):ctx.moveTo(x,y); st2=true; }); ctx.strokeStyle=a[2]; ctx.lineWidth=1.6; ctx.stroke(); });
            ctx.restore(); }}]});
        setStatus(n+' bars drawn'+(bad?' ('+bad+' rows have High/Low that do not contain Open/Close — check your column choice)':'')+'. Hover for O/H/L/C.'); });
  });
  if(window.PSX&&PSX.bump) PSX.bump('v77',116,'Candlestick / OHLC charts with volume, SMAs, Bollinger bands and hover read-out');
})();
;
/* ===== step 117 (plan 14/20): Compare Groups with Significance Stars — mean ± SEM/SD bars with points, Welch / Student t or Mann–Whitney for all pairs or vs control, Bonferroni / Holm correction, brackets with ns / * / ** / *** / ****, results table ===== */
(function(){
  const R=window._psAnalysis, H2=window._psHelpers; if(!R||!H2) return;
  const $=id=>document.getElementById(id), esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const PAL=['#1f77b4','#d62728','#2ca02c','#ff7f0e','#9467bd','#8c564b','#e377c2','#17becf'];
  function lg(x){ const c=[76.18009172947146,-86.50532032941677,24.01409824083091,-1.231739572450155,0.001208650973866179,-0.000005395239384953]; let y=x,t=x+5.5; t-=(x+.5)*Math.log(t); let s=1.000000000190015; for(let j=0;j<6;j++) s+=c[j]/++y; return -t+Math.log(2.5066282746310005*s/x); }
  function bcf(x,a,b){ const FP=1e-300; let qab=a+b,qap=a+1,qam=a-1,c=1,d=1-qab*x/qap; if(Math.abs(d)<FP) d=FP; d=1/d; let h=d; for(let m=1;m<=300;m++){ const m2=2*m; let aa=m*(b-m)*x/((qam+m2)*(a+m2)); d=1+aa*d; if(Math.abs(d)<FP) d=FP; c=1+aa/c; if(Math.abs(c)<FP) c=FP; d=1/d; h*=d*c; aa=-(a+m)*(qab+m)*x/((a+m2)*(qap+m2)); d=1+aa*d; if(Math.abs(d)<FP) d=FP; c=1+aa/c; if(Math.abs(c)<FP) c=FP; d=1/d; const del=d*c; h*=del; if(Math.abs(del-1)<3e-14) break; } return h; }
  function ib(x,a,b){ if(x<=0) return 0; if(x>=1) return 1; const bt=Math.exp(lg(a+b)-lg(a)-lg(b)+a*Math.log(x)+b*Math.log(1-x)); return x<(a+1)/(a+b+2)?bt*bcf(x,a,b)/a:1-bt*bcf(1-x,b,a)/b; }
  const pT=(t,df)=>ib(df/(df+t*t),df/2,.5);
  function erfc(x){ const z=Math.abs(x), t=1/(1+.5*z), r=t*Math.exp(-z*z-1.26551223+t*(1.00002368+t*(.37409196+t*(.09678418+t*(-.18628806+t*(.27886807+t*(-1.13520398+t*(1.48851587+t*(-.82215223+t*.17087277))))))))); return x>=0?r:2-r; }
  const mean=a=>a.reduce((x,y)=>x+y,0)/a.length, vr=a=>{ const m=mean(a); return a.reduce((s,v)=>s+(v-m)**2,0)/(a.length-1); };
  function welch(a,b,student){ const na=a.length, nb=b.length; if(na<2||nb<2) return {p:NaN,t:NaN,df:NaN}; const va=vr(a), vb=vr(b); let t,df;
    if(student){ df=na+nb-2; const sp=((na-1)*va+(nb-1)*vb)/df; t=(mean(a)-mean(b))/Math.sqrt(sp*(1/na+1/nb)); } else { const se=va/na+vb/nb; t=(mean(a)-mean(b))/Math.sqrt(se); df=se*se/((va/na)**2/(na-1)+(vb/nb)**2/(nb-1)); }
    return {t,df,p:isFinite(t)?pT(t,df):NaN}; }
  function mwu(a,b){ const all=a.map(v=>[v,0]).concat(b.map(v=>[v,1])).sort((x,y)=>x[0]-y[0]), n=all.length, rk=new Array(n); let ties=0; for(let i=0;i<n;){ let j=i; while(j<n-1&&all[j+1][0]===all[i][0]) j++; const r=(i+j)/2+1; for(let k=i;k<=j;k++) rk[k]=r; const t=j-i+1; ties+=t**3-t; i=j+1; }
    let ra=0; all.forEach((q,i)=>{ if(q[1]===0) ra+=rk[i]; }); const na=a.length, nb=b.length, U=ra-na*(na+1)/2, mu=na*nb/2, sg=Math.sqrt(na*nb/12*((n+1)-ties/(n*(n-1)))); if(!(sg>0)) return {p:NaN,t:NaN,df:NaN};
    const z=(Math.abs(U-mu)-.5)/sg; return {t:U,df:NaN,p:Math.min(1,erfc(Math.max(0,z)/Math.SQRT2))}; }
  const stars=p=>!(p>=0)?'?':p<1e-4?'****':p<1e-3?'***':p<1e-2?'**':p<.05?'*':'ns';
  function groups(o){ const out=[]; if(o.mode==='group'){ const y=columns[o.y], g=columns[o.g], map={}, order=[]; for(let r=0;r<numRows;r++){ const v=parseFloat(y.values[r]), k=String(g.values[r]).trim(); if(!isFinite(v)||k==='') continue; if(!map[k]){ map[k]=[]; order.push(k); } map[k].push(v); } order.forEach(k=>out.push({name:k,v:map[k]})); }
    else o.cols.forEach(ci=>{ const v=columns[ci].values.map(parseFloat).filter(isFinite); if(v.length) out.push({name:columns[ci].longName||columns[ci].name,v}); }); return out.map(g=>{ const n=g.v.length, m=mean(g.v), sd=n>1?Math.sqrt(vr(g.v)):0; return {name:g.name,v:g.v,n,m,sd,e:o.err==='sd'?sd:sd/Math.sqrt(n)}; }); }
  let seed=5; const rnd=()=>{ seed=(seed*16807)%2147483647; return seed/2147483647; };
  R.add('Compare Groups with Significance Stars…',()=>{
    const sel=(typeof getSelectedYCols==='function'?getSelectedYCols():[]);
    const checks=columns.map((c,i)=>'<label style="display:block"><input type="checkbox" class="cgC" value="'+i+'"'+((sel.length?sel.indexOf(i)>=0:c.type!=='X')?' checked':'')+'> '+esc(c.name+' — '+(c.longName||c.name))+'</label>').join(''), copt=columns.map((c,i)=>'<option value="'+i+'">'+esc(c.name+' — '+(c.longName||c.name))+'</option>').join('');
    showPrompt('Compare Groups with Significance Stars',
      '<label>Data <select class="num" id="cgM"><option value="cols">One group per ticked column</option><option value="group">Group by category column</option></select></label><div style="max-height:100px;overflow:auto;border:1px solid #9fc4d6;padding:4px 6px;margin:6px 0">'+checks+'</div><div id="cgG" style="display:none"><label>Values <select class="num" id="cgY">'+copt+'</select></label> <label>Group by <select class="num" id="cgGc">'+copt+'</select></label></div>'+
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:6px"><label>Test <select class="num" id="cgT"><option value="welch">Welch t-test</option><option value="student">Student t-test</option><option value="mw">Mann–Whitney U</option></select></label><label>Pairs <select class="num" id="cgP"><option value="all">all pairs</option><option value="ctrl">each vs first group</option></select></label><label>Correction <select class="num" id="cgA"><option value="holm">Holm</option><option value="bonf">Bonferroni</option><option value="none">none</option></select></label></div>'+
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:6px"><label>Bars show <select class="num" id="cgE"><option value="sem">mean ± SEM</option><option value="sd">mean ± SD</option></select></label><label><input type="checkbox" id="cgPt" checked> points</label><label><input type="checkbox" id="cgNs"> hide “ns” brackets</label><label><input type="checkbox" id="cgPv"> show p-values instead of stars</label><label><input type="checkbox" id="cgW"> results to worksheet</label></div>',
      ()=>{ const mode=$('cgM').value, cols=[].slice.call(document.querySelectorAll('.cgC')).filter(e=>e.checked).map(e=>+e.value); if(mode==='cols'&&cols.length<2) return setStatus('Tick at least 2 columns.');
        const o={mode,cols,y:+$('cgY').value,g:+$('cgGc').value,err:$('cgE').value}, G=groups(o); if(G.length<2) return setStatus('Need at least 2 groups with data.');
        const test=$('cgT').value, prs=[]; for(let i=0;i<G.length;i++) for(let j=i+1;j<G.length;j++){ if($('cgP').value==='ctrl'&&i!==0) continue; const r=test==='mw'?mwu(G[i].v,G[j].v):welch(G[i].v,G[j].v,test==='student'); prs.push({i,j,t:r.t,df:r.df,p:r.p}); }
        const m=prs.length, ord=prs.map((q,k)=>k).sort((a,b)=>(prs[a].p||1)-(prs[b].p||1)), corr=$('cgA').value; let run=0; ord.forEach((k,r)=>{ const p=prs[k].p; prs[k].adj=corr==='none'?p:corr==='bonf'?Math.min(1,p*m):(run=Math.max(run,Math.min(1,p*(m-r))),run); });
        const shown=prs.filter(q=>!($('cgNs').checked&&!(q.adj<.05)));
        /* bracket levels */ shown.sort((a,b)=>(a.j-a.i)-(b.j-b.i)); const lv=[]; shown.forEach(q=>{ let L=0; while(lv.some(z=>z.L===L&&!(q.j<z.i||q.i>z.j))) L++; q.L=L; lv.push({i:q.i,j:q.j,L}); }); const nl=shown.length?__psMax(shown.map(q=>q.L))+1:0;
        if($('cgW').checked) H2.addCols([['Group A',prs.map(q=>G[q.i].name)],['Group B',prs.map(q=>G[q.j].name)],['Statistic',prs.map(q=>q.t)],['df',prs.map(q=>q.df)],['p',prs.map(q=>q.p)],['p adjusted',prs.map(q=>q.adj)]].map(a=>a));
        const showPts=$('cgPt').checked, usePv=$('cgPv').checked; let top=-Infinity,bot=Infinity; G.forEach(g=>{ top=Math.max(top,g.m+g.e,showPts?__psMax(g.v):-Infinity); bot=Math.min(bot,g.m-g.e,showPts?__psMin(g.v):Infinity); }); bot=Math.min(bot,0); const rng=(top-bot)||1;
        switchView('graph'); try{ if(chart) chart.destroy(); }catch(_){}
        const ink=getComputedStyle(document.body).getPropertyValue('--ink-dim')||'#555';
        chart=new Chart($('mainChart').getContext('2d'),{type:'bar',data:{labels:G.map(g=>g.name),datasets:[{label:'g',data:G.map(()=>null)}]},options:{responsive:true,maintainAspectRatio:false,animation:false,plugins:{legend:{display:false},tooltip:{enabled:false}},scales:{x:{ticks:{color:ink},grid:{display:false}},y:{min:bot,max:top+rng*(0.08+0.11*nl),title:{display:true,text:'Value ('+(o.err==='sd'?'mean ± SD':'mean ± SEM')+')',color:ink},ticks:{color:ink}}}},
          plugins:[{id:'psStars',afterDatasetsDraw(c){ const T=window._psInkSet?window._psInkSet():{dark:false,ink:'#111',dim:'#444',paper:'#fff'}; const X=c.scales.x,Y=c.scales.y,ctx=c.ctx,cw=X.width/G.length,half=cw*.3; seed=5; ctx.save();
            G.forEach((g,i)=>{ const cx=X.getPixelForValue(i), y0=Y.getPixelForValue(Math.max(0,Y.min)), ym=Y.getPixelForValue(g.m); ctx.globalAlpha=.55; ctx.fillStyle=PAL[i%PAL.length]; ctx.fillRect(cx-half,Math.min(y0,ym),half*2,Math.abs(ym-y0)); ctx.globalAlpha=1; ctx.strokeStyle=T.ink; ctx.lineWidth=1.2; ctx.strokeRect(cx-half,Math.min(y0,ym),half*2,Math.abs(ym-y0));
              if(showPts){ ctx.fillStyle=T.dark?'rgba(226,232,240,.65)':'rgba(20,20,20,.6)'; g.v.forEach(v=>{ ctx.beginPath(); ctx.arc(cx+(rnd()-.5)*half*1.3,Y.getPixelForValue(v),2.6,0,6.2832); ctx.fill(); }); }
              const a=Y.getPixelForValue(g.m-g.e), b=Y.getPixelForValue(g.m+g.e); ctx.strokeStyle=T.ink; ctx.lineWidth=1.8; ctx.beginPath(); ctx.moveTo(cx,a); ctx.lineTo(cx,b); ctx.moveTo(cx-6,a); ctx.lineTo(cx+6,a); ctx.moveTo(cx-6,b); ctx.lineTo(cx+6,b); ctx.stroke(); });
            const base=Y.getPixelForValue(top)-14; shown.forEach(q=>{ const y=base-q.L*24, x1=X.getPixelForValue(q.i), x2=X.getPixelForValue(q.j); ctx.strokeStyle=T.ink; ctx.lineWidth=1.3; ctx.beginPath(); ctx.moveTo(x1,y+6); ctx.lineTo(x1,y); ctx.lineTo(x2,y); ctx.lineTo(x2,y+6); ctx.stroke();
              ctx.fillStyle=T.ink; ctx.textAlign='center'; ctx.textBaseline='bottom'; ctx.font=(usePv?'11px':(q.adj<.05?'bold 15px':'12px'))+' Arial,sans-serif'; ctx.fillText(usePv?(q.adj<.0001?'p<0.0001':'p='+(+q.adj.toPrecision(2))):stars(q.adj),(x1+x2)/2,y+(usePv||q.adj>=.05?-1:4)); }); ctx.restore(); }}]});
        const sig=prs.filter(q=>q.adj<.05).length; setStatus(prs.length+' comparison(s), '+sig+' significant at adjusted p < 0.05 ('+({welch:'Welch t',student:'Student t',mw:'Mann–Whitney'})[test]+', '+({holm:'Holm',bonf:'Bonferroni',none:'no'})[corr]+' correction).');
        setTimeout(()=>showPrompt('Comparisons — results','<div style="overflow:auto;max-height:55vh"><table style="border-collapse:collapse;font:12px Consolas,monospace"><tr>'+['A','B','stat','df','p','adj. p',''].map(h=>'<th style="border:1px solid #9fc4d6;padding:2px 6px">'+h+'</th>').join('')+'</tr>'+prs.map(q=>'<tr>'+[esc(G[q.i].name),esc(G[q.j].name),isFinite(q.t)?(+q.t.toPrecision(4)):'-',isFinite(q.df)?(+q.df.toPrecision(4)):'-',isFinite(q.p)?q.p.toExponential(2):'-',isFinite(q.adj)?q.adj.toExponential(2):'-',stars(q.adj)].map(v=>'<td style="border:1px solid #9fc4d6;padding:2px 6px;text-align:right">'+v+'</td>').join('')+'</tr>').join('')+'</table></div><div class="small" style="margin-top:6px">* p<0.05, ** p<0.01, *** p<0.001, **** p<0.0001 (after correction). Stars use adjusted p.</div>',()=>{}),60); });
    setTimeout(()=>{ const m=$('cgM'); if(m) m.onchange=()=>{ $('cgG').style.display=m.value==='group'?'block':'none'; }; },30);
  });
  if(window.PSX&&PSX.bump) PSX.bump('v78',117,'Compare Groups with Significance Stars: Welch/Student t or Mann–Whitney, Holm/Bonferroni, bracket stars on bars, results table');
})();
