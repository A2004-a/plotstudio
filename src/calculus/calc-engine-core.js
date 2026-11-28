/* ===== PlotStudio step 16 (plan 1/20): PSCalc numerical engine =====
   Accurate calculus on arbitrary (non-uniform) X grids.
   - derivative(x,y,order,acc): Fornberg finite-difference weights, any order 1-4, accuracy 2/4/6, same accuracy at the ends (one-sided stencils)
   - cumulative / area: trapezoid, Simpson (non-uniform), cubic (4-point local cubic, exact for cubics) with exact limits
   - estimate: difference between methods = honest error estimate */
(function(root){
'use strict';
var PSCalc=root.PSCalc=root.PSCalc||{};

/* Fornberg (1988): weights for derivatives 0..m at point z from nodes xs. Returns c[k][j] = weight of node j for k-th derivative */
function fdWeights(z,xs,m){
  var n=xs.length,c=[],k,j,i;
  for(k=0;k<=m;k++){c.push(new Array(n).fill(0));}
  var c1=1,c4=xs[0]-z; c[0][0]=1;
  for(i=1;i<n;i++){
    var mn=Math.min(i,m),c2=1,c5=c4; c4=xs[i]-z;
    for(j=0;j<i;j++){
      var c3=xs[i]-xs[j]; c2*=c3;
      if(j===i-1){
        for(k=mn;k>=1;k--) c[k][i]=c1*(k*c[k-1][i-1]-c5*c[k][i-1])/c2;
        c[0][i]=-c1*c5*c[0][i-1]/c2;
      }
      for(k=mn;k>=1;k--) c[k][j]=(c4*c[k][j]-k*c[k-1][j])/c3;
      c[0][j]=c4*c[0][j]/c3;
    }
    c1=c2;
  }
  return c;
}
PSCalc.fdWeights=fdWeights;

/* number of stencil points for derivative order m and accuracy order acc (central) */
function stencilSize(m,acc){ return 2*Math.floor((m+1)/2)-1+acc; }
PSCalc.stencilSize=stencilSize;

/* derivative of given order (1..4) with accuracy order acc (2,4,6). Falls back to smaller accuracy if there are too few points. */
PSCalc.derivative=function(x,y,order,acc){
  var n=x.length; order=order||1; acc=acc||4;
  var out=new Array(n).fill(NaN); if(n<order+1) return out;
  while(acc>2&&stencilSize(order,acc)>n) acc-=2;
  var np=Math.min(n,stencilSize(order,acc));
  if(np<order+1) return out;
  for(var i=0;i<n;i++){
    var s=Math.max(0,Math.min(n-np,i-Math.floor(np/2)));
    var xs=x.slice(s,s+np), w=fdWeights(x[i],xs,order)[order], v=0;
    for(var j=0;j<np;j++) v+=w[j]*y[s+j];
    out[i]=v;
  }
  return out;
};

/* ---- local cubic through 4 nearest nodes ---- */
function win4(n,i){ return Math.max(0,Math.min(n-4,i-1)); }
function lagr(xs,ys,t){
  var s=0,k,j;
  for(k=0;k<xs.length;k++){ var p=ys[k]; for(j=0;j<xs.length;j++) if(j!==k) p*=(t-xs[j])/(xs[k]-xs[j]); s+=p; }
  return s;
}
var G=1/Math.sqrt(3);
/* integral of the local interpolant (cubic if n>=4, else lower degree) over [u,v] inside interval i (x[i]..x[i+1]); 2-point Gauss is exact for cubics */
function cubicPiece(x,y,i,u,v){
  var n=x.length, np=Math.min(4,n), s=np===4?win4(n,i):0;
  var xs=x.slice(s,s+np), ys=y.slice(s,s+np), m=(u+v)/2, h=(v-u)/2;
  return h*(lagr(xs,ys,m-h*G)+lagr(xs,ys,m+h*G));
}
/* interpolated value at t (local cubic) */
PSCalc.valueAt=function(x,y,t){
  var n=x.length; if(!(t>=x[0]&&t<=x[n-1])) return NaN;
  var lo=0,hi=n-1; while(hi-lo>1){ var md=(lo+hi)>>1; if(x[md]<=t) lo=md; else hi=md; }
  var np=Math.min(4,n), s=np===4?win4(n,lo):0;
  return lagr(x.slice(s,s+np),y.slice(s,s+np),t);
};

/* ---- cumulative integrals (value at every node) ---- */
PSCalc.cumTrapezoid=function(x,y){ var o=[0],i; for(i=1;i<x.length;i++) o.push(o[i-1]+(x[i]-x[i-1])*(y[i]+y[i-1])/2); return o; };
PSCalc.cumCubic=function(x,y){ var o=[0],i; for(i=1;i<x.length;i++) o.push(o[i-1]+cubicPiece(x,y,i-1,x[i-1],x[i])); return o; };
/* Simpson on pairs of intervals (non-uniform 3-point rule). Cumulative value at odd nodes uses the quadratic through the neighbouring triple. */
function simpsonPair(x0,x1,x2,f0,f1,f2){
  var h0=x1-x0,h1=x2-x1,H=h0+h1;
  return H/6*((2-h1/h0)*f0+H*H/(h0*h1)*f1+(2-h0/h1)*f2);
}
function quadPiece(x,y,i,u,v){ /* integral over [u,v] within interval i of the quadratic through 3 nearest nodes */
  var n=x.length; if(n<3) return (v-u)*(PSCalc.valueAt(x,y,u)+PSCalc.valueAt(x,y,v))/2;
  var s=Math.max(0,Math.min(n-3,i)), xs=x.slice(s,s+3), ys=y.slice(s,s+3), m=(u+v)/2, h=(v-u)/2, g=Math.sqrt(3/5);
  return h*(5/9*lagr(xs,ys,m-h*g)+8/9*lagr(xs,ys,m)+5/9*lagr(xs,ys,m+h*g));
}
PSCalc.cumSimpson=function(x,y){
  var n=x.length,o=[0],i;
  for(i=1;i<n;i++){
    if(i%2===0) o.push(o[i-2]+simpsonPair(x[i-2],x[i-1],x[i],y[i-2],y[i-1],y[i]));
    else if(i===1||true) o.push(o[i-1]+quadPiece(x,y,i-1,x[i-1],x[i]));
  }
  /* an odd number of intervals leaves the last (odd) node on a quadratic piece; that is third-order accurate */
  return o;
};
PSCalc.cumulative=function(x,y,method){
  if(x.length<2) return x.map(function(){return 0});
  if(method==='trapezoid') return PSCalc.cumTrapezoid(x,y);
  if(method==='simpson') return x.length>=3?PSCalc.cumSimpson(x,y):PSCalc.cumTrapezoid(x,y);
  return x.length>=4?PSCalc.cumCubic(x,y):(x.length===3?PSCalc.cumSimpson(x,y):PSCalc.cumTrapezoid(x,y));
};

/* ---- area between X limits a,b (exact limits, any method) with optional baseline ---- */
function clipSeries(x,y,a,b){
  var px=[a],py=[PSCalc.valueAt(x,y,a)],i;
  for(i=0;i<x.length;i++) if(x[i]>a&&x[i]<b){ px.push(x[i]); py.push(y[i]); }
  px.push(b); py.push(PSCalc.valueAt(x,y,b));
  return {x:px,y:py};
}
PSCalc.clip=clipSeries;
/* baseline: 'none' | 'zero' | 'line' (straight line between the two limit points) | 'min' (constant at lowest value in range) | number */
PSCalc.area=function(x,y,a,b,method,baseline){
  if(a>b){ var t=a;a=b;b=t; }
  a=Math.max(a,x[0]); b=Math.min(b,x[x.length-1]);
  if(!(b>a)) return {area:0,base:0,x:[],y:[]};
  var c=clipSeries(x,y,a,b), bl=0, cy=c.y.slice();
  if(baseline==='line'){ var s=(cy[cy.length-1]-cy[0])/(b-a); cy=cy.map(function(q,i){return q-(cy[0]+s*(c.x[i]-a));}); }
  else if(baseline==='min'){ var mn=Math.min.apply(null,cy); cy=cy.map(function(q){return q-mn;}); }
  else if(typeof baseline==='number'&&isFinite(baseline)){ cy=cy.map(function(q){return q-baseline;}); }
  var total;
  if(method==='trapezoid'||c.x.length<3) total=PSCalc.cumTrapezoid(c.x,cy).pop();
  else if(method==='simpson') total=PSCalc.cumSimpson(c.x,cy).pop();
  else{ /* cubic: integrate the local cubic exactly over each piece, using original nodes for the cubic (not clipped nodes) when baseline is none */
    total=0;
    var yy=baseline==='line'||baseline==='min'||typeof baseline==='number'?null:y;
    if(yy){
      for(var i=0;i<x.length-1;i++){ var u=Math.max(a,x[i]),v=Math.min(b,x[i+1]); if(v>u) total+=cubicPiece(x,y,i,u,v); }
    } else total=PSCalc.cumulative(c.x,cy,'cubic').pop();
  }
  return {area:total,x:c.x,y:cy};
};

/* all three methods + error estimate */
PSCalc.areaReport=function(x,y,a,b,baseline){
  var t=PSCalc.area(x,y,a,b,'trapezoid',baseline).area, s=PSCalc.area(x,y,a,b,'simpson',baseline).area, c=PSCalc.area(x,y,a,b,'cubic',baseline).area;
  return {trapezoid:t,simpson:s,cubic:c,err:Math.max(Math.abs(c-s),Math.abs(c-t)*0.05)};
};

/* convenience: Savitzky-Golay-free derivative bundle used by the dialog */
PSCalc.version='step16';
if(typeof module!=='undefined'&&module.exports) module.exports=PSCalc;
})(typeof window!=='undefined'?window:globalThis);
;
/* ===== PlotStudio step 16 (plan 1/20): accurate Differentiate & Integrate dialog (uses PSCalc) ===== */
(function(){
  var H2=window._psHelpers, PC=window.PSCalc; if(!H2||!PC) return;
  var $=function(id){return document.getElementById(id);};
  var g=function(v){return String(+Number(v).toPrecision(7));};
  function open(){
    var cur=H2.cur(), yi=cur>=0&&columns[cur].type!=='X'?cur:columns.findIndex(function(c){return c.type==='Y';});
    if(yi<0) return setStatus('Add a Y column first.');
    var row='display:flex;gap:10px;flex-wrap:wrap;align-items:center';
    showPrompt('Differentiate & Integrate',
      '<div style="'+row+'"><label>Y column <select class="num" id="diY">'+H2.opts(yi)+'</select></label><label>X column <select class="num" id="diX">'+H2.opts(H2.xcol(yi),true)+'</select></label></div><br>'+
      '<b>Differentiate</b><div style="'+row+';margin:4px 0 8px"><label>Order <select class="num" id="diOrd"><option value="1" selected>1st (dy/dx)</option><option value="2">2nd (d²y/dx²)</option><option value="3">3rd</option><option value="4">4th</option></select></label>'+
      '<label>Accuracy <select class="num" id="diAcc"><option value="2">2nd order</option><option value="4" selected>4th order (default)</option><option value="6">6th order (clean data)</option></select></label>'+
      '<label>Pre-smooth <select class="num" id="diS"><option value="0">none</option><option value="5">Savitzky–Golay 5</option><option value="9">Savitzky–Golay 9</option><option value="15">Savitzky–Golay 15</option></select></label></div>'+
      '<b>Integrate</b><div style="'+row+';margin:4px 0 8px"><label>Method <select class="num" id="diM"><option value="cubic" selected>Cubic (most accurate)</option><option value="simpson">Simpson</option><option value="trapezoid">Trapezoid</option></select></label>'+
      '<label>Area from X <input class="num" id="diA" style="width:80px" placeholder="start"></label><label>to X <input class="num" id="diB" style="width:80px" placeholder="end"></label>'+
      '<label>Baseline <select class="num" id="diBl"><option value="none" selected>none (down to 0)</option><option value="line">straight line between limits</option><option value="min">lowest value in range</option></select></label></div>'+
      '<div style="'+row+'"><label>Show <select class="num" id="diOp"><option value="der">derivative</option><option value="int">cumulative integral</option><option value="all" selected>derivative + integral</option></select></label>'+
      '<label><input type="checkbox" id="diW" checked> write results to the worksheet</label></div>',
      function(){
        var y=+$('diY').value, xi=+$('diX').value, p=H2.xy(y,xi);
        if(p.x.length<3) return setStatus('Need at least 3 numeric points.');
        var idx=p.x.map(function(_,i){return i;}).sort(function(a,b){return p.x[a]-p.x[b];});
        var x=idx.map(function(i){return p.x[i];}), v=idx.map(function(i){return p.y[i];});
        for(var i=1;i<x.length;i++) if(x[i]===x[i-1]) return setStatus('X values must be unique to differentiate or integrate.');
        var w=+$('diS').value; if(w&&v.length>w&&H2.savgol) v=H2.savgol(v,w,3);
        var ord=+$('diOrd').value, acc=+$('diAcc').value, meth=$('diM').value, op=$('diOp').value, bl=$('diBl').value;
        if(x.length<ord+1) return setStatus('Need at least '+(ord+1)+' points for a derivative of order '+ord+'.');
        var usedAcc=acc; while(usedAcc>2&&PC.stencilSize(ord,usedAcc)>x.length) usedAcc-=2;
        var D=PC.derivative(x,v,ord,acc), I=PC.cumulative(x,v,meth);
        var a=parseFloat($('diA').value), b=parseFloat($('diB').value); if(!isFinite(a)) a=x[0]; if(!isFinite(b)) b=x[x.length-1];
        var rep=PC.areaReport(x,v,a,b,bl), A=PC.area(x,v,a,b,meth,bl), area=A.area;
        var yname=columns[y].longName||columns[y].name, dl=['dy/dx','d²y/dx²','d³y/dx³','d⁴y/dx⁴'][ord-1], dn=['d/dx','d²/dx²','d³/dx³','d⁴/dx⁴'][ord-1];
        if($('diW').checked){ var defs=[['X (sorted)',x,'X']]; if(op!=='int') defs.push([yname+' '+dn,D]); if(op!=='der') defs.push([yname+' ∫dx',I]); H2.addCols(defs); }
        var pts=function(X,Y){return X.map(function(q,i){return {x:q,y:Y[i]};});};
        var ds=[{label:yname,data:pts(x,v),yAxisID:'y',borderColor:'#1f77b4',backgroundColor:'#1f77b4',showLine:true,pointRadius:0,borderWidth:2},
                {label:'Area '+g(area),data:pts(A.x,A.y.map(function(q,i){return bl==='none'?PC.valueAt(x,v,A.x[i]):q;})),yAxisID:'y',showLine:true,pointRadius:0,borderWidth:0,fill:'origin',backgroundColor:'rgba(31,119,180,.25)'}];
        if(op!=='int') ds.push({label:dl,data:pts(x,D),yAxisID:'y2',borderColor:'#d62728',showLine:true,pointRadius:0,borderWidth:1.6});
        if(op!=='der') ds.push({label:'∫ dx',data:pts(x,I),yAxisID:'y2',borderColor:'#2ca02c',borderDash:[6,4],showLine:true,pointRadius:0,borderWidth:1.6});
        switchView('graph'); try{ if(chart) chart.destroy(); }catch(_){}
        chart=new Chart($('mainChart').getContext('2d'),{type:'scatter',data:{datasets:ds},options:{responsive:true,maintainAspectRatio:false,animation:false,scales:{x:{type:'linear',title:{display:true,text:xi>=0?(columns[xi].longName||columns[xi].name):'Row'}},y:{position:'left',title:{display:true,text:yname}},y2:{position:'right',grid:{drawOnChartArea:false},title:{display:true,text:op==='int'?'∫ y dx':op==='der'?dl:dl+'  /  ∫ y dx'}}}}});
        var mi=0,ma=0; D.forEach(function(q,i){ if(q>D[ma]) ma=i; if(q<D[mi]) mi=i; });
        setStatus('Area '+g(area)+' for X='+g(a)+'…'+g(b)+' ['+meth+'; trapezoid '+g(rep.trapezoid)+', Simpson '+g(rep.simpson)+', cubic '+g(rep.cubic)+', est. error ±'+g(rep.err)+']; '+
          'derivative order '+ord+' ('+usedAcc+(usedAcc!==acc?' — reduced, few points':'')+'-order accurate) max '+g(D[ma])+' at X='+g(x[ma])+', min '+g(D[mi])+' at X='+g(x[mi])+(w?'; smoothed SG '+w:'')+'.');
      });
  }
  window.PSCalcUI={open:open};
  try{ if(window.PSX&&PSX.bump) PSX.bump('v136',225,'Step 1/20 — accurate calculus engine: derivatives of order 1–4 with 2nd/4th/6th-order accuracy on non-uniform X (old central difference was only first-order there), Simpson and exact-cubic integration with exact limits, three-method area report with error estimate'); }catch(e){}
})();
;
/* ===== PlotStudio step 17 (plan 2/20): spline + Savitzky-Golay derivatives on non-uniform X ===== */
(function(){
var PC=window.PSCalc; if(!PC) return;
/* local polynomial least squares: derivative of given order at every node, window w (odd, nearest points), degree p */
function solve(A,b){var n=b.length,i,j,k;for(i=0;i<n;i++){var m=i;for(j=i+1;j<n;j++)if(Math.abs(A[j][i])>Math.abs(A[m][i]))m=j;var t=A[i];A[i]=A[m];A[m]=t;t=b[i];b[i]=b[m];b[m]=t;
 if(Math.abs(A[i][i])<1e-300)return null;for(j=i+1;j<n;j++){var f=A[j][i]/A[i][i];for(k=i;k<n;k++)A[j][k]-=f*A[i][k];b[j]-=f*b[i];}}
 var x=new Array(n);for(i=n-1;i>=0;i--){var s=b[i];for(j=i+1;j<n;j++)s-=A[i][j]*x[j];x[i]=s/A[i][i];}return x;}
function fact(k){var f=1;for(var i=2;i<=k;i++)f*=i;return f;}
PC.sgDerivative=function(x,y,order,w,p){
  var n=x.length,out=new Array(n).fill(NaN);order=order||1;p=Math.max(p||3,order);w=w||9;if(w%2===0)w++;w=Math.min(w,n%2?n:n-1);
  if(w<p+1){p=w-1;} if(p<order) return out;
  for(var i=0;i<n;i++){
    var s=Math.max(0,Math.min(n-w,i-(w-1)/2)),h=Math.max(x[s+w-1]-x[i],x[i]-x[s])||1,A=[],b=[],r,c,q;
    for(r=0;r<=p;r++){A.push(new Array(p+1).fill(0));b.push(0);}
    for(q=s;q<s+w;q++){var t=(x[q]-x[i])/h,pw=[1];for(r=1;r<=2*p;r++)pw.push(pw[r-1]*t);
      for(r=0;r<=p;r++){b[r]+=pw[r]*y[q];for(c=0;c<=p;c++)A[r][c]+=pw[r+c];}}
    var co=solve(A,b); if(co) out[i]=fact(order)*co[order]/Math.pow(h,order);
  }
  return out;
};
/* clamped cubic spline (end slopes from 4th-order finite differences): derivatives of order 1..3 at the nodes */
PC.splineDerivative=function(x,y,order){
  var n=x.length,out=new Array(n).fill(NaN);order=order||1; if(n<4||order>3) return n>=2?PC.derivative(x,y,order,4):out;
  var h=[],i;for(i=0;i<n-1;i++)h.push(x[i+1]-x[i]);
  var d1=PC.derivative(x,y,1,4),A=d1[0],B=d1[n-1];
  var lo=[],di=[],up=[],rh=[];
  di.push(h[0]/3);up.push(h[0]/6);lo.push(0);rh.push((y[1]-y[0])/h[0]-A);
  for(i=1;i<n-1;i++){lo.push(h[i-1]/6);di.push((h[i-1]+h[i])/3);up.push(h[i]/6);rh.push((y[i+1]-y[i])/h[i]-(y[i]-y[i-1])/h[i-1]);}
  lo.push(h[n-2]/6);di.push(h[n-2]/3);up.push(0);rh.push(B-(y[n-1]-y[n-2])/h[n-2]);
  for(i=1;i<n;i++){var f=lo[i]/di[i-1];di[i]-=f*up[i-1];rh[i]-=f*rh[i-1];}
  var M=new Array(n);M[n-1]=rh[n-1]/di[n-1];for(i=n-2;i>=0;i--)M[i]=(rh[i]-up[i]*M[i+1])/di[i];
  for(i=0;i<n;i++){
    if(order===1) out[i]=i<n-1?(y[i+1]-y[i])/h[i]-h[i]*M[i]/3-h[i]*M[i+1]/6:B;
    else if(order===2) out[i]=M[i];
    else{var l=i>0?(M[i]-M[i-1])/h[i-1]:null,r=i<n-1?(M[i+1]-M[i])/h[i]:null;out[i]=l===null?r:r===null?l:(l+r)/2;}
  }
  return out;
};
PC.differentiate=function(x,y,o){ o=o||{}; var m=o.method||'fd',ord=o.order||1;
  if(m==='sg') return PC.sgDerivative(x,y,ord,o.window||9,o.degree||Math.max(3,ord));
  if(m==='spline') return PC.splineDerivative(x,y,ord);
  return PC.derivative(x,y,ord,o.acc||4); };
})();
;
/* ===== PlotStudio step 17 (plan 2/20): Publication Differentiate dialog (multi-column, FD / spline / Savitzky-Golay) ===== */
(function(){
  var H2=window._psHelpers,PC=window.PSCalc,R=window._psAnalysis; if(!H2||!PC||!R||!PC.differentiate) return;
  var $=function(id){return document.getElementById(id);}, g=function(v){return String(+Number(v).toPrecision(6));};
  var esc=function(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');};
  var SUP=['','','²','³','⁴'];
  function open(){
    var cur=H2.cur(), ys=columns.map(function(c,i){return c.type==='Y'?i:-1;}).filter(function(i){return i>=0;});
    if(!ys.length) return setStatus('Add a Y column first.');
    var sel=cur>=0&&columns[cur].type==='Y'?cur:ys[0], row='display:flex;gap:10px;flex-wrap:wrap;align-items:center';
    var list=ys.map(function(i){return '<label style="display:block"><input type="checkbox" class="dfY" value="'+i+'"'+(i===sel?' checked':'')+'> '+esc(columns[i].name+' — '+(columns[i].longName||columns[i].name))+'</label>';}).join('');
    showPrompt('Differentiate',
      '<b>Y columns</b> (tick one or more)<div style="max-height:110px;overflow:auto;border:1px solid #bbb;padding:4px;margin:4px 0 8px">'+list+'</div>'+
      '<div style="'+row+'"><label>X column <select class="num" id="dfX">'+H2.opts(H2.xcol(sel),true)+'</select></label>'+
      '<label>Derivative order <select class="num" id="dfO"><option>1</option><option>2</option><option>3</option><option>4</option></select></label></div><br>'+
      '<div style="'+row+'"><label>Method <select class="num" id="dfM"><option value="fd" selected>Finite difference (exact data)</option><option value="spline">Cubic spline (smooth curve)</option><option value="sg">Savitzky–Golay (noisy data)</option></select></label>'+
      '<label id="dfAw">Accuracy <select class="num" id="dfA"><option value="2">2nd order</option><option value="4" selected>4th order</option><option value="6">6th order</option></select></label>'+
      '<label id="dfWw" style="display:none">Window <input class="num" id="dfW" type="number" value="11" min="3" max="101" step="2" style="width:60px"></label>'+
      '<label id="dfPw" style="display:none">Poly degree <input class="num" id="dfP" type="number" value="3" min="1" max="8" style="width:50px"></label></div><br>'+
      '<div style="'+row+'"><label><input type="checkbox" id="dfG" checked> plot the derivatives</label><label><input type="checkbox" id="dfR" checked> keep rows aligned with the data</label></div>',
      function(){
        var xi=+$('dfX').value, ord=+$('dfO').value, m=$('dfM').value, acc=+$('dfA').value, w=+$('dfW').value, p=+$('dfP').value;
        var picks=[].slice.call(document.querySelectorAll('.dfY:checked')).map(function(e){return +e.value;});
        if(!picks.length) return setStatus('Tick at least one Y column.');
        var defs=[], ds=[], notes=[], pal=['#d62728','#1f77b4','#2ca02c','#9467bd','#ff7f0e','#17becf','#8c564b','#e377c2'];
        for(var k=0;k<picks.length;k++){
          var y=picks[k], pr=H2.xy(y,xi), nm=columns[y].longName||columns[y].name;
          if(pr.x.length<ord+2){ notes.push(nm+': too few points'); continue; }
          var idx=pr.x.map(function(_,i){return i;}).sort(function(a,b){return pr.x[a]-pr.x[b];});
          var x=idx.map(function(i){return pr.x[i];}), v=idx.map(function(i){return pr.y[i];}), dup=false;
          for(var i=1;i<x.length;i++) if(x[i]===x[i-1]) dup=true;
          if(dup){ notes.push(nm+': X values must be unique'); continue; }
          var D=PC.differentiate(x,v,{method:m,order:ord,acc:acc,window:w,degree:p}), out;
          if($('dfR').checked){ out=new Array(numRows).fill(''); idx.forEach(function(oi,si){ out[pr.rows[oi]]=D[si]; }); } else out=D;
          defs.push([nm+' d'+SUP[ord]+'/dx'+SUP[ord],out]);
          ds.push({label:nm+' d'+SUP[ord]+'y/dx'+SUP[ord],data:x.map(function(q,i){return {x:q,y:D[i]};}),borderColor:pal[k%pal.length],showLine:true,pointRadius:0,borderWidth:1.8});
          var mx=0,mn=0; D.forEach(function(q,i){ if(q>D[mx]) mx=i; if(q<D[mn]) mn=i; });
          notes.push(nm+': max '+g(D[mx])+' @X='+g(x[mx])+', min '+g(D[mn])+' @X='+g(x[mn]));
        }
        if(!defs.length) return setStatus(notes.join('; ')||'Nothing to differentiate.');
        H2.addCols(defs);
        if($('dfG').checked){ switchView('graph'); try{ if(chart) chart.destroy(); }catch(_){}
          chart=new Chart($('mainChart').getContext('2d'),{type:'scatter',data:{datasets:ds},options:{responsive:true,maintainAspectRatio:false,animation:false,scales:{x:{type:'linear',title:{display:true,text:xi>=0?(columns[xi].longName||columns[xi].name):'Row'}},y:{title:{display:true,text:'d'+SUP[ord]+'y/dx'+SUP[ord]}}}}}); }
        setStatus('Derivative order '+ord+' ('+(m==='fd'?'finite difference, '+acc+'th-order':m==='spline'?'cubic spline':'Savitzky–Golay '+w+'/'+p)+') → '+defs.length+' column(s). '+notes.join(' | '));
      });
    var mm=$('dfM'); if(mm) mm.onchange=function(){ var s=mm.value==='sg'; $('dfAw').style.display=m2(mm.value)==='fd'?'':'none'; $('dfWw').style.display=$('dfPw').style.display=s?'':'none'; };
    function m2(v){return v;}
  }
  window.PSDiffUI={open:open};
  R.add('Differentiate (Publication: multi-column, spline, Savitzky–Golay)…',open);
  try{ if(window.PSX&&PSX.bump) PSX.bump('v136',226,'Step 2/20 — Publication Differentiate: several Y columns at once, finite-difference / cubic-spline / Savitzky–Golay (noisy data, non-uniform X), order 1–4, results aligned with the worksheet rows'); }catch(e){}
})();
;
/* ===== PlotStudio step 18 (plan 3/20): integration report engine (area, |area|, peak height/position/FWHM, centroid) ===== */
(function(){
var PC=window.PSCalc; if(!PC) return;
/* absolute area: split every interval into sub-steps with the local cubic, insert zero crossings */
PC.absArea=function(x,y,a,b,baseline){
  var A=PC.area(x,y,a,b,'cubic',baseline), cx=A.x, cy=A.y; if(cx.length<2) return 0;
  var X=[],Y=[],i,k,S=16; 
  for(i=0;i<cx.length-1;i++){ for(k=0;k<S;k++){ var t=cx[i]+(cx[i+1]-cx[i])*k/S; X.push(t); Y.push(k===0?cy[i]:cy[i]+(cy[i+1]-cy[i])*k/S + (baseline==='none'||baseline==null?(PC.valueAt(x,y,t)-(cy[i]+(cy[i+1]-cy[i])*k/S)):0)); } }
  X.push(cx[cx.length-1]); Y.push(cy[cy.length-1]);
  var s=0; for(i=0;i<X.length-1;i++){ var y0=Y[i],y1=Y[i+1],h=X[i+1]-X[i];
    if(y0*y1>=0) s+=h*(Math.abs(y0)+Math.abs(y1))/2;
    else{ var z=y0/(y0-y1); s+=h*z*Math.abs(y0)/2+h*(1-z)*Math.abs(y1)/2; } }
  return s;
};
/* peak statistics inside [a,b] after baseline: height (largest |y|), position (parabolic refine), FWHM (half-height crossings), centroid */
PC.peakStats=function(x,y,a,b,baseline){
  var A=PC.area(x,y,a,b,'cubic',baseline), X=A.x, Y=A.y, n=X.length;
  if(n<3) return {height:NaN,pos:NaN,fwhm:NaN,centroid:NaN};
  var m=0,i; for(i=1;i<n;i++) if(Math.abs(Y[i])>Math.abs(Y[m])) m=i;
  var pos=X[m],h=Y[m];
  if(m>0&&m<n-1){ var x0=X[m-1],x1=X[m],x2=X[m+1],y0=Y[m-1],y1=Y[m],y2=Y[m+1];
    var d=(x0-x1)*(x0-x2)*(x1-x2); if(d){ var qa=(x2*(y1-y0)+x1*(y0-y2)+x0*(y2-y1))/d, qb=(x2*x2*(y0-y1)+x1*x1*(y2-y0)+x0*x0*(y1-y2))/d;
      if(qa&&Math.sign(qa)!==Math.sign(h)){ var p=-qb/(2*qa); if(p>x0&&p<x2){ pos=p; h=y1-qb*qb/(4*qa)+qb*qb/(2*qa)*0; h=qa*p*p+qb*p+(y1-qa*x1*x1-qb*x1); } } } }
  var half=h/2, L=NaN, R=NaN, j;
  for(j=m;j>0;j--) if((Y[j-1]-half)*(h>0?1:-1)<=0){ L=X[j-1]+(half-Y[j-1])*(X[j]-X[j-1])/(Y[j]-Y[j-1]); break; }
  for(j=m;j<n-1;j++) if((Y[j+1]-half)*(h>0?1:-1)<=0){ R=X[j]+(half-Y[j])*(X[j+1]-X[j])/(Y[j+1]-Y[j]); break; }
  var s0=0,s1=0; for(i=0;i<n-1;i++){ var hh=X[i+1]-X[i],ya=Y[i],yb=Y[i+1]; s0+=hh*(ya+yb)/2; s1+=hh*(ya*X[i]+yb*X[i+1])/2; }
  return {height:h,pos:pos,fwhm:(isFinite(L)&&isFinite(R))?R-L:NaN,centroid:s0?s1/s0:NaN};
};
/* full report for one curve */
PC.integrateReport=function(x,y,o){ o=o||{};
  var a=isFinite(o.a)?o.a:x[0], b=isFinite(o.b)?o.b:x[x.length-1], bl=o.baseline||'none', meth=o.method||'cubic';
  var rep=PC.areaReport(x,y,a,b,bl), ar=PC.area(x,y,a,b,meth,bl).area, tot=PC.area(x,y,x[0],x[x.length-1],meth,bl).area, pk=PC.peakStats(x,y,a,b,bl);
  return {a:a,b:b,method:meth,area:ar,err:rep.err,trapezoid:rep.trapezoid,simpson:rep.simpson,cubic:rep.cubic,absArea:PC.absArea(x,y,a,b,bl),
    pct:tot?100*ar/tot:NaN,height:pk.height,pos:pk.pos,fwhm:pk.fwhm,centroid:pk.centroid};
};
})();
;
/* ===== PlotStudio step 18 (plan 3/20): Publication Integrate dialog with a results sheet ===== */
(function(){
  var H2=window._psHelpers,PC=window.PSCalc,R=window._psAnalysis; if(!H2||!PC||!R||!PC.integrateReport) return;
  var $=function(id){return document.getElementById(id);}, g=function(v){return isFinite(v)?String(+Number(v).toPrecision(7)):'';};
  var esc=function(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');};
  function putCols(defs){ /* defs [[name, string[] ]] — text allowed */
    snapshotState(); var mx=Math.max.apply(null,defs.map(function(d){return d[1].length;}));
    while(numRows<mx){ columns.forEach(function(c){c.values.push('');}); numRows++; }
    defs.forEach(function(d){ var idx=columns.length; columns.push({name:colLetter(idx%26)+(idx>=26?Math.floor(idx/26):''),longName:d[0],type:'Y',values:Array.from({length:numRows},function(_,i){return i<d[1].length?String(d[1][i]):'';})}); });
    renderSheet(); scheduleAutosave(); }
  function open(){
    var cur=H2.cur(), ys=columns.map(function(c,i){return c.type==='Y'?i:-1;}).filter(function(i){return i>=0;});
    if(!ys.length) return setStatus('Add a Y column first.');
    var sel=cur>=0&&columns[cur].type==='Y'?cur:ys[0], row='display:flex;gap:10px;flex-wrap:wrap;align-items:center';
    var list=ys.map(function(i){return '<label style="display:block"><input type="checkbox" class="inY" value="'+i+'"'+(i===sel?' checked':'')+'> '+esc(columns[i].name+' — '+(columns[i].longName||columns[i].name))+'</label>';}).join('');
    showPrompt('Integrate',
      '<b>Y columns</b> (tick one or more)<div style="max-height:110px;overflow:auto;border:1px solid #bbb;padding:4px;margin:4px 0 8px">'+list+'</div>'+
      '<div style="'+row+'"><label>X column <select class="num" id="inX">'+H2.opts(H2.xcol(sel),true)+'</select></label>'+
      '<label>Method <select class="num" id="inM"><option value="cubic" selected>Cubic (most accurate)</option><option value="simpson">Simpson</option><option value="trapezoid">Trapezoid</option></select></label></div><br>'+
      '<div style="'+row+'"><label>Integrate from X <input class="num" id="inA" style="width:80px" placeholder="start"></label><label>to X <input class="num" id="inB" style="width:80px" placeholder="end"></label></div><br>'+
      '<div style="'+row+'"><label>Baseline <select class="num" id="inBl"><option value="none" selected>none (area down to Y = 0)</option><option value="line">straight line between the limits</option><option value="min">lowest value in the range</option><option value="const">constant Y value…</option></select></label>'+
      '<label>Constant <input class="num" id="inC" style="width:70px" placeholder="Y0"></label></div><br>'+
      '<div style="'+row+'"><label><input type="checkbox" id="inRep" checked> write the results table to the worksheet</label><label><input type="checkbox" id="inCum"> also write cumulative integral columns</label><label><input type="checkbox" id="inG" checked> plot with the area shaded</label></div>',
      function(){
        var xi=+$('inX').value, meth=$('inM').value, bl=$('inBl').value;
        if(bl==='const'){ var c0=parseFloat($('inC').value); if(!isFinite(c0)) return setStatus('Type the constant baseline value.'); bl=c0; }
        var a=parseFloat($('inA').value), b=parseFloat($('inB').value);
        var picks=[].slice.call(document.querySelectorAll('.inY:checked')).map(function(e){return +e.value;});
        if(!picks.length) return setStatus('Tick at least one Y column.');
        var T={name:[],area:[],err:[],abs:[],pct:[],h:[],pos:[],fw:[],cen:[],a:[],b:[]}, cum=[], ds=[], notes=[], pal=['#1f77b4','#d62728','#2ca02c','#9467bd','#ff7f0e','#17becf'];
        for(var k=0;k<picks.length;k++){
          var y=picks[k], pr=H2.xy(y,xi), nm=columns[y].longName||columns[y].name;
          if(pr.x.length<3){ notes.push(nm+': need 3+ points'); continue; }
          var idx=pr.x.map(function(_,i){return i;}).sort(function(p,q){return pr.x[p]-pr.x[q];});
          var x=idx.map(function(i){return pr.x[i];}), v=idx.map(function(i){return pr.y[i];}), dup=false;
          for(var i=1;i<x.length;i++) if(x[i]===x[i-1]) dup=true;
          if(dup){ notes.push(nm+': X values must be unique'); continue; }
          var r=PC.integrateReport(x,v,{a:a,b:b,baseline:bl,method:meth});
          T.name.push(nm);T.area.push(g(r.area));T.err.push(g(r.err));T.abs.push(g(r.absArea));T.pct.push(g(r.pct));T.h.push(g(r.height));T.pos.push(g(r.pos));T.fw.push(g(r.fwhm));T.cen.push(g(r.centroid));T.a.push(g(r.a));T.b.push(g(r.b));
          notes.push(nm+': area '+g(r.area)+' ±'+g(r.err));
          if($('inCum').checked){ var cu=PC.cumulative(x,v,meth), out=new Array(numRows).fill(''); idx.forEach(function(oi,si){ out[pr.rows[oi]]=g(cu[si]); }); cum.push([nm+' ∫dx',out]); }
          if(ds.length<4){ var A=PC.area(x,v,r.a,r.b,meth,bl);
            ds.push({label:nm,data:x.map(function(q,i){return {x:q,y:v[i]};}),borderColor:pal[ds.length%6],showLine:true,pointRadius:0,borderWidth:2,backgroundColor:pal[ds.length%6]});
            if(ds.length<=4&&k===0||picks.length===1) ds.push({label:'Area '+g(r.area),data:A.x.map(function(q,i){return {x:q,y:(bl==='none'||bl==null)?PC.valueAt(x,v,q):A.y[i]};}),showLine:true,pointRadius:0,borderWidth:0,fill:'origin',backgroundColor:'rgba(31,119,180,.28)'}); }
        }
        if(!T.name.length) return setStatus(notes.join('; '));
        if($('inRep').checked) putCols([['Integrate: curve',T.name],['Area',T.area],['Area error ±',T.err],['|Area| (absolute)',T.abs],['Area % of total',T.pct],['Peak height',T.h],['Peak X',T.pos],['FWHM',T.fw],['Centroid X',T.cen],['From X',T.a],['To X',T.b]]);
        if(cum.length) putCols(cum);
        if($('inG').checked&&ds.length){ switchView('graph'); try{ if(chart) chart.destroy(); }catch(_){}
          chart=new Chart($('mainChart').getContext('2d'),{type:'scatter',data:{datasets:ds},options:{responsive:true,maintainAspectRatio:false,animation:false,scales:{x:{type:'linear',title:{display:true,text:xi>=0?(columns[xi].longName||columns[xi].name):'Row'}},y:{title:{display:true,text:'Y'}}}}}); }
        setStatus('Integrated '+T.name.length+' curve(s) ['+(meth==='cubic'?'cubic':meth)+'; baseline '+(typeof bl==='number'?'Y='+bl:bl)+']: '+notes.join(' | '));
      });
  }
  window.PSIntUI={open:open};
  R.add('Integrate (Publication: area report, baseline, peak height / FWHM)…',open);
  try{ if(window.PSX&&PSX.bump) PSX.bump('v136',227,'Step 3/20 — Publication Integrate: many curves at once, limits, baseline (none / line / lowest / constant), area with error estimate, |area|, area %, peak height / position / FWHM / centroid, results table and cumulative columns in the worksheet'); }catch(e){}
})();
