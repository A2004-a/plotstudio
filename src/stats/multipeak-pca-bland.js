/* ===== step 54 (plan 1/20): Multi-Peak Fit — Gaussian / Lorentzian / Pseudo-Voigt, Levenberg–Marquardt, auto peak seeding,
   baseline (none/constant/linear), parameter standard errors, areas, component curves on the graph, write-to-worksheet ===== */
(function(){
 const P=window.PSX; if(!P) return;
 const G4=4*Math.LN2;
 const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
 /* ---- tiny linear algebra ---- */
 function solve(A,b){const n=b.length,M=A.map((r,i)=>r.concat([b[i]]));
  for(let c=0;c<n;c++){let pv=c;for(let r=c+1;r<n;r++)if(Math.abs(M[r][c])>Math.abs(M[pv][c]))pv=r;
   if(Math.abs(M[pv][c])<1e-300)return null;[M[c],M[pv]]=[M[pv],M[c]];
   for(let r=c+1;r<n;r++){const m=M[r][c]/M[c][c];for(let j=c;j<=n;j++)M[r][j]-=m*M[c][j]}}
  const x=new Array(n);for(let i=n-1;i>=0;i--){let s=M[i][n];for(let j=i+1;j<n;j++)s-=M[i][j]*x[j];x[i]=s/M[i][i]}return x}
 function inv(A){const n=A.length,M=A.map((r,i)=>r.concat(Array.from({length:n},(_,j)=>i===j?1:0)));
  for(let c=0;c<n;c++){let pv=c;for(let r=c+1;r<n;r++)if(Math.abs(M[r][c])>Math.abs(M[pv][c]))pv=r;
   if(Math.abs(M[pv][c])<1e-300)return null;[M[c],M[pv]]=[M[pv],M[c]];const d=M[c][c];for(let j=0;j<2*n;j++)M[c][j]/=d;
   for(let r=0;r<n;r++)if(r!==c){const m=M[r][c];if(m)for(let j=0;j<2*n;j++)M[r][j]-=m*M[c][j]}}
  return M.map(r=>r.slice(n))}
 function jacobian(f,p,xs){const n=p.length,m=xs.length,J=new Array(m);for(let i=0;i<m;i++)J[i]=new Array(n);
  for(let j=0;j<n;j++){const h=Math.max(Math.abs(p[j]),1e-6)*1e-6,a=p.slice(),b=p.slice();a[j]+=h;b[j]-=h;
   for(let i=0;i<m;i++)J[i][j]=(f(a,xs[i])-f(b,xs[i]))/(2*h)}return J}
 /* ---- Levenberg–Marquardt with box bounds (clamping) ---- */
 function lm(f,p0,lo,hi,xs,ys,maxIt){
  const n=p0.length,m=xs.length,cl=p=>p.map((v,i)=>Math.min(hi[i],Math.max(lo[i],v)));
  let p=cl(p0),r=ys.map((y,i)=>y-f(p,xs[i])),ss=r.reduce((s,v)=>s+v*v,0),lam=1e-3,iters=0;
  for(let it=0;it<maxIt;it++){
   const J=jacobian(f,p,xs),A=Array.from({length:n},()=>new Array(n).fill(0)),g=new Array(n).fill(0);
   for(let i=0;i<m;i++){const Ji=J[i];for(let a=0;a<n;a++){g[a]+=Ji[a]*r[i];for(let b=a;b<n;b++)A[a][b]+=Ji[a]*Ji[b]}}
   for(let a=0;a<n;a++)for(let b=0;b<a;b++)A[a][b]=A[b][a];
   let improved=false,done=false;
   for(let t=0;t<14;t++){
    const B=A.map((row,i)=>row.map((v,j)=>i===j?v+lam*(v||1e-12):v)),d=solve(B,g);
    if(!d){lam*=10;continue}
    const q=cl(p.map((v,i)=>v+d[i])),rq=ys.map((y,i)=>y-f(q,xs[i])),sq=rq.reduce((s,v)=>s+v*v,0);
    if(isFinite(sq)&&sq<ss){const rel=(ss-sq)/(ss||1);p=q;r=rq;ss=sq;lam=Math.max(lam/5,1e-12);improved=true;if(rel<1e-12)done=true;break}
    lam*=5}
   iters=it+1;if(!improved||done)break}
  return {p,ss,iters}}
 /* ---- peak shapes ---- */
 const SH={gauss:(A,c,w,x)=>A*Math.exp(-G4*((x-c)/w)*((x-c)/w)),
  lorentz:(A,c,w,x)=>A/(1+4*((x-c)/w)*((x-c)/w)),
  pvoigt:(A,c,w,x,e)=>A*(e/(1+4*((x-c)/w)*((x-c)/w))+(1-e)*Math.exp(-G4*((x-c)/w)*((x-c)/w)))};
 const AREA={gauss:(A,w)=>A*w*Math.sqrt(Math.PI/G4),lorentz:(A,w)=>A*w*Math.PI/2,
  pvoigt:(A,w,e)=>e*A*w*Math.PI/2+(1-e)*A*w*Math.sqrt(Math.PI/G4)};
 const NAME={gauss:'Gaussian',lorentz:'Lorentzian',pvoigt:'Pseudo-Voigt'};
 function model(shape,nb,nPk,x0){const npk=shape==='pvoigt'?4:3,sf=SH[shape];
  return{npk,
   f:(p,x)=>{let y=0;if(nb>0)y+=p[0];if(nb>1)y+=p[1]*(x-x0);
    for(let k=0;k<nPk;k++){const o=nb+k*npk;y+=sf(p[o],p[o+1],p[o+2],x,npk===4?p[o+3]:0)}return y},
   comp:(p,k,x)=>{const o=nb+k*npk;return sf(p[o],p[o+1],p[o+2],x,npk===4?p[o+3]:0)},
   base:(p,x)=>(nb>0?p[0]:0)+(nb>1?p[1]*(x-x0):0)}}
 /* ---- automatic peak seeding: smoothed local maxima ranked by prominence ---- */
 function findPeaks(xs,ys,want){
  const N=ys.length,hw=Math.max(1,Math.round(N/120));
  const s=ys.map((_,i)=>{let a=0,c=0;for(let j=Math.max(0,i-hw);j<=Math.min(N-1,i+hw);j++){a+=ys[j];c++}return a/c});
  const cand=[];for(let i=1;i<N-1;i++)if(s[i]>=s[i-1]&&s[i]>s[i+1]){
   let mnL=s[i];for(let j=i-1;j>=0&&s[j]<=s[i];j--)mnL=Math.min(mnL,s[j]);
   let mnR=s[i];for(let j=i+1;j<N&&s[j]<=s[i];j++)mnR=Math.min(mnR,s[j]);
   cand.push({i,prom:s[i]-Math.max(mnL,mnR)})}
  cand.sort((a,b)=>b.prom-a.prom);
  const range=xs[N-1]-xs[0],dx=range/Math.max(1,N-1),out=[];
  cand.slice(0,want).forEach(c=>{const lvl=s[c.i]-c.prom/2;let l=c.i,r=c.i;while(l>0&&s[l]>lvl)l--;while(r<N-1&&s[r]>lvl)r++;
   const w=Math.min(range/2,Math.max(3*dx,xs[r]-xs[l]));out.push({x:xs[c.i],h:Math.max(c.prom,1e-12),w})});
  for(let k=out.length;k<want;k++)out.push({x:xs[0]+range*(k+1)/(want+1),h:(__psMax([...ys])-__psMin([...ys]))*0.2,w:range/(4*want)});
  return out.sort((a,b)=>a.x-b.x)}
 /* ---- the full fit ---- */
 function fitPeaks(xs0,ys0,opt){
  const shape=opt.shape,nb=opt.baseline==='linear'?2:opt.baseline==='const'?1:0,nPk=opt.n,sgn=opt.negative?-1:1;
  const ord=xs0.map((_,i)=>i).sort((a,b)=>xs0[a]-xs0[b]),xs=ord.map(i=>xs0[i]),ys=ord.map(i=>sgn*ys0[i]);
  const N=xs.length,xmin=xs[0],xmax=xs[N-1],range=xmax-xmin;
  if(N<nPk*3+nb+2||!(range>0))throw new Error('Not enough data points for '+nPk+' peak(s).');
  let dxm=Infinity;for(let i=1;i<N;i++){const d=xs[i]-xs[i-1];if(d>0&&d<dxm)dxm=d}
  const ymin=__psMin([...ys]),ymax=__psMax([...ys]),yr=Math.max(ymax-ymin,1e-12);
  const M=model(shape,nb,nPk,xmin),seeds=opt.seeds&&opt.seeds.length===nPk?opt.seeds:findPeaks(xs,ys,nPk);
  const lo=[],hi=[],base=[];
  if(nb>0){lo.push(-Infinity);hi.push(Infinity);base.push(ymin)}
  if(nb>1){lo.push(-Infinity);hi.push(Infinity);base.push(0)}
  const wLo=Math.max(dxm*0.5,range*1e-4);
  const mkStart=mul=>{const p=base.slice();seeds.forEach(sd=>{p.push(sd.h,sd.x,Math.min(range,Math.max(wLo*1.01,sd.w*mul)));if(shape==='pvoigt')p.push(0.5)});return p};
  for(let k=0;k<nPk;k++){lo.push(0,xmin,wLo);hi.push(3*yr,xmax,range);if(shape==='pvoigt'){lo.push(0);hi.push(1)}}
  let best=null;[1,0.5,2].forEach(mul=>{try{const r=lm(M.f,mkStart(mul),lo,hi,xs,ys,150);if(isFinite(r.ss)&&(!best||r.ss<best.ss))best=r}catch(e){}});
  if(!best)throw new Error('Fit failed to converge. Try a different number of peaks or baseline.');
  const p=best.p,k=p.length,dof=N-k,ssRes=best.ss,my=ys.reduce((a,b)=>a+b,0)/N,ssTot=ys.reduce((s,v)=>s+(v-my)*(v-my),0);
  const r2=ssTot>0?1-ssRes/ssTot:1,adj=dof>0?1-(1-r2)*(N-1)/dof:NaN,rmse=dof>0?Math.sqrt(ssRes/dof):NaN;
  let se=null;if(dof>0){const J=jacobian(M.f,p,xs),A=Array.from({length:k},(_,i)=>Array.from({length:k},(_,j)=>J.reduce((s,r)=>s+r[i]*r[j],0))),C=inv(A);
   if(C)se=p.map((_,i)=>Math.sqrt(Math.max(0,C[i][i]*ssRes/dof)))}
  const peaks=[];let totArea=0;
  for(let q=0;q<nPk;q++){const o=nb+q*M.npk,A=p[o],c=p[o+1],w=p[o+2],e=M.npk===4?p[o+3]:0,ar=AREA[shape](A,w,e);totArea+=Math.abs(ar);
   peaks.push({A:sgn*A,c,w,e,area:sgn*ar,seA:se?se[o]:NaN,seC:se?se[o+1]:NaN,seW:se?se[o+2]:NaN,seE:se&&M.npk===4?se[o+3]:NaN})}
  peaks.forEach(q=>q.pct=totArea>0?100*Math.abs(q.area)/totArea:NaN);
  peaks.sort((a,b)=>a.c-b.c);
  /* closures for drawing (original, un-negated units) */
  const evalTotal=x=>sgn*M.f(p,x),evalBase=x=>sgn*M.base(p,x),evalComp=(q,x)=>sgn*M.comp(p,q,x);
  return{shape,nb,nPk,p,peaks,r2,adj,rmse,ssRes,dof,n:N,iters:best.iters,xmin,xmax,evalTotal,evalBase,evalComp,sgn,M,
   baseParams:nb>0?{c0:sgn*p[0],c1:nb>1?sgn*p[1]:0}:null,baseSE:se&&nb>0?{c0:se[0],c1:nb>1?se[1]:0}:null,xs,ys:ys.map(v=>sgn*v)}}
 P.mpFit=fitPeaks; P.mpFindPeaks=findPeaks;
 /* ---- draw on the main graph ---- */
 const COL=['#2b7a3d','#c0592b','#6a3d9a','#1f78b4','#b8860b','#d6336c','#0b7285','#5f3dc4'];
 function drawOnGraph(R,label){
  const bad=()=>typeof chart==='undefined'||!chart||!chart.data||!chart.scales||!chart.scales.x||chart.scales.x.type==='category';
  if(bad()){ /* Line charts use a category axis: switch to a numeric-X Scatter plot, then draw */
   const sl=document.getElementById('chartTypeSelect');
   try{if(sl&&[].some.call(sl.options,o=>o.value==='scatter')){sl.value='scatter';sl.dispatchEvent(new Event('change'))}plotGraph()}catch(e){}
   R.switched=true}
  if(bad())return false;
  chart.data.datasets=chart.data.datasets.filter(d=>!d._psMP);
  const lw=(typeof lineSize==='number'&&lineSize>0)?lineSize:2,add=(lbl,fn,color,dash,w)=>chart.data.datasets.push({type:'line',label:lbl,data:[],borderColor:color,backgroundColor:color,pointRadius:0,borderWidth:w,borderDash:dash,fill:false,_isDynamicFit:true,_fitFn:fn,_fitN:600,_psMP:true,tension:0});
  add((label||'Multi-peak')+' fit',R.evalTotal,'#d62828',[],lw+0.5);
  R.peaks.length&&R.M&&0;
  /* components follow the *sorted* peak order the table shows */
  const order=[];for(let q=0;q<R.nPk;q++){const o=R.nb+q*R.M.npk;order.push({q,c:R.p[o+1]})}order.sort((a,b)=>a.c-b.c);
  order.forEach((it,i)=>add('Peak '+(i+1),x=>R.evalBase(x)+R.evalComp(it.q,x),COL[i%COL.length],[6,3],Math.max(1,lw-0.5)));
  if(R.nb>0)add('Baseline',R.evalBase,'#777',[2,3],1);
  const lo=R.xmin,hi=R.xmax,N=600;chart.data.datasets.forEach(d=>{if(d._psMP){d.data=Array.from({length:N},(_,i)=>{const x=lo+(hi-lo)*i/(N-1);return{x,y:d._fitFn(x)}})}});
  chart.update();
  try{
    if(R.xs&&R.ys&&R.xs.length){
      window._lastFit={xs:R.xs,ys:R.ys,ws:null,weightMode:'none',weightLabel:'Peaks',predictFn:R.evalTotal,type:'multipeak',modelLabel:(label||'Multi-peak')+' x'+R.nPk,r2:R.r2,paramNames:['nPk'],params:[R.nPk],se:[NaN],fixed:[false],kFree:(R.p&&R.p.length)||R.nPk*3,stats:{r2:R.r2,rmse:R.rmse,ssRes:R.ssRes}};
      if(typeof window.psRenderInlineResiduals==='function') window.psRenderInlineResiduals(window._lastFit);
    }
  }catch(_){}
  return true}
 function writeColumns(R){
  const N=400,X=Array.from({length:N},(_,i)=>R.xmin+(R.xmax-R.xmin)*i/(N-1));
  P.addCol('Peak fit X',X,'X');P.addCol('Peak fit total',X.map(R.evalTotal));
  const order=[];for(let q=0;q<R.nPk;q++){const o=R.nb+q*R.M.npk;order.push({q,c:R.p[o+1]})}order.sort((a,b)=>a.c-b.c);
  order.forEach((it,i)=>P.addCol('Peak '+(i+1)+' (with baseline)',X.map(x=>R.evalBase(x)+R.evalComp(it.q,x))));
  P.addCol('Residual (data pts)',R.xs.map((x,i)=>R.ys[i]-R.evalTotal(x)))}
 /* ---- UI ---- */
 function showResult(R,colName,wrote,drew){
  const f=P.f,pm=(v,s)=>f(v,5)+(isFinite(s)?' <span style="color:var(--ink-dim,#777)">± '+f(s,3)+'</span>':'');
  const th='border:1px solid var(--border,#bbb);padding:3px 6px;background:var(--panel-2,#eef2f8);text-align:left',td='border:1px solid var(--border,#ddd);padding:3px 6px';
  const head=['#','Center','FWHM','Height','Area','Area %'].concat(R.shape==='pvoigt'?['η (Lorentz frac.)']:[]);
  const rows=R.peaks.map((q,i)=>[i+1,pm(q.c,q.seC),pm(q.w,q.seW),pm(q.A,q.seA),f(q.area,5),f(q.pct,3)+' %'].concat(R.shape==='pvoigt'?[pm(q.e,q.seE)]:[]));
  let h='<div style="max-height:62vh;overflow:auto"><div class="small" style="margin-bottom:6px"><b>'+NAME[R.shape]+' × '+R.nPk+'</b> on <b>'+esc(colName)+'</b> — '+R.n+' points, '+R.iters+' LM iterations</div>'
   +'<table style="border-collapse:collapse;font-size:12px;width:100%"><tr>'+head.map(x=>'<th style="'+th+'">'+x+'</th>').join('')+'</tr>'
   +rows.map(r=>'<tr>'+r.map(x=>'<td style="'+td+'">'+x+'</td>').join('')+'</tr>').join('')+'</table>';
  if(R.baseParams)h+='<div class="small" style="margin-top:6px">Baseline: y = '+pm(R.baseParams.c0,R.baseSE&&R.baseSE.c0)+(R.nb>1?' + ('+pm(R.baseParams.c1,R.baseSE&&R.baseSE.c1)+')·(x − '+f(R.xmin,5)+')':'')+'</div>';
  h+='<div class="small" style="margin-top:6px">R² = <b>'+f(R.r2,5)+'</b> | Adj. R² = <b>'+f(R.adj,5)+'</b> | RMSE = '+f(R.rmse,4)+' | SSR = '+f(R.ssRes,4)+' | dof = '+R.dof+'</div>'
   +'<div class="small" style="margin-top:4px;color:#555">'+(drew?'Fit, components and baseline were drawn on the graph (zoom-aware'+(R.switched?'; graph type was switched to Scatter for a numeric X axis':'')+'). ':'Could not draw on the graph — plot your X/Y columns first. ')+(wrote?'Curves were written to the worksheet. ':'')+'± values are 1σ standard errors from the covariance matrix. Area is analytic (not trapezoid).</div></div>';
  showStub('Multi-Peak Fit result',h)}
 function dialog(){
  if(columns.length<2)return setStatus('Needs an X column and a Y column.');
  const sel=(id,opts)=>'<select id="'+id+'" style="width:100%">'+opts+'</select>';
  setTimeout(()=>{ const pb=document.getElementById('mpPickBtn'); if(pb) pb.onclick=()=>{ const pm=document.getElementById('promptModal'); if(pm) pm.classList.remove('show'); if(window._psPeakBase) window._psPeakBase.open({tab:'peaks'}); }; }, 25);
  showPrompt('Multi-Peak Fit',
   '<label>X column<br>'+sel('mpX',P.opts(0))+'</label><br><br><label>Y column<br>'+sel('mpY',P.opts(1))+'</label><br><br>'
   +'<div style="display:flex;gap:8px;flex-wrap:wrap"><label style="flex:1;min-width:120px">Peak shape<br>'+sel('mpS','<option value="gauss">Gaussian</option><option value="lorentz">Lorentzian</option><option value="pvoigt">Pseudo-Voigt</option>')+'</label>'
   +'<label style="flex:1;min-width:120px">Baseline<br>'+sel('mpB','<option value="const">Constant</option><option value="linear">Linear</option><option value="none">None (zero)</option>')+'</label></div><br>'
   +'<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end"><label style="flex:1;min-width:120px">Number of peaks<br><input class="num" id="mpN" type="number" min="1" max="8" value="2" style="width:100%" inputmode="numeric"></label>'
   +'<label style="flex:1;min-width:120px"><input type="checkbox" id="mpNeg"> Negative peaks (dips)</label></div><br>'
   +'<label><input type="checkbox" id="mpW" checked> Draw fit + components on the graph</label><br><label><input type="checkbox" id="mpC"> Also write fit curves &amp; residuals to the worksheet</label>'
   +(window._psPeakBase?'<br><button type="button" class="btn" id="mpPickBtn" style="margin-top:6px">⛰ Pick Peak Seeds on Graph…</button>':'')
   +'<div class="small" style="margin-top:8px">Peaks are seeded automatically (or use interactive seeds picked on the graph), then refined with Levenberg–Marquardt. Press OK to fit.</div>',
   ()=>{
    const xi=+mpX.value,yi=+mpY.value,picked=window._psPeakBase?window._psPeakBase.getPeakSeeds():[],n=picked.length||Math.max(1,Math.min(8,parseInt(mpN.value)||1)),opt={shape:mpS.value,baseline:mpB.value,n,seeds:picked.length?picked:undefined,negative:mpNeg.checked},drawIt=mpW.checked,wr=mpC.checked;
    if(xi===yi)return setStatus('X and Y columns must differ.');
    const ex=window._excludedRowIndices;
    const X=P.num(columns[xi]),Y=P.num(columns[yi]),xs=[],ys=[];X.forEach((v,i)=>{if(ex&&ex.has&&ex.has(i))return;if(isFinite(v)&&isFinite(Y[i])){xs.push(v);ys.push(Y[i])}});
    setTimeout(()=>{
     let R;try{R=fitPeaks(xs,ys,opt)}catch(e){return showStub('Multi-Peak Fit','<p>'+esc(e.message)+'</p>')}
     const drew=drawIt?drawOnGraph(R,NAME[R.shape]+' ×'+R.nPk):false;if(wr)writeColumns(R);
     showResult(R,columns[yi].longName||columns[yi].name,wr,drew);
     setStatus('Multi-peak fit done: '+R.nPk+' '+NAME[R.shape]+' peak(s), R² = '+P.f(R.r2,4)+'.')},30)})}
 P.addAfter('aPeakTable','aMultiPeak','⛰ Multi-Peak Fit (Gauss / Lorentz / Voigt)…',dialog);
 const b=document.getElementById('aMultiPeak');if(b)b.insertAdjacentHTML('beforeend',' <span class="tag">new</span>');
})();
;
/* ===== step 55 (plan 2/20): Principal Component Analysis — covariance/correlation PCA, Jacobi eigen-solver, scree + loadings, scores to worksheet ===== */
(function(){
 const P=window.PSX; if(!P) return;
 function jacobi(S){const n=S.length,A=S.map(r=>r.slice()),V=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>i===j?1:0));
  for(let sw=0;sw<100;sw++){let p=0,q=1,mx=0;for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)if(Math.abs(A[i][j])>mx){mx=Math.abs(A[i][j]);p=i;q=j}
   if(mx<1e-13)break;const th=(A[q][q]-A[p][p])/(2*A[p][q]),t=Math.sign(th||1)/(Math.abs(th)+Math.sqrt(th*th+1)),c=1/Math.sqrt(t*t+1),s=t*c;
   for(let k=0;k<n;k++){const a=A[k][p],b=A[k][q];A[k][p]=c*a-s*b;A[k][q]=s*a+c*b}
   for(let k=0;k<n;k++){const a=A[p][k],b=A[q][k];A[p][k]=c*a-s*b;A[q][k]=s*a+c*b}
   for(let k=0;k<n;k++){const a=V[k][p],b=V[k][q];V[k][p]=c*a-s*b;V[k][q]=s*a+c*b}}
  const idx=A.map((_,i)=>i).sort((a,b)=>A[b][b]-A[a][a]);
  return{val:idx.map(i=>Math.max(0,A[i][i])),vec:idx.map(i=>V.map(r=>r[i]))}}
 /* rows: array of arrays (complete cases). returns eigenvalues, loadings (vec[k][var]), scores */
 function pca(rows,standardize){const n=rows.length,m=rows[0].length,mu=Array(m).fill(0),sd=Array(m).fill(1);
  rows.forEach(r=>r.forEach((v,j)=>mu[j]+=v/n));
  if(standardize)for(let j=0;j<m;j++){sd[j]=Math.sqrt(rows.reduce((s,r)=>s+(r[j]-mu[j])**2,0)/(n-1))||1}
  const Z=rows.map(r=>r.map((v,j)=>(v-mu[j])/sd[j])),S=Array.from({length:m},(_,a)=>Array.from({length:m},(_,b)=>Z.reduce((s,r)=>s+r[a]*r[b],0)/(n-1)));
  const e=jacobi(S);e.vec.forEach(v=>{let k=0;v.forEach((x,i)=>{if(Math.abs(x)>Math.abs(v[k]))k=i});if(v[k]<0)for(let i=0;i<v.length;i++)v[i]=-v[i]});
  const tot=e.val.reduce((a,b)=>a+b,0)||1;
  return{val:e.val,vec:e.vec,pct:e.val.map(v=>100*v/tot),scores:Z.map(r=>e.vec.map(v=>v.reduce((s,x,j)=>s+x*r[j],0))),n,m}}
 P.pca=pca;
 function dialog(){
  const num=columns.map((c,i)=>({i,v:P.num(c)})).filter(o=>o.v.filter(isFinite).length>=3);
  if(num.length<2)return setStatus('PCA needs at least 2 numeric columns.');
  showPrompt('Principal Component Analysis',
   '<div class="small" style="margin-bottom:4px">Select the variables (numeric columns):</div><div style="max-height:150px;overflow:auto;border:1px solid #ccc;padding:4px">'
   +num.map((o,k)=>'<label style="display:block"><input type="checkbox" class="pcaC" value="'+o.i+'"'+(k<4?' checked':'')+'> '+P.cn(columns[o.i])+'</label>').join('')+'</div><br>'
   +'<label><input type="checkbox" id="pcaStd" checked> Standardize (correlation matrix — recommended when units differ)</label><br>'
   +'<label><input type="checkbox" id="pcaW" checked> Write PC scores to the worksheet</label>',
   ()=>{
    const ci=[...document.querySelectorAll('.pcaC:checked')].map(x=>+x.value),std=pcaStd.checked,wr=pcaW.checked;
    if(ci.length<2)return setStatus('Select at least 2 variables.');
    const cols=ci.map(i=>P.num(columns[i])),N=__psMax([...cols.map(c=>c.length)]),keep=[];
    for(let r=0;r<N;r++)if(cols.every(c=>isFinite(c[r])))keep.push(r);
    if(keep.length<ci.length+1)return setStatus('Too few complete rows for PCA ('+keep.length+').');
    setTimeout(()=>{
     const R=pca(keep.map(r=>cols.map(c=>c[r])),std),f=P.f,m=R.m,names=ci.map(i=>columns[i].longName||columns[i].name);
     if(wr)for(let k=0;k<Math.min(m,5);k++){const out=Array(N).fill('');keep.forEach((r,j)=>out[r]=R.scores[j][k]);P.addCol('PC'+(k+1)+' score',out)}
     const th='border:1px solid #bbb;padding:3px 6px;background:#eef2f8;text-align:left',td='border:1px solid #ddd;padding:3px 6px';
     let cum=0,h='<div style="max-height:62vh;overflow:auto"><div class="small">'+R.n+' complete rows, '+m+' variables, '+(std?'correlation':'covariance')+' matrix</div>'
      +'<table style="border-collapse:collapse;font-size:12px;width:100%;margin-top:6px"><tr>'+['PC','Eigenvalue','% Var','Cumulative %','Scree'].map(x=>'<th style="'+th+'">'+x+'</th>').join('')+'</tr>'
      +R.val.map((v,k)=>{cum+=R.pct[k];return '<tr><td style="'+td+'">PC'+(k+1)+'</td><td style="'+td+'">'+f(v,4)+'</td><td style="'+td+'">'+f(R.pct[k],2)+'</td><td style="'+td+'">'+f(cum,2)+'</td><td style="'+td+';width:35%"><div style="height:10px;background:#3b6fb6;width:'+R.pct[k].toFixed(1)+'%"></div></td></tr>'}).join('')+'</table>'
      +'<div style="margin-top:10px"><b>Loadings</b> (eigenvector components)</div><table style="border-collapse:collapse;font-size:12px;width:100%;margin-top:4px"><tr><th style="'+th+'">Variable</th>'+R.val.map((_,k)=>'<th style="'+th+'">PC'+(k+1)+'</th>').join('')+'</tr>'
      +names.map((nm,j)=>'<tr><td style="'+td+'">'+String(nm).replace(/</g,'&lt;')+'</td>'+R.vec.map(v=>'<td style="'+td+(Math.abs(v[j])>0.5?';font-weight:bold':'')+'">'+f(v[j],3)+'</td>').join('')+'</tr>').join('')+'</table>'
      +'<div class="small" style="margin-top:6px;color:#555">Components with eigenvalue &gt; 1 (Kaiser rule): <b>'+R.val.filter(v=>v>1).length+'</b>'+(std?'':' (only meaningful for standardized data)')+'. '+(wr?'Scores for the first '+Math.min(m,5)+' PCs were added as columns (blank for incomplete rows).':'')+'</div></div>';
     showStub('PCA result',h);setStatus('PCA done: PC1 explains '+f(R.pct[0],1)+'% of variance.')},30)})}
 P.addAfter('aMultiPeak','aPCA','🧭 Principal Component Analysis (PCA)…',dialog);
 const b=document.getElementById('aPCA');if(b)b.insertAdjacentHTML('beforeend',' <span class="tag">new</span>');
})();
;
/* ===== step 56 (plan 3/20): Bland–Altman agreement plot — bias, limits of agreement, CIs, proportional-bias check, optional % difference ===== */
(function(){
 const P=window.PSX; if(!P) return;
 function ba(a,b,pct){const m=[],d=[];for(let i=0;i<a.length;i++)if(isFinite(a[i])&&isFinite(b[i])){const mean=(a[i]+b[i])/2;if(pct&&mean===0)continue;m.push(mean);d.push(pct?100*(a[i]-b[i])/mean:a[i]-b[i])}
  const n=d.length;if(n<3)return null;const bias=d.reduce((s,v)=>s+v,0)/n,sd=Math.sqrt(d.reduce((s,v)=>s+(v-bias)**2,0)/(n-1)),se=sd/Math.sqrt(n);
  const mm=m.reduce((s,v)=>s+v,0)/n,sxx=m.reduce((s,v)=>s+(v-mm)**2,0),sxy=m.reduce((s,v,i)=>s+(v-mm)*(d[i]-bias),0),syy=d.reduce((s,v)=>s+(v-bias)**2,0);
  const slope=sxx>0?sxy/sxx:0,r=sxx>0&&syy>0?sxy/Math.sqrt(sxx*syy):0;
  const seL=sd*Math.sqrt(1/n+1.96*1.96/(2*(n-1)));
  return{m,d,n,bias,sd,loa:[bias-1.96*sd,bias+1.96*sd],ciBias:[bias-1.96*se,bias+1.96*se],ciLo:[bias-1.96*sd-1.96*seL,bias-1.96*sd+1.96*seL],ciHi:[bias+1.96*sd-1.96*seL,bias+1.96*sd+1.96*seL],slope,r,
   outside:d.filter(v=>v<bias-1.96*sd||v>bias+1.96*sd).length,mmin:__psMin([...m]),mmax:__psMax([...m])}}
 P.blandAltman=ba;
 function dialog(){
  if(columns.length<2)return setStatus('Needs two numeric columns (method A and method B).');
  showPrompt('Bland–Altman Agreement Plot',
   '<label>Method A<br><select id="baA" style="width:100%">'+P.opts(0)+'</select></label><br><br><label>Method B<br><select id="baB" style="width:100%">'+P.opts(1)+'</select></label><br><br>'
   +'<label><input type="checkbox" id="baP"> Use % difference (for errors that grow with magnitude)</label><br><label><input type="checkbox" id="baW"> Write mean &amp; difference columns to the worksheet</label>',
   ()=>{
    const ai=+baA.value,bi=+baB.value,pct=baP.checked,wr=baW.checked;if(ai===bi)return setStatus('Choose two different columns.');
    const R=ba(P.num(columns[ai]),P.num(columns[bi]),pct);if(!R)return setStatus('Need at least 3 paired numeric values.');
    if(wr){P.addCol('BA mean',R.m,'X');P.addCol(pct?'BA % difference':'BA difference (A−B)',R.d)}
    setTimeout(()=>{
     const f=P.f,u=pct?' %':'',x0=R.mmin,x1=R.mmax,pad=(x1-x0)*0.03||1,L=(y,c,l,dash)=>({type:'line',label:l,data:[{x:x0-pad,y},{x:x1+pad,y}],borderColor:c,borderDash:dash,pointRadius:0,borderWidth:1.6,fill:false});
     const note='<b>Bias</b> '+f(R.bias,4)+u+' (95% CI '+f(R.ciBias[0],3)+' to '+f(R.ciBias[1],3)+') &nbsp;|&nbsp; <b>SD</b> '+f(R.sd,4)+'<br><b>Limits of agreement</b> '+f(R.loa[0],4)+u+' (CI '+f(R.ciLo[0],3)+' to '+f(R.ciLo[1],3)+') to '+f(R.loa[1],4)+u+' (CI '+f(R.ciHi[0],3)+' to '+f(R.ciHi[1],3)+')<br>n = '+R.n+', '+R.outside+' point(s) outside limits ('+f(100*R.outside/R.n,1)+'%). Proportional bias check: slope = '+f(R.slope,4)+', r(diff, mean) = '+f(R.r,3)+(Math.abs(R.r)>0.3&&R.n>10?' — <span style="color:#c0392b">differences trend with magnitude; consider % difference</span>':' — no strong trend')+'. CIs use a normal approximation.';
     P.chart('Bland–Altman — '+(columns[ai].longName||columns[ai].name)+' vs '+(columns[bi].longName||columns[bi].name),note,{type:'scatter',data:{datasets:[
      {type:'scatter',label:'Pairs',data:R.m.map((v,i)=>({x:v,y:R.d[i]})),backgroundColor:'#3b6fb680',borderColor:'#3b6fb6',pointRadius:3},
      L(R.bias,'#d62828','Bias',[]),L(R.loa[0],'#444','Lower LoA',[6,4]),L(R.loa[1],'#444','Upper LoA',[6,4]),L(0,'#aaa','Zero',[2,3])]},
      options:{scales:{x:{type:'linear',title:{display:true,text:'Mean of A and B'}},y:{title:{display:true,text:pct?'% difference (A−B)/mean':'Difference (A − B)'}}}}});
     setStatus('Bland–Altman: bias '+f(R.bias,3)+u+', limits '+f(R.loa[0],3)+' to '+f(R.loa[1],3)+u+'.')},30)})}
 P.addAfter('aPCA','aBland','⇄ Bland–Altman Agreement Plot…',dialog);
 const b=document.getElementById('aBland');if(b)b.insertAdjacentHTML('beforeend',' <span class="tag">new</span>');
})();
