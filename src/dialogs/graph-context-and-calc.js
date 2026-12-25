/* ===== v21 step 6: new "Analysis" menu + Differentiate, Integrate, Interpolate (linear / cubic spline), Savitzky–Golay smoothing ===== */
(function(){
  const mb=document.getElementById('menubar'); if(!mb) return;
  const $=id=>document.getElementById(id);
  const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const cname=c=>c.longName||c.name;
  const f4=v=>(v===undefined||v===null||isNaN(v))?'—':String(+Number(v).toPrecision(5));

  /* ---- shared Analysis-menu registry: later steps call window._psAnalysis.add(label, fn) ---- */
  const items=[]; let pop=null, aCache=null;
  const reg=window._psAnalysis={add(label,fn,sep){ items.push({label,fn,sep:!!sep}); (window._psAnalysisList=window._psAnalysisList||[]).push({label,fn}); }};
  const btn=document.createElement('button'); btn.className='m-stub'; btn.textContent='Analysis'; btn.id='psAnalysisBtn';
  const st=[...mb.querySelectorAll('.m-stub')].find(b=>b.textContent==='Statistics'||b.dataset.en==='Statistics');
  if(st&&st.nextSibling) mb.insertBefore(btn,st.nextSibling); else mb.insertBefore(btn,$('omSearch')||null);
  const close=()=>{ if(pop){ if(pop.isConnected) pop.remove(); pop=null; } btn.style.background=''; };
  btn.onclick=e=>{
    e.stopPropagation(); if(pop&&!pop.isConnected){ pop=null; btn.style.background=''; }
    if(pop){ close(); return; }
    document.querySelectorAll('.m-item.open').forEach(m=>m.classList.remove('open')); document.dispatchEvent(new Event('ps-close-menus'));   /* only one menu panel at a time */
    const big=innerWidth<=860; if(!btn.classList.contains('ps-menu-ovf')) btn.style.background='#dcecfa';
    if(!aCache||aCache.n!==items.length||aCache.big!==big){   /* step 6a perf: build the Analysis panel once, reuse it */
      const p=document.createElement('div'); p.className='psPop';
      p.style.cssText='position:fixed;z-index:99999;background:#fff;border:1px solid #888;box-shadow:2px 4px 10px rgba(0,0,0,.3);padding:2px 0;min-width:'+(big?220:200)+'px;max-width:'+(big?'94vw':'420px')+';overflow:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;font:'+(big?15:12)+'px Arial,sans-serif;color:#111';
      const pad='padding:'+(big?'11px 16px':'5px 14px')+';white-space:'+(big?'normal':'nowrap')+';';
      const fr=document.createDocumentFragment();
      items.forEach(it=>{
        if(it.sep){ const s=document.createElement('div'); s.className='psPS'; fr.appendChild(s); }
        const d=document.createElement('div'); d.className='psPI'; d.textContent=it.label; d.style.cssText=pad;
        d._run=()=>{ close(); try{ it.fn(); }catch(err){ setStatus('Error: '+err.message); } };
        fr.appendChild(d);
      });
      p.appendChild(fr);
      p.addEventListener('click',ev=>{ const d=ev.target.closest&&ev.target.closest('.psPI'); if(!d||!d._run) return; ev.stopPropagation(); d._run(); });
      aCache={p,n:items.length,big};
    }
    pop=aCache.p; pop.style.left='0px'; document.body.appendChild(pop);
    const rawR=btn.getBoundingClientRect();
    const r=(typeof window._psResolveMenuAnchorRect==='function')?window._psResolveMenuAnchorRect(btn,rawR):rawR;
    const vh=window.innerHeight||800, vw=window.innerWidth||1280;
    const top=Math.max(4,Math.min(r.bottom,vh-100));
    pop.style.maxHeight=Math.min(vh*0.72,Math.max(160,vh-top-8))+'px';
    pop.style.left=Math.max(4,Math.min(r.left,vw-pop.offsetWidth-4))+'px'; pop.style.top=top+'px';
  };
  document.addEventListener('click',close); document.addEventListener('keydown',e=>{ if(e.key==='Escape') close(); });
  document.addEventListener('click',e=>{ if(pop&&!pop.contains(e.target)&&e.target!==btn) close(); },true);
  document.addEventListener('ps-close-menus',close); window.addEventListener('resize',close); mb.addEventListener('scroll',close,{passive:true});

  /* ---- shared helpers (also used by later steps) ---- */
  const H2=window._psHelpers={
    cur(){ const f=selFocus||selAnchor; const i=f?f.ci:psDefaultCol(); return columns[i]?i:-1; },
    xcol(yi){ if(typeof window.getXColForY==='function'&&columns[yi]&&columns[yi].type!=='X'){ const px=window.getXColForY(yi); return (px>=0&&px!==yi)?px:-1; } let xi=columns.findIndex(c=>c.type==='X'); return xi===yi?-1:xi; },
    xy(yi,xi){ const x=[],y=[],rows=[]; const X=xi>=0?columns[xi]:null; const ex=window._excludedRowIndices;
      for(let r=0;r<numRows;r++){ if(ex&&ex.has(r)) continue; const yv=parseFloat(columns[yi].values[r]); if(isNaN(yv)) continue; let xv=r+1; if(X){ xv=parseFloat(X.values[r]); if(isNaN(xv)) continue; } x.push(xv); y.push(yv); rows.push(r); }
      return {x,y,rows}; },
    sorted(p){ for(let i=1;i<p.x.length;i++) if(p.x[i]<=p.x[i-1]) return false; return true; },
    addCols(defs,msg){ /* defs: [[longName, values[]]] */
      snapshotState(); const mx=__psMax([numRows,...defs.map(d=>d[1].length)]);
      while(numRows<mx){ columns.forEach(c=>c.values.push('')); numRows++; }
      defs.forEach(d=>{ const idx=columns.length; columns.push({name:colLetter(idx%26)+(idx>=26?Math.floor(idx/26):''),longName:d[0],type:d[2]||'Y',values:Array.from({length:numRows},(_,i)=>(i<d[1].length&&d[1][i]!==''&&d[1][i]!==null&&!(typeof d[1][i]==='number'&&isNaN(d[1][i])))?String(+Number(d[1][i]).toPrecision(10)):'')}); });
      renderSheet(); scheduleAutosave(); if(msg) setStatus(msg); },
    opts(sel,withRow){ return (withRow?'<option value="-1">(row number)</option>':'')+columns.map((c,i)=>'<option value="'+i+'"'+(i===sel?' selected':'')+'>'+esc(c.name+' — '+cname(c))+'</option>').join(''); }
  };
  const need=()=>{ const yi=H2.cur(); if(yi<0){ setStatus('Select a column first.'); return null; } return yi; };

  function ask(title,extra,cb){
    const yi=need(); if(yi===null) return; const xi=H2.xcol(yi);
    showPrompt(title,'<label>Y column<br><select class="num" style="width:100%" id="anY">'+H2.opts(yi)+'</select></label><br><br>'+
      '<label>X column<br><select class="num" style="width:100%" id="anX">'+H2.opts(xi,true).replace('value="'+xi+'"','value="'+xi+'" selected')+'</select></label>'+(extra?'<br><br>'+extra:''),
      ()=>{ const y=+$('anY').value, x=+$('anX').value, p=H2.xy(y,x);
        if(p.x.length<3) return setStatus('Need at least 3 numeric points.');
        if(!H2.sorted(p)) return setStatus('X must be strictly increasing — sort the worksheet by X first.');
        cb(y,x,p); });
  }
  /* Differentiate: central differences, one-sided at the ends */
  reg.add('Differentiate (dY/dX)',()=>ask('Differentiate',null,(yi,xi,p)=>{
    const n=p.x.length, d=window.PSCalc?PSCalc.derivative(p.x,p.y,1,4):p.x.map((_,i)=>{ const a=i===0?0:i-1, b=i===n-1?n-1:i+1; return (p.y[b]-p.y[a])/(p.x[b]-p.x[a]); });
    const out=new Array(numRows).fill(''); p.rows.forEach((r,i)=>out[r]=d[i]);
    H2.addCols([['dY/dX('+columns[yi].name+')',out]],'Added dY/dX of column '+columns[yi].name+' (finite differences, 4th-order accurate).'); }));
  /* Integrate: cumulative trapezoid + total */
  reg.add('Integrate (cumulative area)',()=>ask('Integrate',null,(yi,xi,p)=>{
    let t=0; const cum=window.PSCalc?PSCalc.cumulative(p.x,p.y,'cubic'):[0]; if(window.PSCalc) t=cum[cum.length-1]; else for(let i=1;i<p.x.length;i++){ t+=(p.x[i]-p.x[i-1])*(p.y[i]+p.y[i-1])/2; cum.push(t); }
    const out=new Array(numRows).fill(''); p.rows.forEach((r,i)=>out[r]=cum[i]);
    H2.addCols([['∫'+columns[yi].name+' dx',out]],'Integral of '+columns[yi].name+' = '+f4(t)+' (cubic rule; Plot > Differentiate & Integrate shows all methods) — cumulative values added as a new column.'); }));
  /* Interpolate */
  function spline(x,y){ const n=x.length, h=[], al=[0], l=[1], mu=[0], z=[0], c=new Array(n).fill(0), b=[], d=[];
    for(let i=0;i<n-1;i++) h[i]=x[i+1]-x[i];
    for(let i=1;i<n-1;i++) al[i]=3/h[i]*(y[i+1]-y[i])-3/h[i-1]*(y[i]-y[i-1]);
    for(let i=1;i<n-1;i++){ l[i]=2*(x[i+1]-x[i-1])-h[i-1]*mu[i-1]; mu[i]=h[i]/l[i]; z[i]=(al[i]-h[i-1]*z[i-1])/l[i]; }
    for(let j=n-2;j>=0;j--){ c[j]=z[j]-(mu[j]||0)*c[j+1]; b[j]=(y[j+1]-y[j])/h[j]-h[j]*(c[j+1]+2*c[j])/3; d[j]=(c[j+1]-c[j])/(3*h[j]); }
    return v=>{ let i=n-2; if(v<=x[0]) i=0; else if(v<x[n-1]){ i=0; while(x[i+1]<v) i++; } const dx=v-x[i]; return y[i]+b[i]*dx+c[i]*dx*dx+d[i]*dx*dx*dx; }; }
  reg.add('Interpolate (resample)…',()=>ask('Interpolate / Resample',
    '<label>Method<br><select class="num" style="width:100%" id="inM"><option value="linear">Linear</option><option value="spline" selected>Cubic spline</option></select></label><br><br>'+
    '<label>Number of new points (2–5000)<br><input class="num" style="width:100%" id="inN" value="100"></label>',
    (yi,xi,p)=>{ const N=parseInt($('inN').value), meth=$('inM').value; if(!(N>=2&&N<=5000)) return setStatus('Points must be 2 to 5000.');
      const x0=p.x[0], x1=p.x[p.x.length-1], nx=[], ny=[], sp=meth==='spline'&&p.x.length>=3?spline(p.x,p.y):null;
      for(let i=0;i<N;i++){ const v=x0+(x1-x0)*i/(N-1); nx.push(v);
        if(sp) ny.push(sp(v)); else { let k=0; while(k<p.x.length-2&&p.x[k+1]<v) k++; ny.push(p.y[k]+(p.y[k+1]-p.y[k])*(v-p.x[k])/(p.x[k+1]-p.x[k])); } }
      H2.addCols([['X interp',nx,'X'],['Y interp('+columns[yi].name+')',ny]],'Interpolated '+N+' points ('+(sp?'cubic spline':'linear')+') into 2 new columns.'); }));
  /* Savitzky–Golay */
  function polyFit(xs,ys,deg){ const m=deg+1, A=Array.from({length:m},()=>new Array(m+1).fill(0));
    xs.forEach((x,i)=>{ const pw=[1]; for(let k=1;k<=2*deg;k++) pw.push(pw[k-1]*x); for(let r=0;r<m;r++){ for(let c=0;c<m;c++) A[r][c]+=pw[r+c]; A[r][m]+=pw[r]*ys[i]; } });
    for(let c=0;c<m;c++){ let p=c; for(let r=c+1;r<m;r++) if(Math.abs(A[r][c])>Math.abs(A[p][c])) p=r; [A[c],A[p]]=[A[p],A[c]]; if(Math.abs(A[c][c])<1e-14) return null;
      for(let r=0;r<m;r++){ if(r===c) continue; const f=A[r][c]/A[c][c]; for(let k=c;k<=m;k++) A[r][k]-=f*A[c][k]; } }
    return A.map((r,i)=>r[m]/r[i]); }
  const pv=(c,x)=>c.reduce((t,v,k)=>t+v*Math.pow(x,k),0);
  window._psHelpers.savgol=function(y,w,deg){ const n=y.length,h=(w-1)/2,out=new Array(n); const idx=Array.from({length:w},(_,j)=>j-h);
    for(let i=0;i<n;i++){ let s=i-h,e=i+h; if(s<0){ s=0; e=w-1; } if(e>=n){ e=n-1; s=n-w; } const xs=[],ys=[]; for(let j=s;j<=e;j++){ xs.push(j-i); ys.push(y[j]); }
      const c=polyFit(xs,ys,deg); out[i]=c?c[0]:y[i]; } return out; };
  reg.add('Smooth (Savitzky–Golay)…',()=>ask('Savitzky–Golay Smoothing',
    '<label>Window size (odd, 5–101)<br><input class="num" style="width:100%" id="sgW" value="11"></label><br><br><label>Polynomial order (1–5)<br><input class="num" style="width:100%" id="sgD" value="3"></label>',
    (yi,xi,p)=>{ let w=parseInt($('sgW').value), d=parseInt($('sgD').value); if(!(w>=5&&w<=101)) return setStatus('Window must be 5–101.'); if(w%2===0) w++; if(!(d>=1&&d<=5)||d>=w) return setStatus('Order must be 1–5 and smaller than the window.');
      if(w>p.y.length) return setStatus('Window is longer than the data ('+p.y.length+' points).');
      const s=H2.savgol(p.y,w,d), out=new Array(numRows).fill(''); p.rows.forEach((r,i)=>out[r]=s[i]);
      H2.addCols([['SG'+w+'/'+d+'('+columns[yi].name+')',out]],'Savitzky–Golay smoothing (window '+w+', order '+d+') added as a new column.'); }));
})();
;
/* ===== v21 step 7: Analysis › Baseline subtraction (linear / iterative polynomial) and Normalize (max, area, range, z-score, % of sum) ===== */
(function(){
  const R=window._psAnalysis, H2=window._psHelpers; if(!R||!H2) return;
  const $=id=>document.getElementById(id);
  const f4=v=>String(+Number(v).toPrecision(5));
  function ask(title,extra,cb){
    const yi=H2.cur(); if(yi<0) return setStatus('Select a column first.'); const xi=H2.xcol(yi);
    showPrompt(title,'<label>Y column<br><select class="num" style="width:100%" id="bnY">'+H2.opts(yi)+'</select></label><br><br>'+
      '<label>X column<br><select class="num" style="width:100%" id="bnX">'+H2.opts(xi,true).replace('value="'+xi+'"','value="'+xi+'" selected')+'</select></label>'+(extra?'<br><br>'+extra:''),
      ()=>{ const y=+$('bnY').value, x=+$('bnX').value, p=H2.xy(y,x); if(p.x.length<3) return setStatus('Need at least 3 numeric points.'); cb(y,x,p); });
  }
  function solve(A,b){ const n=b.length, M=A.map((r,i)=>r.concat([b[i]]));
    for(let c=0;c<n;c++){ let p=c; for(let r=c+1;r<n;r++) if(Math.abs(M[r][c])>Math.abs(M[p][c])) p=r; [M[c],M[p]]=[M[p],M[c]]; if(Math.abs(M[c][c])<1e-14) return null;
      for(let r=0;r<n;r++){ if(r===c) continue; const f=M[r][c]/M[c][c]; for(let k=c;k<=n;k++) M[r][k]-=f*M[c][k]; } }
    return M.map((r,i)=>r[n]/r[i]); }
  function polyfit(xs,ys,deg){ const m=deg+1, A=Array.from({length:m},()=>new Array(m).fill(0)), b=new Array(m).fill(0);
    xs.forEach((x,i)=>{ const pw=[1]; for(let k=1;k<=2*deg;k++) pw.push(pw[k-1]*x); for(let r=0;r<m;r++){ for(let c=0;c<m;c++) A[r][c]+=pw[r+c]; b[r]+=pw[r]*ys[i]; } });
    return solve(A,b); }
  const ev=(c,x)=>{ let t=0; for(let k=c.length-1;k>=0;k--) t=t*x+c[k]; return t; };

  R.add('Subtract Baseline…',()=>ask('Subtract Baseline',
    '<label>Method<br><select class="num" style="width:100%" id="bnM"><option value="poly" selected>Iterative polynomial (follows the lower envelope)</option><option value="linear">Straight line (first to last point)</option><option value="min">Constant (data minimum)</option></select></label><br><br>'+
    '<label>Polynomial degree (1–8, for the polynomial method)<br><input class="num" style="width:100%" id="bnD" value="3"></label><br><br>'+
    '<label>Iterations (1–200)<br><input class="num" style="width:100%" id="bnI" value="100"></label><br><br>'+
    '<label><input type="checkbox" id="bnB" checked> Also add the baseline itself as a column</label>',
    (yi,xi,p)=>{
      const n=p.x.length, m=$('bnM').value, deg=Math.max(1,Math.min(8,parseInt($('bnD').value)||3)), it=Math.max(1,Math.min(200,parseInt($('bnI').value)||100));
      const x0=p.x[0], sc=(p.x[n-1]-x0)||1, t=p.x.map(v=>(v-x0)/sc*2-1);
      let base;
      if(m==='min'){ const mn=__psMin([...p.y]); base=p.y.map(()=>mn); }
      else if(m==='linear'){ base=p.x.map(v=>p.y[0]+(p.y[n-1]-p.y[0])*(v-p.x[0])/((p.x[n-1]-p.x[0])||1)); }
      else {
        if(deg>=n) return setStatus('Degree must be smaller than the number of points.');
        let w=p.y.slice(), fit=null;
        for(let k=0;k<it;k++){ const c=polyfit(t,w,deg); if(!c) return setStatus('Baseline fit failed — try a lower degree.'); fit=t.map(v=>ev(c,v)); let ch=0; w=w.map((v,i)=>{ const nv=Math.min(v,fit[i]); ch=Math.max(ch,Math.abs(nv-v)); return nv; }); if(ch<1e-9*(__psMax([...p.y])-__psMin([...p.y])||1)) break; }
        base=fit;
      }
      const corr=p.y.map((v,i)=>v-base[i]), oc=new Array(numRows).fill(''), ob=new Array(numRows).fill('');
      p.rows.forEach((r,i)=>{ oc[r]=corr[i]; ob[r]=base[i]; });
      const defs=[['BaseSub('+columns[yi].name+')',oc]]; if($('bnB').checked) defs.push(['Baseline('+columns[yi].name+')',ob]);
      H2.addCols(defs,'Baseline subtracted ('+(m==='poly'?'polynomial degree '+deg:m)+'). Max remaining value: '+f4(__psMax([...corr]))+'.'); }));

  R.add('Normalize Column…',()=>ask('Normalize',
    '<label>Normalize to<br><select class="num" style="width:100%" id="nmM"><option value="max">Maximum = 1</option><option value="range" selected>Range 0 – 1</option><option value="area">Area = 1 (trapezoid, needs X)</option><option value="z">Z-score (mean 0, SD 1)</option><option value="sum">Percent of sum</option></select></label>',
    (yi,xi,p)=>{
      const m=$('nmM').value, n=p.y.length; let v; const mn=__psMin([...p.y]), mx=__psMax([...p.y]);
      if(m==='max'){ const a=__psMax([...p.y.map(Math.abs)]); if(!a) return setStatus('All values are 0.'); v=p.y.map(q=>q/a); }
      else if(m==='range'){ if(mx===mn) return setStatus('All values are equal.'); v=p.y.map(q=>(q-mn)/(mx-mn)); }
      else if(m==='area'){ if(!H2.sorted(p)) return setStatus('X must be strictly increasing for area normalization.'); let a=0; for(let i=1;i<n;i++) a+=(p.x[i]-p.x[i-1])*(p.y[i]+p.y[i-1])/2; if(!a) return setStatus('Area is 0.'); v=p.y.map(q=>q/a); }
      else if(m==='z'){ const me=p.y.reduce((a,b)=>a+b,0)/n, sd=Math.sqrt(p.y.reduce((a,b)=>a+(b-me)**2,0)/(n-1)); if(!sd) return setStatus('No spread.'); v=p.y.map(q=>(q-me)/sd); }
      else { const s=p.y.reduce((a,b)=>a+b,0); if(!s) return setStatus('Values sum to 0.'); v=p.y.map(q=>q/s*100); }
      const out=new Array(numRows).fill(''); p.rows.forEach((r,i)=>out[r]=v[i]);
      H2.addCols([['Norm-'+m+'('+columns[yi].name+')',out]],'Normalized column '+columns[yi].name+' ('+m+') — new column added.'); }));
})();
;
/* ===== v21 step 8: Analysis › Fill Column (row numbers, linear/geometric series, uniform & normal random, repeat pattern) ===== */
(function(){
  const R=window._psAnalysis, H2=window._psHelpers; if(!R||!H2) return;
  const $=id=>document.getElementById(id);
  const gauss=()=>{ let u=0,v=0; while(!u) u=Math.random(); while(!v) v=Math.random(); return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v); };
  R.add('Fill Column…',()=>{
    const ci=H2.cur(); if(ci<0) return setStatus('Select a column first.');
    showPrompt('Fill Column — '+columns[ci].name,
      '<label>Fill with<br><select class="num" style="width:100%" id="flM"><option value="row">Row numbers (1, 2, 3…)</option><option value="lin" selected>Linear series (start, step)</option><option value="geo">Geometric series (start, ratio)</option><option value="uni">Uniform random (min, max)</option><option value="nrm">Normal random (mean, SD)</option><option value="rep">Repeating list (a,b,c,…)</option></select></label><br><br>'+
      '<div style="display:flex;gap:6px"><label style="flex:1">A<br><input class="num" style="width:100%" id="flA" value="0"></label><label style="flex:1">B<br><input class="num" style="width:100%" id="flB" value="1"></label></div>'+
      '<p class="small">A / B mean: Linear = start, step · Geometric = start, ratio · Uniform = min, max · Normal = mean, SD. For a repeating list type values in A separated by commas (e.g. 1,2,3).</p><br>'+
      '<label>Rows to fill<br><input class="num" style="width:100%" id="flN" value="'+numRows+'"></label>',
      ()=>{
        const m=$('flM').value, N=parseInt($('flN').value); if(!(N>=1&&N<=100000)) return setStatus('Rows must be 1–100000.');
        const A=parseFloat($('flA').value), B=parseFloat($('flB').value); let v=[];
        if(m==='rep'){ const L=$('flA').value.split(',').map(s=>s.trim()).filter(s=>s!==''); if(!L.length) return setStatus('Type a comma-separated list in A.'); v=Array.from({length:N},(_,i)=>L[i%L.length]); }
        else {
          if(m!=='row'&&(isNaN(A)||isNaN(B))) return setStatus('A and B must be numbers.');
          if(m==='uni'&&B<A) return setStatus('Max must be at least Min.');
          if(m==='nrm'&&B<0) return setStatus('SD cannot be negative.');
          for(let i=0;i<N;i++) v.push(m==='row'?i+1:m==='lin'?A+B*i:m==='geo'?A*Math.pow(B,i):m==='uni'?A+(B-A)*Math.random():A+B*gauss());
          if(m==='geo'&&v.some(x=>!isFinite(x))) return setStatus('Series overflows — lower the ratio or row count.');
        }
        snapshotState(); while(numRows<N){ columns.forEach(c=>c.values.push('')); numRows++; }
        columns[ci].values=columns[ci].values.map((old,i)=>i<N?(typeof v[i]==='number'?String(+v[i].toPrecision(10)):String(v[i])):old);
        renderSheet(); scheduleAutosave(); setStatus('Filled '+N+' row(s) of column '+columns[ci].name+'. Undo restores the old values.'); });
  });
})();
;
/* ===== v21 step 9: Analysis › FFT Filter (low/high/band-pass, band-stop) and Amplitude Spectrum ===== */
(function(){
  const R=window._psAnalysis, H2=window._psHelpers; if(!R||!H2) return;
  const $=id=>document.getElementById(id);
  const f4=v=>String(+Number(v).toPrecision(5));
  function fft(re,im,inv){
    const n=re.length; for(let i=1,j=0;i<n;i++){ let b=n>>1; for(;j&b;b>>=1) j^=b; j^=b; if(i<j){ [re[i],re[j]]=[re[j],re[i]]; [im[i],im[j]]=[im[j],im[i]]; } }
    for(let len=2;len<=n;len<<=1){ const ang=2*Math.PI/len*(inv?-1:1), wr=Math.cos(ang), wi=Math.sin(ang);
      for(let i=0;i<n;i+=len){ let cr=1,ci=0; for(let k=0;k<len/2;k++){ const a=i+k,b=i+k+len/2, tr=re[b]*cr-im[b]*ci, ti=re[b]*ci+im[b]*cr;
        re[b]=re[a]-tr; im[b]=im[a]-ti; re[a]+=tr; im[a]+=ti; const nr=cr*wr-ci*wi; ci=cr*wi+ci*wr; cr=nr; } } }
    if(inv) for(let i=0;i<n;i++){ re[i]/=n; im[i]/=n; }
  }
  const interp=(x,y,v)=>{ let k=0,n=x.length; if(v<=x[0]) return y[0]; if(v>=x[n-1]) return y[n-1]; let lo=0,hi=n-1; while(hi-lo>1){ const m=(lo+hi)>>1; if(x[m]<=v) lo=m; else hi=m; } return y[lo]+(y[hi]-y[lo])*(v-x[lo])/(x[hi]-x[lo]); };
  window._psHelpers.fft=fft;

  R.add('FFT Filter / Spectrum…',()=>{
    const yi=H2.cur(); if(yi<0) return setStatus('Select a column first.'); const xi=H2.xcol(yi);
    showPrompt('FFT Filter / Spectrum',
      '<label>Y column<br><select class="num" style="width:100%" id="ffY">'+H2.opts(yi)+'</select></label><br><br>'+
      '<label>X column (must be increasing)<br><select class="num" style="width:100%" id="ffX">'+H2.opts(xi,true).replace('value="'+xi+'"','value="'+xi+'" selected')+'</select></label><br><br>'+
      '<label>Operation<br><select class="num" style="width:100%" id="ffO"><option value="lp">Low-pass (keep f ≤ cutoff 1)</option><option value="hp">High-pass (keep f ≥ cutoff 1)</option><option value="bp">Band-pass (keep cutoff 1 – cutoff 2)</option><option value="bs">Band-stop (remove cutoff 1 – cutoff 2)</option><option value="sp">Amplitude spectrum only</option></select></label><br><br>'+
      '<div style="display:flex;gap:6px"><label style="flex:1">Cutoff 1 (1/x units)<br><input class="num" style="width:100%" id="ffA" value=""></label><label style="flex:1">Cutoff 2<br><input class="num" style="width:100%" id="ffB" value=""></label></div>'+
      '<p class="small">Frequency is in cycles per X unit. Leave Cutoff blank to see the Nyquist limit in the status bar. Uneven X spacing is resampled automatically.</p>',
      ()=>{
        const y=+$('ffY').value, x=+$('ffX').value, op=$('ffO').value, p=H2.xy(y,x);
        if(p.x.length<8) return setStatus('Need at least 8 numeric points.'); if(!H2.sorted(p)) return setStatus('X must be strictly increasing.');
        const n=p.x.length, x0=p.x[0], span=p.x[n-1]-x0, dx=span/(n-1), nyq=0.5/dx;
        const ux=Array.from({length:n},(_,i)=>x0+dx*i), uy=ux.map(v=>interp(p.x,p.y,v));
        /* remove linear trend to limit edge ringing */
        const sl=(uy[n-1]-uy[0])/(n-1), dt=uy.map((v,i)=>v-(uy[0]+sl*i));
        let N=1; while(N<n) N<<=1; const re=new Float64Array(N), im=new Float64Array(N); dt.forEach((v,i)=>re[i]=v);
        fft(re,im,false); const df=1/(N*dx);
        if(op==='sp'){
          const m=N/2, fr=[],am=[]; for(let k=0;k<m;k++){ fr.push(k*df); am.push((k?2:1)*Math.hypot(re[k],im[k])/n); }
          const pk=am.slice(1).reduce((b,v,i)=>v>b[0]?[v,i+1]:b,[0,1]);
          return H2.addCols([['Freq(1/x)',fr,'X'],['Amp('+columns[y].name+')',am]],'Amplitude spectrum added (Nyquist '+f4(nyq)+'). Strongest non-zero frequency: '+f4(pk[1]*df)+'.'); }
        const a=parseFloat($('ffA').value), b=parseFloat($('ffB').value);
        if(isNaN(a)) return setStatus('Cutoff 1 is empty. Nyquist limit for this data = '+f4(nyq)+' (frequency step '+f4(df)+').');
        if((op==='bp'||op==='bs')&&(isNaN(b)||b<=a)) return setStatus('Cutoff 2 must be larger than Cutoff 1.');
        if(a<0||a>nyq||(!isNaN(b)&&b>nyq&&(op==='bp'||op==='bs'))) return setStatus('Cutoffs must be between 0 and the Nyquist limit '+f4(nyq)+'.');
        for(let k=0;k<=N/2;k++){ const f=k*df; let keep;
          if(op==='lp') keep=f<=a; else if(op==='hp') keep=f>=a; else if(op==='bp') keep=f>=a&&f<=b; else keep=!(f>=a&&f<=b);
          if(!keep){ re[k]=0; im[k]=0; if(k>0&&k<N/2){ re[N-k]=0; im[N-k]=0; } } }
        fft(re,im,true);
        const fu=Array.from({length:n},(_,i)=>re[i]+uy[0]+sl*i), out=new Array(numRows).fill('');
        p.rows.forEach((r,i)=>out[r]=interp(ux,fu,p.x[i]));
        H2.addCols([['FFT-'+op+'('+columns[y].name+')',out]],'FFT '+({lp:'low-pass',hp:'high-pass',bp:'band-pass',bs:'band-stop'})[op]+' applied — new column added. Nyquist limit '+f4(nyq)+'.'); });
  });
})();
;
/* ===== v21 step 10: Analysis › Curve Fit… — 10-model library, Levenberg–Marquardt, parameter errors, R², fit column, graph overlay ===== */
(function(){
  const R=window._psAnalysis, H2=window._psHelpers; if(!R||!H2) return;
  const $=id=>document.getElementById(id);
  const f4=v=>(v===undefined||v===null||isNaN(v))?'—':String(+Number(v).toPrecision(5));
  const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const mm=a=>[__psMin([...a]),__psMax([...a])];
  const MODELS={
    lin:{n:'Linear  y = a + b·x',p:['a','b'],f:(x,q)=>q[0]+q[1]*x,init:(x,y)=>{ const n=x.length,mx=x.reduce((s,v)=>s+v,0)/n,my=y.reduce((s,v)=>s+v,0)/n; let sxy=0,sxx=0; x.forEach((v,i)=>{ sxy+=(v-mx)*(y[i]-my); sxx+=(v-mx)**2; }); const b=sxx?sxy/sxx:0; return [my-b*mx,b]; }},
    quad:{n:'Quadratic  y = a + b·x + c·x²',p:['a','b','c'],f:(x,q)=>q[0]+q[1]*x+q[2]*x*x,init:(x,y)=>[y[0],0,0]},
    exp:{n:'Exponential  y = y0 + A·exp(−x/τ)',p:['y0','A','tau'],f:(x,q)=>q[0]+q[1]*Math.exp(-x/q[2]),init:(x,y)=>{ const [a,b]=mm(y),sp=(x[x.length-1]-x[0])||1, dec=y[0]>y[y.length-1]; return [dec?a:b,dec?y[0]-a:y[0]-b,(dec?1:-1)*sp/3]; }},
    pow:{n:'Power  y = A·x^b',p:['A','b'],f:(x,q)=>q[0]*Math.pow(x,q[1]),init:(x,y)=>{ if(x.every(v=>v>0)&&y.every(v=>v>0)){ const lx=x.map(Math.log),ly=y.map(Math.log),n=lx.length,mx=lx.reduce((s,v)=>s+v,0)/n,my=ly.reduce((s,v)=>s+v,0)/n; let sxy=0,sxx=0; lx.forEach((v,i)=>{ sxy+=(v-mx)*(ly[i]-my); sxx+=(v-mx)**2; }); const b=sxx?sxy/sxx:1; return [Math.exp(my-b*mx),b]; } return [1,1]; }},
    gau:{n:'Gaussian  y = y0 + A·exp(−(x−xc)²/(2σ²))',p:['y0','A','xc','sigma'],f:(x,q)=>q[0]+q[1]*Math.exp(-((x-q[2])**2)/(2*q[3]*q[3])),init:(x,y)=>{ const [a,b]=mm(y),k=y.indexOf(b),sp=(x[x.length-1]-x[0])||1; return [a,b-a,x[k],sp/10]; }},
    lor:{n:'Lorentzian  y = y0 + A/(1+((x−xc)/w)²)',p:['y0','A','xc','w'],f:(x,q)=>q[0]+q[1]/(1+((x-q[2])/q[3])**2),init:(x,y)=>{ const [a,b]=mm(y),k=y.indexOf(b),sp=(x[x.length-1]-x[0])||1; return [a,b-a,x[k],sp/20]; }},
    log:{n:'Logistic  y = y0 + A/(1+exp(−(x−x0)/k))',p:['y0','A','x0','k'],f:(x,q)=>q[0]+q[1]/(1+Math.exp(-(x-q[2])/q[3])),init:(x,y)=>{ const [a,b]=mm(y),sp=(x[x.length-1]-x[0])||1,up=y[y.length-1]>=y[0]; return [a,b-a,x[0]+sp/2,(up?1:-1)*sp/10]; }},
    sin:{n:'Sine  y = y0 + A·sin(2π(x−xc)/P)',p:['y0','A','xc','P'],f:(x,q)=>q[0]+q[1]*Math.sin(2*Math.PI*(x-q[2])/q[3]),init:(x,y)=>{ const [a,b]=mm(y),m=(a+b)/2,cr=[]; for(let i=1;i<y.length;i++) if((y[i-1]-m)*(y[i]-m)<0) cr.push(x[i]); const sp=(x[x.length-1]-x[0])||1; let P=sp/2; if(cr.length>=3){ const d=[]; for(let i=1;i<cr.length;i++) d.push(cr[i]-cr[i-1]); d.sort((u,v)=>u-v); P=2*d[Math.floor(d.length/2)]; } return [m,(b-a)/2,x[0],P]; }},
    mm:{n:'Michaelis–Menten  y = Vmax·x/(Km+x)',p:['Vmax','Km'],f:(x,q)=>q[0]*x/(q[1]+x),init:(x,y)=>{ const s=[...x].sort((a,b)=>a-b); return [__psMax([...y])*1.2,s[Math.floor(s.length/2)]||1]; }},
    hill:{n:'Hill  y = y0 + A·xⁿ/(Kⁿ+xⁿ)',p:['y0','A','K','n'],f:(x,q)=>q[0]+q[1]*Math.pow(Math.max(x,0),q[3])/(Math.pow(Math.abs(q[2]),q[3])+Math.pow(Math.max(x,0),q[3])),init:(x,y)=>{ const [a,b]=mm(y),s=[...x].sort((u,v)=>u-v); return [a,b-a,s[Math.floor(s.length/2)]||1,2]; }}
  };
  function solveLin(A,b){ const n=b.length,M=A.map((r,i)=>r.concat([b[i]])); for(let c=0;c<n;c++){ let p=c; for(let r=c+1;r<n;r++) if(Math.abs(M[r][c])>Math.abs(M[p][c])) p=r; [M[c],M[p]]=[M[p],M[c]]; if(Math.abs(M[c][c])<1e-300) return null; for(let r=0;r<n;r++){ if(r===c) continue; const f=M[r][c]/M[c][c]; for(let k=c;k<=n;k++) M[r][k]-=f*M[c][k]; } } return M.map((r,i)=>r[n]/r[i]); }
  function inv(A){ const n=A.length,out=[]; for(let j=0;j<n;j++){ const e=new Array(n).fill(0); e[j]=1; const c=solveLin(A,e); if(!c) return null; out.push(c); } return out[0].map((_,i)=>out.map(r=>r[i])); }
  function lm(model,x,y,p0){
    const n=x.length,m=p0.length, f=(p)=>x.map(v=>model.f(v,p)), sse=(p)=>{ let s=0; for(let i=0;i<n;i++){ const r=y[i]-model.f(x[i],p); s+=r*r; } return isFinite(s)?s:Infinity; };
    let p=p0.slice(), cost=sse(p), lam=1e-3, it=0;
    const jac=(p)=>{ const J=[]; for(let i=0;i<n;i++) J.push(new Array(m)); for(let k=0;k<m;k++){ const h=Math.max(1e-7,Math.abs(p[k])*1e-6), a=p.slice(), b=p.slice(); a[k]+=h; b[k]-=h; for(let i=0;i<n;i++) J[i][k]=(model.f(x[i],a)-model.f(x[i],b))/(2*h); } return J; };
    for(;it<300;it++){
      const J=jac(p), r=y.map((v,i)=>v-model.f(x[i],p)); const JtJ=Array.from({length:m},()=>new Array(m).fill(0)), g=new Array(m).fill(0);
      for(let i=0;i<n;i++) for(let a=0;a<m;a++){ g[a]+=J[i][a]*r[i]; for(let b=0;b<m;b++) JtJ[a][b]+=J[i][a]*J[i][b]; }
      let improved=false;
      for(let t=0;t<12;t++){
        const A=JtJ.map((row,i)=>row.map((v,j)=>i===j?v*(1+lam)+1e-12:v)), d=solveLin(A,g); if(!d){ lam*=10; continue; }
        const q=p.map((v,i)=>v+d[i]), c=sse(q);
        if(c<cost){ const rel=(cost-c)/(cost||1); p=q; cost=c; lam=Math.max(lam/5,1e-12); improved=true; if(rel<1e-12) it=1e9; break; } else lam*=5; }
      if(!improved) break;
    }
    return {p,sse:cost,iter:it>1e8?'converged':it,J:jac(p)};
  }
  Chart.register({id:'psFitCurve',afterDatasetsDraw(c){
    const o=window._psFitCurve; if(!o||c.canvas.id!=='mainChart'||!c.scales.x||!c.scales.y||c.scales.x.type==='category') return;
    const ctx=c.ctx,ca=c.chartArea; ctx.save(); ctx.beginPath(); ctx.rect(ca.left,ca.top,ca.right-ca.left,ca.bottom-ca.top); ctx.clip();
    ctx.strokeStyle='#d62728'; ctx.lineWidth=2; ctx.beginPath(); let st=false;
    o.x.forEach((xv,i)=>{ const px=c.scales.x.getPixelForValue(xv), py=c.scales.y.getPixelForValue(o.y[i]); if(!isFinite(px)||!isFinite(py)){ st=false; return; } if(!st){ ctx.moveTo(px,py); st=true; } else ctx.lineTo(px,py); });
    ctx.stroke(); ctx.restore();
  }});

  R.add('Curve Fit… (10 models)',()=>{
    const yi=H2.cur(); if(yi<0) return setStatus('Select a column first.'); const xi=H2.xcol(yi);
    showPrompt('Curve Fit',
      '<label>Model<br><select class="num" style="width:100%" id="cfM">'+Object.keys(MODELS).map(k=>'<option value="'+k+'">'+esc(MODELS[k].n)+'</option>').join('')+'</select></label><br><br>'+
      '<label>Y column<br><select class="num" style="width:100%" id="cfY">'+H2.opts(yi)+'</select></label><br><br>'+
      '<label>X column<br><select class="num" style="width:100%" id="cfX">'+H2.opts(xi,true).replace('value="'+xi+'"','value="'+xi+'" selected')+'</select></label><br><br>'+
      '<label>Starting values (optional, comma-separated in model order)<br><input class="num" style="width:100%" id="cfP" placeholder="auto"></label>',
      ()=>{
        const mk=$('cfM').value, M=MODELS[mk], y=+$('cfY').value, x=+$('cfX').value, d=H2.xy(y,x);
        if(d.x.length<M.p.length+1) return setStatus('Need at least '+(M.p.length+1)+' points for this model.');
        let p0=M.init(d.x,d.y); const txt=$('cfP').value.trim();
        if(txt){ const v=txt.split(',').map(s=>parseFloat(s)); if(v.length!==M.p.length||v.some(isNaN)) return setStatus('Give exactly '+M.p.length+' numbers ('+M.p.join(', ')+').'); p0=v; }
        if(p0.some(v=>!isFinite(v))) return setStatus('Could not guess starting values — type them in.');
        const res=lm(M,d.x,d.y,p0); if(!isFinite(res.sse)) return setStatus('Fit failed — try different starting values.');
        const n=d.x.length,k=M.p.length,dof=n-k, my=d.y.reduce((s,v)=>s+v,0)/n, sst=d.y.reduce((s,v)=>s+(v-my)**2,0), r2=sst?1-res.sse/sst:NaN, adj=dof>0&&sst?1-(1-r2)*(n-1)/dof:NaN;
        const JtJ=Array.from({length:k},()=>new Array(k).fill(0)); res.J.forEach(row=>{ for(let a=0;a<k;a++) for(let b=0;b<k;b++) JtJ[a][b]+=row[a]*row[b]; });
        const C=dof>0?inv(JtJ):null, s2=dof>0?res.sse/dof:NaN, se=M.p.map((_,i)=>C&&C[i][i]>=0?Math.sqrt(C[i][i]*s2):NaN);
        const [x0,x1]=mm(d.x), cx=Array.from({length:300},(_,i)=>x0+(x1-x0)*i/299), cy=cx.map(v=>M.f(v,res.p));
        const fitAll=d.x.map(v=>M.f(v,res.p));
        showStub('Curve Fit — '+esc(M.n.split('  ')[0]),
          '<div style="font:12px Arial;margin-bottom:6px">'+esc(M.n.split('  ')[1]||'')+'</div><div style="overflow:auto"><table style="border-collapse:collapse;font:12px Arial;width:100%"><tr>'+['Parameter','Value','Std. error'].map(h=>'<th style="border:1px solid #aaa;padding:3px 7px;background:#eee">'+h+'</th>').join('')+'</tr>'+
          M.p.map((nm,i)=>'<tr><td style="border:1px solid #ccc;padding:3px 7px">'+nm+'</td><td style="border:1px solid #ccc;padding:3px 7px;text-align:right">'+f4(res.p[i])+'</td><td style="border:1px solid #ccc;padding:3px 7px;text-align:right">'+f4(se[i])+'</td></tr>').join('')+'</table></div>'+
          '<p class="small">N = '+n+' · R² = '+f4(r2)+' · Adj. R² = '+f4(adj)+' · RMSE = '+f4(Math.sqrt(res.sse/n))+' · Residual SS = '+f4(res.sse)+' · iterations: '+res.iter+'</p>'+
          '<div style="display:flex;gap:6px;flex-wrap:wrap"><button type="button" class="btn" id="cfCol">Add fit column</button><button type="button" class="btn" id="cfRes">Add residual column</button><button type="button" class="btn" id="cfOv">Overlay on graph</button><button type="button" class="btn" id="cfClr">Clear overlay</button></div>');
        setTimeout(()=>{ if(!$('cfCol')) return;
          const mkcol=(vals)=>{ const out=new Array(numRows).fill(''); d.rows.forEach((r,i)=>out[r]=vals[i]); return out; };
          $('cfCol').onclick=()=>{ H2.addCols([['Fit('+columns[y].name+')',mkcol(fitAll)]],'Fitted values added as a new column.'); };
          $('cfRes').onclick=()=>{ H2.addCols([['FitResid('+columns[y].name+')',mkcol(d.y.map((v,i)=>v-fitAll[i]))]],'Residuals added as a new column.'); };
          $('cfOv').onclick=()=>{ if(window.psClearFitLines) psClearFitLines(); window._psFitCurve={x:cx,y:cy}; switchView('graph'); if(!chart) plotGraph(); else chart.draw(); setStatus('Fit curve drawn in red on the graph (numeric X axis needed: Line or Scatter).'); };
          $('cfClr').onclick=()=>{ if(window.psClearFitLines) psClearFitLines(); else window._psFitCurve=null; if(chart) chart.draw(); setStatus('Fit overlay cleared.'); };
        },30);
        setStatus('Fit done: R² = '+f4(r2)+'.');
      });
  });

  /* ===== step 76: Compare all fit models by AICc (Akaike weights) ===== */
  const COLS=['#d62728','#1f77b4','#2ca02c','#ff7f0e','#9467bd'];
  Chart.register({id:'psFitCurves',afterDatasetsDraw(c){
    const L=window._psFitCurves; if(!L||!L.length||c.canvas.id!=='mainChart'||!c.scales.x||!c.scales.y||c.scales.x.type==='category') return;
    const ctx=c.ctx,ca=c.chartArea; ctx.save(); ctx.beginPath(); ctx.rect(ca.left,ca.top,ca.right-ca.left,ca.bottom-ca.top); ctx.clip();
    L.forEach(o=>{ ctx.strokeStyle=o.color; ctx.lineWidth=2; ctx.setLineDash(o.dash||[]); ctx.beginPath(); let st=false;
      o.x.forEach((xv,i)=>{ const px=c.scales.x.getPixelForValue(xv),py=c.scales.y.getPixelForValue(o.y[i]); if(!isFinite(px)||!isFinite(py)){ st=false; return; } if(!st){ ctx.moveTo(px,py); st=true; } else ctx.lineTo(px,py); });
      ctx.stroke(); });
    ctx.setLineDash([]);
    /* small legend, top-left of plot area */
    const _cfDk=(document.documentElement.dataset.theme==='dark')&&!(c&&c._psExportBg&&/^#f|^white/i.test(c._psExportBg)); ctx.font='11px Arial'; ctx.textBaseline='middle'; L.forEach((o,i)=>{ const y=ca.top+10+i*15; ctx.fillStyle=_cfDk?'rgba(24,30,39,.88)':'rgba(255,255,255,.85)'; const w=ctx.measureText(o.name).width+34; ctx.fillRect(ca.left+6,y-7,w,14); ctx.strokeStyle=o.color; ctx.lineWidth=2; ctx.beginPath(); ctx.moveTo(ca.left+10,y); ctx.lineTo(ca.left+26,y); ctx.stroke(); ctx.fillStyle=_cfDk?'#e2e8f0':'#222'; ctx.fillText(o.name,ca.left+30,y); });
    ctx.restore();
  }});
  function statsFor(key,d){
    const M=MODELS[key], n=d.x.length, k=M.p.length, K=k+1;
    if(n<=K+1) return null;
    try{
      const p0=M.init(d.x,d.y); if(!p0||p0.some(v=>!isFinite(v))) return null;
      const res=lm(M,d.x,d.y,p0); if(!isFinite(res.sse)||res.p.some(v=>!isFinite(v))) return null;
      const my=d.y.reduce((s,v)=>s+v,0)/n, sst=d.y.reduce((s,v)=>s+(v-my)**2,0), sse=Math.max(res.sse,1e-300);
      const r2=sst?1-res.sse/sst:NaN, dof=n-k, adj=dof>0&&sst?1-(1-r2)*(n-1)/dof:NaN;
      const aic=n*Math.log(sse/n)+2*K, aicc=aic+2*K*(K+1)/(n-K-1);
      if(!isFinite(aicc)) return null;
      return {key,M,k,p:res.p,sse:res.sse,r2,adj,rmse:Math.sqrt(res.sse/n),aic,aicc};
    }catch(e){ return null; }
  }
  function curveOf(st,x0,x1,i){ const cx=Array.from({length:300},(_,j)=>x0+(x1-x0)*j/299); return {x:cx,y:cx.map(v=>st.M.f(v,st.p)),color:COLS[i%COLS.length],name:st.M.n.split('  ')[0]}; }
  R.add('Compare Fit Models (AICc)…',()=>{
    const yi=H2.cur(); if(yi<0) return setStatus('Select a column first.'); const xi=H2.xcol(yi);
    showPrompt('Compare Fit Models',
      '<label>Y column<br><select class="num" style="width:100%" id="cmY">'+H2.opts(yi)+'</select></label><br><br>'+
      '<label>X column<br><select class="num" style="width:100%" id="cmX">'+H2.opts(xi,true).replace('value="'+xi+'"','value="'+xi+'" selected')+'</select></label><br><br>'+
      '<div class="small">Fits all 10 models with Levenberg–Marquardt and ranks them by corrected Akaike criterion (AICc). Lower AICc = better balance of fit and simplicity.</div>',
      ()=>{
        const y=+$('cmY').value, x=+$('cmX').value, d=H2.xy(y,x);
        if(d.x.length<4) return setStatus('Need at least 4 numeric points to compare models.');
        setStatus('Comparing models…');
        setTimeout(()=>{
          const all=Object.keys(MODELS).map(k=>statsFor(k,d)).filter(Boolean).sort((a,b)=>a.aicc-b.aicc);
          if(!all.length) return setStatus('No model could be fitted to this data.');
          const best=all[0].aicc; let sw=0; all.forEach(r=>{ r.d=r.aicc-best; r.w=Math.exp(-r.d/2); sw+=r.w; }); all.forEach(r=>{ r.w/=sw; });
          const skipped=Object.keys(MODELS).length-all.length, [x0,x1]=mm(d.x), n=d.x.length;
          const th=h=>'<th style="border:1px solid #aaa;padding:3px 6px;background:#eee;white-space:nowrap">'+h+'</th>';
          const td=(v,al,st)=>'<td style="border:1px solid #ccc;padding:3px 6px;text-align:'+(al||'right')+';'+(st||'')+'">'+v+'</td>';
          const rows=all.map((r,i)=>'<tr data-i="'+i+'" style="cursor:pointer;'+(i===0?'background:#e3f5e3;font-weight:bold':'')+'">'+td(i+1,'center')+td(esc(r.M.n.split('  ')[0]),'left')+td(r.k)+td(f4(r.r2))+td(f4(r.adj))+td(f4(r.rmse))+td(f4(r.aicc))+td(f4(r.d))+td((r.w*100).toFixed(1)+'%')+'</tr>').join('');
          const note=all.length>1&&all[1].d<2?'Top models are within ΔAICc &lt; 2 — they are statistically hard to tell apart; prefer the simpler one.':all[0].w>0.9?'The best model is strongly preferred (weight above 90%).':'The best model leads, but others still carry some support.';
          showStub('Model comparison — AICc (N = '+n+')',
            '<div style="overflow:auto"><table style="border-collapse:collapse;font:12px Arial;width:100%"><tr>'+['#','Model','k','R²','Adj R²','RMSE','AICc','ΔAICc','Weight'].map(th).join('')+'</tr>'+rows+'</table></div>'+
            '<p class="small">'+note+(skipped?' · '+skipped+' model(s) skipped (not enough points, or no valid fit).':'')+' · k = fitted parameters (AICc also counts the error variance). Click a row to overlay that model.</p>'+
            '<div style="display:flex;gap:6px;flex-wrap:wrap"><button type="button" class="btn" id="cmBest">Overlay best</button><button type="button" class="btn" id="cmTop3">Overlay top 3</button><button type="button" class="btn" id="cmCol">Add best-fit column</button><button type="button" class="btn" id="cmClr">Clear fit lines</button></div>');
          setTimeout(()=>{ if(!$('cmBest')) return;
            const show=(list)=>{ if(window.psClearFitLines) psClearFitLines(); window._psFitCurves=list.map((st,i)=>curveOf(st,x0,x1,i)); switchView('graph'); if(!chart) plotGraph(); else chart.draw(); setStatus('Overlay replaced: '+list.map(s=>s.M.n.split('  ')[0]).join(', ')+' (numeric X axis needed: Line or Scatter).'); };
            $('cmBest').onclick=()=>show([all[0]]); $('cmTop3').onclick=()=>show(all.slice(0,3));
            $('cmClr').onclick=()=>{ const k=window.psClearFitLines?psClearFitLines():0; if(chart) chart.draw(); setStatus('Fit lines cleared'+(k?' ('+k+' removed).':'.')); };
            $('cmCol').onclick=()=>{ const b=all[0], fv=d.x.map(v=>b.M.f(v,b.p)), out=new Array(numRows).fill(''); d.rows.forEach((r,i)=>out[r]=fv[i]); H2.addCols([['Fit['+b.M.n.split('  ')[0]+']('+columns[y].name+')',out]],'Best-AICc fitted values added as a new column.'); };
            document.querySelectorAll('tr[data-i]').forEach(tr=>{ tr.onclick=()=>show([all[+tr.dataset.i]]); });
          },30);
          setStatus('Best model by AICc: '+all[0].M.n.split('  ')[0]+' (weight '+(all[0].w*100).toFixed(0)+'%).');
        },20);
      });
  });
  /* ===== step 77: Inverse prediction — find X for a given Y (all roots, delta-method confidence interval) ===== */
  function invNorm(p){ const a=[-39.69683028665376,220.9460984245205,-275.9285104469687,138.357751867269,-30.66479806614716,2.506628277459239],b=[-54.47609879822406,161.5858368580409,-155.6989798598866,66.80131188771972,-13.28068155288572],c=[-0.007784894002430293,-0.3223964580411365,-2.400758277161838,-2.549732539343734,4.374664141464968,2.938163982698783],d=[0.007784695709041462,0.3224671290700398,2.445134137142996,3.754408661907416];
    const pl=0.02425; let q,r; if(p<pl){ q=Math.sqrt(-2*Math.log(p)); return (((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5])/((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1); }
    if(p>1-pl){ q=Math.sqrt(-2*Math.log(1-p)); return -(((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5])/((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1); }
    q=p-0.5; r=q*q; return (((((a[0]*r+a[1])*r+a[2])*r+a[3])*r+a[4])*r+a[5])*q/(((((b[0]*r+b[1])*r+b[2])*r+b[3])*r+b[4])*r+1); }
  function tCrit(conf,dof){ const z=invNorm(1-(1-conf)/2); if(!(dof>0)) return z; const z3=z**3,z5=z**5; return z+(z3+z)/(4*dof)+(5*z5+16*z3+3*z)/(96*dof*dof); }
  Chart.register({id:'psInvPred',afterDatasetsDraw(c){
    const L=window._psInv; if(!L||!L.length||c.canvas.id!=='mainChart'||!c.scales.x||!c.scales.y||c.scales.x.type==='category') return;
    const ctx=c.ctx,ca=c.chartArea,sx=c.scales.x,sy=c.scales.y; ctx.save(); ctx.beginPath(); ctx.rect(ca.left-4,ca.top-4,ca.right-ca.left+8,ca.bottom-ca.top+8); ctx.clip();
    L.forEach(o=>{ const py=sy.getPixelForValue(o.y), px=sx.getPixelForValue(o.x); if(!isFinite(px)||!isFinite(py)) return;
      ctx.strokeStyle='#7b3fb0'; ctx.fillStyle='#7b3fb0'; ctx.lineWidth=1.2; ctx.setLineDash([5,4]);
      ctx.beginPath(); ctx.moveTo(ca.left,py); ctx.lineTo(px,py); ctx.lineTo(px,ca.bottom); ctx.stroke(); ctx.setLineDash([]);
      if(isFinite(o.lo)&&isFinite(o.hi)){ const a=sx.getPixelForValue(o.lo),b=sx.getPixelForValue(o.hi); ctx.lineWidth=3; ctx.beginPath(); ctx.moveTo(a,ca.bottom-3); ctx.lineTo(b,ca.bottom-3); ctx.stroke(); }
      ctx.beginPath(); ctx.arc(px,py,4,0,6.2832); ctx.fill(); ctx.font='11px Arial'; ctx.textBaseline='bottom'; ctx.fillText('x = '+f4(o.x),Math.min(px+6,ca.right-70),py-4); });
    ctx.restore();
  }});
  function findRoots(M,p,y0,lo,hi){
    const N=4000, xs=[], g=v=>M.f(v,p)-y0, out=[]; let px=lo, pv=g(lo);
    for(let i=1;i<=N;i++){ const x=lo+(hi-lo)*i/N, v=g(x);
      if(isFinite(pv)&&isFinite(v)){ if(v===0) out.push(x); else if(pv*v<0){ let a=px,b=x,fa=pv; for(let k=0;k<80;k++){ const m=(a+b)/2,fm=g(m); if(fa*fm<=0) b=m; else{ a=m; fa=fm; } } out.push((a+b)/2); } }
      px=x; pv=v; }
    return out.filter((v,i)=>i===0||Math.abs(v-out[i-1])>(hi-lo)*1e-6);
  }
  R.add('Inverse Prediction (find X for Y)…',()=>{
    const yi=H2.cur(); if(yi<0) return setStatus('Select a column first.'); const xi=H2.xcol(yi);
    showPrompt('Inverse Prediction — find X for a given Y',
      '<label>Model<br><select class="num" style="width:100%" id="ipM">'+Object.keys(MODELS).map(k=>'<option value="'+k+'">'+esc(MODELS[k].n)+'</option>').join('')+'</select></label><br><br>'+
      '<label>Y column<br><select class="num" style="width:100%" id="ipY">'+H2.opts(yi)+'</select></label><br><br>'+
      '<label>X column<br><select class="num" style="width:100%" id="ipX">'+H2.opts(xi,true).replace('value="'+xi+'"','value="'+xi+'" selected')+'</select></label><br><br>'+
      '<label>Target Y value(s), comma-separated<br><input class="num" style="width:100%" id="ipT" placeholder="e.g. 50, 100" inputmode="decimal"></label><br><br>'+
      '<div style="display:flex;gap:10px;align-items:center"><label>Confidence <select class="num" id="ipC"><option value="0.9">90%</option><option value="0.95" selected>95%</option><option value="0.99">99%</option></select></label><label>Search range <select class="num" id="ipR"><option value="0">data range</option><option value="0.5" selected>data ± 50%</option><option value="2">data ± 200%</option></select></label></div>',
      ()=>{
        const M=MODELS[$('ipM').value], y=+$('ipY').value, x=+$('ipX').value, d=H2.xy(y,x), conf=+$('ipC').value, ext=+$('ipR').value;
        const tg=$('ipT').value.split(/[,;\s]+/).map(parseFloat).filter(v=>isFinite(v));
        if(!tg.length) return setStatus('Type at least one target Y value.');
        const n=d.x.length,k=M.p.length; if(n<k+1) return setStatus('Need at least '+(k+1)+' points for this model.');
        const p0=M.init(d.x,d.y); if(!p0||p0.some(v=>!isFinite(v))) return setStatus('Could not guess starting values for this model.');
        const res=lm(M,d.x,d.y,p0); if(!isFinite(res.sse)) return setStatus('Fit failed — try another model.');
        const dof=n-k, s2=dof>0?res.sse/dof:NaN, JtJ=Array.from({length:k},()=>new Array(k).fill(0)); res.J.forEach(r=>{ for(let a=0;a<k;a++) for(let b=0;b<k;b++) JtJ[a][b]+=r[a]*r[b]; });
        const C=dof>0?inv(JtJ):null, tc=tCrit(conf,dof), [x0,x1]=mm(d.x), span=(x1-x0)||1, lo=x0-span*ext, hi=x1+span*ext;
        const grad=(xv)=>M.p.map((_,j)=>{ const h=Math.max(1e-7,Math.abs(res.p[j])*1e-6),a=res.p.slice(),b=res.p.slice(); a[j]+=h; b[j]-=h; return (M.f(xv,a)-M.f(xv,b))/(2*h); });
        const dfdx=(xv)=>{ const h=span*1e-6; return (M.f(xv+h,res.p)-M.f(xv-h,res.p))/(2*h); };
        const out=[]; let none=0;
        tg.forEach(t=>{ const r=findRoots(M,res.p,t,lo,hi); if(!r.length){ none++; out.push({t,x:NaN}); return; }
          r.forEach(xr=>{ let se=NaN; if(C&&isFinite(s2)){ const g=grad(xr); let v=0; for(let a=0;a<k;a++) for(let b=0;b<k;b++) v+=g[a]*C[a][b]*g[b]; const sl=dfdx(xr); if(v>=0&&Math.abs(sl)>1e-12) se=Math.sqrt(v*s2)/Math.abs(sl); }
            out.push({t,x:xr,se,lo:xr-tc*se,hi:xr+tc*se,inside:xr>=x0&&xr<=x1}); }); });
        const th=h=>'<th style="border:1px solid #aaa;padding:3px 7px;background:#eee">'+h+'</th>', td=(v,a)=>'<td style="border:1px solid #ccc;padding:3px 7px;text-align:'+(a||'right')+'">'+v+'</td>';
        const rows=out.map(o=>isFinite(o.x)?'<tr>'+td(f4(o.t))+td(f4(o.x))+td(f4(o.se))+td(f4(o.lo))+td(f4(o.hi))+td(o.inside?'interpolated':'extrapolated','left')+'</tr>':'<tr>'+td(f4(o.t))+'<td colspan="5" style="border:1px solid #ccc;padding:3px 7px;color:#a33">no solution in the search range</td></tr>').join('');
        showStub('Inverse prediction — '+esc(M.n.split('  ')[0]),
          '<div style="font:12px Arial;margin-bottom:6px">'+esc(M.n.split('  ')[1]||'')+'  ·  parameters: '+M.p.map((nm,i)=>nm+' = '+f4(res.p[i])).join(', ')+'</div>'+
          '<div style="overflow:auto"><table style="border-collapse:collapse;font:12px Arial;width:100%"><tr>'+['Target Y','Predicted X','Std. error',(conf*100)+'% lower',(conf*100)+'% upper','Note'].map(th).join('')+'</tr>'+rows+'</table></div>'+
          '<p class="small">Confidence limits use the delta method (SE of X = SE of the fitted Y ÷ |slope|), so they are approximate and widen where the curve is flat. Several rows for one Y mean the curve crosses that level more than once.</p>'+
          '<div style="display:flex;gap:6px;flex-wrap:wrap"><button type="button" class="btn" id="ipG">Show on graph</button><button type="button" class="btn" id="ipC2">Add result columns</button><button type="button" class="btn" id="ipK">Clear markers</button></div>');
        setTimeout(()=>{ if(!$('ipG')) return; const ok=out.filter(o=>isFinite(o.x));
          $('ipG').onclick=()=>{ if(window.psClearFitLines) psClearFitLines(); const cx=Array.from({length:300},(_,i)=>x0+(x1-x0)*i/299); window._psFitCurve={x:cx,y:cx.map(v=>M.f(v,res.p))}; window._psInv=ok.map(o=>({x:o.x,y:o.t,lo:o.lo,hi:o.hi})); switchView('graph'); if(!chart) plotGraph(); else chart.draw(); setStatus('Inverse prediction drawn: dashed lines from Y to X, bar = confidence interval (numeric X axis needed: Line or Scatter).'); };
          $('ipK').onclick=()=>{ window._psInv=null; if(chart) chart.draw(); setStatus('Inverse-prediction markers cleared.'); };
          $('ipC2').onclick=()=>{ const col=f=>{ const a=new Array(numRows).fill(''); out.forEach((o,i)=>{ if(i<numRows&&isFinite(o.x)) a[i]=f(o); else if(i<numRows) a[i]=''; }); return a; };
            H2.addCols([['InvY target',col(o=>o.t)],['InvX pred',col(o=>o.x)],['InvX lower',col(o=>o.lo)],['InvX upper',col(o=>o.hi)]],'Inverse-prediction results added as new columns.'); };
        },30);
        setStatus(none?('Inverse prediction done — '+none+' target(s) had no solution in the search range.'):'Inverse prediction done for '+tg.length+' target(s).'); });
  });
  R.add('Clear All Fit Lines',()=>{ const k=window.psClearFitLines?psClearFitLines():0; if(chart) chart.draw(); setStatus('All fit lines cleared'+(k?' ('+k+' removed from the graph).':'.')); });
})();
