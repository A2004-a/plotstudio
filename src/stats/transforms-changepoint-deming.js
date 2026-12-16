/* ===== step 190 (plan 7/20): Power transforms — Box–Cox and Yeo–Johnson with maximum-likelihood λ (or fixed λ), profile-likelihood plot, skewness before/after, optional shift for non-positive data ===== */
(function(){try{
 const P=window.PSX; if(!P) return;
 const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
 const skew=a=>{const n=a.length,m=mean(a),s2=a.reduce((s,v)=>s+(v-m)**2,0)/n,s3=a.reduce((s,v)=>s+(v-m)**3,0)/n;return s2>0?s3/Math.pow(s2,1.5):NaN};
 const bc=(x,l)=>Math.abs(l)<1e-10?Math.log(x):(Math.pow(x,l)-1)/l;
 const yj=(x,l)=>{if(x>=0)return Math.abs(l)<1e-10?Math.log1p(x):(Math.pow(x+1,l)-1)/l;return Math.abs(l-2)<1e-10?-Math.log1p(-x):-(Math.pow(1-x,2-l)-1)/(2-l)};
 const logJ=(x,m)=>m==='bc'?Math.log(x):(x>=0?1:-1)*Math.log1p(Math.abs(x));
 function ll(x,l,m){const n=x.length,f=m==='bc'?bc:yj,y=x.map(v=>f(v,l)),mu=mean(y),v=y.reduce((s,t)=>s+(t-mu)**2,0)/n;if(!(v>0)||!isFinite(v))return-Infinity;
  let sj=0;for(const t of x)sj+=logJ(t,m);return-n/2*Math.log(v)+(l-1)*sj}
 function bestLambda(x,m){let lo=-5,hi=5,best=-Infinity,bl=1;for(let l=lo;l<=hi;l+=.05){const v=ll(x,l,m);if(v>best){best=v;bl=l}}
  let a=bl-.05,b=bl+.05;const g=(Math.sqrt(5)-1)/2;let c=b-g*(b-a),d=a+g*(b-a),fc=ll(x,c,m),fd=ll(x,d,m);
  for(let i=0;i<60;i++){if(fc>fd){b=d;d=c;fd=fc;c=b-g*(b-a);fc=ll(x,c,m)}else{a=c;c=d;fc=fd;d=a+g*(b-a);fd=ll(x,d,m)}}return(a+b)/2}
 P.powerTransform=(x,m,lam)=>{const l=lam==null?bestLambda(x,m):lam,f=m==='bc'?bc:yj;return{lambda:l,y:x.map(v=>f(v,l)),ll:ll(x,l,m)}};
 function dialog(){
  if(!columns.length)return setStatus('Add data first.');
  showPrompt('Power transform (Box–Cox / Yeo–Johnson)',
   '<label>Column<br><select id="ptC" style="width:100%">'+P.opts(columns.length>1?1:0)+'</select></label><br><br>'
   +'<label>Method <select id="ptM"><option value="yj">Yeo–Johnson (any values)</option><option value="bc">Box–Cox (values must be &gt; 0)</option></select></label><br><br>'
   +'<label>λ <select id="ptL"><option value="auto">Estimate by maximum likelihood</option><option value="fix">Fixed value…</option></select> <input id="ptV" type="number" step="any" value="0" style="width:80px"></label><br><br>'
   +'<label><input type="checkbox" id="ptS" checked> Box–Cox: shift data automatically if it has values ≤ 0</label><br><label><input type="checkbox" id="ptP" checked> Show profile log-likelihood plot</label>',
   ()=>{const ci=+ptC.value,raw=P.num(columns[ci]),idx=[],x=[];raw.forEach((v,i)=>{if(isFinite(v)){idx.push(i);x.push(v)}});if(x.length<5)return setStatus('Need at least 5 numeric values.');
    const m=ptM.value;let shift=0;if(m==='bc'){const mn=__psMin(x);if(mn<=0){if(!ptS.checked)return setStatus('Box–Cox needs values > 0 (tick the shift option or use Yeo–Johnson).');shift=1-mn}}
    const xs=shift?x.map(v=>v+shift):x,lam=ptL.value==='fix'?(+ptV.value):null,R=P.powerTransform(xs,m,lam),out=new Array(raw.length).fill(NaN);idx.forEach((i,k)=>{out[i]=R.y[k]});
    const nm=columns[ci].longName||columns[ci].name;P.addCol(nm+(m==='bc'?' (Box–Cox λ=':' (Yeo–Johnson λ=')+(+R.lambda.toFixed(3))+')',out,'Y');
    const note='λ = '+P.f(R.lambda,4)+(lam==null?' (maximum likelihood)':' (fixed)')+(shift?'; data shifted by +'+P.f(shift,4)+' first':'')+'. Skewness before '+P.f(skew(x),3)+' → after '+P.f(skew(R.y),3)+'. λ≈1: no change needed · 0: log · 0.5: square root · −1: reciprocal.';
    setStatus('Power transform: λ = '+P.f(R.lambda,3)+', skewness '+P.f(skew(x),2)+' → '+P.f(skew(R.y),2)+'.');
    if(ptP.checked&&lam==null)setTimeout(()=>{const L=[],V=[];for(let l=-3;l<=3.0001;l+=.1){const v=ll(xs,l,m);if(isFinite(v)){L.push((+l.toFixed(1)));V.push(v)}}
     P.chart('Profile log-likelihood — '+nm,note,{type:'line',data:{labels:L,datasets:[{label:'log-likelihood',data:V,borderColor:'#3b6fb6',pointRadius:0,borderWidth:2}]},options:{plugins:{legend:{display:false}},scales:{x:{title:{display:true,text:'λ'},ticks:{maxTicksLimit:9}},y:{title:{display:true,text:'log-likelihood'}}}}})},60)});
  setTimeout(()=>{ptL.onchange=()=>{ptV.style.display=ptL.value==='fix'?'':'none'};ptV.style.display='none'},30)}
 P.addAfter('mUnitConv','mPowT','ƒ Power Transform (Box–Cox / Yeo–Johnson)…',dialog);
 const b=document.getElementById('mPowT');if(b)b.insertAdjacentHTML('beforeend',' <span class="tag">new</span>');
 P.pow190=dialog;
 try{P.bump('v112',190,'Power transforms: Box–Cox and Yeo–Johnson with maximum-likelihood or fixed λ, profile log-likelihood plot, skewness before and after, automatic shift for non-positive Box–Cox data')}catch(e){}
}catch(e){console.error('step190',e)}})();
;
/* ===== step 191 (plan 8/20): Changepoint detection — PELT optimal partitioning for mean shifts with a BIC-style penalty (robust noise estimate), CUSUM chart, segment table, optional segment-mean column ===== */
(function(){try{
 const P=window.PSX; if(!P) return;
 const med=a=>{const s=a.slice().sort((x,y)=>x-y),n=s.length;return n%2?s[(n-1)/2]:(s[n/2-1]+s[n/2])/2};
 function pelt(y,pen,minLen){const n=y.length,S=new Float64Array(n+1),S2=new Float64Array(n+1);for(let i=0;i<n;i++){S[i+1]=S[i]+y[i];S2[i+1]=S2[i]+y[i]*y[i]}
  const C=(a,b)=>{const m=b-a;return S2[b]-S2[a]-(S[b]-S[a])**2/m},F=new Float64Array(n+1).fill(Infinity),prev=new Int32Array(n+1);F[0]=-pen;let R=[0];
  for(let t=minLen;t<=n;t++){let best=Infinity,bs=0;const cand=[];for(const s of R){if(t-s<minLen)continue;const v=F[s]+C(s,t)+pen;cand.push([s,F[s]+C(s,t)]);if(v<best){best=v;bs=s}}
   F[t]=best;prev[t]=bs;const keep=cand.filter(c=>c[1]<=best+1e-9).map(c=>c[0]);R=R.filter(s=>t-s<minLen||keep.indexOf(s)>=0);R.push(t-minLen+1>0&&t-minLen+1>R[R.length-1]?t-minLen+1:t);R=[...new Set(R)].sort((a,b)=>a-b)}
  const cps=[];let t=n;while(t>0){const s=prev[t];if(s>0)cps.push(s);t=s}return cps.reverse()}
 P.changepoints=(y,sens,minLen)=>{const n=y.length,d=[];for(let i=1;i<n;i++)d.push(y[i]-y[i-1]);const md=med(d),sig=med(d.map(v=>Math.abs(v-md)))/(0.6745*Math.SQRT2)||1e-12;
  const pen=(sens||1)*2*sig*sig*Math.log(n),cps=pelt(y,pen,Math.max(2,minLen||2)),b=[0,...cps,n],segs=[];for(let i=0;i<b.length-1;i++){const s=y.slice(b[i],b[i+1]);segs.push({from:b[i],to:b[i+1]-1,n:s.length,mean:s.reduce((a,v)=>a+v,0)/s.length})}
  return{cps,segs,sigma:sig,pen}};
 function dialog(){
  if(!columns.length)return setStatus('Add data first.');
  showPrompt('Changepoint detection (mean shifts)',
   '<label>Series (Y column)<br><select id="cp191C" style="width:100%">'+P.opts(columns.length>1?1:0)+'</select></label><br><br>'
   +'<label>Sensitivity <select id="cp191S"><option value="2">Low (fewer changepoints)</option><option value="1" selected>Normal</option><option value="0.5">High</option><option value="0.25">Very high</option></select></label> '
   +'<label>Min. segment length <input id="cp191L" type="number" value="5" min="2" style="width:60px"></label><br><br>'
   +'<label><input type="checkbox" id="cp191W"> Write segment-mean column to the worksheet</label>',
   ()=>{const ci=+cp191C.value,raw=P.num(columns[ci]),y=[],ix=[];raw.forEach((v,i)=>{if(isFinite(v)){y.push(v);ix.push(i)}});if(y.length<10)return setStatus('Need at least 10 numeric values.');
    const R=P.changepoints(y,+cp191S.value,+cp191L.value),nm=columns[ci].longName||columns[ci].name,m=y.reduce((a,v)=>a+v,0)/y.length;
    if(cp191W.checked){const o=new Array(raw.length).fill('');R.segs.forEach(s=>{for(let k=s.from;k<=s.to;k++)o[ix[k]]=s.mean});P.addCol(nm+' (segment mean)',o,'Y')}
    let cu=0;const cs=y.map(v=>(cu+=v-m));const sm=new Array(y.length);R.segs.forEach(s=>{for(let k=s.from;k<=s.to;k++)sm[k]=s.mean});
    const note=R.cps.length?R.cps.length+' changepoint(s) at index '+R.cps.map(c=>c+1).join(', ')+'. Segment means: '+R.segs.map(s=>P.f(s.mean,3)).join(' → ')+'. Noise σ ≈ '+P.f(R.sigma,3)+'.':'No changepoint found at this sensitivity — try High.';
    setStatus('Changepoints: '+(R.cps.length?R.cps.map(c=>c+1).join(', '):'none')+'.');
    setTimeout(()=>P.chart('Changepoints — '+nm,note,{type:'line',data:{labels:y.map((_,i)=>i+1),datasets:[{label:'data',data:y,borderColor:'#9db4d6',pointRadius:1.5,borderWidth:1},{label:'segment mean',data:sm,borderColor:'#d62828',pointRadius:0,borderWidth:2.5,stepped:true},
      {label:'CUSUM (scaled)',data:cs.map(v=>v/(typeof __psMax==='function'?__psMax(cs.map(Math.abs)):Math.max.apply(null,cs.map(Math.abs))||1)*(__psMax(y)-__psMin(y))/2+m),borderColor:'#2a9d8f',borderDash:[5,4],pointRadius:0,borderWidth:1}]},options:{scales:{x:{title:{display:true,text:'Index'},ticks:{maxTicksLimit:10}}}}}),40)})}
 P.addAfter('aOutliers','aChgPt','⌇ Changepoint Detection…',dialog);
 const b=document.getElementById('aChgPt');if(b)b.insertAdjacentHTML('beforeend',' <span class="tag">new</span>');
 P.cp191=dialog;
 try{P.bump('v113',191,'Changepoint detection: PELT optimal partitioning for mean shifts with robust noise estimate and BIC-style penalty, four sensitivity levels, segment means, CUSUM overlay, optional segment-mean column')}catch(e){}
}catch(e){console.error('step191',e)}})();
;
/* ===== step 192 (plan 9/20): Mann–Kendall trend test + Theil–Sen slope — tie-corrected variance, continuity-corrected Z, two-sided p, Kendall τ, Sen slope with 95% CI, trend line plot ===== */
(function(){try{
 const P=window.PSX; if(!P) return;
 const med=a=>{const n=a.length;return n%2?a[(n-1)/2]:(a[n/2-1]+a[n/2])/2};
 P.mannKendall=(x,y)=>{const n=y.length;if(n<4)throw new Error('Need at least 4 points.');let S=0;const sl=new Float64Array(n*(n-1)/2);let k=0;
  for(let i=0;i<n-1;i++)for(let j=i+1;j<n;j++){const d=y[j]-y[i];S+=d>0?1:d<0?-1:0;const dx=x[j]-x[i];sl[k++]=dx!==0?d/dx:NaN}
  const sl2=sl.subarray(0,k).filter(v=>isFinite(v)).sort(),N=sl2.length,m=new Map();y.forEach(v=>m.set(v,(m.get(v)||0)+1));let tie=0,t1=0;m.forEach(t=>{tie+=t*(t-1)*(2*t+5);t1+=t*(t-1)/2});const n0=n*(n-1)/2;
  const vs=(n*(n-1)*(2*n+5)-tie)/18,Z=S>0?(S-1)/Math.sqrt(vs):S<0?(S+1)/Math.sqrt(vs):0,p=2*(1-P.pN(Math.abs(Z))),slope=med(sl2),cz=1.959964*Math.sqrt(vs),
   lo=sl2[Math.max(0,Math.min(N-1,Math.floor((N-cz)/2)))],hi=sl2[Math.max(0,Math.min(N-1,Math.ceil((N+cz)/2)))],icpt=med(y.map((v,i)=>v-slope*x[i]).sort((a,b)=>a-b));
  return{n,S,varS:vs,Z,p,tau:S/Math.sqrt((n0-t1)*n0),slope,lo,hi,icpt,trend:p<0.05?(S>0?'increasing':'decreasing'):'no significant trend'}};
 function dialog(){
  if(!columns.length)return setStatus('Add data first.');
  showPrompt('Trend test (Mann–Kendall) and Theil–Sen slope',
   '<label>Y (series)<br><select id="mk192Y" style="width:100%">'+P.opts(columns.length>1?1:0)+'</select></label><br><br>'
   +'<label>X (time / order)<br><select id="mk192X" style="width:100%">'+P.opts(0,'— use observation order 1, 2, 3… —')+'</select></label><br><br>'
   +'<div class="small">Rank-based and robust to outliers and non-normal data; no linearity assumption. Up to 3000 points are used (evenly thinned beyond that).</div>',
   ()=>{const yi=+mk192Y.value,xi=+mk192X.value,ry=P.num(columns[yi]),rx=xi>=0?P.num(columns[xi]):null,pts=[];ry.forEach((v,i)=>{const x=rx?rx[i]:i+1;if(isFinite(v)&&isFinite(x))pts.push([x,v])});pts.sort((a,b)=>a[0]-b[0]);
    let use=pts,thin='';if(pts.length>3000){use=[];for(let i=0;i<3000;i++)use.push(pts[Math.round(i*(pts.length-1)/2999)]);thin=' (thinned from '+pts.length+')'}
    let R;try{R=P.mannKendall(use.map(p=>p[0]),use.map(p=>p[1]))}catch(e){return setStatus('Trend test: '+e.message)}
    const nm=columns[yi].longName||columns[yi].name,f=P.f,pf=R.p<0.0001?'< 0.0001':f(R.p,4);
    const note='n = '+R.n+thin+' · Kendall S = '+R.S+', τ = '+f(R.tau,4)+', Z = '+f(R.Z,3)+', p = '+pf+' → <b>'+R.trend+'</b>. Sen slope = '+f(R.slope,5)+' per X unit (95% CI '+f(R.lo,5)+' to '+f(R.hi,5)+').';
    setStatus('Mann–Kendall: '+R.trend+' (p = '+pf+'), Sen slope '+f(R.slope,4)+'.');
    setTimeout(()=>{const xs=use.map(p=>p[0]),x0=xs[0],x1=xs[xs.length-1];
     P.chart('Mann–Kendall trend — '+nm,note,{type:'scatter',data:{datasets:[{label:'data',data:use.map(p=>({x:p[0],y:p[1]})),backgroundColor:'#3b6fb6',pointRadius:2.5},
      {label:'Sen slope',type:'line',data:[{x:x0,y:R.icpt+R.slope*x0},{x:x1,y:R.icpt+R.slope*x1}],borderColor:'#d62828',borderWidth:2.5,pointRadius:0},
      {label:'CI low',type:'line',data:[{x:x0,y:R.icpt+R.lo*x0},{x:x1,y:R.icpt+R.lo*x1}],borderColor:'#d62828',borderDash:[5,4],borderWidth:1,pointRadius:0},
      {label:'CI high',type:'line',data:[{x:x0,y:R.icpt+R.hi*x0},{x:x1,y:R.icpt+R.hi*x1}],borderColor:'#d62828',borderDash:[5,4],borderWidth:1,pointRadius:0}]},options:{scales:{x:{type:'linear',title:{display:true,text:xi>=0?(columns[xi].longName||columns[xi].name):'Observation'}},y:{title:{display:true,text:nm}}}}})},40)});}
 P.addAfter('aChgPt','aMK','↗ Trend Test (Mann–Kendall, Sen slope)…',dialog);
 const b=document.getElementById('aMK');if(b)b.insertAdjacentHTML('beforeend',' <span class="tag">new</span>');
 P.mk192=dialog;
 try{P.bump('v114',192,'Trend test: Mann–Kendall (tie-corrected, continuity-corrected Z, p, Kendall τ) with Theil–Sen slope, 95% confidence interval and trend-line chart')}catch(e){}
}catch(e){console.error('step192',e)}})();
;
/* ===== step 193 (plan 10/20): Deming / orthogonal regression — errors in both X and Y, adjustable error-variance ratio, jackknife 95% CI for slope and intercept, comparison with ordinary least squares ===== */
(function(){try{
 const P=window.PSX; if(!P) return;
 const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
 function fit(x,y,d){const n=x.length,mx=mean(x),my=mean(y);let sxx=0,syy=0,sxy=0;for(let i=0;i<n;i++){const a=x[i]-mx,b=y[i]-my;sxx+=a*a;syy+=b*b;sxy+=a*b}sxx/=n-1;syy/=n-1;sxy/=n-1;
  if(sxy===0)return{slope:NaN,icpt:NaN,r:0,sxx,syy,sxy};const u=syy-d*sxx,slope=(u+Math.sqrt(u*u+4*d*sxy*sxy))/(2*sxy);return{slope,icpt:my-slope*mx,sxx,syy,sxy,r:sxy/Math.sqrt(sxx*syy)}}
 const qt=df=>{try{if(P.stat&&typeof P.stat.qt==='function'){const v=P.stat.qt(.975,df);if(isFinite(v)&&v>0)return v}}catch(e){}const z=1.959964,z3=z**3,z5=z**5;return z+(z3+z)/(4*df)+(5*z5+16*z3+3*z)/(96*df*df)};
 P.deming=(x,y,d)=>{d=d>0?d:1;const n=x.length;if(n<4)throw new Error('Need at least 4 points.');const F=fit(x,y,d),ps=[],pi=[];
  for(let i=0;i<n;i++){const xs=x.filter((_,j)=>j!==i),ys=y.filter((_,j)=>j!==i),g=fit(xs,ys,d);ps.push(n*F.slope-(n-1)*g.slope);pi.push(n*F.icpt-(n-1)*g.icpt)}
  const se=a=>{const m=mean(a);return Math.sqrt(a.reduce((s,v)=>s+(v-m)**2,0)/(n-1)/n)},t=qt(n-2),sS=se(ps),sI=se(pi),ols=F.sxy/F.sxx;
  return{n,slope:F.slope,icpt:F.icpt,seS:sS,seI:sI,sLo:F.slope-t*sS,sHi:F.slope+t*sS,iLo:F.icpt-t*sI,iHi:F.icpt+t*sI,olsSlope:ols,olsIcpt:mean(y)-ols*mean(x),r:F.r,delta:d,
   incl1:(F.slope-t*sS)<=1&&(F.slope+t*sS)>=1,incl0:(F.icpt-t*sI)<=0&&(F.icpt+t*sI)>=0}};
 function dialog(){
  if(columns.length<2)return setStatus('Needs two numeric columns.');
  showPrompt('Deming / orthogonal regression',
   '<label>X (method A / reference)<br><select id="dm193X" style="width:100%">'+P.opts(0)+'</select></label><br><br>'
   +'<label>Y (method B)<br><select id="dm193Y" style="width:100%">'+P.opts(1)+'</select></label><br><br>'
   +'<label>Error variance ratio δ = σ²(Y errors) / σ²(X errors) <input id="dm193D" type="number" value="1" min="0.0001" step="any" style="width:80px"></label>'
   +'<div class="small">δ = 1 gives orthogonal regression (both measured with equal error). Use the ratio of your methods\' measurement variances if known. Ordinary least squares assumes X is error-free and under-estimates the slope when it is not.</div>',
   ()=>{const a=P.num(columns[+dm193X.value]),b=P.num(columns[+dm193Y.value]),x=[],y=[];a.forEach((v,i)=>{if(isFinite(v)&&isFinite(b[i])){x.push(v);y.push(b[i])}});
    let R;try{R=P.deming(x,y,+dm193D.value)}catch(e){return setStatus('Deming: '+e.message)}
    const f=P.f,nx=columns[+dm193X.value].longName||columns[+dm193X.value].name,ny=columns[+dm193Y.value].longName||columns[+dm193Y.value].name;
    const note='y = '+f(R.slope,5)+'·x '+(R.icpt<0?'− ':'+ ')+f(Math.abs(R.icpt),5)+' (δ = '+f(R.delta,3)+', n = '+R.n+', r = '+f(R.r,4)+'). Slope 95% CI '+f(R.sLo,4)+' to '+f(R.sHi,4)+(R.incl1?' includes 1 (no proportional bias)':' excludes 1 (proportional bias)')+'; intercept 95% CI '+f(R.iLo,4)+' to '+f(R.iHi,4)+(R.incl0?' includes 0 (no constant bias).':' excludes 0 (constant bias).')+' OLS for comparison: slope '+f(R.olsSlope,4)+'.';
    setStatus('Deming: slope '+f(R.slope,4)+' (CI '+f(R.sLo,3)+'–'+f(R.sHi,3)+'), intercept '+f(R.icpt,4)+'.');
    setTimeout(()=>{const lo=__psMin(x.concat(y)),hi=__psMax(x.concat(y)),x0=__psMin(x),x1=__psMax(x);
     P.chart('Deming regression — '+ny+' vs '+nx,note,{type:'scatter',data:{datasets:[{label:'data',data:x.map((v,i)=>({x:v,y:y[i]})),backgroundColor:'#3b6fb6',pointRadius:3},
      {label:'Deming',type:'line',data:[{x:x0,y:R.icpt+R.slope*x0},{x:x1,y:R.icpt+R.slope*x1}],borderColor:'#d62828',borderWidth:2.5,pointRadius:0},
      {label:'OLS',type:'line',data:[{x:x0,y:R.olsIcpt+R.olsSlope*x0},{x:x1,y:R.olsIcpt+R.olsSlope*x1}],borderColor:'#2a9d8f',borderDash:[6,4],borderWidth:1.5,pointRadius:0},
      {label:'identity y = x',type:'line',data:[{x:lo,y:lo},{x:hi,y:hi}],borderColor:'#888',borderDash:[2,3],borderWidth:1,pointRadius:0}]},options:{scales:{x:{type:'linear',title:{display:true,text:nx}},y:{title:{display:true,text:ny}}}}})},40)});}
 P.addAfter('aBland','aDeming','⟋ Deming / Orthogonal Regression…',dialog);
 const b=document.getElementById('aDeming');if(b)b.insertAdjacentHTML('beforeend',' <span class="tag">new</span>');
 P.deming193=dialog;
 try{P.bump('v115',193,'Deming / orthogonal regression: errors in both variables, adjustable error-variance ratio, jackknife 95% CI for slope and intercept with bias verdict, OLS and identity lines for comparison')}catch(e){}
}catch(e){console.error('step193',e)}})();
;
/* ===== step 194 (plan 11/20): Cross-validated polynomial degree selection — k-fold (repeated, seeded) or exact leave-one-out, CV RMSE ± SE vs training RMSE, best degree and one-standard-error rule ===== */
(function(){try{
 const P=window.PSX; if(!P) return;
 function rng(seed){let a=seed>>>0;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
 function design(x,d){return x.map(v=>{const r=[1];for(let k=1;k<=d;k++)r.push(r[k-1]*v);return r})}
 function solve(X,y){const m=X[0].length,A=Array.from({length:m},()=>new Array(m).fill(0)),b=new Array(m).fill(0);
  for(let i=0;i<X.length;i++)for(let r=0;r<m;r++){b[r]+=X[i][r]*y[i];for(let c=0;c<m;c++)A[r][c]+=X[i][r]*X[i][c]}
  const I=P.inv(A);if(!I)return null;return{beta:I.map(row=>row.reduce((s,v,j)=>s+v*b[j],0)),inv:I}}
 const pred=(beta,row)=>beta.reduce((s,v,j)=>s+v*row[j],0);
 P.cvPoly=(x,y,maxDeg,mode,reps,seed)=>{const n=x.length,mn=__psMin(x),mx=__psMax(x),sc=v=>(mx>mn?2*(v-mn)/(mx-mn)-1:0),xs=x.map(sc),out=[];
  for(let d=1;d<=maxDeg;d++){if(n<d+3){out.push(null);continue}const X=design(xs,d),F=solve(X,y);if(!F){out.push(null);continue}
   const tr=Math.sqrt(y.reduce((s,v,i)=>s+(v-pred(F.beta,X[i]))**2,0)/n);let errs=[];
   if(mode==='loo'){errs=y.map((v,i)=>{const h=X[i].reduce((s,a,r)=>s+a*F.inv[r].reduce((t,b,c)=>t+b*X[i][c],0),0);return((v-pred(F.beta,X[i]))/(1-h))**2});out.push({d,train:tr,cv:Math.sqrt(errs.reduce((s,v)=>s+v,0)/n),se:Math.sqrt(errs.reduce((s,v)=>s+(v-errs.reduce((a,b)=>a+b,0)/n)**2,0)/(n-1)/n)/ (2*Math.sqrt(errs.reduce((s,v)=>s+v,0)/n)||1)*Math.sqrt(n)/Math.sqrt(n)});continue}
   const K=Math.min(mode,n),rn=rng(seed),foldR=[];
   for(let rp=0;rp<reps;rp++){const idx=[...Array(n).keys()],a=idx.slice();for(let i=n-1;i>0;i--){const j=Math.floor(rn()*(i+1));[a[i],a[j]]=[a[j],a[i]]}
    for(let k=0;k<K;k++){const te=a.filter((_,i)=>i%K===k),trn=a.filter((_,i)=>i%K!==k),Fk=solve(trn.map(i=>X[i]),trn.map(i=>y[i]));if(!Fk)continue;foldR.push(Math.sqrt(te.reduce((s,i)=>s+(y[i]-pred(Fk.beta,X[i]))**2,0)/te.length))}}
   const m=foldR.reduce((s,v)=>s+v,0)/foldR.length;out.push({d,train:tr,cv:m,se:Math.sqrt(foldR.reduce((s,v)=>s+(v-m)**2,0)/(foldR.length-1||1)/foldR.length)})}
  const ok=out.filter(Boolean),best=ok.reduce((a,b)=>b.cv<a.cv?b:a),thr=best.cv+best.se,oneSE=ok.find(o=>o.cv<=thr);return{rows:ok,best,oneSE}};
 function dialog(){
  if(columns.length<2)return setStatus('Needs X and Y columns.');
  showPrompt('Cross-validation: choose polynomial degree',
   '<label>X<br><select id="cv194X" style="width:100%">'+P.opts(0)+'</select></label><br><br><label>Y<br><select id="cv194Y" style="width:100%">'+P.opts(1)+'</select></label><br><br>'
   +'<label>Max degree <input id="cv194D" type="number" value="8" min="2" max="12" style="width:60px"></label> '
   +'<label>Method <select id="cv194M"><option value="5">5-fold</option><option value="10" selected>10-fold</option><option value="loo">Leave-one-out (exact)</option></select></label> '
   +'<label>Repeats <input id="cv194R" type="number" value="5" min="1" max="50" style="width:55px"></label>'
   +'<div class="small">Lower cross-validated error means better prediction of new data; training error always keeps falling as the degree rises (over-fitting).</div>',
   ()=>{const a=P.num(columns[+cv194X.value]),b=P.num(columns[+cv194Y.value]),x=[],y=[];a.forEach((v,i)=>{if(isFinite(v)&&isFinite(b[i])){x.push(v);y.push(b[i])}});if(x.length<8)return setStatus('Need at least 8 complete points.');
    const R=P.cvPoly(x,y,Math.min(12,+cv194D.value||8),cv194M.value==='loo'?'loo':+cv194M.value,Math.max(1,+cv194R.value||1),12345);if(!R.rows.length)return setStatus('Not enough data for these degrees.');
    const f=P.f,note='Lowest CV error at degree <b>'+R.best.d+'</b> (RMSE '+f(R.best.cv,4)+'). Simplest degree within one standard error: <b>'+R.oneSE.d+'</b> (the safer, less over-fitted choice).';
    setStatus('Cross-validation: best degree '+R.best.d+', one-SE degree '+R.oneSE.d+'.');
    setTimeout(()=>P.chart('Polynomial degree by cross-validation',note,{type:'line',data:{labels:R.rows.map(r=>r.d),datasets:[{label:'CV RMSE',data:R.rows.map(r=>r.cv),borderColor:'#d62828',backgroundColor:'#d62828',pointRadius:4,borderWidth:2},
      {label:'CV + SE',data:R.rows.map(r=>r.cv+r.se),borderColor:'#d6282855',borderDash:[4,4],pointRadius:0,borderWidth:1},{label:'training RMSE',data:R.rows.map(r=>r.train),borderColor:'#3b6fb6',pointRadius:3,borderWidth:2}]},
      options:{scales:{x:{title:{display:true,text:'Polynomial degree'}},y:{title:{display:true,text:'RMSE'},beginAtZero:true}}}}),40)});}
 P.addAfter('aPolyFit','aCVPoly','✔ Cross-Validate Polynomial Degree…',dialog);
 const b=document.getElementById('aCVPoly');if(b)b.insertAdjacentHTML('beforeend',' <span class="tag">new</span>');
 P.cv194=dialog;
 try{P.bump('v116',194,'Cross-validation: repeated seeded k-fold or exact leave-one-out to choose polynomial degree, CV vs training RMSE chart, best degree and one-standard-error rule')}catch(e){}
}catch(e){console.error('step194',e)}})();
