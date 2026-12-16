/* ===== step 57 (plan 4/20): Normality Tests — Shapiro–Wilk (Royston AS R94, n=3..5000), Anderson–Darling, Jarque–Bera, skewness/kurtosis ===== */
(function(){
 const P=window.PSX; if(!P) return;
 const erf=x=>{const s=Math.sign(x);x=Math.abs(x);const t=1/(1+0.3275911*x),y=1-(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-0.284496736)*t+0.254829592)*t*Math.exp(-x*x);return s*y};
 const pnorm=z=>{ /* high-accuracy via complementary series */ if(z<-38)return 0;if(z>8)return 1;
  const a=Math.abs(z);let p;if(a<7){let s=a,t=a,i=0;while(Math.abs(t)>1e-17&&i<200){i++;t*=a*a/(2*i+1);s+=t}p=0.5+s*Math.exp(-a*a/2)/Math.sqrt(2*Math.PI)}else p=1-Math.exp(-a*a/2)/(a*Math.sqrt(2*Math.PI))*(1-1/(a*a));return z<0?1-p:p};
 const qnorm=p=>{const a=[-39.69683028665376,220.9460984245205,-275.9285104469687,138.357751867269,-30.66479806614716,2.506628277459239],b=[-54.47609879822406,161.5858368580409,-155.6989798598866,66.80131188771972,-13.28068155288572],
  c=[-0.007784894002430293,-0.3223964580411365,-2.400758277161838,-2.549732539343734,4.374664141464968,2.938163982698783],d=[0.007784695709041462,0.3224671290700398,2.445134137142996,3.754408661907416];
  let q,r,x;if(p<0.02425){q=Math.sqrt(-2*Math.log(p));x=(((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5])/((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1)}
  else if(p>1-0.02425){q=Math.sqrt(-2*Math.log(1-p));x=-(((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5])/((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1)}
  else{q=p-0.5;r=q*q;x=(((((a[0]*r+a[1])*r+a[2])*r+a[3])*r+a[4])*r+a[5])*q/(((((b[0]*r+b[1])*r+b[2])*r+b[3])*r+b[4])*r+1)}
  for(let k=0;k<2;k++){const e=pnorm(x)-p,u=e*Math.sqrt(2*Math.PI)*Math.exp(x*x/2);x-=u/(1+x*u/2)}return x};
 P.pnorm=P.pnorm||pnorm;P.qnorm=P.qnorm||qnorm;
 function shapiro(v){const x=v.slice().sort((a,b)=>a-b),n=x.length;if(n<3||n>5000)return null;
  const mean=x.reduce((s,t)=>s+t,0)/n,ss=x.reduce((s,t)=>s+(t-mean)**2,0);if(!(ss>0))return null;
  const a=new Array(n).fill(0);
  if(n===3){a[0]=-Math.SQRT1_2;a[2]=Math.SQRT1_2}
  else{const m=x.map((_,i)=>qnorm((i+1-0.375)/(n+0.25))),sq=m.reduce((s,t)=>s+t*t,0),u=1/Math.sqrt(n),sr=Math.sqrt(sq);
   const an=-2.706056*u**5+4.434685*u**4-2.07119*u**3-0.147981*u**2+0.221157*u+m[n-1]/sr;
   if(n>5){const an1=-3.582633*u**5+5.682633*u**4-1.752461*u**3-0.293762*u**2+0.042981*u+m[n-2]/sr,phi=(sq-2*m[n-1]**2-2*m[n-2]**2)/(1-2*an*an-2*an1*an1);
    for(let i=2;i<n-2;i++)a[i]=m[i]/Math.sqrt(phi);a[n-1]=an;a[0]=-an;a[n-2]=an1;a[1]=-an1}
   else{const phi=(sq-2*m[n-1]**2)/(1-2*an*an);for(let i=1;i<n-1;i++)a[i]=m[i]/Math.sqrt(phi);a[n-1]=an;a[0]=-an}}
  let num=0;for(let i=0;i<n;i++)num+=a[i]*x[i];const W=Math.min(1,num*num/ss);let p;
  if(n===3){p=Math.max(0,Math.min(1,6/Math.PI*(Math.asin(Math.sqrt(W))-Math.asin(Math.sqrt(0.75)))))}
  else{const lw=Math.log(1-W);let y,mu,sg;
   if(n<=11){const g=-2.273+0.459*n;if(lw>=g)return{W,p:1e-99};y=-Math.log(g-lw);mu=0.544-0.39978*n+0.025054*n*n-0.0006714*n**3;sg=Math.exp(1.3822-0.77857*n+0.062767*n*n-0.0020322*n**3)}
   else{const l=Math.log(n);y=lw;mu=-1.5861-0.31082*l-0.083751*l*l+0.0038915*l**3;sg=Math.exp(-0.4803-0.082676*l+0.0030302*l*l)}
   p=1-pnorm((y-mu)/sg)}
  return{W,p}}
 function anderson(v){const n=v.length;if(n<8)return null;const x=v.slice().sort((a,b)=>a-b),mean=x.reduce((s,t)=>s+t,0)/n,sd=Math.sqrt(x.reduce((s,t)=>s+(t-mean)**2,0)/(n-1));if(!(sd>0))return null;
  const F=x.map(t=>Math.min(1-1e-15,Math.max(1e-15,pnorm((t-mean)/sd))));let s=0;for(let i=0;i<n;i++)s+=(2*i+1)*(Math.log(F[i])+Math.log(1-F[n-1-i]));
  const A2=-n-s/n,A=A2*(1+0.75/n+2.25/(n*n));let p;
  if(A>=0.6)p=Math.exp(1.2937-5.709*A+0.0186*A*A);else if(A>=0.34)p=Math.exp(0.9177-4.279*A-1.38*A*A);else if(A>=0.2)p=1-Math.exp(-8.318+42.796*A-59.938*A*A);else p=1-Math.exp(-13.436+101.14*A-223.73*A*A);
  return{A2:A,p:Math.max(0,Math.min(1,p))}}
 function moments(v){const n=v.length,m=v.reduce((s,t)=>s+t,0)/n;let m2=0,m3=0,m4=0;v.forEach(t=>{const d=t-m;m2+=d*d;m3+=d**3;m4+=d**4});m2/=n;m3/=n;m4/=n;
  const S=m3/Math.pow(m2,1.5),K=m4/(m2*m2),JB=n/6*(S*S+(K-3)**2/4);return{n,mean:m,sd:Math.sqrt(m2*n/(n-1)),S,K,JB,p:Math.exp(-JB/2)}}
 P.normality=v=>({sw:shapiro(v),ad:anderson(v),mo:moments(v)});
 function dialog(){
  if(!columns.length)return setStatus('No data.');
  showPrompt('Normality Tests','<label>Column<br><select id="ntC" style="width:100%">'+P.opts(Math.min(1,columns.length-1))+'</select></label><br><br><label>Significance level α <input class="num" id="ntA" value="0.05" style="width:70px" inputmode="decimal"></label>',()=>{
   const ci=+ntC.value,al=parseFloat(ntA.value)||0.05,v=P.num(columns[ci]).filter(isFinite);
   if(v.length<3)return setStatus('Need at least 3 numeric values.');
   setTimeout(()=>{const R=P.normality(v),f=P.f,th='border:1px solid #bbb;padding:3px 6px;background:#eef2f8;text-align:left',td='border:1px solid #ddd;padding:3px 6px';
    const row=(nm,st,p)=>'<tr><td style="'+td+'">'+nm+'</td><td style="'+td+'">'+st+'</td><td style="'+td+'">'+(p==null?'—':f(p,4))+'</td><td style="'+td+'">'+(p==null?'n/a for this n':p>=al?'<b style="color:#2b7a3d">normal not rejected</b>':'<b style="color:#c0392b">non-normal (reject)</b>')+'</td></tr>';
    const h='<div class="small">'+esc2(columns[ci].longName||columns[ci].name)+' — n = '+R.mo.n+', mean '+f(R.mo.mean,4)+', SD '+f(R.mo.sd,4)+'</div><table style="border-collapse:collapse;font-size:12px;width:100%;margin-top:6px"><tr>'+['Test','Statistic','p-value','Verdict (α='+al+')'].map(x=>'<th style="'+th+'">'+x+'</th>').join('')+'</tr>'
     +row('Shapiro–Wilk','W = '+(R.sw?f(R.sw.W,5):'—'),R.sw?R.sw.p:null)+row('Anderson–Darling','A*² = '+(R.ad?f(R.ad.A2,4):'—'),R.ad?R.ad.p:null)+row('Jarque–Bera','JB = '+f(R.mo.JB,4),R.mo.p)+'</table>'
     +'<div class="small" style="margin-top:8px">Skewness = <b>'+f(R.mo.S,4)+'</b> | Kurtosis = <b>'+f(R.mo.K,4)+'</b> (normal = 3; excess = '+f(R.mo.K-3,4)+')</div><div class="small" style="margin-top:4px;color:#555">Shapiro–Wilk (Royston 1995) is the most powerful for small/medium n and works for 3–5000 values. Jarque–Bera needs large n (≳30). With big samples tiny deviations become "significant" — also inspect a Q-Q plot (Graph type ▸ Q-Q Plot).</div>';
    showStub('Normality tests',h);setStatus('Shapiro–Wilk '+(R.sw?'W='+f(R.sw.W,4)+', p='+f(R.sw.p,4):'n/a')+'.')},30)})}
 const esc2=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');
 P.addAfter('aBland','aNormal','🔔 Normality Tests (Shapiro–Wilk, A–D, J–B)…',dialog);
 const b=document.getElementById('aNormal');if(b)b.insertAdjacentHTML('beforeend',' <span class="tag">new</span>');
})();
;
/* ===== step 58 (plan 5/20): ANOVA Post-hoc — Tukey–Kramer HSD (studentized-range distribution by numerical integration) + Bonferroni t-tests, with simultaneous CIs ===== */
(function(){
 const P=window.PSX; if(!P||!P.pnorm) return;
 const phi=z=>Math.exp(-z*z/2)/Math.sqrt(2*Math.PI);
 function simpson(f,a,b,n){const h=(b-a)/n;let s=f(a)+f(b);for(let i=1;i<n;i++)s+=f(a+i*h)*(i%2?4:2);return s*h/3}
 const rangeCdf=(x,k)=>x<=0?0:k*simpson(z=>phi(z)*Math.pow(Math.max(0,P.pnorm(z)-P.pnorm(z-x)),k-1),-8,8+x*0+0,160);
 function ptukey(q,k,nu){if(q<=0)return 0;if(k<2)return 1;
  /* range over z in [-8,8] shifted: integrate z up to 8 (upper tail of max negligible) */
  if(!isFinite(nu)||nu>400)return rangeCdf(q,k);
  const lc=Math.LN2+(nu/2)*Math.log(nu/2)-P.lgamma(nu/2),smax=Math.max(3,1+10/Math.sqrt(nu)),f=s=>s<=0?0:Math.exp(lc+(nu-1)*Math.log(s)-nu*s*s/2);
  return Math.min(1,simpson(s=>f(s)*rangeCdf(q*s,k),0,smax,160))}
 function qtukey(p,k,nu){let lo=0,hi=60;for(let i=0;i<40;i++){const m=(lo+hi)/2;if(ptukey(m,k,nu)<p)lo=m;else hi=m}return(lo+hi)/2}
 P.ptukey=ptukey;P.qtukey=qtukey;window._psPT=ptukey;
 const mean=v=>v.reduce((a,b)=>a+b,0)/v.length;
 const lb=(a,b)=>P.lgamma(a)+P.lgamma(b)-P.lgamma(a+b);
 function betacf(a,b,x){let qab=a+b,qap=a+1,qam=a-1,c=1,d=1-qab*x/qap;if(Math.abs(d)<1e-300)d=1e-300;d=1/d;let h=d;
  for(let m=1;m<=300;m++){const m2=2*m;let aa=m*(b-m)*x/((qam+m2)*(a+m2));d=1+aa*d;if(Math.abs(d)<1e-300)d=1e-300;c=1+aa/c;if(Math.abs(c)<1e-300)c=1e-300;d=1/d;h*=d*c;
   aa=-(a+m)*(qab+m)*x/((a+m2)*(qap+m2));d=1+aa*d;if(Math.abs(d)<1e-300)d=1e-300;c=1+aa/c;if(Math.abs(c)<1e-300)c=1e-300;d=1/d;const de=d*c;h*=de;if(Math.abs(de-1)<3e-15)break}return h}
 function betai(a,b,x){if(x<=0)return 0;if(x>=1)return 1;const bt=Math.exp(-lb(a,b)+a*Math.log(x)+b*Math.log(1-x));return x<(a+1)/(a+b+2)?bt*betacf(a,b,x)/a:1-bt*betacf(b,a,1-x)/b}
 const fDistPValue=(F,d1,d2)=>F<=0?1:1-betai(d1/2,d2/2,d1*F/(d1*F+d2));
 function anovaOneWay(groups){const k=groups.length,all=[].concat(...groups),N=all.length,gm=mean(all);let ssB=0,ssW=0;
  groups.forEach(g=>{const m=mean(g);ssB+=g.length*(m-gm)**2;g.forEach(v=>ssW+=(v-m)**2)});
  const dfBetween=k-1,dfWithin=N-k,msBetween=ssB/dfBetween,msWithin=ssW/(dfWithin||1);return{k,N,dfBetween,dfWithin,msBetween,msWithin,F:msWithin>0?msBetween/msWithin:Infinity}}
 const tP=(t,df)=>betai(df/2,0.5,df/(df+t*t));
 function posthoc(groups,alpha){
  const A=anovaOneWay(groups),k=groups.length,msw=A.msWithin,df=A.dfWithin,qc=qtukey(1-alpha,k,df),m=k*(k-1)/2,rows=[];
  for(let i=0;i<k;i++)for(let j=i+1;j<k;j++){const ni=groups[i].length,nj=groups[j].length,d=mean(groups[i])-mean(groups[j]),se=Math.sqrt(msw/2*(1/ni+1/nj)),q=Math.abs(d)/se,
    pT=1-ptukey(q,k,df),tt=Math.abs(d)/(se*Math.SQRT2),pB=Math.min(1,m*tP(tt,df));
   rows.push({i,j,d,q,pT:Math.max(0,pT),pB,lo:d-qc*se,hi:d+qc*se})}
  return{A,rows,qc,df,m}}
 P.posthoc=posthoc;
 function dialog(){
  const ok=columns.map((c,i)=>({i,v:P.num(c).filter(isFinite)})).filter(o=>o.v.length>=2);
  if(ok.length<3)return setStatus('Post-hoc tests need at least 3 numeric columns (one per group).');
  showPrompt('ANOVA Post-hoc (Tukey HSD / Bonferroni)','<div class="small" style="margin-bottom:4px">Each selected column is one group:</div><div style="max-height:150px;overflow:auto;border:1px solid #ccc;padding:4px">'
   +ok.map((o,n)=>'<label style="display:block"><input type="checkbox" class="phC" value="'+o.i+'"'+(n<3?' checked':'')+'> '+P.cn(columns[o.i])+' (n='+o.v.length+')</label>').join('')+'</div><br><label>Significance level α <input class="num" id="phA" value="0.05" style="width:70px" inputmode="decimal"></label>',()=>{
   const ci=[...document.querySelectorAll('.phC:checked')].map(x=>+x.value),al=parseFloat(phA.value)||0.05;if(ci.length<3)return setStatus('Select at least 3 groups.');
   const groups=ci.map(i=>P.num(columns[i]).filter(isFinite)),nm=ci.map(i=>String(columns[i].longName||columns[i].name).replace(/</g,'&lt;'));
   setTimeout(()=>{const R=posthoc(groups,al),f=P.f,th='border:1px solid #bbb;padding:3px 6px;background:#eef2f8;text-align:left',td='border:1px solid #ddd;padding:3px 6px',sg=p=>p<al?'<b style="color:#c0392b">'+f(p,4)+' *</b>':f(p,4);
    let h='<div class="small">One-way ANOVA: F('+R.A.dfBetween+', '+R.df+') = <b>'+f(R.A.F,4)+'</b>, p = <b>'+f(fDistPValue(R.A.F,R.A.dfBetween,R.df),5)+'</b> | MS<sub>within</sub> = '+f(R.A.msWithin,5)+' | '+groups.length+' groups, N = '+R.A.N+'</div>'
     +'<div style="max-height:50vh;overflow:auto"><table style="border-collapse:collapse;font-size:12px;width:100%;margin-top:6px"><tr>'+['Pair','Mean diff','q','Tukey p','Bonferroni p','Tukey '+Math.round(100*(1-al))+'% CI'].map(x=>'<th style="'+th+'">'+x+'</th>').join('')+'</tr>'
     +R.rows.map(r=>'<tr><td style="'+td+'">'+nm[r.i]+' vs '+nm[r.j]+'</td><td style="'+td+'">'+f(r.d,4)+'</td><td style="'+td+'">'+f(r.q,3)+'</td><td style="'+td+'">'+sg(r.pT)+'</td><td style="'+td+'">'+sg(r.pB)+'</td><td style="'+td+'">'+f(r.lo,3)+' to '+f(r.hi,3)+'</td></tr>').join('')+'</table></div>'
     +'<div class="small" style="margin-top:6px;color:#555">* p &lt; α. Tukey–Kramer handles unequal group sizes; critical q = '+f(R.qc,4)+'. Tukey is usually more powerful than Bonferroni for all-pairs comparisons. Assumes equal variances and roughly normal residuals (see Normality Tests).</div>';
    showStub('Post-hoc comparisons',h);setStatus('Post-hoc: '+R.rows.filter(r=>r.pT<al).length+' of '+R.m+' pairs significant (Tukey, α='+al+').')},30)})}
 P.addAfter('aAnova','aPosthoc','⚖ ANOVA Post-hoc (Tukey HSD / Bonferroni)…',dialog);
 const b=document.getElementById('aPosthoc');if(b)b.insertAdjacentHTML('beforeend',' <span class="tag">new</span>');
})();
;
/* ===== step 59 (plan 6/20): k-means Clustering — k-means++ seeding, multi-restart, silhouette score, elbow scan, labels to worksheet, cluster scatter ===== */
(function(){
 const P=window.PSX; if(!P) return;
 const d2=(a,b)=>{let s=0;for(let i=0;i<a.length;i++){const t=a[i]-b[i];s+=t*t}return s};
 function rng(seed){let s=seed>>>0||1;return()=>{s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;s>>>=0;return s/4294967296}}
 function kmeansOnce(X,k,rnd){const n=X.length,C=[X[Math.floor(rnd()*n)].slice()];
  while(C.length<k){const D=X.map(x=>__psMin([...C.map(c=>d2(x,c))])),tot=D.reduce((a,b)=>a+b,0);let r=rnd()*tot,i=0;if(tot<=0){i=Math.floor(rnd()*n)}else{for(;i<n-1;i++){r-=D[i];if(r<=0)break}}C.push(X[i].slice())}
  let lab=new Array(n).fill(-1),it=0;
  for(;it<200;it++){let ch=false;for(let i=0;i<n;i++){let b=0,bd=Infinity;for(let c=0;c<k;c++){const dd=d2(X[i],C[c]);if(dd<bd){bd=dd;b=c}}if(lab[i]!==b){lab[i]=b;ch=true}}
   if(!ch)break;const S=C.map(c=>c.map(()=>0)),N=new Array(k).fill(0);X.forEach((x,i)=>{N[lab[i]]++;x.forEach((v,j)=>S[lab[i]][j]+=v)});
   for(let c=0;c<k;c++){if(N[c])C[c]=S[c].map(v=>v/N[c]);else C[c]=X[Math.floor(rnd()*n)].slice()}}
  const wcss=X.reduce((s,x,i)=>s+d2(x,C[lab[i]]),0);return{lab,C,wcss,it}}
 function kmeans(X,k,restarts,seed){const rnd=rng(seed||12345);let best=null;for(let r=0;r<(restarts||10);r++){const R=kmeansOnce(X,k,rnd);if(!best||R.wcss<best.wcss)best=R}return best}
 function silhouette(X,lab,k){const n=X.length;if(k<2||n>2500)return n>2500?NaN:0;let tot=0;
  for(let i=0;i<n;i++){const sum=new Array(k).fill(0),cnt=new Array(k).fill(0);for(let j=0;j<n;j++)if(j!==i){sum[lab[j]]+=Math.sqrt(d2(X[i],X[j]));cnt[lab[j]]++}
   const a=cnt[lab[i]]?sum[lab[i]]/cnt[lab[i]]:0;let b=Infinity;for(let c=0;c<k;c++)if(c!==lab[i]&&cnt[c])b=Math.min(b,sum[c]/cnt[c]);
   tot+=cnt[lab[i]]===0?0:(b-a)/Math.max(a,b)||0}return tot/n}
 P.kmeans=kmeans;P.silhouette=silhouette;
 const COL=['#1f77b4','#d62728','#2ca02c','#ff7f0e','#9467bd','#8c564b','#e377c2','#17becf','#7f7f7f','#bcbd22'];
 function dialog(){
  const ok=columns.map((c,i)=>({i,v:P.num(c)})).filter(o=>o.v.filter(isFinite).length>=4);
  if(ok.length<2)return setStatus('k-means needs at least 2 numeric columns.');
  showPrompt('k-means Clustering','<div class="small" style="margin-bottom:4px">Variables (numeric columns):</div><div style="max-height:130px;overflow:auto;border:1px solid #ccc;padding:4px">'
   +ok.map((o,n)=>'<label style="display:block"><input type="checkbox" class="kmC" value="'+o.i+'"'+(n<2?' checked':'')+'> '+P.cn(columns[o.i])+'</label>').join('')+'</div><br>'
   +'<div style="display:flex;gap:10px"><label>Clusters k <input class="num" id="kmK" type="number" min="2" max="10" value="3" style="width:60px"></label><label>Restarts <input class="num" id="kmR" type="number" min="1" max="50" value="10" style="width:60px"></label></div><br>'
   +'<label><input type="checkbox" id="kmS" checked> Standardize variables (recommended)</label><br><label><input type="checkbox" id="kmE"> Run elbow / silhouette scan for k = 2…8</label><br><label><input type="checkbox" id="kmW" checked> Write cluster labels to the worksheet</label>',()=>{
   const ci=[...document.querySelectorAll('.kmC:checked')].map(x=>+x.value),k=Math.max(2,Math.min(10,parseInt(kmK.value)||3)),rs=Math.max(1,Math.min(50,parseInt(kmR.value)||10)),std=kmS.checked,scan=kmE.checked,wr=kmW.checked;
   if(ci.length<2)return setStatus('Select at least 2 variables.');
   const cols=ci.map(i=>P.num(columns[i])),N=__psMax([...cols.map(c=>c.length)]),keep=[];for(let r=0;r<N;r++)if(cols.every(c=>isFinite(c[r])))keep.push(r);
   if(keep.length<k+1)return setStatus('Too few complete rows ('+keep.length+') for k = '+k+'.');
   setTimeout(()=>{
    const raw=keep.map(r=>cols.map(c=>c[r])),m=ci.length,mu=Array(m).fill(0),sd=Array(m).fill(1);raw.forEach(r=>r.forEach((v,j)=>mu[j]+=v/raw.length));
    if(std)for(let j=0;j<m;j++)sd[j]=Math.sqrt(raw.reduce((s,r)=>s+(r[j]-mu[j])**2,0)/(raw.length-1))||1;
    const X=raw.map(r=>r.map((v,j)=>(v-mu[j])/sd[j])),R=kmeans(X,k,rs,7),sil=silhouette(X,R.lab,k),f=P.f,nm=ci.map(i=>String(columns[i].longName||columns[i].name).replace(/</g,'&lt;'));
    /* relabel clusters by size (largest = 1) for stable output */
    const sz=new Array(k).fill(0);R.lab.forEach(l=>sz[l]++);const ord=sz.map((s,i)=>i).sort((a,b)=>sz[b]-sz[a]),map=[];ord.forEach((o,n)=>map[o]=n);const lab=R.lab.map(l=>map[l]),cen=ord.map(o=>R.C[o].map((v,j)=>v*sd[j]+mu[j]));
    if(wr){const out=Array(N).fill('');keep.forEach((r,i)=>out[r]=lab[i]+1);P.addCol('Cluster (k='+k+')',out)}
    let scanRows='';if(scan){for(let kk=2;kk<=8&&kk<keep.length;kk++){const Rk=kmeans(X,kk,Math.min(rs,6),7);scanRows+='<tr><td>'+kk+'</td><td>'+f(Rk.wcss,4)+'</td><td>'+f(silhouette(X,Rk.lab,kk),3)+'</td></tr>'}}
    const th='border:1px solid #bbb;padding:3px 6px;background:#eef2f8;text-align:left',td='border:1px solid #ddd;padding:3px 6px';
    const h='<div class="small">'+keep.length+' rows, '+m+' variables, k = '+k+', best of '+rs+' restarts ('+R.it+' iterations). WCSS = <b>'+f(R.wcss,4)+'</b>'+(isFinite(sil)?' | mean silhouette = <b>'+f(sil,3)+'</b> ('+(sil>0.7?'strong':sil>0.5?'reasonable':sil>0.25?'weak':'no substantial')+' structure)':' | silhouette skipped (n &gt; 2500)')+'</div>'
     +'<div style="max-height:40vh;overflow:auto"><table style="border-collapse:collapse;font-size:12px;width:100%;margin-top:6px"><tr><th style="'+th+'">Cluster</th><th style="'+th+'">n</th>'+nm.map(x=>'<th style="'+th+'">'+x+' (centroid)</th>').join('')+'</tr>'
     +cen.map((c,i)=>'<tr><td style="'+td+';color:'+COL[i%10]+';font-weight:bold">'+(i+1)+'</td><td style="'+td+'">'+sz[ord[i]]+'</td>'+c.map(v=>'<td style="'+td+'">'+f(v,4)+'</td>').join('')+'</tr>').join('')+'</table></div>'
     +(scan?'<div style="margin-top:8px"><b>Scan</b> (look for the elbow in WCSS and the peak silhouette)</div><table style="border-collapse:collapse;font-size:12px;margin-top:4px"><tr><th style="'+th+'">k</th><th style="'+th+'">WCSS</th><th style="'+th+'">Silhouette</th></tr>'+scanRows.replace(/<td>/g,'<td style="'+td+'">')+'</table>':'')
     +'<div class="small" style="margin-top:6px;color:#555">'+(wr?'Labels (1 = largest cluster) written as a new column. ':'')+'Click <b>Show scatter</b> below to plot the first two variables coloured by cluster.</div><button class="btn" id="kmPlot" style="margin-top:6px">Show scatter</button>';
    showStub('k-means result',h);
    setTimeout(()=>{const b=document.getElementById('kmPlot');if(b)b.onclick=()=>{document.getElementById('stubModal').classList.remove('show');setTimeout(()=>{
     const ds=cen.map((c,i)=>({type:'scatter',label:'Cluster '+(i+1),data:raw.map((r,q)=>lab[q]===i?{x:r[0],y:r[1]}:null).filter(Boolean),backgroundColor:COL[i%10]+'99',borderColor:COL[i%10],pointRadius:3}));
     cen.forEach((c,i)=>ds.push({type:'scatter',label:'Centroid '+(i+1),data:[{x:c[0],y:c[1]}],backgroundColor:'#000',borderColor:COL[i%10],borderWidth:3,pointStyle:'crossRot',pointRadius:9}));
     P.chart('k-means clusters (k='+k+')','Scatter of the first two selected variables. Crosses mark the centroids.',{type:'scatter',data:{datasets:ds},options:{scales:{x:{type:'linear',title:{display:true,text:nm[0]}},y:{title:{display:true,text:nm[1]}}}}})},30)}},50);
    setStatus('k-means done: k = '+k+', WCSS = '+f(R.wcss,3)+(isFinite(sil)?', silhouette = '+f(sil,3):'')+'.')},30)})}
 P.addAfter('aNormal','aKmeans','◉ k-means Clustering…',dialog);
 const b=document.getElementById('aKmeans');if(b)b.insertAdjacentHTML('beforeend',' <span class="tag">new</span>');
})();
;
/* ===== step 60 (plan A 1/20): Accessibility & Robustness foundation — ARIA roles/labels, keyboard-operable menubar, dialog focus trap + focus restore, live status region, graph alt-text, skip link, global error safety net with Error Log / diagnostics ===== */
(function(){
 'use strict';
 const P=window.PSX=window.PSX||{};
 if(P.a11y60) return; P.a11y60=true; P.version='v40 (step 60)';
 const $=id=>document.getElementById(id);
 const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
 const setA=(el,a,v)=>{if(el&&!el.hasAttribute(a))el.setAttribute(a,v)};
 const visible=el=>!!(el.offsetWidth||el.offsetHeight||el.getClientRects().length);

 /* ---------- 1. Global error safety net ---------- */
 const LOG=P.errorLog=[]; let lastToast=0;
 function box(){let b=$('psToastBox');if(!b){b=document.createElement('div');b.id='psToastBox';b.setAttribute('role','alert');document.body.appendChild(b)}return b}
 function toast(msg){
  const now=Date.now(); if(now-lastToast<3000) return; lastToast=now;
  const t=document.createElement('div');t.className='psToast';
  t.innerHTML='<b>Something went wrong</b><div class="psTx">'+esc(String(msg).slice(0,160))+'</div><div class="psTx" style="margin-top:3px">The app is still running. If anything looks wrong, use File ▸ Version History to recover your last autosave.</div>';
  const d=document.createElement('button');d.textContent='Details';d.onclick=()=>{t.remove();showLog()};
  const x=document.createElement('button');x.textContent='Dismiss';x.onclick=()=>t.remove();
  t.appendChild(d);t.appendChild(x);box().appendChild(t);setTimeout(()=>{if(t.parentNode)t.remove()},14000);
 }
 function record(kind,msg,src,line,col,stack){
  LOG.push({t:new Date().toISOString(),kind,msg:String(msg||'Unknown error'),src:src||'',line:line||0,col:col||0,stack:stack?String(stack).split('\n').slice(0,4).join('\n'):''});
  if(LOG.length>30)LOG.shift(); toast(msg||'Unknown error');
 }
 window.addEventListener('error',e=>{
  if(e.target&&e.target!==window)return;
  if(!e.message||/ResizeObserver loop|^Script error\.?$/i.test(e.message))return;
  record('error',e.message,e.filename,e.lineno,e.colno,e.error&&e.error.stack);
 });
 window.addEventListener('unhandledrejection',e=>{const r=e.reason;record('promise',(r&&r.message)||String(r),'',0,0,r&&r.stack)});
 function diag(){
  let ct='';try{const s=$('chartTypeSelect');ct=s?s.value:''}catch(e){}
  const rows=(typeof numRows!=='undefined')?numRows:'?',cols=(typeof columns!=='undefined')?columns.length:'?';
  return 'PlotStudio '+P.version+'\nUser agent: '+navigator.userAgent+'\nViewport: '+innerWidth+'×'+innerHeight+' @'+(window.devicePixelRatio||1)+'x\nTheme: '+document.body.getAttribute('data-theme')+'\nWorksheet: '+rows+' rows × '+cols+' columns\nGraph type: '+ct+'\nErrors logged: '+LOG.length+'\n\n'+LOG.map((l,i)=>'#'+(i+1)+' ['+l.kind+'] '+l.t+'\n'+l.msg+(l.src?'\n at '+l.src+':'+l.line+':'+l.col:'')+(l.stack?'\n'+l.stack:'')).join('\n\n');
 }
 function showLog(){
  const body=LOG.length?'<div style="max-height:42vh;overflow:auto;font-size:12px">'+LOG.slice().reverse().map(l=>'<div style="border-bottom:1px solid #ddd;padding:4px 0"><b>'+esc(l.kind)+'</b> <span style="color:#777">'+esc(l.t.replace('T',' ').slice(0,19))+'</span><br>'+esc(l.msg)+(l.src?'<br><span style="color:#777">'+esc(l.src.split('/').pop())+':'+l.line+'</span>':'')+'</div>').join('')+'</div>':'<p>No errors have been recorded in this session. 🎉</p>';
  showStub('Error log & diagnostics',body+'<div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap"><button class="btn" id="psCopyDiag">Copy diagnostics</button><button class="btn" id="psClearLog">Clear log</button></div><div class="small" id="psDiagMsg" role="status" style="margin-top:6px;color:#555"></div>');
  setTimeout(()=>{
   const c=$('psCopyDiag'),k=$('psClearLog'),m=$('psDiagMsg');
   if(c)c.onclick=()=>{const t=diag();(navigator.clipboard&&navigator.clipboard.writeText?navigator.clipboard.writeText(t):Promise.reject()).then(()=>{m.textContent='Diagnostics copied to clipboard.'},()=>{const ta=document.createElement('textarea');ta.value=t;ta.style.cssText='position:fixed;opacity:0';document.body.appendChild(ta);ta.select();let ok=false;try{ok=document.execCommand('copy')}catch(e){}ta.remove();m.textContent=ok?'Diagnostics copied to clipboard.':'Copy blocked by the browser — select and copy manually.'})};
   if(k)k.onclick=()=>{LOG.length=0;showLog()};
  },30);
 }
 P.showErrorLog=showLog; P.diagnostics=diag;
 (function(){const d=document.querySelector('#menubar [data-menu="tools"] .m-drop');if(!d||$('tErrLog'))return;const hr=document.createElement('hr'),b=document.createElement('button');b.id='tErrLog';b.innerHTML='🩺 Error log &amp; diagnostics…';b.onclick=showLog;d.appendChild(hr);d.appendChild(b)})();

 /* ---------- 2. Live status region, landmarks, skip link ---------- */
 const sm=$('statMsg');if(sm){setA(sm,'role','status');setA(sm,'aria-live','polite');setA(sm,'aria-atomic','true')}
 setA($('titlebar'),'role','banner');
 setA($('menubar'),'role','menubar');setA($('menubar'),'aria-label','Main menu');
 const sw=$('sheetWrap');if(sw){setA(sw,'role','region');setA(sw,'aria-label','Worksheet')}
 setA($('bottomNav'),'aria-label','Mobile navigation');
 if(!$('psSkip')){const a=document.createElement('a');a.id='psSkip';a.href='#sheetWrap';a.textContent='Skip to worksheet';
  a.onclick=e=>{e.preventDefault();const t=$('sheetWrap');if(t){t.setAttribute('tabindex','-1');t.focus()}};document.body.insertBefore(a,document.body.firstChild)}

 /* ---------- 3. Accessible names for icon buttons and unlabeled fields ---------- */
 function labelControls(root){
  root.querySelectorAll('button').forEach(b=>{
   if(b.hasAttribute('aria-label')||b.hasAttribute('aria-labelledby'))return;
   const t=(b.textContent||'').trim(),ti=b.getAttribute('title');
   if(!/[A-Za-z0-9]/.test(t)){
    if(ti)b.setAttribute('aria-label',ti);
    else if(/^[✕×xX]$/.test(t))b.setAttribute('aria-label','Close');
    else b.setAttribute('aria-label',(b.id||'Button').replace(/([A-Z])/g,' $1').replace(/^[a-z]/,c=>c.toUpperCase()).trim());
   }
  });
  root.querySelectorAll('input:not([type=hidden]),select,textarea').forEach(c=>{
   if(c.hasAttribute('aria-label')||c.hasAttribute('aria-labelledby')||c.getAttribute('title'))return;
   if(c.id){let l=null;try{l=document.querySelector('label[for="'+CSS.escape(c.id)+'"]')}catch(e){}if(l)return}
   const w=c.closest('label');if(w&&w.textContent.trim())return;
   let n=c.getAttribute('placeholder')||'';
   if(!n){let p=c.previousSibling,g=0;while(p&&!n&&g++<4){if(p.nodeType===3)n=p.textContent.trim();else if(p.nodeType===1&&!(p.querySelector&&p.querySelector('input,select,textarea'))&&p.tagName!=='BR'&&p.tagName!=='INPUT'&&p.tagName!=='SELECT')n=p.textContent.trim();p=p.previousSibling}}
   if(!n)n=c.name||c.id||c.type||'Field';
   c.setAttribute('aria-label',n.replace(/\s+/g,' ').slice(0,60));
  });
 }
 labelControls(document.body);setTimeout(()=>labelControls(document.body),1500);

 /* ---------- 4. Dialogs: roles, focus into dialog, Tab trap, focus restore ---------- */
 const overlays=[...document.querySelectorAll('.modal-overlay')];
 overlays.forEach(ov=>{
  const m=ov.querySelector('.modal');if(!m)return;
  m.setAttribute('role',ov.id==='confirmModal'?'alertdialog':'dialog');m.setAttribute('aria-modal','true');m.setAttribute('tabindex','-1');
  const t=ov.querySelector('.mhead > span');
  if(t){if(!t.id)t.id=ov.id+'Ttl';m.setAttribute('aria-labelledby',t.id)}
  else{const h=ov.querySelector('.mhead');if(h){const tx=[...h.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent.trim()).join(' ').trim();if(tx)m.setAttribute('aria-label',tx)}}
  const x=ov.querySelector('.mhead .btn');if(x)x.setAttribute('aria-label','Close dialog');
 });
 const FOC='a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
 const focusables=root=>[...root.querySelectorAll(FOC)].filter(visible);
 const openerOf=new WeakMap(),shownOf=new WeakMap();
 const dmo=new MutationObserver(recs=>recs.forEach(r=>{
  const ov=r.target,shown=ov.classList.contains('show'),was=shownOf.get(ov)||false;if(shown===was)return;shownOf.set(ov,shown);
  if(shown){
   const op=document.activeElement;if(op&&op!==document.body&&!ov.contains(op))openerOf.set(ov,op);
   labelControls(ov);
   setTimeout(()=>{if(ov.classList.contains('show')&&!ov.contains(document.activeElement)){const f=focusables(ov.querySelector('.mbody')||ov);const tgt=f[0]||focusables(ov)[0]||ov.querySelector('.modal');if(tgt)tgt.focus({preventScroll:true})}},70);
  }else{
   const op=openerOf.get(ov);openerOf.delete(ov);
   setTimeout(()=>{
    if(document.querySelector('.modal-overlay.show'))return;
    let tgt=op;if(tgt&&(!document.contains(tgt)||!visible(tgt))){const mi=tgt.closest&&tgt.closest('.m-item');tgt=mi?mi.querySelector(':scope > .m-btn'):null}
    if(tgt&&document.contains(tgt))try{tgt.focus({preventScroll:true})}catch(e){}
   },0);
  }
 }));
 overlays.forEach(ov=>dmo.observe(ov,{attributes:true,attributeFilter:['class']}));
 document.addEventListener('keydown',e=>{
  if(e.key!=='Tab')return;
  const open=[...document.querySelectorAll('.modal-overlay.show')];const ov=open[open.length-1];if(!ov)return;
  const f=focusables(ov);if(!f.length){e.preventDefault();return}
  const first=f[0],last=f[f.length-1],a=document.activeElement;
  if(!ov.contains(a)){e.preventDefault();first.focus()}
  else if(e.shiftKey&&a===first){e.preventDefault();last.focus()}
  else if(!e.shiftKey&&a===last){e.preventDefault();first.focus()}
 },true);

 /* ---------- 5. Menubar: ARIA + full keyboard operation ---------- */
 const mb=$('menubar');
 const closeMenus=()=>{if(mb)mb.querySelectorAll('.m-item.open').forEach(m=>m.classList.remove('open'))};
 function syncMenus(){
  if(!mb)return;
  mb.querySelectorAll('.m-item').forEach(mi=>{
   const b=mi.querySelector(':scope > .m-btn'),d=mi.querySelector(':scope > .m-drop');if(!b||!d)return;
   b.setAttribute('aria-haspopup','menu');b.setAttribute('aria-expanded',mi.classList.contains('open')?'true':'false');
   d.setAttribute('role','menu');d.setAttribute('aria-label',b.textContent.trim());
   d.querySelectorAll('button').forEach(x=>x.setAttribute('role','menuitem'));
   d.querySelectorAll('hr').forEach(h=>h.setAttribute('role','separator'));
  });
 }
 if(mb){
  syncMenus();
  new MutationObserver(recs=>{ if(recs.some(r=>r.type==='childList')) syncMenus(); else mb.querySelectorAll(':scope > .m-item').forEach(mi=>{ const b=mi.querySelector(':scope > .m-btn'); if(b) b.setAttribute('aria-expanded',mi.classList.contains('open')?'true':'false'); }); }).observe(mb,{attributes:true,attributeFilter:['class'],subtree:true,childList:true});   /* step 6a perf: opening a menu only refreshes aria-expanded, not every item */
  const items=d=>[...d.querySelectorAll('button')].filter(b=>!b.disabled&&visible(b));
  const mbtns=()=>[...mb.querySelectorAll('.m-item > .m-btn')];
  const openMenu=(btn,focusFirst)=>{const mi=btn.parentElement;if(!mi.classList.contains('open'))btn.click();if(focusFirst){const it=items(mi.querySelector('.m-drop'));if(it[0])it[0].focus()}};
  const lab=b=>(b.textContent||'').replace(/^[^A-Za-z0-9]+/,'').trim().toLowerCase();
  mb.addEventListener('keydown',e=>{
   const t=e.target,btns=mbtns(),inDrop=t.closest&&t.closest('.m-drop');
   if(!inDrop&&t.classList&&t.classList.contains('m-btn')){
    const i=btns.indexOf(t),isOpen=t.parentElement.classList.contains('open');
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();e.stopPropagation();const n=btns[(i+(e.key==='ArrowRight'?1:-1)+btns.length)%btns.length];if(isOpen)openMenu(n,false);n.focus()}
    else if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();e.stopPropagation();openMenu(t,false);const it=items(t.parentElement.querySelector('.m-drop'));const g=e.key==='ArrowDown'?it[0]:it[it.length-1];if(g)g.focus()}
    else if(e.key==='Escape'&&isOpen){e.stopPropagation();closeMenus()}
    return;
   }
   if(inDrop){
    const mi=t.closest('.m-item'),btn=mi.querySelector(':scope > .m-btn'),it=items(mi.querySelector('.m-drop')),i=it.indexOf(t);if(!it.length)return;
    let h=true;
    switch(e.key){
     case 'ArrowDown':it[(i+1)%it.length].focus();break;
     case 'ArrowUp':it[(i-1+it.length)%it.length].focus();break;
     case 'Home':it[0].focus();break;
     case 'End':it[it.length-1].focus();break;
     case 'Escape':closeMenus();btn.focus();break;
     case 'ArrowRight':case 'ArrowLeft':{const j=btns.indexOf(btn),n=btns[(j+(e.key==='ArrowRight'?1:-1)+btns.length)%btns.length];openMenu(n,true);break}
     case 'Tab':closeMenus();h=false;break;
     default:
      h=false;
      if(e.key.length===1&&/\S/.test(e.key)&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
       const k=e.key.toLowerCase(),seq=it.slice(i+1).concat(it.slice(0,i+1)),m=seq.find(b=>lab(b).startsWith(k));if(m){m.focus();h=true}
      }
    }
    if(h){e.preventDefault();e.stopPropagation()}
   }
  });
 }

 /* ---------- 6. Graph alt-text (canvas role=img + hidden data summary) ---------- */
 function updateAlt(){
  const cv=$('mainChart');if(!cv)return;
  const sel=$('chartTypeSelect'),tl=sel&&sel.selectedOptions&&sel.selectedOptions[0]?sel.selectedOptions[0].textContent.trim():'Graph';
  const c=(typeof chart!=='undefined')?chart:null;let s=tl+'.',desc=[];
  if(c&&c.data&&Array.isArray(c.data.datasets)){
   const ds=c.data.datasets.filter(d=>d&&d.label!==''&&d.data&&d.data.length);
   if(ds.length)s+=' '+ds.length+(ds.length===1?' series: ':' series: ')+ds.slice(0,6).map(d=>d.label||'unnamed').join(', ')+(ds.length>6?', and more':'')+'.';
   const sc=(c.options&&c.options.scales)||{},xt=sc.x&&sc.x.title&&sc.x.title.text,yt=sc.y&&sc.y.title&&sc.y.title.text;
   if(xt)s+=' X axis: '+xt+'.';if(yt)s+=' Y axis: '+yt+'.';
   ds.slice(0,8).forEach(d=>{
    if(d.data.length>100000)return;
    const ys=d.data.map(p=>p&&typeof p==='object'?p.y:p).filter(v=>typeof v==='number'&&isFinite(v));
    if(ys.length){let mn=Infinity,mx=-Infinity;for(const v of ys){if(v<mn)mn=v;if(v>mx)mx=v}desc.push((d.label||'Series')+': '+d.data.length+' points, values from '+(+mn.toPrecision(4))+' to '+(+mx.toPrecision(4))+'.')}
   });
  }else if(typeof numRows!=='undefined'&&typeof columns!=='undefined'){s+=' Built from '+columns.length+' worksheet columns and '+numRows+' rows.'}
  cv.setAttribute('role','img');cv.setAttribute('aria-label',s);
  let dd=$('psChartDesc');if(!dd){dd=document.createElement('div');dd.id='psChartDesc';dd.className='ps-sr';cv.parentNode.insertBefore(dd,cv.nextSibling)}
  dd.textContent=desc.join(' ');cv.setAttribute('aria-describedby','psChartDesc');
 }
 P.updateChartAlt=updateAlt;
 if(typeof window.plotGraph==='function'&&!window.plotGraph.__ps60){
  const o=window.plotGraph,w=function(){const r=o.apply(this,arguments);setTimeout(()=>{try{updateAlt()}catch(e){}},60);return r};w.__ps60=true;window.plotGraph=w;
 }
 const cs=$('chartTypeSelect');if(cs)cs.addEventListener('change',()=>setTimeout(updateAlt,120));
 setTimeout(updateAlt,800);
 console.info('[PlotStudio] step 60 accessibility & robustness layer ready');
})();
