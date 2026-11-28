/* ===== step 82: Kolmogorov–Smirnov tests (one-sample vs normal [Lilliefors or given μ,σ] / uniform / exponential; two-sample) and chi-square tests (goodness of fit from counts or raw labels; independence on a selected table with Yates, G-test, Cramér's V, residuals) ===== */
(function(){
  if(window.__ps82||!window.PS80) return; window.__ps82=true;
  const PS=window.PS80, $=id=>document.getElementById(id), num=PS.num, esc=PS.esc;
  /* ---------- special functions ---------- */
  const LC=[0.99999999999980993,676.5203681218851,-1259.1392167224028,771.32342877765313,-176.61502916214059,12.507343278686905,-0.13857109526572012,9.9843695780195716e-6,1.5056327351493116e-7];
  function lg(x){ if(x<.5) return Math.log(Math.PI/Math.sin(Math.PI*x))-lg(1-x); x-=1; let a=LC[0]; const t=x+7.5; for(let i=1;i<9;i++) a+=LC[i]/(x+i); return .5*Math.log(2*Math.PI)+(x+.5)*Math.log(t)-t+Math.log(a); }
  function gammaP(a,x){
    if(x<=0) return 0; if(!isFinite(x)) return 1;
    if(x<a+1){ let ap=a,sum=1/a,del=sum; for(let n=0;n<500;n++){ ap++; del*=x/ap; sum+=del; if(Math.abs(del)<Math.abs(sum)*1e-15) break; } return sum*Math.exp(-x+a*Math.log(x)-lg(a)); }
    let b=x+1-a,c=1e300,d=1/b,h=d; for(let i=1;i<500;i++){ const an=-i*(i-a); b+=2; d=an*d+b; if(Math.abs(d)<1e-300) d=1e-300; c=b+an/c; if(Math.abs(c)<1e-300) c=1e-300; d=1/d; const del=d*c; h*=del; if(Math.abs(del-1)<1e-15) break; }
    return 1-Math.exp(-x+a*Math.log(x)-lg(a))*h;
  }
  const chiP=(x2,df)=>df>0?Math.max(0,Math.min(1,1-gammaP(df/2,x2/2))):NaN;      // upper tail
  const erf=x=>x>=0?gammaP(.5,x*x):-gammaP(.5,x*x), Phi=z=>.5*(1+erf(z/Math.SQRT2));
  function Qks(l){ if(l<0.2) return 1; let s=0; for(let j=1;j<=100;j++){ const t=2*(j%2?1:-1)*Math.exp(-2*j*j*l*l); s+=t; if(Math.abs(t)<1e-12) break; } return Math.max(0,Math.min(1,s)); }
  PS.chiP=chiP; PS.Phi=Phi; PS.gammaP=gammaP;
  const f=(x,d)=>!isFinite(x)?'—':(Math.abs(x)>=1e5||(Math.abs(x)<1e-3&&x!==0))?x.toExponential(3):String(+x.toPrecision(d||5));
  const fp=p=>!isFinite(p)?'—':p<1e-4?'< 0.0001':p.toFixed(4);
  const colVals=ci=>{ const a=[]; for(let i=0;i<numRows;i++){ const x=num(columns[ci].values[i]); if(isFinite(x)) a.push(x); } return a; };
  const colOpts=sel=>columns.map((c,i)=>'<option value="'+i+'"'+(i===sel?' selected':'')+'>'+esc(c.name+(c.longName&&c.longName!=='Column '+c.name?' — '+c.longName:''))+'</option>').join('');
  const curCi=()=>{ const t=PS.targetCols(); return t.length?t[0]:(columns.length>1?1:0); };
  const row=(k,v)=>'<tr><td style="padding:3px 8px;opacity:.75">'+k+'</td><td style="padding:3px 8px;text-align:right"><b>'+v+'</b></td></tr>';
  const verdict=(p,a)=>isFinite(p)?(p<a?'<span style="color:#b3261e">Reject H₀ at α = '+a+'</span>':'<span style="color:#1b7f3b">Cannot reject H₀ at α = '+a+'</span>'):'';
  function show(title,html,text){
    PS.dialog(title,html,[['Copy as text',()=>{ try{ navigator.clipboard.writeText(text); setStatus('Results copied.'); }catch(e){ setStatus('Copy not available in this browser.'); } return false; }],['Close',null]]);
    window._ps82Last={title,text};
  }

  /* ---------- Kolmogorov–Smirnov ---------- */
  function ksOne(x,dist,p1,p2){
    const s=x.slice().sort((a,b)=>a-b), n=s.length; let D=0;
    const F=v=>dist==='norm'?Phi((v-p1)/p2):dist==='unif'?Math.max(0,Math.min(1,(v-p1)/(p2-p1))):Math.max(0,1-Math.exp(-v/p1));
    for(let i=0;i<n;i++){ const fv=F(s[i]); D=Math.max(D,(i+1)/n-fv,fv-i/n); }
    return {D,n};
  }
  function lillieforsP(D,n){ let Kd=D,nn=n; if(n>100){ Kd=D*Math.pow(n/100,.49); nn=100; }
    return Math.exp(-7.01256*Kd*Kd*(nn+2.78019)+2.99587*Kd*Math.sqrt(nn+2.78019)-.122119+.974598/Math.sqrt(nn)+1.67997/nn); }
  function openKS(){
    if(!columns.length){ setStatus('Open a worksheet with data first.'); return; }
    const c0=curCi(), html='<label for="ksM">Test</label><select id="ksM"><option value="lil">One-sample: normal, μ and σ estimated from the data (Lilliefors)</option><option value="norm">One-sample: normal with given μ, σ</option><option value="unif">One-sample: uniform on [a, b]</option><option value="exp">One-sample: exponential with given mean</option><option value="two">Two-sample: do two columns share a distribution?</option></select>'+
      '<label for="ksC">Column (sample 1)</label><select id="ksC">'+colOpts(c0)+'</select>'+
      '<div id="ksC2W"><label for="ksC2">Column (sample 2)</label><select id="ksC2">'+colOpts(Math.min(columns.length-1,c0+1))+'</select></div>'+
      '<div class="row" id="ksPW"><div><label for="ksP1" id="ksP1L">μ</label><input id="ksP1" value="0"></div><div id="ksP2W"><label for="ksP2" id="ksP2L">σ</label><input id="ksP2" value="1"></div></div>'+
      '<label for="ksA">Significance level α</label><input id="ksA" value="0.05">';
    PS.dialog('Kolmogorov–Smirnov Test',html,[['Run',b=>{
      const q=s=>b.querySelector(s), m=q('#ksM').value, a=parseFloat(q('#ksA').value)||.05, ci=+q('#ksC').value, x=colVals(ci);
      const name=columns[ci].name; let out='', txt='';
      if(m==='two'){
        const cj=+q('#ksC2').value, y=colVals(cj); if(x.length<2||y.length<2){ setStatus('Each sample needs at least 2 numbers.'); return false; }
        const A=x.slice().sort((p,r)=>p-r), B=y.slice().sort((p,r)=>p-r); let i=0,j=0,D=0; const n1=A.length,n2=B.length;
        while(i<n1&&j<n2){ const v=Math.min(A[i],B[j]); while(i<n1&&A[i]<=v) i++; while(j<n2&&B[j]<=v) j++; D=Math.max(D,Math.abs(i/n1-j/n2)); }
        const ne=n1*n2/(n1+n2), p=Qks((Math.sqrt(ne)+.12+.11/Math.sqrt(ne))*D);
        out='<table>'+row('Samples',esc(name)+' (n = '+n1+') vs '+esc(columns[cj].name)+' (n = '+n2+')')+row('D (max ECDF gap)',f(D))+row('p-value (asymptotic)',fp(p))+'</table><p>'+verdict(p,a)+'</p><p class="small" style="font-size:11px;opacity:.7">H₀: both samples come from the same continuous distribution. The p-value uses the Kolmogorov distribution with Stephens’ correction; it is approximate for very small samples.</p>';
        txt='Two-sample KS: '+name+' (n='+n1+') vs '+columns[cj].name+' (n='+n2+')\nD = '+f(D)+'\np = '+fp(p);
      } else {
        if(x.length<3){ setStatus('Need at least 3 numbers in the column.'); return false; }
        const n=x.length, mean=x.reduce((p,r)=>p+r,0)/n, sd=Math.sqrt(x.reduce((p,r)=>p+(r-mean)*(r-mean),0)/(n-1));
        let dist,p1,p2,label,p,note,pLabel='p-value';
        if(m==='lil'){ dist='norm'; p1=mean; p2=sd; label='Normal(μ = '+f(mean)+', σ = '+f(sd)+') — estimated'; }
        else if(m==='norm'){ dist='norm'; p1=parseFloat(q('#ksP1').value); p2=parseFloat(q('#ksP2').value); label='Normal(μ = '+f(p1)+', σ = '+f(p2)+')'; if(!(p2>0)||!isFinite(p1)){ setStatus('σ must be > 0.'); return false; } }
        else if(m==='unif'){ dist='unif'; p1=parseFloat(q('#ksP1').value); p2=parseFloat(q('#ksP2').value); label='Uniform('+f(p1)+', '+f(p2)+')'; if(!(p2>p1)){ setStatus('b must be larger than a.'); return false; } }
        else { dist='exp'; p1=parseFloat(q('#ksP1').value); p2=0; label='Exponential(mean = '+f(p1)+')'; if(!(p1>0)){ setStatus('Mean must be > 0.'); return false; } if(x.some(v=>v<0)) { setStatus('Exponential needs non-negative data.'); return false; } }
        const r=ksOne(x,dist,p1,p2), D=r.D;
        if(m==='lil'){ p=lillieforsP(D,n); note=p>0.1?'Approximation (Dallal–Wilkinson) is only accurate for p < 0.1; p > 0.1 means no evidence against normality.':'Lilliefors p-value (Dallal–Wilkinson approximation), valid because μ and σ were estimated from the data.'; if(p>0.1) pLabel='p-value (> 0.1)'; }
        else { p=Qks((Math.sqrt(n)+.12+.11/Math.sqrt(n))*D); note='Asymptotic Kolmogorov p-value with Stephens’ correction; parameters are taken as known.'; }
        out='<table>'+row('Data',esc(name)+' (n = '+n+')')+row('Reference',label)+row('D (max gap to the CDF)',f(D))+row(pLabel,(m==='lil'&&p>0.1)?'> 0.10':fp(Math.min(1,p)))+'</table><p>'+verdict(Math.min(1,p),a)+'</p><p style="font-size:11px;opacity:.7">H₀: the data come from the reference distribution. '+note+'</p>';
        txt='One-sample KS ('+name+', n='+n+') vs '+label+'\nD = '+f(D)+'\np '+((m==='lil'&&p>0.1)?'> 0.10 (no evidence against normality)':'= '+fp(Math.min(1,p)));
      }
      show('Kolmogorov–Smirnov — results',out,txt); setStatus('KS test done.');
    }],['Close',null]],b=>{
      const q=s=>b.querySelector(s);
      const sync=()=>{ const m=q('#ksM').value; q('#ksC2W').style.display=m==='two'?'':'none'; q('#ksPW').style.display=(m==='lil'||m==='two')?'none':'';
        q('#ksP1L').textContent=m==='norm'?'μ (mean)':m==='unif'?'a (min)':'Mean'; q('#ksP2W').style.display=(m==='norm'||m==='unif')?'':'none'; q('#ksP2L').textContent=m==='norm'?'σ (SD)':'b (max)';
        if(m==='unif'){ const x=colVals(+q('#ksC').value); if(x.length){ q('#ksP1').value=f(__psMin([...x])); q('#ksP2').value=f(__psMax([...x])); } } else if(m==='exp'){ const x=colVals(+q('#ksC').value); if(x.length) q('#ksP1').value=f(x.reduce((p,r)=>p+r,0)/x.length); } };
      q('#ksM').onchange=q('#ksC').onchange=sync; sync();
    });
  }

  /* ---------- chi-square ---------- */
  function openChi(){
    if(!columns.length){ setStatus('Open a worksheet with data first.'); return; }
    let sb=null; sb=PS.selBounds();
    const c0=curCi(), html='<label for="chM">Test</label><select id="chM"><option value="gof">Goodness of fit (one categorical variable)</option><option value="ind">Independence / homogeneity (contingency table in selected cells)</option></select>'+
      '<div id="chG"><label for="chC">Column</label><select id="chC">'+colOpts(c0)+'</select>'+
      '<label for="chS">The column contains</label><select id="chS"><option value="counts">Observed counts (one row per category)</option><option value="raw">Raw labels or values (count each distinct value)</option></select>'+
      '<label for="chE">Expected</label><select id="chE"><option value="eq">Equal proportions</option><option value="cnt">Expected counts in another column</option><option value="prop">Expected proportions in another column</option></select>'+
      '<div id="chE2W"><label for="chE2">Expected column</label><select id="chE2">'+colOpts(Math.min(columns.length-1,c0+1))+'</select></div>'+
      '<label for="chD">Parameters estimated from the data (reduces df)</label><input id="chD" value="0"></div>'+
      '<div id="chI" style="display:none"><p style="font-size:12px;margin:4px 0">Select a block of counts on the sheet first (rows = categories of one variable, columns = categories of the other).'+(sb?' Current selection: '+(sb.riMax-sb.riMin+1)+' rows × '+(sb.ciMax-sb.ciMin+1)+' columns.':' <b>No cells selected yet.</b>')+'</p><label><input type="checkbox" id="chY"> Yates continuity correction (2 × 2 only)</label></div>'+
      '<label for="chA">Significance level α</label><input id="chA" value="0.05">';
    PS.dialog('Chi-Square Test',html,[['Run',b=>{
      const q=s=>b.querySelector(s), m=q('#chM').value, a=parseFloat(q('#chA').value)||.05;
      if(m==='gof'){
        const ci=+q('#chC').value; let labels=[],O=[];
        if(q('#chS').value==='raw'){ const mp=new Map(); for(let i=0;i<numRows;i++){ const s=String(columns[ci].values[i]===undefined?'':columns[ci].values[i]).trim(); if(s==='') continue; mp.set(s,(mp.get(s)||0)+1); } labels=[...mp.keys()]; O=[...mp.values()]; }
        else { for(let i=0;i<numRows;i++){ const x=num(columns[ci].values[i]); if(isFinite(x)){ if(x<0){ setStatus('Counts cannot be negative.'); return false; } O.push(x); labels.push('Row '+(i+1)); } } }
        const k=O.length; if(k<2){ setStatus('Need at least 2 categories.'); return false; }
        const N=O.reduce((p,r)=>p+r,0); let E;
        if(q('#chE').value==='eq') E=O.map(()=>N/k);
        else { const ej=+q('#chE2').value, ev=[]; for(let i=0;i<numRows&&ev.length<k;i++){ const x=num(columns[ej].values[i]); if(isFinite(x)) ev.push(x); }
          if(ev.length!==k){ setStatus('The expected column must have the same number of values ('+k+').'); return false; }
          if(q('#chE').value==='prop'){ const sp=ev.reduce((p,r)=>p+r,0); E=ev.map(v=>v/sp*N); } else { E=ev; const sE=E.reduce((p,r)=>p+r,0); if(Math.abs(sE-N)>1e-6*Math.max(1,N)) E=E.map(v=>v*N/sE); } }
        if(E.some(v=>!(v>0))){ setStatus('All expected values must be positive.'); return false; }
        const est=Math.max(0,parseInt(q('#chD').value)||0), df=k-1-est; if(df<1){ setStatus('Degrees of freedom would be '+df+'.'); return false; }
        let X2=0,G=0; O.forEach((o,i)=>{ X2+=(o-E[i])*(o-E[i])/E[i]; if(o>0) G+=2*o*Math.log(o/E[i]); });
        const p=chiP(X2,df), pg=chiP(G,df), low=E.filter(v=>v<5).length;
        const show_=Math.min(k,40), tb='<div style="overflow:auto;max-height:200px"><table style="border-collapse:collapse;width:100%;font-size:12px"><tr><th>Category</th><th>Observed</th><th>Expected</th><th>Std. resid.</th></tr>'+
          O.slice(0,show_).map((o,i)=>'<tr><td>'+esc(labels[i])+'</td><td style="text-align:right">'+f(o)+'</td><td style="text-align:right">'+f(E[i])+'</td><td style="text-align:right">'+f((o-E[i])/Math.sqrt(E[i]),3)+'</td></tr>').join('')+'</table></div>'+(k>show_?'<p style="font-size:11px">Showing 40 of '+k+' categories.</p>':'');
        const out='<table>'+row('Categories / total',k+' / '+f(N))+row('χ² (Pearson)',f(X2))+row('Degrees of freedom',df)+row('p-value',fp(p))+row('G (likelihood ratio) / p',f(G)+' / '+fp(pg))+'</table><p>'+verdict(p,a)+'</p>'+(low?'<p style="color:#b3261e;font-size:12px">'+low+' of '+k+' expected counts are below 5 — the χ² approximation may be unreliable; merge categories or use an exact test.</p>':'')+tb;
        show('Chi-square goodness of fit — results',out,'Chi-square goodness of fit\nχ² = '+f(X2)+', df = '+df+', p = '+fp(p)+'\nG = '+f(G)+', p = '+fp(pg)+(low?'\nWarning: '+low+' expected counts < 5':''));
      } else {
        if(!sb){ setStatus('Select the table of counts on the sheet first (drag over the cells).'); return false; }
        const R=sb.riMax-sb.riMin+1, C=sb.ciMax-sb.ciMin+1; if(R<2||C<2){ setStatus('The table needs at least 2 rows and 2 columns.'); return false; }
        const T=[]; for(let r=sb.riMin;r<=sb.riMax;r++){ const rw=[]; for(let c=sb.ciMin;c<=sb.ciMax;c++){ const x=num(columns[c].values[r]); if(!isFinite(x)||x<0){ setStatus('Every selected cell must be a count ≥ 0 (row '+(r+1)+', column '+columns[c].name+').'); return false; } rw.push(x); } T.push(rw); }
        const rs=T.map(r=>r.reduce((p,x)=>p+x,0)), cs=T[0].map((_,j)=>T.reduce((p,r)=>p+r[j],0)), N=rs.reduce((p,x)=>p+x,0);
        if(rs.some(v=>v===0)||cs.some(v=>v===0)){ setStatus('A row or column total is zero — remove empty categories.'); return false; }
        const yates=q('#chY').checked&&R===2&&C===2; let X2=0,G=0,low=0; const resid=[];
        T.forEach((r,i)=>{ const rr=[]; r.forEach((o,j)=>{ const e=rs[i]*cs[j]/N; if(e<5) low++; const d=yates?Math.max(0,Math.abs(o-e)-.5):(o-e); X2+=d*d/e; if(o>0) G+=2*o*Math.log(o/e); rr.push((o-e)/Math.sqrt(e*(1-rs[i]/N)*(1-cs[j]/N))); }); resid.push(rr); });
        const df=(R-1)*(C-1), p=chiP(X2,df), pg=chiP(G,df), V=Math.sqrt(X2/(N*Math.min(R-1,C-1)));
        const tb='<div style="overflow:auto;max-height:180px"><table style="border-collapse:collapse;font-size:12px"><tr><th></th>'+T[0].map((_,j)=>'<th>'+esc(columns[sb.ciMin+j].name)+'</th>').join('')+'</tr>'+resid.slice(0,30).map((rr,i)=>'<tr><td>Row '+(sb.riMin+i+1)+'</td>'+rr.map(v=>'<td style="text-align:right;padding:2px 6px;'+(Math.abs(v)>2?'background:'+(v>0?'#ffd9d9':'#d9e6ff')+';font-weight:700':'')+'">'+f(v,3)+'</td>').join('')+'</tr>').join('')+'</table></div><p style="font-size:11px;opacity:.7">Adjusted standardized residuals; |value| &gt; 2 (shaded) marks cells that drive the association.</p>';
        const out='<table>'+row('Table',R+' × '+C+', N = '+f(N))+row('χ²'+(yates?' (Yates)':''),f(X2))+row('Degrees of freedom',df)+row('p-value',fp(p))+row('G (likelihood ratio) / p',f(G)+' / '+fp(pg))+row('Cramér’s V',f(V,3))+'</table><p>'+verdict(p,a)+'</p>'+(low?'<p style="color:#b3261e;font-size:12px">'+low+' of '+(R*C)+' cells have expected counts below 5 — consider merging categories or an exact test.</p>':'')+tb;
        show('Chi-square independence — results',out,'Chi-square test of independence ('+R+'×'+C+', N='+f(N)+')\nχ² = '+f(X2)+(yates?' (Yates)':'')+', df = '+df+', p = '+fp(p)+'\nG = '+f(G)+', p = '+fp(pg)+'\nCramér V = '+f(V,3)+(low?'\nWarning: '+low+' cells with expected < 5':''));
      }
      setStatus('Chi-square test done.');
    }],['Close',null]],b=>{
      const q=s=>b.querySelector(s);
      const sync=()=>{ const g=q('#chM').value==='gof'; q('#chG').style.display=g?'':'none'; q('#chI').style.display=g?'none':''; q('#chE2W').style.display=q('#chE').value==='eq'?'none':''; };
      q('#chM').onchange=q('#chE').onchange=sync; sync();
      if(sb&&sb.riMax>sb.riMin&&sb.ciMax>sb.ciMin&&sb.ciMin!==sb.ciMax){ q('#chM').value='ind'; sync(); }
    });
  }
  PS.openKS=openKS; PS.openChi=openChi;
  PS.ks={Qks,lillieforsP}; PS.chi={gammaP,chiP,erf,Phi};
  const reg=window._psAnalysis; if(reg){ reg.add('Kolmogorov–Smirnov Test…',openKS,true); reg.add('Chi-Square Test…',openChi); }
  if(window.PSX&&PSX.bump) PSX.bump('v62',82,'Kolmogorov–Smirnov tests (one-sample normal/Lilliefors, uniform, exponential; two-sample) and chi-square tests (goodness of fit from counts or raw labels; independence with Yates, G-test, Cramér’s V, residuals)');
})();
;
/* ===== step 83: Axis break — remove an empty stretch of the X or Y axis (e.g. 12 → 85) so clustered data stay readable; break marks on the axis, honest tick labels, tooltips and right-click values stay in real units; saved per graph; auto-suggest finds the biggest empty gap ===== */
(function(){
  if(window.__ps83||!window.PS80||!window.Chart) return; window.__ps83=true;
  const PS=window.PS80, $=id=>document.getElementById(id), num=PS.num, esc=PS.esc;
  const P83=window.PS83={};
  const cfg=()=>{ const g=(window.graphs||[])[window.activeGraphIdx]; return g?(g.axisBreak=g.axisBreak||{}):{}; };
  const val=(e,k)=>e===null||e===undefined?NaN:(typeof e==='object'?+e[k]:(k==='y'?+e:NaN));
  const fmt=v=>!isFinite(v)?'':String(+Number(v).toPrecision(6));
  const nice=r=>{ const e=Math.pow(10,Math.floor(Math.log10(r))), f=r/e; return (f<=1?1:f<=2?2:f<=5?5:10)*e; };

  /* ---- mapping between real units and the broken axis ---- */
  function mapper(b,span){
    const lo=Math.min(+b.from,+b.to), hi=Math.max(+b.from,+b.to), w=hi-lo, g=Math.max(span*Math.max(0.5,+b.gap||3)/100,1e-12);
    return {lo,hi,w,g,T:v=>v<=lo?v:(v>=hi?v-w+g:null),inv:t=>t<=lo?t:(t>=lo+g?t+w-g:lo+(t-lo)/g*w)};
  }
  function ranges(c,k){ let mn=Infinity,mx=-Infinity; c.data.datasets.forEach(ds=>{ const d=ds._psOrig||ds.data||[]; for(let i=0;i<d.length;i++){ const v=val(d[i],k); if(isFinite(v)){ if(v<mn) mn=v; if(v>mx) mx=v; } } }); return [mn,mx]; }
  function active(c){
    if(!c||!c.canvas||c.canvas.id!=='mainChart') return null;
    if(window._psAxisMasterOwnsBreak && window._psAxisMasterOwnsBreak(c)) return null;
    const b=cfg(), out={};
    ['x','y'].forEach(k=>{
      const o=b[k]; if(!o||!o.on||!isFinite(+o.from)||!isFinite(+o.to)||+o.from===+o.to) return;
      const s=c.options.scales&&c.options.scales[k]; if(!s||s.type==='category'||s.type==='logarithmic'||s.type==='time') return;
      const [mn,mx]=ranges(c,k); if(!isFinite(mn)) return;
      const lo=Math.min(+o.from,+o.to), hi=Math.max(+o.from,+o.to); if(mx<=hi&&mn>=lo) return;
      const span=Math.max(1e-9,(mx-mn)-(hi-lo));
      out[k]=Object.assign(mapper(o,span),{o});
    });
    return (out.x||out.y)?out:null;
  }
  P83.inv=function(k,v,c){ c=c||window.chart; const a=active(c); return a&&a[k]?a[k].inv(v):v; };
  P83.active=active;

  function ticksFor(m,scale){
    const tmin=m.inv(scale.min), tmax=m.inv(scale.max), res=[];
    const seg=(a,b,n)=>{ if(!(b>a)) return; const st=nice((b-a)/n); for(let v=Math.ceil(a/st)*st;v<=b+st*1e-9;v+=st){ const vv=+v.toPrecision(12); if(Math.abs(vv-m.lo)<st*.3||Math.abs(vv-m.hi)<st*.3) continue; res.push(vv); } };
    if(tmin<m.lo){ seg(tmin,m.lo,4); res.push(m.lo); }
    if(tmax>m.hi){ res.push(m.hi); seg(m.hi,tmax,4); }
    return res;
  }

  Chart.register({
    id:'psBreak',
    beforeUpdate(c){
      const A=active(c);
      c._psBrk=A||null;
      if(!A){ c.data.datasets.forEach(ds=>{ if(ds._psOrig){ ds.data=ds._psOrig; delete ds._psOrig; } }); return; }
      c.data.datasets.forEach(ds=>{
        if(!ds._psOrig) ds._psOrig=ds.data; const src=ds._psOrig; if(!Array.isArray(src)) return;
        ds.data=src.map(e=>{
          if(e===null||e===undefined) return e;
          if(typeof e!=='object'){ if(!A.y) return e; const t=A.y.T(+e); return t; }
          let o=e; if(A.y&&isFinite(+e.y)){ const t=A.y.T(+e.y); o=Object.assign({},o,{y:t}); } if(A.x&&isFinite(+e.x)){ const t=A.x.T(+e.x); o=Object.assign({},o,{x:t}); } return o;
        });
      });
      ['x','y'].forEach(k=>{ const m=A[k], s=c.options.scales&&c.options.scales[k]; if(!m||!s) return;
        if(s.min!==undefined&&isFinite(s.min)&&!s._psBrkMin){ s.min=m.T(s.min)===null?m.lo:m.T(s.min); s._psBrkMin=1; }
        if(s.max!==undefined&&isFinite(s.max)&&!s._psBrkMax){ const t=m.T(s.max); s.max=t===null?m.lo+m.g:t; s._psBrkMax=1; }
        s.afterBuildTicks=function(scale){ scale.ticks=ticksFor(m,scale).map(v=>({value:m.T(v)})); };
        if(!s.ticks) s.ticks={}; const dec=(window._psAxis&&window._psAxis[k]&&window._psAxis[k].dec);
        s.ticks.callback=function(v){ const r=m.inv(v); return dec!==undefined?Number(r).toFixed(dec):fmt(r); };
      });
      const tt=c.options.plugins&&c.options.plugins.tooltip; if(tt){ tt.callbacks={label(ctx){ const e=ctx.dataset.data[ctx.dataIndex], nm=(ctx.dataset.label||'')+(ctx.dataset.label?': ':''); return typeof e==='object'&&e!==null?nm+'('+fmt(e.x)+', '+fmt(e.y)+')':nm+fmt(e); }}; }
    },
    afterUpdate(c){ c.data.datasets.forEach(ds=>{ if(ds._psOrig){ ds._psData=ds.data; ds.data=ds._psOrig; } }); },
    beforeDatasetsUpdate(c){ /* keep transformed data in effect while elements are built */ c.data.datasets.forEach(ds=>{ if(ds._psData&&c._psBrk){ ds.data=ds._psData; } }); },
    afterDraw(c){
      const A=c._psBrk; if(!A||!c.chartArea) return;
      const ctx=c.ctx, ca=c.chartArea; let bg='#ffffff'; for(let el=c.canvas;el;el=el.parentElement){ const col=getComputedStyle(el).backgroundColor; if(col&&col!=='transparent'&&!/rgba\(.*,\s*0\)$/.test(col)){ bg=col; break; } }
      const ink=getComputedStyle(document.body).getPropertyValue('--ink')||'#333';
      ctx.save();
      if(A.y){ const s=c.scales.y, y1=s.getPixelForValue(A.y.lo), y2=s.getPixelForValue(A.y.lo+A.y.g), t=Math.min(y1,y2), h=Math.abs(y2-y1), yc=(y1+y2)/2;
        ctx.fillStyle=bg; ctx.fillRect(ca.left,t,ca.right-ca.left,h); ctx.strokeStyle=ink; ctx.lineWidth=1.2;
        [-3,3].forEach(d=>{ ctx.beginPath(); ctx.moveTo(ca.left-7,yc+d+4); ctx.lineTo(ca.left+7,yc+d-4); ctx.stroke(); }); }
      if(A.x){ const s=c.scales.x, x1=s.getPixelForValue(A.x.lo), x2=s.getPixelForValue(A.x.lo+A.x.g), l=Math.min(x1,x2), w=Math.abs(x2-x1), xc=(x1+x2)/2;
        ctx.fillStyle=bg; ctx.fillRect(l,ca.top,w,ca.bottom-ca.top); ctx.strokeStyle=ink; ctx.lineWidth=1.2;
        [-3,3].forEach(d=>{ ctx.beginPath(); ctx.moveTo(xc+d-4,ca.bottom+7); ctx.lineTo(xc+d+4,ca.bottom-7); ctx.stroke(); }); }
      ctx.restore();
    }
  });

  /* ---- biggest empty gap suggestion ---- */
  function suggest(k){
    const c=window.chart; if(!c||!c.data) return null; const v=[];
    c.data.datasets.forEach(ds=>{ if(ds._psBand||/^95% (CI|PI)/.test(ds.label||'')||ds._isDynamicFit) return; const d=ds._psOrig||ds.data||[]; for(let i=0;i<d.length;i++){ const x=val(d[i],k); if(isFinite(x)) v.push(x); } });
    if(v.length<4) return null; v.sort((a,b)=>a-b); const rng=v[v.length-1]-v[0]; if(!(rng>0)) return null;
    let best=0,bi=-1; for(let i=1;i<v.length;i++){ const g=v[i]-v[i-1]; if(g>best){ best=g; bi=i; } }
    if(best<rng*0.25) return {none:true,gap:best/rng};
    const pad=best*0.08; return {from:+(v[bi-1]+pad).toPrecision(6),to:+(v[bi]-pad).toPrecision(6),gap:best/rng};
  }

  function openBreak(){
    if(!window.chart||!chart.scales||!chart.scales.x||!chart.scales.y||chart.canvas.id!=='mainChart'){ setStatus('Plot an X/Y graph first, then open Axis Break.'); return; }
    const b=cfg();
    const html='<label for="abA">Axis</label><select id="abA"><option value="y">Y axis (vertical)</option><option value="x">X axis (horizontal)</option></select>'+
      '<label><input type="checkbox" id="abOn"> Break this axis</label>'+
      '<div class="row"><div><label for="abF">Break from</label><input id="abF"></div><div><label for="abT">to</label><input id="abT"></div></div>'+
      '<label for="abG">Visual gap (% of the visible axis length)</label><input id="abG" value="3">'+
      '<p><button type="button" id="abS">Suggest the biggest empty gap in my data</button></p><p id="abM" style="font-size:12px;margin:4px 0"></p>'+
      '<p style="font-size:11px;opacity:.7">The stretch between “from” and “to” is cut out. Tick labels, tooltips and right-click values keep the real numbers. Not available on log or category axes. Error bars, annotations and canvas-drawn overlays still use the compressed axis.</p>';
    PS.dialog('Axis Break',html,[['Apply',d=>{
      const q=s=>d.querySelector(s), k=q('#abA').value, on=q('#abOn').checked, f=parseFloat(q('#abF').value), t=parseFloat(q('#abT').value), g=parseFloat(q('#abG').value)||3;
      if(on&&(!isFinite(f)||!isFinite(t)||f===t)){ setStatus('Enter two different numbers for the break.'); return false; }
      if(typeof snapshotState==='function') snapshotState();
      b[k]={on,from:f,to:t,gap:g};
      try{ if(typeof syncActiveGraphFromUI==='function') syncActiveGraphFromUI(); }catch(e){}
      plotGraph(); try{ scheduleAutosave(); }catch(e){}
      const A=active(window.chart); setStatus(on?(A&&A[k]?'Axis break applied on '+k.toUpperCase()+'.':'Break saved, but it only shows when data lie on both sides of the break (and the axis is linear).'):'Axis break removed.');
    }],['Close',null]],d=>{
      const q=s=>d.querySelector(s);
      const load=()=>{ const o=b[q('#abA').value]||{}; q('#abOn').checked=!!o.on; q('#abF').value=o.from===undefined||isNaN(o.from)?'':o.from; q('#abT').value=o.to===undefined||isNaN(o.to)?'':o.to; q('#abG').value=o.gap||3; };
      q('#abA').onchange=load; load();
      q('#abS').onclick=()=>{ const r=suggest(q('#abA').value); if(!r){ q('#abM').textContent='Not enough data to suggest a break.'; return; } if(r.none){ q('#abM').textContent='No large empty gap found — the biggest gap is only '+Math.round(r.gap*100)+'% of the range, so a break would not help.'; return; } q('#abF').value=r.from; q('#abT').value=r.to; q('#abOn').checked=true; q('#abM').textContent='Found a gap covering '+Math.round(r.gap*100)+'% of the data range. Press Apply to use it.'; };
    });
  }
  P83.open=openBreak;
  const addFmt=()=>{ if(window._psFormat&&!window._ps83Menu){ window._ps83Menu=1; window._psFormat.add('Axis Break…',openBreak); return true; } return !!window._ps83Menu; };
  if(!addFmt()) setTimeout(addFmt,800);
  const reg=window._psAnalysis; if(reg) reg.add('Axis Break…',openBreak);
  if(window.PSX&&PSX.bump) PSX.bump('v63',83,'Axis break on X or Y with auto-suggested gap, real-unit ticks and tooltips, saved per graph');
})();
;
/* ===== step 84: Global fit — fit one model to several Y columns at once with parameters shared or individual per dataset; standard errors, per-dataset R², AICc, F-test of "is sharing justified?" against separate fits; curves overlaid on the graph, fit columns ===== */
(function(){
  if(window.__ps84||!window.PS80) return; window.__ps84=true;
  const PS=window.PS80, $=id=>document.getElementById(id), num=PS.num, esc=PS.esc;
  const mm=a=>{ let lo=Infinity,hi=-Infinity; for(const v of a){ if(v<lo) lo=v; if(v>hi) hi=v; } return [lo,hi]; };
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
  const f4=v=>(v===undefined||v===null||!isFinite(v))?'—':String(+Number(v).toPrecision(5));
  const COLS=['#d62728','#1f77b4','#2ca02c','#ff7f0e','#9467bd','#8c564b','#e377c2','#17becf'];
  function solve(A,b){ const n=b.length,M=A.map((r,i)=>r.concat([b[i]])); for(let c=0;c<n;c++){ let p=c; for(let r=c+1;r<n;r++) if(Math.abs(M[r][c])>Math.abs(M[p][c])) p=r; if(Math.abs(M[p][c])<1e-300) return null; [M[c],M[p]]=[M[p],M[c]]; for(let r=c+1;r<n;r++){ const k=M[r][c]/M[c][c]; for(let j=c;j<=n;j++) M[r][j]-=k*M[c][j]; } } const x=new Array(n); for(let i=n-1;i>=0;i--){ let s=M[i][n]; for(let j=i+1;j<n;j++) s-=M[i][j]*x[j]; x[i]=s/M[i][i]; } return x; }
  function invert(A){ const n=A.length,cols=[]; for(let j=0;j<n;j++){ const e=new Array(n).fill(0); e[j]=1; const c=solve(A,e); if(!c) return null; cols.push(c); } return cols[0].map((_,i)=>cols.map(r=>r[i])); }
  /* generic Levenberg–Marquardt on a residual vector function */
  function lmGen(res,p0){
    const m=p0.length; let p=p0.slice(), r=res(p), cost=r.reduce((s,v)=>s+v*v,0), lam=1e-3;
    if(!isFinite(cost)) return null;
    const jac=(p,r0)=>{ const n=r0.length, J=Array.from({length:n},()=>new Array(m)); for(let k=0;k<m;k++){ const h=Math.max(1e-7,Math.abs(p[k])*1e-6), a=p.slice(), b=p.slice(); a[k]+=h; b[k]-=h; const ra=res(a), rb=res(b); for(let i=0;i<n;i++) J[i][k]=(ra[i]-rb[i])/(2*h); } return J; };
    let it=0;
    for(;it<300;it++){
      const J=jac(p,r), JtJ=Array.from({length:m},()=>new Array(m).fill(0)), g=new Array(m).fill(0);
      for(let i=0;i<r.length;i++){ const Ji=J[i]; for(let a=0;a<m;a++){ g[a]+=Ji[a]*r[i]; for(let b=0;b<m;b++) JtJ[a][b]+=Ji[a]*Ji[b]; } }
      let improved=false;
      for(let t=0;t<12;t++){
        const A=JtJ.map((row,i)=>row.map((v,j)=>i===j?v*(1+lam)+1e-12:v)), d=solve(A,g.map(v=>-v)); if(!d){ lam*=10; continue; }
        const q=p.map((v,i)=>v+d[i]), rq=res(q), c=rq.reduce((s,v)=>s+v*v,0);
        if(isFinite(c)&&c<cost){ const rel=(cost-c)/(cost||1); p=q; r=rq; cost=c; lam=Math.max(lam/5,1e-12); improved=true; if(rel<1e-12) it=1e9; break; } else lam*=5; }
      if(!improved||it>1e8) break;
    }
    const J=jac(p,r), JtJ=Array.from({length:m},()=>new Array(m).fill(0)); J.forEach(Ji=>{ for(let a=0;a<m;a++) for(let b=0;b<m;b++) JtJ[a][b]+=Ji[a]*Ji[b]; });
    return {p,sse:cost,JtJ,n:r.length};
  }

  function getData(xi,yi){ const rows=[],x=[],y=[]; for(let i=0;i<numRows;i++){ const a=num(columns[xi].values[i]), b=num(columns[yi].values[i]); if(isFinite(a)&&isFinite(b)) rows.push([a,b,i]); } rows.sort((p,q)=>p[0]-q[0]); return {x:rows.map(r=>r[0]),y:rows.map(r=>r[1]),rows:rows.map(r=>r[2])}; }

  function runGlobal(M,sets,shared,norm){
    const k=M.p.length, D=sets.length, sIdx=[],iIdx=[]; for(let j=0;j<k;j++) (shared[j]?sIdx:iIdx).push(j);
    const inits=sets.map(s=>M.init(s.x,s.y)); if(inits.some(v=>!v||v.some(z=>!isFinite(z)))) return {err:'Could not guess starting values for at least one dataset (check the data or the model).'};
    const q0=[]; sIdx.forEach(j=>q0.push(inits.reduce((s,v)=>s+v[j],0)/D)); sets.forEach((s,d)=>iIdx.forEach(j=>q0.push(inits[d][j])));
    const wts=sets.map(s=>{ if(!norm) return 1; const my=s.y.reduce((a,b)=>a+b,0)/s.y.length, v=s.y.reduce((a,b)=>a+(b-my)*(b-my),0)/Math.max(1,s.y.length-1); return v>0?1/Math.sqrt(v):1; });
    const paramsFor=(q,d)=>{ const p=new Array(k); sIdx.forEach((j,a)=>p[j]=q[a]); iIdx.forEach((j,a)=>p[j]=q[sIdx.length+d*iIdx.length+a]); return p; };
    const res=q=>{ const out=[]; sets.forEach((s,d)=>{ const p=paramsFor(q,d), w=wts[d]; for(let i=0;i<s.x.length;i++) out.push(w*(s.y[i]-M.f(s.x[i],p))); }); return out; };
    const fit=lmGen(res,q0); if(!fit||!isFinite(fit.sse)) return {err:'The global fit did not converge — try sharing fewer parameters or choose another model.'};
    const N=sets.reduce((s,d)=>s+d.x.length,0), npar=q0.length, dof=N-npar;
    const C=dof>0?invert(fit.JtJ):null, s2=dof>0?fit.sse/dof:NaN, se=q0.map((_,i)=>C&&C[i][i]>=0?Math.sqrt(C[i][i]*s2):NaN);
    const perSet=sets.map((s,d)=>{ const p=paramsFor(fit.p,d), fv=s.x.map(v=>M.f(v,p)); let sse=0; s.y.forEach((v,i)=>{ sse+=(v-fv[i])**2; }); const my=s.y.reduce((a,b)=>a+b,0)/s.y.length, sst=s.y.reduce((a,b)=>a+(b-my)**2,0); return {p,fv,sse,r2:sst?1-sse/sst:NaN}; });
    /* separate fits for the F-test (unweighted SSE if norm is off; weighted otherwise) */
    let sseSep=0,okSep=true; sets.forEach((s,d)=>{ const sub=lmGen(q=>s.x.map((v,i)=>wts[d]*(s.y[i]-M.f(v,q))),inits[d]); if(!sub||!isFinite(sub.sse)) okSep=false; else sseSep+=sub.sse; });
    const dfSep=N-D*k; let F=NaN,pF=NaN; const d1=dfSep>0?dof-dfSep:0;
    if(okSep&&d1>0&&dfSep>0&&sseSep>0){ F=((fit.sse-sseSep)/d1)/(sseSep/dfSep); const S=window.PSX&&PSX.stat; pF=S&&S.pF?S.pF(Math.max(F,0),d1,dfSep):NaN; }
    const sseW=fit.sse, aic=N*Math.log(Math.max(sseW,1e-300)/N)+2*(npar+1), aicc=aic+2*(npar+1)*(npar+2)/(N-npar-2);
    return {k,D,sIdx,iIdx,q:fit.p,se,N,npar,dof,sse:fit.sse,perSet,F,pF,d1,dfSep,sseSep:okSep?sseSep:NaN,aic,aicc,paramsFor};
  }

  function openGlobal(){
    if(!columns.length||columns.length<3){ setStatus('Global fit needs a worksheet with an X column and at least two Y columns.'); return; }
    const t=PS.targetCols(), yDef=(window._psHelpers&&_psHelpers.cur&&_psHelpers.cur()>=0)?_psHelpers.cur():(t.length?t[0]:1);
    let xDef=0; try{ if(window._psHelpers&&_psHelpers.xcol) xDef=_psHelpers.xcol(yDef); }catch(e){} if(!(xDef>=0)) xDef=0;
    const ys=columns.map((c,i)=>({c,i})).filter(o=>o.i!==xDef&&o.c.type==='Y');
    const html='<label for="gfM">Model</label><select id="gfM">'+Object.keys(MODELS).map(k=>'<option value="'+k+'">'+esc(MODELS[k].n)+'</option>').join('')+'</select>'+
      '<label for="gfX">X column (shared by all datasets)</label><select id="gfX">'+columns.map((c,i)=>'<option value="'+i+'"'+(i===xDef?' selected':'')+'>'+esc(c.name+(c.longName?' — '+c.longName:''))+'</option>').join('')+'</select>'+
      '<label>Datasets (Y columns) — tick two or more</label><div id="gfY" style="max-height:120px;overflow:auto;border:1px solid #8886;padding:4px 8px">'+columns.map((c,i)=>'<label style="margin:2px 0"><input type="checkbox" data-i="'+i+'"'+(ys.some(o=>o.i===i)&&ys.indexOf(ys.find(o=>o.i===i))<8?' checked':'')+'> '+esc(c.name+(c.longName?' — '+c.longName:''))+'</label>').join('')+'</div>'+
      '<label>Which parameters are shared by all datasets?</label><div id="gfP"></div>'+
      '<label><input type="checkbox" id="gfN"> Weight datasets equally (divide each by its own Y spread)</label>'+
      '<p style="font-size:11px;opacity:.7;margin:6px 0 0">Shared = one value fitted jointly for all datasets (e.g. a common rate or half-saturation constant). Individual = each dataset gets its own value. The result includes an F-test comparing your global model with completely separate fits.</p>';
    PS.dialog('Global Fit',html,[['Fit',b=>{
      const q=s=>b.querySelector(s), key=q('#gfM').value, M=MODELS[key], xi=+q('#gfX').value;
      const yi=[...b.querySelectorAll('#gfY input:checked')].map(i=>+i.dataset.i).filter(i=>i!==xi);
      if(yi.length<2){ setStatus('Tick at least two Y columns (other than the X column).'); return false; }
      const sets=yi.map(i=>getData(xi,i)); const bad=sets.findIndex(s=>s.x.length<M.p.length+1); if(bad>=0){ setStatus('Column '+columns[yi[bad]].name+' has too few points for this model.'); return false; }
      const shared=M.p.map((_,j)=>q('#gp'+j).checked);
      setStatus('Fitting…'); const r=runGlobal(M,sets,shared,q('#gfN').checked);
      if(r.err){ setStatus(r.err); return false; }
      showResult(M,key,xi,yi,sets,r,shared); setStatus('Global fit done (N = '+r.N+', '+r.npar+' free parameters).');
    }],['Close',null]],b=>{
      const q=s=>b.querySelector(s), draw=()=>{ const M=MODELS[q('#gfM').value]; q('#gfP').innerHTML=M.p.map((nm,j)=>'<label style="display:inline-block;margin:2px 12px 2px 0"><input type="checkbox" id="gp'+j+'"'+(j>0?' checked':'')+'> '+esc(nm)+'</label>').join(''); };
      q('#gfM').onchange=draw; draw();
    });
  }

  function showResult(M,key,xi,yi,sets,r,shared){
    const D=r.D, k=r.k, name=j=>M.p[j];
    let head='<tr><th style="text-align:left">Parameter</th>'+yi.map(i=>'<th>'+esc(columns[i].name)+'</th>').join('')+'</tr>';
    let rows='';
    for(let j=0;j<k;j++){
      const sj=r.sIdx.indexOf(j);
      if(sj>=0) rows+='<tr><td><b>'+esc(name(j))+'</b> <span style="opacity:.6">(shared)</span></td><td colspan="'+D+'" style="text-align:center">'+f4(r.q[sj])+' ± '+f4(r.se[sj])+'</td></tr>';
      else { const ij=r.iIdx.indexOf(j); rows+='<tr><td><b>'+esc(name(j))+'</b></td>'+yi.map((_,d)=>{ const idx=r.sIdx.length+d*r.iIdx.length+ij; return '<td style="text-align:right">'+f4(r.q[idx])+' ± '+f4(r.se[idx])+'</td>'; }).join('')+'</tr>'; }
    }
    rows+='<tr><td>R² (each dataset)</td>'+r.perSet.map(s=>'<td style="text-align:right">'+f4(s.r2)+'</td>').join('')+'</tr>';
    const test=isFinite(r.F)?'<p>Is sharing justified? F('+r.d1+', '+r.dfSep+') = '+f4(r.F)+(isFinite(r.pF)?', p = '+(r.pF<1e-4?'< 0.0001':r.pF.toFixed(4)):'')+' — '+(isFinite(r.pF)?(r.pF<0.05?'<span style="color:#b3261e">the shared parameters make the fit significantly worse than separate fits (p &lt; 0.05); consider un-sharing some.</span>':'<span style="color:#1b7f3b">no significant loss versus fitting each dataset separately — sharing is supported by the data.</span>'):'')+'</p>':'<p style="font-size:12px;opacity:.75">The F-test against separate fits is not available (no parameter is shared, or too few degrees of freedom).</p>';
    const html='<div style="overflow:auto"><table style="border-collapse:collapse;width:100%;font-size:12px">'+head+rows+'</table></div>'+
      '<p style="font-size:12px">'+esc(M.n)+' · N = '+r.N+' points in '+D+' datasets · free parameters = '+r.npar+' · residual df = '+r.dof+' · SS = '+f4(r.sse)+' · AICc = '+f4(r.aicc)+(isFinite(r.sseSep)?' · SS of separate fits = '+f4(r.sseSep):'')+'</p>'+test;
    const txt=['Global fit — '+M.n,'N='+r.N+', datasets='+D+', free parameters='+r.npar+', AICc='+f4(r.aicc)].concat(
      Array.from({length:k},(_,j)=>{ const sj=r.sIdx.indexOf(j); if(sj>=0) return M.p[j]+' (shared) = '+f4(r.q[sj])+' ± '+f4(r.se[sj]); const ij=r.iIdx.indexOf(j); return M.p[j]+': '+yi.map((i,d)=>columns[i].name+'='+f4(r.q[r.sIdx.length+d*r.iIdx.length+ij])).join(', '); }),
      ['R²: '+yi.map((i,d)=>columns[i].name+'='+f4(r.perSet[d].r2)).join(', ')],isFinite(r.F)?['F-test vs separate fits: F='+f4(r.F)+', p='+f4(r.pF)]:[]).join('\n');
    PS.dialog('Global Fit — results',html,[['Draw on graph',()=>{
      const L=yi.map((i,d)=>{ const s=sets[d], [x0,x1]=mm(s.x), cx=Array.from({length:240},(_,a)=>x0+(x1-x0)*a/239), p=r.perSet[d].p; return {x:cx,y:cx.map(v=>M.f(v,p)),color:COLS[d%COLS.length],name:columns[i].name+' (global)'}; });
      if(window.psClearFitLines) psClearFitLines(); window._psFitCurves=L; switchView('graph'); if(!window.chart) plotGraph(); else chart.draw(); setStatus('Global-fit curves drawn (one per dataset).'); return false; }],
      ['Add fit columns',()=>{ const H2=window._psHelpers; if(!H2||!H2.addCols){ setStatus('Column helper not available.'); return false; } H2.addCols(yi.map((i,d)=>{ const out=new Array(numRows).fill(''); sets[d].rows.forEach((row,a)=>out[row]=r.perSet[d].fv[a]); return ['GFit('+columns[i].name+')',out]; }),'Global-fit values added as new columns.'); return false; }],
      ['Copy as text',()=>{ try{ navigator.clipboard.writeText(txt); setStatus('Results copied.'); }catch(e){ setStatus('Copy not available.'); } return false; }],['Close',null]]);
    window._ps84Last={key,r,txt};
  }
  PS.openGlobal=openGlobal; PS.runGlobal=runGlobal; PS.MODELS=MODELS; PS.getXY=getData;
  const reg=window._psAnalysis; if(reg) reg.add('Global Fit (shared parameters)…',openGlobal);
  if(window.PSX&&PSX.bump) PSX.bump('v64',84,'Global fit: one model across several datasets with shared / individual parameters, SE, per-dataset R², AICc and an F-test against separate fits');
})();
