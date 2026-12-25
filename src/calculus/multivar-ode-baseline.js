/* ===== PlotStudio step 22 (plan 7/20): Multivariable calculus — exact partial derivatives, gradient, Hessian, Laplacian, stationary-point test,
   volume under a surface (nested adaptive Gauss-Kronrod, y-limits may depend on x), surface area, mean value, Simpson cross-check;
   also gradient / Laplacian / volume of a worksheet matrix (4th-order finite differences, cubic integration) ===== */
(function(){
  var H2=window._psHelpers,PE=window.PSExpr,PC=window.PSCalc,R=window._psAnalysis; if(!H2||!PE||!PC||!PE.diff||!PC.quad||!R) return;
  var $=function(id){return document.getElementById(id);}, esc=function(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');};
  var fm=function(v){ if(!isFinite(v)) return String(v); var a=Math.abs(v); return (a>=1e7||(a<1e-5&&a>0))?v.toExponential(7):String(+v.toPrecision(11)); };
  var last={mode:'formula',f:'sin(x)*cos(y)+x*y/4',p:'',xa:'0',xb:'3',ya:'0',yb:'2',px:'1',py:'1',n:'41',w:true,c1:0,c2:0,xr:'0:1',yr:'0:1',out:'fx'};
  function mk(ast,sc){ var s=Object.assign({},sc); return function(x,y){ s.x=x; s.y=y; return PE.eval(ast,s); }; }
  function nested(g,a,b,lo,hi,rel){ var maxE=0,ev=0,ok=true;
    var o=PC.quad(function(x){ var r=PC.quad(function(y){return g(x,y);},lo(x),hi(x),{rel:rel||1e-11,abs:1e-14}); if(r.err>maxE) maxE=r.err; ev+=r.evals; if(!r.ok) ok=false; return r.value; },a,b,{rel:1e-9,abs:1e-12});
    return {value:o.value,err:o.err+maxE*Math.abs(b-a),evals:ev,ok:ok&&o.ok}; }
  function simp2(g,a,b,lo,hi,N){ var hx=(b-a)/N,s=0,i,j; for(i=0;i<=N;i++){ var x=a+i*hx,wx=(i===0||i===N)?1:(i%2?4:2),l=lo(x),h=hi(x),hy=(h-l)/N,t=0; for(j=0;j<=N;j++) t+=((j===0||j===N)?1:(j%2?4:2))*g(x,l+j*hy); s+=wx*t*hy/3; } return s*hx/3; }
  function colormap(t){ t=Math.max(0,Math.min(1,t)); var S=[[68,1,84],[33,145,140],[253,231,37]], k=t<.5?0:1, u=t<.5?t*2:(t-.5)*2, a=S[k], b=S[k+1];
    return 'rgb('+Math.round(a[0]+(b[0]-a[0])*u)+','+Math.round(a[1]+(b[1]-a[1])*u)+','+Math.round(a[2]+(b[2]-a[2])*u)+')'; }
  function drawMap(cv,F,FX,FY,a,b,lo,hi){ var W=cv.width,Hh=cv.height,ctx=cv.getContext('2d'),i,j,ymin=Infinity,ymax=-Infinity;
    for(i=0;i<=40;i++){ var x=a+(b-a)*i/40; ymin=Math.min(ymin,lo(x),hi(x)); ymax=Math.max(ymax,lo(x),hi(x)); } if(!(ymax>ymin)){ ymax=ymin+1; }
    var _dmDk=document.documentElement.dataset.theme==='dark'||document.body.getAttribute('data-theme')==='dark'; var NX=90,NY=60,vals=[],mn=Infinity,mx=-Infinity; ctx.fillStyle=_dmDk?'#171e28':'#fff'; ctx.fillRect(0,0,W,Hh);
    for(i=0;i<NX;i++){ var xx=a+(b-a)*(i+.5)/NX,l=lo(xx),h=hi(xx); for(j=0;j<NY;j++){ var yy=ymin+(ymax-ymin)*(j+.5)/NY; if(yy<Math.min(l,h)||yy>Math.max(l,h)) continue; var v=F(xx,yy); if(isFinite(v)){ vals.push([i,j,v]); mn=Math.min(mn,v); mx=Math.max(mx,v); } } }
    var cw=W/NX,ch=Hh/NY; vals.forEach(function(q){ ctx.fillStyle=colormap(mx>mn?(q[2]-mn)/(mx-mn):.5); ctx.fillRect(q[0]*cw,Hh-(q[1]+1)*ch,cw+.6,ch+.6); });
    ctx.strokeStyle='rgba(255,255,255,.9)'; ctx.fillStyle='rgba(255,255,255,.9)'; ctx.lineWidth=1;
    for(i=0;i<12;i++) for(j=0;j<8;j++){ var ax=a+(b-a)*(i+.5)/12, ay=ymin+(ymax-ymin)*(j+.5)/8; if(ay<Math.min(lo(ax),hi(ax))||ay>Math.max(lo(ax),hi(ax))) continue;
      var gx=FX(ax,ay),gy=FY(ax,ay),m=Math.hypot(gx,gy); if(!(m>0)||!isFinite(m)) continue; var px=(ax-a)/(b-a)*W, py=Hh-(ay-ymin)/(ymax-ymin)*Hh, L=Math.min(cw,ch)*5.5, dx=gx/m*L/2, dy=-gy/m*L/2;
      ctx.beginPath(); ctx.moveTo(px-dx,py-dy); ctx.lineTo(px+dx,py+dy); ctx.stroke(); ctx.beginPath(); ctx.arc(px+dx,py+dy,2,0,7); ctx.fill(); }
    ctx.fillStyle=_dmDk?'#e2e8f0':'#000'; ctx.font='11px sans-serif'; ctx.fillText('f: '+fm(mn)+' … '+fm(mx),4,Hh-4); }
  function formulaRun(o){
    var sc=PE.parseParams(o.p), vars=PE.variables(o.f), unk=vars.filter(function(v){return v!=='x'&&v!=='y'&&!(v in sc);});
    if(unk.length) throw new Error('Give values for: '+unk.join(', ')+' (e.g. '+unk.map(function(v){return v+'=1';}).join('; ')+')');
    var A=PE.simplify(o.f), fx=PE.diff(A,'x'), fy=PE.diff(A,'y'), fxx=PE.diff(fx,'x'), fyy=PE.diff(fy,'y'), fxy=PE.diff(fx,'y'), fyx=PE.diff(fy,'x');
    var F=mk(A,sc),FX=mk(fx,sc),FY=mk(fy,sc),FXX=mk(fxx,sc),FYY=mk(fyy,sc),FXY=mk(fxy,sc);
    var a=PE.value(o.xa,sc), b=PE.value(o.xb,sc); if(!(b>a)) throw new Error('x must satisfy from < to.');
    var lo=PE.compile(o.ya,sc), hi=PE.compile(o.yb,sc);
    var px=PE.value(o.px,sc), py=PE.value(o.py,sc), t0=Date.now(), res={};
    var f0=F(px,py), gx=FX(px,py), gy=FY(px,py), hxx=FXX(px,py), hyy=FYY(px,py), hxy=FXY(px,py), gm=Math.hypot(gx,gy);
    var tr=hxx+hyy, det=hxx*hyy-hxy*hxy, rad=Math.sqrt(Math.pow((hxx-hyy)/2,2)+hxy*hxy), l1=tr/2+rad, l2=tr/2-rad;
    var cls; if(gm<1e-7*(1+Math.abs(f0))){ cls=(l1>1e-9&&l2>1e-9)?'local minimum':(l1<-1e-9&&l2<-1e-9)?'local maximum':(l1*l2<-1e-18)?'saddle point':'degenerate (second-derivative test inconclusive)'; } else cls='not a stationary point (|∇f| ≠ 0)';
    var V=nested(F,a,b,lo,hi), VA=nested(function(x,y){return Math.abs(F(x,y));},a,b,lo,hi,1e-10),
        SA=nested(function(x,y){var u=FX(x,y),v=FY(x,y);return Math.sqrt(1+u*u+v*v);},a,b,lo,hi,1e-10),
        AR=PC.quad(function(x){return hi(x)-lo(x);},a,b,{rel:1e-12}), chk=simp2(F,a,b,lo,hi,200);
    res={A:A,fx:fx,fy:fy,fxx:fxx,fyy:fyy,fxy:fxy,F:F,FX:FX,FY:FY,FXX:FXX,FYY:FYY,FXY:FXY,a:a,b:b,lo:lo,hi:hi,px:px,py:py,f0:f0,gx:gx,gy:gy,gm:gm,hxx:hxx,hyy:hyy,hxy:hxy,tr:tr,det:det,l1:l1,l2:l2,cls:cls,V:V,VA:VA,SA:SA,AR:AR,chk:chk,ms:Date.now()-t0,mixedOK:PE.format(fxy)===PE.format(fyx)};
    return res; }
  function formulaReport(o,r){
    var row=function(k,v,e){ return '<tr><td style="padding:2px 8px 2px 0;color:#555;white-space:nowrap">'+k+'</td><td style="font:12px Consolas,monospace">'+v+(e?' <span style="color:#777">'+e+'</span>':'')+'</td></tr>'; };
    var h='<canvas id="mvMap" width="340" height="230" style="width:100%;max-width:340px;border:1px solid #bbb"></canvas><div style="font-size:11px;color:#555">Colour = f(x,y); arrows = gradient direction (steepest ascent).</div>';
    h+='<b>Exact partial derivatives</b><table>'+row('f(x,y) =',esc(PE.format(r.A)))+row('∂f/∂x =',esc(PE.format(r.fx)))+row('∂f/∂y =',esc(PE.format(r.fy)))+row('∂²f/∂x² =',esc(PE.format(r.fxx)))+row('∂²f/∂y² =',esc(PE.format(r.fyy)))+row('∂²f/∂x∂y =',esc(PE.format(r.fxy)))+row('∇²f =',esc(PE.format(PE.simplify({k:'b',o:'+',l:r.fxx,r:r.fyy}))))+'</table>';
    h+='<b>At the point ('+fm(r.px)+', '+fm(r.py)+')</b><table>'+row('f =',fm(r.f0))+row('∇f =','('+fm(r.gx)+', '+fm(r.gy)+')')+row('|∇f| =',fm(r.gm))+row('steepest ascent',fm(Math.atan2(r.gy,r.gx)*180/Math.PI)+'° from +x')+row('Hessian det =',fm(r.det))+row('eigenvalues =',fm(r.l1)+', '+fm(r.l2))+row('Laplacian =',fm(r.tr))+row('type =',r.cls)+'</table>';
    var ok=function(q){return q.ok?'':' ⚠ tolerance not fully reached';};
    h+='<b>Integrals over the region</b><table>'+row('∬ f dA =',fm(r.V.value),'± '+fm(r.V.err)+ok(r.V))+row('∬ |f| dA =',fm(r.VA.value),'± '+fm(r.VA.err)+ok(r.VA))+row('Surface area =',fm(r.SA.value),'± '+fm(r.SA.err)+ok(r.SA))+row('Region area =',fm(r.AR.value),'± '+fm(r.AR.err))+row('Mean of f =',fm(r.V.value/r.AR.value))+row('Simpson 200×200 =',fm(r.chk),'(difference '+fm(Math.abs(r.chk-r.V.value))+')')+'</table>';
    h+='<div style="font-size:11px;color:#555">'+r.V.evals+' evaluations for ∬f in '+r.ms+' ms (all four integrals).'+(r.mixedOK?' Mixed partials agree (∂²f/∂x∂y = ∂²f/∂y∂x).':'')+'</div>';
    return h; }
  function formulaGrid(o,r){ var n=Math.max(3,Math.min(400,parseInt(o.n)||41)),X=[],Y=[],Fv=[],Fx=[],Fy=[],G=[],L=[],i,j; if(n*n>40000) n=200;
    for(i=0;i<n;i++){ var x=r.a+(r.b-r.a)*i/(n-1),l=r.lo(x),h=r.hi(x); for(j=0;j<n;j++){ var y=l+(h-l)*j/(n-1),u=r.FX(x,y),v=r.FY(x,y); X.push(x);Y.push(y);Fv.push(r.F(x,y));Fx.push(u);Fy.push(v);G.push(Math.hypot(u,v));L.push(r.FXX(x,y)+r.FYY(x,y)); } }
    H2.addCols([['X (grid)',X,'X'],['Y (grid)',Y],['f(x,y)',Fv],['∂f/∂x',Fx],['∂f/∂y',Fy],['|∇f|',G],['∇²f',L]],'Wrote '+X.length+' grid points (X, Y, f, ∂f/∂x, ∂f/∂y, |∇f|, ∇²f).'); }
  function rng(s){ var p=String(s).split(':'); if(p.length!==2) throw new Error('Range must look like 0:1'); var a=PE.value(p[0]),b=PE.value(p[1]); if(!(b>a)) throw new Error('Range start must be below its end.'); return [a,b]; }
  function matrixRun(o){
    var c1=Math.min(o.c1,o.c2),c2=Math.max(o.c1,o.c2),nx=c2-c1+1,nr=0,i,j; if(nx<4) throw new Error('Select at least 4 columns (the matrix columns are the X direction).');
    for(i=numRows-1;i>=0&&!nr;i--) for(j=c1;j<=c2;j++) if(isFinite(parseFloat(columns[j].values[i]))){ nr=i+1; break; }
    if(nr<4) throw new Error('The matrix needs at least 4 numeric rows (rows are the Y direction).');
    var Z=[]; for(i=0;i<nr;i++){ var row=[]; for(j=c1;j<=c2;j++){ var v=parseFloat(columns[j].values[i]); if(!isFinite(v)) throw new Error('Non-numeric cell at row '+(i+1)+', column '+columns[j].name+'.'); row.push(v); } Z.push(row); }
    var xr=rng(o.xr),yr=rng(o.yr),xs=[],ys=[]; for(j=0;j<nx;j++) xs.push(xr[0]+(xr[1]-xr[0])*j/(nx-1)); for(i=0;i<nr;i++) ys.push(yr[0]+(yr[1]-yr[0])*i/(nr-1));
    var DX=[],DY=[],LX=[],LY=[]; for(i=0;i<nr;i++){ DX.push(PC.derivative(xs,Z[i],1,4)); LX.push(PC.derivative(xs,Z[i],2,4)); }
    for(i=0;i<nr;i++){ DY.push([]); LY.push([]); }
    for(j=0;j<nx;j++){ var col=Z.map(function(r){return r[j];}), d=PC.derivative(ys,col,1,4), d2=PC.derivative(ys,col,2,4); for(i=0;i<nr;i++){ DY[i][j]=d[i]; LY[i][j]=d2[i]; } }
    var G=[],Lp=[],gmax=-1,gpos=null,zmax=-Infinity,zmin=Infinity,zp1,zp2; for(i=0;i<nr;i++){ G.push([]); Lp.push([]); for(j=0;j<nx;j++){ var g=Math.hypot(DX[i][j],DY[i][j]); G[i][j]=g; Lp[i][j]=LX[i][j]+LY[i][j]; if(g>gmax){ gmax=g; gpos=[xs[j],ys[i]]; } if(Z[i][j]>zmax){ zmax=Z[i][j]; zp1=[xs[j],ys[i]]; } if(Z[i][j]<zmin){ zmin=Z[i][j]; zp2=[xs[j],ys[i]]; } } }
    function volume(M,method){ var ra=M.map(function(r){return PC.area(xs,r,xs[0],xs[nx-1],method,'none').area;}); return PC.area(ys,ra,ys[0],ys[nr-1],method,'none').area; }
    var vt=volume(Z,'trapezoid'),vs=volume(Z,'simpson'),vc=volume(Z,'cubic'),va=volume(Z.map(function(r){return r.map(Math.abs);}),'cubic'),area=(xr[1]-xr[0])*(yr[1]-yr[0]);
    return {nx:nx,nr:nr,xs:xs,ys:ys,DX:DX,DY:DY,G:G,L:Lp,vt:vt,vs:vs,vc:vc,va:va,area:area,gmax:gmax,gpos:gpos,zmax:zmax,zmin:zmin,zp1:zp1,zp2:zp2}; }
  function matrixReport(m){ var row=function(k,v,e){ return '<tr><td style="padding:2px 8px 2px 0;color:#555">'+k+'</td><td style="font:12px Consolas,monospace">'+v+(e?' <span style="color:#777">'+e+'</span>':'')+'</td></tr>'; };
    return '<b>Matrix '+m.nx+' × '+m.nr+' (X × Y), spacing '+fm((m.xs[1]-m.xs[0]))+' × '+fm((m.ys[1]-m.ys[0]))+'</b><table>'+row('Volume ∬ Z dA (cubic) =',fm(m.vc),'± '+fm(Math.abs(m.vc-m.vs)))+row('Simpson =',fm(m.vs))+row('Trapezoid =',fm(m.vt))+row('∬ |Z| dA =',fm(m.va))+row('Mean Z =',fm(m.vc/m.area))+
      row('Max Z =',fm(m.zmax),'at ('+fm(m.zp1[0])+', '+fm(m.zp1[1])+')')+row('Min Z =',fm(m.zmin),'at ('+fm(m.zp2[0])+', '+fm(m.zp2[1])+')')+row('Max |∇Z| =',fm(m.gmax),'at ('+fm(m.gpos[0])+', '+fm(m.gpos[1])+')')+'</table><div style="font-size:11px;color:#555">Gradient and Laplacian use 4th-order finite differences along rows (X) and columns (Y); volume integrates each row, then the row areas along Y.</div>'; }
  function open(){
    var row='display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:4px 0', inp=function(id,v,w){return '<input class="num" id="'+id+'" style="width:'+(w||60)+'px" value="'+esc(v)+'">';}, nc=columns.length, cur=Math.max(0,H2.cur());
    showPrompt('Multivariable calculus — f(x,y)',
      '<label>Source <select class="num" id="mvMode"><option value="formula">Formula f(x,y)</option><option value="matrix">Worksheet matrix (rows = Y, columns = X)</option></select></label>'+
      '<div id="mvF"><label>f(x,y) = <input class="num" id="mvFx" style="width:96%" value="'+esc(last.f)+'"></label>'+
      '<div style="'+row+'"><label>Constants '+inp('mvP',last.p,170)+'</label></div>'+
      '<div style="'+row+'"><label>x from '+inp('mvXa',last.xa)+'</label><label>to '+inp('mvXb',last.xb)+'</label></div>'+
      '<div style="'+row+'"><label>y from '+inp('mvYa',last.ya,90)+'</label><label>to '+inp('mvYb',last.yb,90)+'</label></div><div style="font-size:11px;color:#555">y limits may be formulas in x (e.g. 0 to x, or −sqrt(1−x^2) to sqrt(1−x^2)).</div>'+
      '<div style="'+row+'"><label>Point x '+inp('mvPx',last.px)+'</label><label>y '+inp('mvPy',last.py)+'</label><label>grid '+inp('mvN',last.n,45)+'² </label></div>'+
      '<label><input type="checkbox" id="mvW"'+(last.w?' checked':'')+'> write grid table (X, Y, f, ∂f/∂x, ∂f/∂y, |∇f|, ∇²f) to the worksheet</label></div>'+
      '<div id="mvM" style="display:none"><div style="'+row+'"><label>First column <select class="num" id="mvC1">'+H2.opts(Math.min(last.c1,nc-1))+'</select></label><label>Last column <select class="num" id="mvC2">'+H2.opts(Math.min(Math.max(last.c2,cur),nc-1))+'</select></label></div>'+
      '<div style="'+row+'"><label>X range '+inp('mvXr',last.xr,90)+'</label><label>Y range '+inp('mvYr',last.yr,90)+'</label></div>'+
      '<label>Write to worksheet <select class="num" id="mvOut"><option value="none">nothing</option><option value="fx">∂Z/∂x</option><option value="fy">∂Z/∂y</option><option value="g">|∇Z|</option><option value="l">∇²Z</option></select></label></div>',
      function(){
        var o={mode:$('mvMode').value,f:$('mvFx').value.trim(),p:$('mvP').value,xa:$('mvXa').value,xb:$('mvXb').value,ya:$('mvYa').value,yb:$('mvYb').value,px:$('mvPx').value,py:$('mvPy').value,n:$('mvN').value,w:$('mvW').checked,c1:+$('mvC1').value,c2:+$('mvC2').value,xr:$('mvXr').value,yr:$('mvYr').value,out:$('mvOut').value};
        last=o;
        try{
          if(o.mode==='formula'){ var r=formulaRun(o); if(o.w) formulaGrid(o,r);
            setTimeout(function(){ showPrompt('Multivariable results',formulaReport(o,r),function(){}); setTimeout(function(){ var cv=$('mvMap'); if(cv) drawMap(cv,r.F,r.FX,r.FY,r.a,r.b,r.lo,r.hi); },20); },0);
            setStatus('∬ f dA = '+fm(r.V.value)+' ± '+fm(r.V.err)+';  at ('+fm(r.px)+', '+fm(r.py)+')  |∇f| = '+fm(r.gm)); }
          else{ var m=matrixRun(o); if(o.out!=='none'){ var M={fx:m.DX,fy:m.DY,g:m.G,l:m.L}[o.out],nm={fx:'∂Z/∂x',fy:'∂Z/∂y',g:'|∇Z|',l:'∇²Z'}[o.out],defs=[],j; for(j=0;j<m.nx;j++) defs.push([nm+' col '+(j+1),M.map(function(r){return r[j];})]); H2.addCols(defs); }
            setTimeout(function(){ showPrompt('Matrix calculus results',matrixReport(m),function(){}); },0); setStatus('Matrix volume = '+fm(m.vc)+' (cubic), max |∇Z| = '+fm(m.gmax)); }
        }catch(e){ setStatus('Multivariable calculus: '+e.message); }
      });
    setTimeout(function(){ var s=$('mvMode'); if(!s) return; s.value=last.mode; $('mvOut').value=last.out; var t=function(){ $('mvF').style.display=s.value==='formula'?'':'none'; $('mvM').style.display=s.value==='matrix'?'':'none'; }; s.onchange=t; t(); },0);
  }
  window.PSMultivarUI={open:open,nested:nested};
  R.add('Partial derivatives, gradient & 2D integration (volume under a surface)…',open);
  try{ if(window.PSX&&PSX.bump) PSX.bump('v136',231,'Step 7/20 — multivariable calculus: exact ∂f/∂x, ∂f/∂y, Hessian, Laplacian, stationary-point test; volume, |f| volume, surface area and mean value over regions with x-dependent y limits (nested adaptive Gauss–Kronrod + Simpson cross-check); worksheet-matrix gradient, Laplacian and volume; heat map with gradient arrows'); }catch(e){}
})();
;
/* ===== PlotStudio step 23 (plan 8/20): ODE Solver Pro — safe parser (no eval), systems and higher-order equations (x'' = ...),
   fixed-step RK4, adaptive Dormand–Prince RK45, stiff Rosenbrock 2(3) (finite-difference Jacobian), solution lands exactly on output points,
   event detection with bisection (stop: terminal), invariant drift check, accuracy estimate from a tighter re-run ===== */
(function(){
  var H2=window._psHelpers,PE=window.PSExpr,R=window._psAnalysis; if(!H2||!PE||!R||!PE.parse) return;
  var $=function(id){return document.getElementById(id);}, esc=function(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');};
  var fm=function(v){ if(!isFinite(v)) return String(v); var a=Math.abs(v); return (a>=1e7||(a<1e-5&&a>0))?v.toExponential(6):String(+v.toPrecision(9)); };
  var EX={
    osc:{n:'Oscillator (energy check)',eq:"x'' = -w^2*x - c*x'\nw = 2\nc = 0",ic:"x=1, x'=0",t1:'50',m:'rk45',inv:"x'^2 + w^2*x^2",ev:'x'},
    lv:{n:'Lotka–Volterra predator–prey',eq:"x' = a*x - b*x*y\ny' = -c*y + d*x*y\na = 1.1\nb = 0.4\nc = 0.4\nd = 0.1",ic:'x=10, y=5',t1:'60',m:'rk45',inv:'d*x - c*ln(x) + b*y - a*ln(y)',ev:''},
    lor:{n:'Lorenz attractor',eq:"x' = s*(y - x)\ny' = x*(r - z) - y\nz' = x*y - b*z\ns = 10\nr = 28\nb = 8/3",ic:'x=1, y=1, z=1',t1:'25',m:'rk45',inv:'',ev:''},
    vdp:{n:'Van der Pol, stiff (μ = 1000)',eq:"x' = v\nv' = mu*(1 - x^2)*v - x\nmu = 1000",ic:'x=2, v=0',t1:'3000',m:'ros23',inv:'',ev:''},
    rob:{n:'Robertson kinetics (stiff)',eq:"a' = -0.04*a + 1e4*b*c\nb' = 0.04*a - 1e4*b*c - 3e7*b^2\nc' = 3e7*b^2",ic:'a=1, b=0, c=0',t1:'1000',m:'ros23',inv:'a + b + c',ev:''},
    ball:{n:'Bouncing ball: stop at the ground',eq:"y'' = -g - k*y'\ng = 9.81\nk = 0.1",ic:"y=10, y'=0",t1:'5',m:'rk45',inv:'',ev:'stop: y'}};
  /* ---------- parsing ---------- */
  function dn(nm){ return nm.replace(/_d(\d)/,function(_,d){ return Array(+d+1).join("'"); }); }
  function pre(s){ return s.replace(/([A-Za-z_]\w*)\s*(['′]+)/g,function(a,b,c){ return b+'_d'+c.length; }); }
  function parseSystem(txt,icTxt,t0){
    var lines=txt.split('\n').map(function(s){return s.trim();}).filter(function(s){return s&&s[0]!=='#';}), eqs=[], pars=[], m;
    lines.forEach(function(l){
      if(m=/^d([A-Za-z_]\w*)\/dt\s*=\s*(.+)$/.exec(l)) eqs.push({v:m[1],ord:1,rhs:m[2]});
      else if(m=/^([A-Za-z_]\w*)\s*(['′]{1,4})\s*=\s*(.+)$/.exec(l)) eqs.push({v:m[1],ord:m[2].length,rhs:m[3]});
      else if(m=/^([A-Za-z_]\w*)\s*=\s*(.+)$/.exec(l)) pars.push({n:m[1],e:m[2]});
      else throw new Error('Cannot read line: '+l); });
    if(!eqs.length) throw new Error("Write equations like  x' = expression  or  x'' = expression");
    var names=[],spec=[],sc={};
    pars.forEach(function(p){ sc[p.n]=PE.eval(PE.parse(p.e),sc); });
    eqs.forEach(function(q){ if(names.indexOf(q.v)>=0) throw new Error('Equation for '+q.v+' is given twice.');
      for(var k=0;k<q.ord;k++){ names.push(k?q.v+'_d'+k:q.v); spec.push(k<q.ord-1?null:PE.parse(pre(q.rhs))); } });
    var n=names.length;
    function f(t,y){ sc.t=t; var i,d=new Array(n); for(i=0;i<n;i++) sc[names[i]]=y[i]; for(i=0;i<n;i++) d[i]=spec[i]===null?y[i+1]:PE.eval(spec[i],sc); return d; }
    var y0=names.map(function(){return NaN;});
    icTxt.split(/[;\n]|,(?![^()]*\))/).forEach(function(s){ s=s.trim(); if(!s) return; var mm=/^([A-Za-z_]\w*)\s*(['′]*)\s*(?:\(0\))?\s*=\s*(.+)$/.exec(s);
      if(!mm) throw new Error('Initial value "'+s+'" should look like x=1'); var nm=mm[2].length?mm[1]+'_d'+mm[2].length:mm[1], i=names.indexOf(nm);
      if(i<0) throw new Error('Unknown initial-value variable '+mm[1]+mm[2]); y0[i]=PE.eval(PE.parse(mm[3]),sc); });
    names.forEach(function(nm,i){ if(!isFinite(y0[i])) throw new Error('Missing initial value for '+dn(nm)); });
    f(t0,y0);
    return {names:names,f:f,y0:y0,sc:sc,n:n}; }
  /* ---------- steppers ---------- */
  var A=[[],[1/5],[3/40,9/40],[44/45,-56/15,32/9],[19372/6561,-25360/2187,64448/6561,-212/729],[9017/3168,-355/33,46732/5247,49/176,-5103/18656],[35/384,0,500/1113,125/192,-2187/6784,11/84]],
      C=[0,1/5,3/10,4/5,8/9,1,1], B5=[35/384,0,500/1113,125/192,-2187/6784,11/84,0], B4=[5179/57600,0,7571/16695,393/640,-92097/339200,187/2100,1/40];
  function ax(y,k,s){ return y.map(function(v,i){return v+s*k[i];}); }
  function rk4(f,t,y,h){ var k1=f(t,y),k2=f(t+h/2,ax(y,k1,h/2)),k3=f(t+h/2,ax(y,k2,h/2)),k4=f(t+h,ax(y,k3,h)); return {y:y.map(function(v,i){return v+h/6*(k1[i]+2*k2[i]+2*k3[i]+k4[i]);})}; }
  function dp45(f,t,y,h){ var n=y.length,k=[f(t,y)],s,i,j,yy; for(s=1;s<7;s++){ yy=new Array(n); for(i=0;i<n;i++){ var a=y[i]; for(j=0;j<s;j++) a+=h*A[s][j]*k[j][i]; yy[i]=a; } if(s<6) k.push(f(t+C[s]*h,yy)); else k.push(f(t+h,yy)); }
    var e=new Array(n); for(i=0;i<n;i++){ var q=0; for(j=0;j<7;j++) q+=(B5[j]-B4[j])*k[j][i]; e[i]=h*q; } return {y:yy,e:e}; }
  function lu(M){ var n=M.length,p=[],i,j,k; M=M.map(function(r){return r.slice();}); for(i=0;i<n;i++) p[i]=i;
    for(k=0;k<n;k++){ var mx=k; for(i=k+1;i<n;i++) if(Math.abs(M[i][k])>Math.abs(M[mx][k])) mx=i; if(M[mx][k]===0) throw new Error('Singular Jacobian system in the stiff solver.'); if(mx!==k){ var t=M[k];M[k]=M[mx];M[mx]=t; t=p[k];p[k]=p[mx];p[mx]=t; }
      for(i=k+1;i<n;i++){ M[i][k]/=M[k][k]; for(j=k+1;j<n;j++) M[i][j]-=M[i][k]*M[k][j]; } } return {M:M,p:p}; }
  function lus(L,b){ var n=b.length,x=new Array(n),i,j; for(i=0;i<n;i++){ var s=b[L.p[i]]; for(j=0;j<i;j++) s-=L.M[i][j]*x[j]; x[i]=s; } for(i=n-1;i>=0;i--){ var s2=x[i]; for(j=i+1;j<n;j++) s2-=L.M[i][j]*x[j]; x[i]=s2/L.M[i][i]; } return x; }
  function ros23(f,t,y,h){ var n=y.length,d=1/(2+Math.SQRT2),e32=6+Math.SQRT2,f0=f(t,y),i,j,J=[],T=new Array(n);
    for(i=0;i<n;i++) J.push(new Array(n));
    for(j=0;j<n;j++){ var dy=1.5e-8*Math.max(1,Math.abs(y[j])),yp=y.slice(); yp[j]+=dy; var fp=f(t,yp); for(i=0;i<n;i++) J[i][j]=(fp[i]-f0[i])/dy; }
    var dt=1.5e-8*Math.max(1,Math.abs(t)),ft=f(t+dt,y); for(i=0;i<n;i++) T[i]=(ft[i]-f0[i])/dt;
    var W=J.map(function(r,a){return r.map(function(v,b){return (a===b?1:0)-h*d*v;});}), L=lu(W);
    var k1=lus(L,f0.map(function(v,a){return v+h*d*T[a];})), f1=f(t+h/2,ax(y,k1,h/2)), k2=lus(L,f1.map(function(v,a){return v-k1[a];})).map(function(v,a){return v+k1[a];}),
        yn=ax(y,k2,h), f2=f(t+h,yn), k3=lus(L,f2.map(function(v,a){return v-e32*(k2[a]-f1[a])-2*(k1[a]-f0[a])+h*d*T[a];}));
    return {y:yn,e:k1.map(function(v,a){return h/6*(v-2*k2[a]+k3[a]);})}; }
  /* ---------- driver ---------- */
  function solve(S,o){
    var n=S.n,cnt={nf:0,acc:0,rej:0,jac:0},f=function(t,y){ cnt.nf++; var d=S.f(t,y); for(var i=0;i<n;i++) if(!isFinite(d[i])) throw new Error('Equation value became NaN/∞ near t = '+fm(t)+' — check the equations, initial values or time span.'); return d; };
    var step=o.method==='rk4'?rk4:o.method==='ros23'?ros23:dp45, p=o.method==='ros23'?3:5, t0=o.t0,t1=o.t1,N=o.N,dir=t1>=t0?1:-1,TO=[],k,i;
    for(k=0;k<=N;k++) TO.push(t0+(t1-t0)*k/N);
    var gf=o.events.map(function(e){ var ast=PE.parse(pre(e.src)); return function(t,y){ S.sc.t=t; for(var q=0;q<n;q++) S.sc[S.names[q]]=y[q]; return PE.eval(ast,S.sc); }; });
    var gPrev=gf.map(function(g){return g(t0,S.y0);}), hits=[], stop=null;
    function events(ta,ya,tb,yb,stepFn){ var found=[]; gf.forEach(function(g,e){ var g1=g(tb,yb),g0=gPrev[e]; gPrev[e]=g1;
        if((g0<0&&g1>=0)||(g0>0&&g1<=0)){ var lo=0,hi=tb-ta,it; for(it=0;it<80;it++){ var mid=(lo+hi)/2,gm=g(ta+mid,stepFn(mid)); if((gm<0)===(g0<0)&&gm!==0) lo=mid; else hi=mid; if(Math.abs(hi-lo)<=1e-15*Math.max(1,Math.abs(ta))) break; }
          found.push({e:e,t:ta+hi,y:stepFn(hi),dir:g1>g0?'rising':'falling',stop:o.events[e].stop}); } });
      found.sort(function(a,b){return (a.t-b.t)*dir;}); for(var q=0;q<found.length;q++){ hits.push(found[q]); if(found[q].stop){ stop=found[q]; return true; } } return false; }
    var T=[t0],Y=[S.y0.slice()],t=t0,y=S.y0.slice(),maxSteps=o.maxSteps||400000;
    if(o.method==='rk4'){ for(k=1;k<=N&&!stop;k++){ var m=o.sub,hh=(TO[k]-t)/m; for(var s=0;s<m&&!stop;s++){ var ya=y,ta=t,r=rk4(f,ta,ya,hh); cnt.acc++; var hs=hh; if(events(ta,ya,ta+hs,r.y,function(sz){return rk4(f,ta,ya,sz).y;})) break; y=r.y; t=s===m-1?TO[k]:ta+hs; } if(!stop){ T.push(t); Y.push(y.slice()); } } }
    else{ var h=Math.min(Math.abs(t1-t0)/N,Math.abs(t1-t0)/50)*dir; k=1;
      while(k<=N&&!stop){ if(cnt.acc>=maxSteps) throw new Error('Step limit ('+maxSteps+') reached at t = '+fm(t)+' — the problem may be stiff: try the stiff method.');
        var target=TO[k],land=false,hh2=h; if((t+hh2-target)*dir>=0){ hh2=target-t; land=true; } if(Math.abs(hh2)<1e-15*Math.max(1,Math.abs(t))&&!land) throw new Error('Step size underflow at t = '+fm(t)+' — the problem may be stiff: try the stiff method.');
        var res=step(f,t,y,hh2),err=0; for(i=0;i<n;i++){ var sc2=o.atol+o.rtol*Math.max(Math.abs(y[i]),Math.abs(res.y[i])); err=Math.max(err,Math.abs(res.e[i])/sc2); }
        if(!isFinite(err)) throw new Error('Solution blew up near t = '+fm(t)+'. Check the equations or try the stiff method.');
        var fac=Math.min(5,Math.max(.2,.9*Math.pow(err||1e-12,-1/p)));
        if(err<=1){ var ta2=t,ya2=y; cnt.acc++; if(events(ta2,ya2,ta2+hh2,res.y,function(sz){return step(f,ta2,ya2,sz).y;})) break; t=land?target:t+hh2; y=res.y;
          if(land){ T.push(t); Y.push(y.slice()); k++; } h=land?Math.max(h,hh2*fac):hh2*fac; }
        else{ cnt.rej++; h=hh2*fac; } } }
    if(stop){ T.push(stop.t); Y.push(stop.y.slice()); }
    return {T:T,Y:Y,cnt:cnt,hits:hits,stop:stop}; }
  function runAll(o){
    var S=parseSystem(o.eq,o.ic,o.t0), t0c=Date.now(); o.events=o.ev.split('\n').map(function(s){return s.trim();}).filter(Boolean).map(function(s){ var st=/^stop\s*:\s*/i.test(s); return {src:s.replace(/^stop\s*:\s*/i,''),stop:st}; });
    o.events.forEach(function(e){ PE.parse(pre(e.src)); });
    var r=solve(S,o), ms=Date.now()-t0c, acc=null;
    if(o.check&&r.cnt.acc<30000){ try{ var o2=Object.assign({},o,{rtol:o.rtol/1000,atol:o.atol/1000,sub:o.sub*2,events:o.events}); var S2=parseSystem(o.eq,o.ic,o.t0), r2=solve(S2,o2), L=Math.min(r.T.length,r2.T.length), sc=[],i,j;
        for(j=0;j<S.n;j++){ var mx=0; for(i=0;i<r2.T.length;i++) mx=Math.max(mx,Math.abs(r2.Y[i][j])); sc.push(mx||1); }
        var ab=0,rel=0; for(i=0;i<L;i++) for(j=0;j<S.n;j++){ var d=Math.abs(r.Y[i][j]-r2.Y[i][j]); ab=Math.max(ab,d); rel=Math.max(rel,d/sc[j]); } acc={abs:ab,rel:rel,evalsRef:r2.cnt.nf}; }catch(e){ acc={fail:e.message}; } }
    var inv=null; if(o.inv.trim()){ var ia=PE.parse(pre(o.inv)),vals=r.T.map(function(t,i){ S.sc.t=t; for(var q=0;q<S.n;q++) S.sc[S.names[q]]=r.Y[i][q]; return PE.eval(ia,S.sc); }), v0=vals[0],dr=0; vals.forEach(function(v){ dr=Math.max(dr,Math.abs(v-v0)); }); inv={v0:v0,drift:dr,rel:dr/(Math.abs(v0)||1)}; }
    return {S:S,r:r,ms:ms,acc:acc,inv:inv}; }
  /* ---------- plot ---------- */
  function plot(cv,xs,series,labels,xl){ var W=cv.width,H=cv.height,c=cv.getContext('2d'),L=46,Rr=8,Tp=8,Bt=26,i,j,xmin=Infinity,xmax=-Infinity,ymin=Infinity,ymax=-Infinity;
    xs.forEach(function(v){xmin=Math.min(xmin,v);xmax=Math.max(xmax,v);}); series.forEach(function(s){ s.forEach(function(v){ if(isFinite(v)){ymin=Math.min(ymin,v);ymax=Math.max(ymax,v);} }); }); if(!(ymax>ymin)){ymax=ymin+1;} if(!(xmax>xmin)){xmax=xmin+1;}
    var _odeDk=document.documentElement.dataset.theme==='dark'||document.body.getAttribute('data-theme')==='dark'; var pad=(ymax-ymin)*.05; ymin-=pad; ymax+=pad; c.fillStyle=_odeDk?'#171e28':'#fff'; c.fillRect(0,0,W,H); c.strokeStyle=_odeDk?'#334155':'#ccc'; c.fillStyle=_odeDk?'#cbd5e1':'#444'; c.font='10px sans-serif'; c.lineWidth=1;
    for(i=0;i<=4;i++){ var gy=Tp+(H-Tp-Bt)*i/4,gx=L+(W-L-Rr)*i/4; c.beginPath(); c.moveTo(L,gy); c.lineTo(W-Rr,gy); c.stroke(); c.beginPath(); c.moveTo(gx,Tp); c.lineTo(gx,H-Bt); c.stroke(); c.fillText(fm(ymax-(ymax-ymin)*i/4),2,gy+3); c.fillText(fm(xmin+(xmax-xmin)*i/4),gx-14,H-Bt+12); }
    var col=['#3b6fb6','#d62828','#2a9d8f','#e9a800','#8a4fb3','#555']; series.forEach(function(s,q){ c.strokeStyle=col[q%6]; c.lineWidth=1.5; c.beginPath(); var st=false; for(j=0;j<s.length;j++){ if(!isFinite(s[j])){st=false;continue;} var X=L+(xs[j]-xmin)/(xmax-xmin)*(W-L-Rr),Y=H-Bt-(s[j]-ymin)/(ymax-ymin)*(H-Tp-Bt); if(!st){c.moveTo(X,Y);st=true;} else c.lineTo(X,Y); } c.stroke(); c.fillStyle=col[q%6]; c.fillText(labels[q],L+6+q*58,Tp+10); });
    c.fillStyle=_odeDk?'#cbd5e1':'#444'; c.fillText(xl,W/2-10,H-2); }
  function report(o,R){ var S=R.S,r=R.r,row=function(k,v,e){ return '<tr><td style="padding:2px 8px 2px 0;color:#555;white-space:nowrap">'+k+'</td><td style="font:12px Consolas,monospace">'+v+(e?' <span style="color:#777">'+e+'</span>':'')+'</td></tr>'; };
    var mn={rk4:'RK4 (fixed step, '+o.sub+' per output interval)',rk45:'Dormand–Prince RK45 (adaptive)',ros23:'Rosenbrock 2(3) — stiff (adaptive)'}[o.method], L=r.T.length-1;
    var h='<canvas id="odPlot" width="340" height="230" style="width:100%;max-width:340px;border:1px solid #bbb"></canvas><table>'+row('Method',mn)+row('Steps',r.cnt.acc+' accepted'+(o.method==='rk4'?'':', '+r.cnt.rej+' rejected'),'· '+r.cnt.nf+' f-evaluations · '+R.ms+' ms')+
      row('Final t',fm(r.T[L]))+S.names.map(function(nm,i){ return row(esc(dn(nm))+' (final)',fm(r.Y[L][i])); }).join('');
    if(R.acc) h+=row('Accuracy check',R.acc.fail?('⚠ '+esc(R.acc.fail)):('max |Δ| '+fm(R.acc.abs)+', relative to peak '+fm(R.acc.rel)),R.acc.fail?'':'(vs. a run with 1000× tighter tolerance)');
    if(R.inv) h+=row('Invariant',fm(R.inv.v0)+' at start','drift '+fm(R.inv.drift)+' (relative '+fm(R.inv.rel)+')');
    h+='</table>'; if(r.hits.length){ h+='<b>Events ('+r.hits.length+')</b><table>'+r.hits.slice(0,40).map(function(e){ return row('g'+(e.e+1)+(e.stop?' (stop)':''),'t = '+fm(e.t),e.dir+'; '+S.names.slice(0,3).map(function(nm,i){return esc(dn(nm))+'='+fm(e.y[i]);}).join(', ')); }).join('')+'</table>'+(r.hits.length>40?'<div style="font-size:11px;color:#555">first 40 shown</div>':''); }
    return h; }
  function open(){
    var e0=EX.osc, last=open.last||{}, g=function(k,d){return last[k]!==undefined?last[k]:d;}, inp=function(id,v,w){return '<input class="num" id="'+id+'" style="width:'+(w||60)+'px" value="'+esc(v)+'">';}, row='display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:4px 0';
    showPrompt('ODE Solver Pro — RK4 / RK45 / stiff',
      '<label>Example <select class="num" id="odX">'+Object.keys(EX).map(function(k){return '<option value="'+k+'">'+EX[k].n+'</option>';}).join('')+'</select></label>'+
      '<label style="display:block;margin-top:6px">Equations — <code>x\' = …</code>, <code>x\'\' = …</code> (second order), other lines like <code>k = 2</code> are constants; independent variable is <code>t</code><textarea id="odE" rows="6" style="width:96%;font-family:monospace">'+esc(g('eq',e0.eq))+'</textarea></label>'+
      '<div style="'+row+'"><label>Initial values '+inp('odI',g('ic',e0.ic),200)+'</label></div>'+
      '<div style="'+row+'"><label>t from '+inp('odA',g('t0','0'),50)+'</label><label>to '+inp('odB',g('t1',e0.t1),60)+'</label><label>output points '+inp('odN',g('N','500'),55)+'</label></div>'+
      '<div style="'+row+'"><label>Method <select class="num" id="odM"><option value="rk45">RK45 adaptive</option><option value="rk4">RK4 fixed step</option><option value="ros23">Stiff (Rosenbrock 2(3))</option></select></label>'+
      '<label>rel tol '+inp('odR',g('rtol','1e-8'),55)+'</label><label>abs tol '+inp('odT',g('atol','1e-10'),55)+'</label><label>RK4 steps/interval '+inp('odS',g('sub','10'),40)+'</label></div>'+
      '<label>Events — one per line, g(t, y) = 0; prefix <code>stop:</code> to end the run<textarea id="odV" rows="2" style="width:96%;font-family:monospace">'+esc(g('ev',e0.ev))+'</textarea></label>'+
      '<div style="'+row+'"><label>Invariant to monitor '+inp('odK',g('inv',e0.inv),190)+'</label></div>'+
      '<div style="'+row+'"><label>Plot <select class="num" id="odP"><option value="ts">time series</option><option value="ph">phase plane (first two states)</option></select></label><label><input type="checkbox" id="odC" checked> accuracy check</label><label><input type="checkbox" id="odW" checked> write to worksheet</label></div>',
      function(){ var o={eq:$('odE').value,ic:$('odI').value,t0:$('odA').value,t1:$('odB').value,N:$('odN').value,method:$('odM').value,rtol:$('odR').value,atol:$('odT').value,sub:$('odS').value,ev:$('odV').value,inv:$('odK').value,plot:$('odP').value,check:$('odC').checked,w:$('odW').checked};
        open.last=Object.assign({},o); try{
          var sc0={}; o.t0=PE.eval(PE.parse(String(o.t0)),sc0); o.t1=PE.eval(PE.parse(String(o.t1)),sc0); o.N=Math.max(10,Math.min(20000,Math.round(+o.N||500))); o.rtol=+o.rtol||1e-8; o.atol=+o.atol||1e-10; o.sub=Math.max(1,Math.min(1000,Math.round(+o.sub||10)));
          if(!(o.t1!==o.t0)) throw new Error('End time must differ from start time.');
          var R=runAll(o),r=R.r,S=R.S;
          if(o.w){ var defs=[['t',r.T.map(function(v){return v;}),'X']]; S.names.forEach(function(nm,i){ defs.push([dn(nm),r.Y.map(function(q){return q[i];})]); }); H2.addCols(defs); }
          setTimeout(function(){ showPrompt('ODE results',report(o,R),function(){}); setTimeout(function(){ var cv=$('odPlot'); if(!cv||!cv.getContext) return;
            if(o.plot==='ph'&&S.n>1) plot(cv,r.Y.map(function(q){return q[0];}),[r.Y.map(function(q){return q[1];})],[dn(S.names[1])+' vs '+dn(S.names[0])],dn(S.names[0]));
            else plot(cv,r.T,S.names.map(function(nm,i){return r.Y.map(function(q){return q[i];});}),S.names.map(dn),'t'); },20); },0);
          setStatus('ODE solved: '+r.cnt.acc+' steps'+(r.stop?', stopped by an event at t = '+fm(r.stop.t):'')+(R.acc&&!R.acc.fail?', estimated error '+fm(R.acc.rel)+' (relative)':'')); }
        catch(e){ setStatus('ODE solver: '+e.message); } });
    setTimeout(function(){ var s=$('odX'); if(!s) return; $('odM').value=g('method','rk45'); $('odP').value=g('plot','ts'); s.onchange=function(){ var e=EX[s.value]; $('odE').value=e.eq; $('odI').value=e.ic; $('odA').value='0'; $('odB').value=e.t1; $('odM').value=e.m; $('odV').value=e.ev; $('odK').value=e.inv; }; },0);
  }
  window.PSODEPro={open:open,parse:parseSystem,solve:solve,run:runAll};
  R.add('ODE Solver Pro (RK4 / RK45 / stiff, events)…',open);
  try{ if(window.PSX&&PSX.bump) PSX.bump('v136',232,'Step 8/20 — ODE Solver Pro: safe parser (no eval), systems and higher-order equations, fixed-step RK4, adaptive Dormand–Prince RK45, stiff Rosenbrock 2(3), exact landing on output points, event detection with stop, invariant drift, accuracy estimate from a tighter re-run'); }catch(e){}
})();
;
/* ===== PlotStudio step 24 (plan 9/20): Baseline Pro — AsLS, arPLS, airPLS (banded Cholesky, O(N)), ModPoly / IModPoly (Chebyshev basis),
   SNIP clipping, rolling-ball (morphological opening), anchor points (auto or typed; PCHIP / linear / cubic spline); non-uniform X is resampled;
   live preview, noise estimate, over-subtraction check, several columns at once ===== */
(function(){
  var H2=window._psHelpers,PE=window.PSExpr,PC=window.PSCalc,R=window._psAnalysis; if(!H2||!R||!PC) return;
  var $=function(id){return document.getElementById(id);}, esc=function(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');};
  var fm=function(v){ if(!isFinite(v)) return String(v); var a=Math.abs(v); return (a>=1e7||(a<1e-5&&a>0))?v.toExponential(5):String(+v.toPrecision(8)); };
  /* ---------- banded smoother: minimise sum w (y-z)^2 + lam sum (second difference of z)^2 ---------- */
  function whit(y,w,lam){ var n=y.length,i,a0=new Array(n),a1=new Array(n),L0=new Array(n),L1=new Array(n),L2=new Array(n),z=new Array(n),x=new Array(n);
    for(i=0;i<n;i++){ var c0=(i===0||i===n-1)?1:(i===1||i===n-2)?5:6; a0[i]=w[i]+lam*c0; a1[i]=lam*((i===0||i===n-2)?-2:-4); }
    for(i=0;i<n;i++){ var l2=i>=2?lam/L0[i-2]:0, l1=i>=1?(a1[i-1]-(i>=2?l2*L1[i-1]:0))/L0[i-1]:0; L2[i]=l2; L1[i]=l1; var d=a0[i]-l1*l1-l2*l2; if(!(d>0)) throw new Error('Smoother is not positive definite — try a smaller λ.'); L0[i]=Math.sqrt(d); }
    for(i=0;i<n;i++) z[i]=(w[i]*y[i]-(i>=1?L1[i]*z[i-1]:0)-(i>=2?L2[i]*z[i-2]:0))/L0[i];
    for(i=n-1;i>=0;i--) x[i]=(z[i]-(i+1<n?L1[i+1]*x[i+1]:0)-(i+2<n?L2[i+2]*x[i+2]:0))/L0[i];
    return x; }
  /* ---------- polynomial fit in the Chebyshev basis ---------- */
  function polyFit(x,y,deg){ var n=x.length,a=x[0],b=x[n-1],m=deg+1,i,j,k,u=x.map(function(v){return (2*v-a-b)/(b-a);}), T=[];
    for(i=0;i<n;i++){ var r=[1,u[i]]; for(k=2;k<m;k++) r.push(2*u[i]*r[k-1]-r[k-2]); T.push(r.slice(0,m)); }
    var N=[],B=[]; for(j=0;j<m;j++){ N.push(new Array(m).fill(0)); B.push(0); }
    for(i=0;i<n;i++) for(j=0;j<m;j++){ B[j]+=T[i][j]*y[i]; for(k=0;k<=j;k++) N[j][k]+=T[i][j]*T[i][k]; }
    for(j=0;j<m;j++) for(k=j+1;k<m;k++) N[j][k]=N[k][j];
    for(k=0;k<m;k++){ var mx=k; for(i=k+1;i<m;i++) if(Math.abs(N[i][k])>Math.abs(N[mx][k])) mx=i; var t=N[k];N[k]=N[mx];N[mx]=t; var tb=B[k];B[k]=B[mx];B[mx]=tb; if(!N[k][k]) throw new Error('Polynomial fit is singular.');
      for(i=k+1;i<m;i++){ var f=N[i][k]/N[k][k]; for(j=k;j<m;j++) N[i][j]-=f*N[k][j]; B[i]-=f*B[k]; } }
    var c=new Array(m); for(i=m-1;i>=0;i--){ var s=B[i]; for(j=i+1;j<m;j++) s-=N[i][j]*c[j]; c[i]=s/N[i][i]; }
    return T.map(function(r){ var s=0; for(var q=0;q<m;q++) s+=c[q]*r[q]; return s; }); }
  function stdev(a){ var m=0,s=0,i; for(i=0;i<a.length;i++) m+=a[i]; m/=a.length; for(i=0;i<a.length;i++) s+=(a[i]-m)*(a[i]-m); return Math.sqrt(s/Math.max(1,a.length-1)); }
  function median(a){ var s=a.slice().sort(function(p,q){return p-q;}),n=s.length; return n%2?s[(n-1)/2]:(s[n/2-1]+s[n/2])/2; }
  /* ---------- interpolation through anchors ---------- */
  function pchip(X,Y){ var n=X.length,h=[],d=[],m=new Array(n),i; for(i=0;i<n-1;i++){ h.push(X[i+1]-X[i]); d.push((Y[i+1]-Y[i])/h[i]); }
    if(n===2){ m[0]=m[1]=d[0]; } else { for(i=1;i<n-1;i++){ if(d[i-1]*d[i]<=0) m[i]=0; else { var w1=2*h[i]+h[i-1],w2=h[i]+2*h[i-1]; m[i]=(w1+w2)/(w1/d[i-1]+w2/d[i]); } }
      var edge=function(h0,h1,d0,d1){ var q=((2*h0+h1)*d0-h0*d1)/(h0+h1); if(q*d0<=0) return 0; if(d0*d1<=0&&Math.abs(q)>3*Math.abs(d0)) return 3*d0; return q; }; m[0]=edge(h[0],h[1],d[0],d[1]); m[n-1]=edge(h[n-2],h[n-3],d[n-2],d[n-3]); }
    return function(t){ var lo=0,hi=n-2; while(lo<hi){ var k=(lo+hi+1)>>1; if(X[k]<=t) lo=k; else hi=k-1; } var s=(t-X[lo])/h[lo],s2=s*s,s3=s2*s; return (2*s3-3*s2+1)*Y[lo]+(s3-2*s2+s)*h[lo]*m[lo]+(-2*s3+3*s2)*Y[lo+1]+(s3-s2)*h[lo]*m[lo+1]; }; }
  function natSpline(X,Y){ var n=X.length,h=[],al=[0],l=[1],mu=[0],z=[0],c=new Array(n).fill(0),b=[],d=[],i; for(i=0;i<n-1;i++) h.push(X[i+1]-X[i]);
    for(i=1;i<n-1;i++){ al.push(3*((Y[i+1]-Y[i])/h[i]-(Y[i]-Y[i-1])/h[i-1])); l.push(2*(X[i+1]-X[i-1])-h[i-1]*mu[i-1]); mu.push(h[i]/l[i]); z.push((al[i]-h[i-1]*z[i-1])/l[i]); }
    for(i=n-2;i>=0;i--){ c[i]=z[i]-mu[i]*c[i+1]; b[i]=(Y[i+1]-Y[i])/h[i]-h[i]*(c[i+1]+2*c[i])/3; d[i]=(c[i+1]-c[i])/(3*h[i]); }
    return function(t){ var lo=0,hi=n-2; while(lo<hi){ var k=(lo+hi+1)>>1; if(X[k]<=t) lo=k; else hi=k-1; } var s=t-X[lo]; return Y[lo]+b[lo]*s+c[lo]*s*s+d[lo]*s*s*s; }; }
  function linInterp(X,Y){ var n=X.length; return function(t){ var lo=0,hi=n-2; while(lo<hi){ var k=(lo+hi+1)>>1; if(X[k]<=t) lo=k; else hi=k-1; } var s=(t-X[lo])/(X[lo+1]-X[lo]||1); return Y[lo]+s*(Y[lo+1]-Y[lo]); }; }
  function movAvg(a,w){ var n=a.length,o=new Array(n),h=Math.max(0,w>>1),i,s,c,j; for(i=0;i<n;i++){ s=0;c=0; for(j=Math.max(0,i-h);j<=Math.min(n-1,i+h);j++){ s+=a[j];c++; } o[i]=s/c; } return o; }
  /* ---------- the methods (all work on y given on a uniform index grid unless stated) ---------- */
  function asls(y,P){ var n=y.length,w=new Array(n).fill(1),z,it; for(it=0;it<P.iter;it++){ z=whit(y,w,P.lam); var ch=0; for(var i=0;i<n;i++){ var wn=y[i]>z[i]?P.p:1-P.p; if(wn!==w[i]) ch++; w[i]=wn; } if(!ch) {it++;break;} } return {z:z,it:it}; }
  function arpls(y,P){ var n=y.length,w=new Array(n).fill(1),z,it,i; for(it=0;it<P.iter;it++){ z=whit(y,w,P.lam); var d=y.map(function(v,k){return v-z[k];}), dn=d.filter(function(v){return v<0;}); if(dn.length<2) break; var m=dn.reduce(function(a,b){return a+b;},0)/dn.length, s=stdev(dn)||1e-12, wn=d.map(function(v){ var t=2*(v-(2*s-m))/s; return t>500?0:1/(1+Math.exp(t)); }), num=0,den=0; for(i=0;i<n;i++){ num+=(wn[i]-w[i])*(wn[i]-w[i]); den+=w[i]*w[i]; } w=wn; if(Math.sqrt(num/(den||1))<1e-3){it++;break;} } return {z:whit(y,w,P.lam),it:it}; }
  function airpls(y,P){ var n=y.length,w=new Array(n).fill(1),z,it,i,ay=0; for(i=0;i<n;i++) ay+=Math.abs(y[i]);
    for(it=1;it<=P.iter;it++){ z=whit(y,w,P.lam); var s=0,mxn=0; for(i=0;i<n;i++){ var d=y[i]-z[i]; if(d<0){ s+=-d; mxn=Math.max(mxn,-d); } } if(s<0.001*ay||it===P.iter) break;
      for(i=0;i<n;i++){ var d2=y[i]-z[i]; w[i]=d2>=0?0:Math.exp(it*(-d2)/s); } w[0]=Math.exp(it*mxn/s); w[n-1]=w[0]; } return {z:z,it:it}; }
  function modpoly(x,y,P,improved){ var cur=y.slice(),fit,it,prevDev=Infinity,i;
    for(it=0;it<P.iter;it++){ fit=polyFit(x,cur,P.deg);
      if(improved){ var dv=stdev(cur.map(function(v,k){return v-fit[k];})); cur=cur.map(function(v,k){return Math.min(v,fit[k]+dv);}); if(it>0&&Math.abs(dv-prevDev)/(prevDev||1)<0.002){it++;break;} prevDev=dv; }
      else { var dd=0,nn=0,nc=cur.map(function(v,k){return Math.min(v,fit[k]);}); for(i=0;i<y.length;i++){ dd+=Math.abs(nc[i]-cur[i]); nn+=Math.abs(cur[i]); } cur=nc; if(dd/(nn||1)<1e-6){it++;break;} } }
    return {z:fit,it:it}; }
  function snip(y,P){ var n=y.length,i,m,mn=Infinity; for(i=0;i<n;i++) mn=Math.min(mn,y[i]); var v=y.map(function(q){return Math.log(Math.log(Math.sqrt(q-mn+1)+1)+1);});
    for(m=Math.min(P.win,(n>>1)-1);m>=1;m--){ var nv=v.slice(); for(i=m;i<n-m;i++){ var a=(v[i-m]+v[i+m])/2; if(a<nv[i]) nv[i]=a; } v=nv; }
    return {z:v.map(function(q){ var e=Math.exp(Math.exp(q)-1)-1; return e*e-1+mn; }),it:P.win}; }
  function rolling(y,P){ var n=y.length,h=Math.max(1,P.win>>1),i,j,er=new Array(n),op=new Array(n); for(i=0;i<n;i++){ var m=Infinity; for(j=Math.max(0,i-h);j<=Math.min(n-1,i+h);j++) if(y[j]<m) m=y[j]; er[i]=m; }
    for(i=0;i<n;i++){ var M=-Infinity; for(j=Math.max(0,i-h);j<=Math.min(n-1,i+h);j++) if(er[j]>M) M=er[j]; op[i]=M; } return {z:movAvg(op,P.win),it:1}; }
  function anchors(x,y,P){ var n=x.length,X=[],Y=[],i,sm=movAvg(y,Math.max(3,Math.round(n/200)));
    if(P.anchorText.trim()){ P.anchorText.split(/[;,\s]+/).filter(Boolean).forEach(function(s){ var v=parseFloat(s); if(isFinite(v)) X.push(v); }); if(X.length<2) throw new Error('Give at least 2 anchor X positions.'); X.sort(function(a,b){return a-b;});
      Y=X.map(function(v){ var k=0,bd=Infinity; for(i=0;i<n;i++){ var dd=Math.abs(x[i]-v); if(dd<bd){bd=dd;k=i;} } var h=Math.max(1,Math.round(n/400)),s=0,c=0; for(i=Math.max(0,k-h);i<=Math.min(n-1,k+h);i++){ s+=y[i];c++; } return s/c; }); }
    else { var K=Math.max(2,P.anchors),seg=n/K; for(i=0;i<K;i++){ var a=Math.floor(i*seg),b=Math.min(n,Math.floor((i+1)*seg)),k2=a; for(var j=a;j<b;j++) if(sm[j]<sm[k2]) k2=j; X.push(x[k2]); Y.push(sm[k2]); }
      if(X[0]>x[0]){ X.unshift(x[0]); Y.unshift(sm[0]); } if(X[X.length-1]<x[n-1]){ X.push(x[n-1]); Y.push(sm[n-1]); } var cl=[],cy=[]; for(i=0;i<X.length;i++) if(!cl.length||X[i]>cl[cl.length-1]){ cl.push(X[i]); cy.push(Y[i]); } X=cl; Y=cy; }
    var f=P.interp==='linear'?linInterp(X,Y):P.interp==='spline'&&X.length>=3?natSpline(X,Y):(X.length>=2?pchip(X,Y):linInterp(X,Y));
    return {z:x.map(function(v){ return f(Math.min(Math.max(v,X[0]),X[X.length-1])); }),it:X.length,ax:X,ay:Y}; }
  function uniform(x){ var n=x.length,d=(x[n-1]-x[0])/(n-1),mx=0; for(var i=1;i<n;i++) mx=Math.max(mx,Math.abs(x[i]-x[i-1]-d)); return mx<=1e-3*Math.abs(d); }
  function compute(x,y,P){ /* x ascending */
    var n=x.length,onIndex=['asls','arpls','airpls','snip','rolling'].indexOf(P.method)>=0,res,resampled=false;
    if(onIndex&&!uniform(x)){ resampled=true; var xu=[],yu=[],j=0,i; for(i=0;i<n;i++){ var t=x[0]+(x[n-1]-x[0])*i/(n-1); while(j<n-2&&x[j+1]<t) j++; var s=x[j+1]>x[j]?(t-x[j])/(x[j+1]-x[j]):0; xu.push(t); yu.push(y[j]+s*(y[j+1]-y[j])); }
      res=run(xu,yu,P); var f=linInterp(xu,res.z); res.z=x.map(f); }
    else res=run(x,y,P);
    var zr=res.z, z=P.clip?zr.map(function(v,i){return Math.min(v,y[i]);}):zr;
    var c=y.map(function(v,i){return v-z[i];}), cr=y.map(function(v,i){return v-zr[i];}), m=median(cr), sig=1.4826*median(cr.map(function(v){return Math.abs(v-m);}))||1e-300, neg=0,base=0,i2;
    for(i2=0;i2<n;i2++){ if(cr[i2]<-3*sig) neg++; if(Math.abs(cr[i2])<3*sig) base++; }
    return {z:z,c:c,it:res.it,sigma:sig,negFrac:neg/n,baseFrac:base/n,resampled:resampled,ax:res.ax,ay:res.ay}; }
  function run(x,y,P){ switch(P.method){ case 'asls': return asls(y,P); case 'arpls': return arpls(y,P); case 'airpls': return airpls(y,P); case 'modpoly': return modpoly(x,y,P,false); case 'imodpoly': return modpoly(x,y,P,true); case 'snip': return snip(y,P); case 'rolling': return rolling(y,P); default: return anchors(x,y,P); } }
  /* ---------- plot ---------- */
  function plot(cv,x,series,labels){ var W=cv.width,H=cv.height,c=cv.getContext('2d'),L=44,Rr=8,Tp=8,Bt=22,i,xmin=x[0],xmax=x[x.length-1],ymin=Infinity,ymax=-Infinity; series.forEach(function(s){ s.forEach(function(v){ if(isFinite(v)){ymin=Math.min(ymin,v);ymax=Math.max(ymax,v);} }); }); if(!(ymax>ymin)) ymax=ymin+1; var pad=(ymax-ymin)*.05; ymin-=pad; ymax+=pad;
    var dk=document.documentElement.dataset.theme==='dark'||document.body.getAttribute('data-theme')==='dark'; c.fillStyle=dk?'#171e28':'#fff'; c.fillRect(0,0,W,H); c.strokeStyle=dk?'#334155':'#ddd'; c.fillStyle=dk?'#cbd5e1':'#444'; c.font='10px sans-serif'; c.lineWidth=1;
    for(i=0;i<=4;i++){ var gy=Tp+(H-Tp-Bt)*i/4,gx=L+(W-L-Rr)*i/4; c.beginPath(); c.moveTo(L,gy); c.lineTo(W-Rr,gy); c.stroke(); c.fillText(fm(ymax-(ymax-ymin)*i/4),1,gy+3); c.fillText(fm(xmin+(xmax-xmin)*i/4),gx-12,H-Bt+11); }
    var col=['#3b6fb6','#d62828','#2a9d8f'],sx=function(v){return L+(v-xmin)/(xmax-xmin||1)*(W-L-Rr);},sy=function(v){return H-Bt-(v-ymin)/(ymax-ymin)*(H-Tp-Bt);};
    series.forEach(function(s,q){ c.strokeStyle=col[q]; c.lineWidth=q===1?2:1.2; c.beginPath(); s.forEach(function(v,j){ if(j===0) c.moveTo(sx(x[j]),sy(v)); else c.lineTo(sx(x[j]),sy(v)); }); c.stroke(); c.fillStyle=col[q]; c.fillText(labels[q],L+6+q*70,Tp+10); }); }
  window.PSPlotLines=plot;
  /* ---------- dialog ---------- */
  var last={method:'arpls',lam:'5',p:'0.01',iter:'50',deg:'3',win:'40',anchors:'8',anchorText:'',interp:'pchip',clip:true,both:true};
  function params(){ var g=function(id){return $(id).value;}; var nf=function(id,d){var v=parseFloat(g(id));return isFinite(v)?v:d;}; return {method:g('blM'),lam:Math.pow(10,nf('blL',5)),p:Math.min(.5,Math.max(1e-6,nf('blP',.01))),iter:Math.max(1,Math.round(nf('blI',50))),deg:Math.max(0,Math.min(10,Math.round(nf('blD',3)))),win:Math.max(2,Math.round(nf('blW',40))),anchors:Math.max(2,Math.round(nf('blA',8))),anchorText:g('blT'),interp:g('blN'),clip:$('blK').checked}; }
  function sortedData(xi,yi){ var p=H2.xy(yi,xi); if(p.x.length<8) throw new Error('Need at least 8 numeric points.'); var idx=p.x.map(function(_,i){return i;}).sort(function(a,b){return p.x[a]-p.x[b];}); return {x:idx.map(function(i){return p.x[i];}),y:idx.map(function(i){return p.y[i];}),rows:idx.map(function(i){return p.rows[i];})}; }
  function open(){
    var yi0=Math.max(0,H2.cur()),xi0=H2.xcol(yi0),nc=columns.length,g=function(k){return last[k];}, inp=function(id,v,w){return '<input class="num" id="'+id+'" style="width:'+(w||55)+'px" value="'+esc(v)+'">';}, row='display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:4px 0';
    showPrompt('Baseline Pro',
      '<div style="'+row+'"><label>X <select class="num" id="blX">'+H2.opts(xi0,true).replace('value="'+xi0+'"','value="'+xi0+'" selected')+'</select></label><label>Y from <select class="num" id="blY1">'+H2.opts(yi0)+'</select></label><label>to <select class="num" id="blY2">'+H2.opts(yi0)+'</select></label></div>'+
      '<div style="'+row+'"><label>Method <select class="num" id="blM"><option value="arpls">arPLS (asymmetric reweighted, recommended)</option><option value="airpls">airPLS (adaptive)</option><option value="asls">AsLS (Eilers)</option><option value="imodpoly">IModPoly (improved polynomial)</option><option value="modpoly">ModPoly (polynomial)</option><option value="snip">SNIP clipping</option><option value="rolling">Rolling ball (morphological)</option><option value="anchor">Anchor points (spline through valleys)</option></select></label></div>'+
      '<div style="'+row+'"><label title="arPLS, airPLS, AsLS">log10 λ '+inp('blL',g('lam'),40)+'</label><label title="AsLS only">p '+inp('blP',g('p'),50)+'</label><label>iterations '+inp('blI',g('iter'),40)+'</label><label title="polynomials">degree '+inp('blD',g('deg'),35)+'</label><label title="SNIP / rolling ball, in points">window '+inp('blW',g('win'),45)+'</label></div>'+
      '<div style="'+row+'"><label>Anchors (auto) '+inp('blA',g('anchors'),35)+'</label><label>or X positions '+inp('blT',g('anchorText'),120)+'</label><label><select class="num" id="blN"><option value="pchip">PCHIP</option><option value="spline">cubic spline</option><option value="linear">linear</option></select></label></div>'+
      '<div style="font-size:11px;color:#555">Larger λ = stiffer baseline. Too stiff follows nothing; too flexible eats peaks. Use Preview to judge.</div>'+
      '<div style="'+row+'"><button class="num" id="blPv" type="button">Preview</button><button class="num" id="blOnGraph" type="button">〰 Drag Handles on Graph</button><label><input type="checkbox" id="blK"'+(last.clip?' checked':'')+'> keep baseline ≤ data</label><label><input type="checkbox" id="blB"'+(last.both?' checked':'')+'> also write baseline column</label></div>'+
      '<canvas id="blCv" width="340" height="200" style="width:100%;max-width:340px;border:1px solid var(--line,#bbb)"></canvas><div id="blInfo" style="font:11px Consolas,monospace;color:var(--ink,#333);margin-top:4px"></div>',
      function(){ try{ var y1=+$('blY1').value,y2=+$('blY2').value,xi=+$('blX').value,P=params(); last=Object.assign({},last,{method:P.method,lam:$('blL').value,p:$('blP').value,iter:$('blI').value,deg:$('blD').value,win:$('blW').value,anchors:$('blA').value,anchorText:$('blT').value,interp:P.interp,clip:P.clip,both:$('blB').checked});
          var lo=Math.min(y1,y2),hi=Math.max(y1,y2),defs=[],msgs=[],q,rep=[]; for(q=lo;q<=hi;q++){ if(q===xi) continue; var d=sortedData(xi,q),r=compute(d.x,d.y,P),ob=new Array(numRows).fill(''),oc=new Array(numRows).fill(''); d.rows.forEach(function(rw,k){ ob[rw]=r.z[k]; oc[rw]=r.c[k]; });
            defs.push(['BaseCorr('+columns[q].name+')',oc]); if($('blB').checked) defs.push(['Baseline('+columns[q].name+')',ob]); rep.push(columns[q].name+': σ≈'+fm(r.sigma)+', over-subtracted '+(100*r.negFrac).toFixed(1)+'%, baseline points '+(100*r.baseFrac).toFixed(0)+'%'); }
          if(!defs.length) throw new Error('No Y column to process.'); H2.addCols(defs); setStatus('Baseline ('+P.method+') done — '+rep.join(' | ')); }
        catch(e){ setStatus('Baseline: '+e.message); } });
    setTimeout(function(){ if(!$('blM')) return; $('blM').value=last.method; $('blN').value=last.interp;
      var pv=function(){ try{ var P=params(),d=sortedData(+$('blX').value,+$('blY1').value),t0=Date.now(),r=compute(d.x,d.y,P); plot($('blCv'),d.x,[d.y,r.z,r.c],['data','baseline','corrected']);
          $('blInfo').textContent='σ(noise)≈'+fm(r.sigma)+' · over-subtracted '+(100*r.negFrac).toFixed(1)+'% · baseline points '+(100*r.baseFrac).toFixed(0)+'% · '+r.it+' it'+(r.resampled?' · resampled to even X':'')+' · '+(Date.now()-t0)+' ms'; }catch(e){ $('blInfo').textContent='⚠ '+e.message; } };
      if($('blOnGraph')) $('blOnGraph').onclick=function(){ var pm=$('promptModal'); if(pm) pm.classList.remove('show'); var _lv=parseFloat($('blL')?$('blL').value:5); if(window._psPeakBase) window._psPeakBase.open({ tab:'base', method:$('blM')?$('blM').value:'anchor', interp:$('blN')?$('blN').value:'pchip', logLam:isFinite(_lv)?_lv:5 }); };
      $('blPv').onclick=pv; ['blM','blX','blY1','blL','blP','blI','blD','blW','blA','blT','blN','blK'].forEach(function(id){ var el=$(id); if(el) el.onchange=pv; }); pv(); },0);
  }
  window.PSBaseline={compute:compute,whit:whit,polyFit:polyFit,open:open,pchip:pchip};
  R.add('Baseline Pro (arPLS, airPLS, AsLS, polynomial, SNIP, rolling ball, anchors)…',open);
  try{ if(window.PSX&&PSX.bump) PSX.bump('v136',233,'Step 9/20 — Baseline Pro: arPLS / airPLS / AsLS (O(N) banded solver), ModPoly and IModPoly, SNIP, rolling ball, anchor points with PCHIP / spline; non-uniform X resampled; live preview with noise and over-subtraction check; several columns at once'); }catch(e){}
})();
;
/* ===== PlotStudio step 25 (plan 10/20): Peak Integration Pro — baseline from Baseline Pro (or local straight line per peak), peak finding by height and prominence on a
   Whittaker-smoothed curve, boundaries at a % of height or at the valley between overlapping peaks, exact-limit cubic / Simpson / trapezoid area (PSCalc),
   area uncertainty (method spread + noise), parabolic apex, interpolated FWHM, centroid, asymmetry at 10 %, S/N, manual ranges ===== */
(function(){
  var H2=window._psHelpers,PC=window.PSCalc,B=window.PSBaseline,R=window._psAnalysis; if(!H2||!PC||!B||!R) return;
  var $=function(id){return document.getElementById(id);}, esc=function(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');};
  var fm=function(v){ if(!isFinite(v)) return '–'; var a=Math.abs(v); return (a>=1e7||(a<1e-4&&a>0))?v.toExponential(4):String(+v.toPrecision(7)); };
  function median(a){ var s=a.slice().sort(function(p,q){return p-q;}),n=s.length; return n%2?s[(n-1)/2]:(s[n/2-1]+s[n/2])/2; }
  function vertex(x0,y0,x1,y1,x2,y2){ /* apex of the parabola through three points */
    var d1=(y1-y0)/(x1-x0),d2=(y2-y1)/(x2-x1),a=(d2-d1)/(x2-x0); if(!(a<0)) return {x:x1,y:y1}; var b=d1-a*(x0+x1),xv=-b/(2*a); if(xv<x0||xv>x2) return {x:x1,y:y1}; return {x:xv,y:y0+d1*(xv-x0)+a*(xv-x0)*(xv-x1)}; }
  function crossing(x,s,i,j,level){ /* linear interpolation of where s crosses level between indices i and j (adjacent) */ var d=s[j]-s[i]; return d===0?x[i]:x[i]+(level-s[i])/d*(x[j]-x[i]); }
  function analyze(x,y,o){
    var n=x.length,i,j,base={method:o.baseline==='local'?'arpls':o.baseline,lam:Math.pow(10,o.logLam),p:.01,iter:50,deg:3,win:40,anchors:8,anchorText:'',interp:'pchip',clip:false}, res,z;
    if(o.baseline==='none'){ z=new Array(n).fill(0); res={z:z,c:y.slice(),sigma:0}; } else { res=B.compute(x,y,base); z=res.z; }
    var c=y.map(function(v,k){return v-z[k];}), sig=res.sigma; if(o.baseline==='none'){ var m0=median(c); sig=1.4826*median(c.map(function(v){return Math.abs(v-m0);}))||1e-300; }
    if(o.diffNoise){ /* noise from neighbouring points: broad peaks sampled by few points do not count as noise */ var d2=[]; for(i=1;i<n-1;i++) d2.push(Math.abs(y[i-1]-2*y[i]+y[i+1])); sig=1.4826*median(d2)/Math.sqrt(6)||1e-300; }
    var s=o.smooth>0?B.whit(c,new Array(n).fill(1),o.smooth):c.slice(), peaks=[], cand=[];
    var smax=-Infinity; for(i=0;i<n;i++) smax=Math.max(smax,s[i]);
    var thrH=Math.max(o.snr*sig,0), thrP=Math.max(o.snr*sig,o.promPct/100*smax);
    if(o.ranges&&o.ranges.length){ o.ranges.forEach(function(r){ var k=-1,mx=-Infinity; for(i=0;i<n;i++) if(x[i]>=r[0]&&x[i]<=r[1]&&s[i]>mx){mx=s[i];k=i;} if(k>=0){ var a=0,b=n-1; for(i=0;i<n;i++){ if(x[i]>=r[0]){a=i;break;} } for(i=n-1;i>=0;i--){ if(x[i]<=r[1]){b=i;break;} } cand.push({k:k,a:a,b:b}); } }); }
    else{
      for(i=1;i<n-1;i++){ if(!(s[i]>s[i-1]&&s[i]>=s[i+1])||s[i]<thrH) continue; var mnL=s[i],mnR=s[i];
        for(j=i-1;j>=0&&s[j]<=s[i];j--) if(s[j]<mnL) mnL=s[j]; for(j=i+1;j<n&&s[j]<=s[i];j++) if(s[j]<mnR) mnR=s[j];
        var prom=s[i]-Math.max(mnL,mnR); if(prom>=thrP) cand.push({k:i,prom:prom}); }
      cand.forEach(function(p){ var h=s[p.k],level=Math.max(o.levelPct/100*h,1.5*sig),hy=Math.max(2*sig,0.01*h),a=p.k,b=p.k,mn,im;
        mn=s[p.k]; im=p.k; for(j=p.k-1;j>=0;j--){ a=j; if(s[j]<=level) break; if(o.valley){ if(s[j]>mn+hy){ a=im; break; } if(s[j]<mn){mn=s[j];im=j;} } }
        mn=s[p.k]; im=p.k; for(j=p.k+1;j<n;j++){ b=j; if(s[j]<=level) break; if(o.valley){ if(s[j]>mn+hy){ b=im; break; } if(s[j]<mn){mn=s[j];im=j;} } }
        p.a=a; p.b=b; }); }
    var tot=0;
    cand.forEach(function(p,idx){ var k=p.k,a=p.a,b=p.b; if(b<=a+2) return; var xa=x[a],xb=x[b],yy=c,bl='none';
      if(o.baseline==='local'){ var ea=z[a]+(Math.abs(s[a])<=3*sig+0.02*s[k]?s[a]:0), eb=z[b]+(Math.abs(s[b])<=3*sig+0.02*s[k]?s[b]:0); yy=y.map(function(v,q){ return v-(ea+(eb-ea)*(x[q]-xa)/((xb-xa)||1)); }); }
      var A={cubic:PC.area(x,yy,xa,xb,'cubic',bl).area,simpson:PC.area(x,yy,xa,xb,'simpson',bl).area,trapezoid:PC.area(x,yy,xa,xb,'trapezoid',bl).area}, area=A[o.areaMethod];
      var numErr=Math.max(Math.abs(A.cubic-A.simpson),Math.abs(A.cubic-A.trapezoid)*0.1), dx2=0; for(i=a;i<b;i++) dx2+=(x[i+1]-x[i])*(x[i+1]-x[i]); var noiseErr=sig*Math.sqrt(dx2), unc=Math.sqrt(numErr*numErr+noiseErr*noiseErr);
      var ap=(k>0&&k<n-1)?vertex(x[k-1],s[k-1],x[k],s[k],x[k+1],s[k+1]):{x:x[k],y:s[k]}, h=ap.y, half=h/2, L=NaN,Rr=NaN, l10=NaN,r10=NaN;
      for(i=k;i>a;i--) if(s[i-1]<=half){ L=crossing(x,s,i-1,i,half); break; } for(i=k;i<b;i++) if(s[i+1]<=half){ Rr=crossing(x,s,i,i+1,half); break; }
      for(i=k;i>a;i--) if(s[i-1]<=0.1*h){ l10=crossing(x,s,i-1,i,0.1*h); break; } for(i=k;i<b;i++) if(s[i+1]<=0.1*h){ r10=crossing(x,s,i,i+1,0.1*h); break; }
      var fw=Rr-L; if(!isFinite(fw)){ if(isFinite(Rr)) fw=2*(Rr-ap.x); else if(isFinite(L)) fw=2*(ap.x-L); }
      var xs=[],cs=[]; for(i=a;i<=b;i++){ xs.push(x[i]); cs.push(c[i]); } var xc=xs.map(function(v,q){return v*cs[q];}), cen=PC.cumTrapezoid(xs,xc).pop()/(PC.cumTrapezoid(xs,cs).pop()||1);
      peaks.push({n:0,x:ap.x,h:h,fwhm:fw,area:area,unc:unc,a:xa,b:xb,ia:a,ib:b,cen:cen,as10:(r10-ap.x)/(ap.x-l10),sn:h/sig,A:A}); tot+=area; });
    peaks.sort(function(p,q){return p.x-q.x;}); peaks.forEach(function(p,q){ p.n=q+1; p.pct=tot?100*p.area/tot:NaN; });
    return {peaks:peaks,z:z,c:c,s:s,sigma:sig,total:tot}; }
  function plot(cv,x,y,z,peaks){ var W=cv.width,H=cv.height,c=cv.getContext('2d'),L=44,Rr=8,Tp=14,Bt=22,i,xmin=x[0],xmax=x[x.length-1],ymin=Infinity,ymax=-Infinity; y.forEach(function(v,k){ ymin=Math.min(ymin,v,z[k]); ymax=Math.max(ymax,v); }); var pad=(ymax-ymin)*.06; ymin-=pad; ymax+=pad;
    var dk=document.documentElement.dataset.theme==='dark'||document.body.getAttribute('data-theme')==='dark'; var sx=function(v){return L+(v-xmin)/(xmax-xmin||1)*(W-L-Rr);},sy=function(v){return H-Bt-(v-ymin)/(ymax-ymin||1)*(H-Tp-Bt);}; c.fillStyle=dk?'#171e28':'#fff'; c.fillRect(0,0,W,H); c.font='10px sans-serif'; c.fillStyle=dk?'#cbd5e1':'#444'; c.strokeStyle=dk?'#334155':'#ddd';
    for(i=0;i<=4;i++){ var gy=Tp+(H-Tp-Bt)*i/4; c.beginPath(); c.moveTo(L,gy); c.lineTo(W-Rr,gy); c.stroke(); c.fillText(fm(ymax-(ymax-ymin)*i/4),1,gy+3); c.fillText(fm(xmin+(xmax-xmin)*i/4),L+(W-L-Rr)*i/4-12,H-Bt+11); }
    peaks.forEach(function(p){ c.fillStyle='rgba(240,150,40,.35)'; c.beginPath(); c.moveTo(sx(x[p.ia]),sy(z[p.ia])); for(i=p.ia;i<=p.ib;i++) c.lineTo(sx(x[i]),sy(y[i])); for(i=p.ib;i>=p.ia;i--) c.lineTo(sx(x[i]),sy(z[i])); c.closePath(); c.fill(); });
    c.strokeStyle='#3b6fb6'; c.lineWidth=1.2; c.beginPath(); y.forEach(function(v,k){ if(k) c.lineTo(sx(x[k]),sy(v)); else c.moveTo(sx(x[k]),sy(v)); }); c.stroke();
    c.strokeStyle='#d62828'; c.lineWidth=1.6; c.beginPath(); z.forEach(function(v,k){ if(k) c.lineTo(sx(x[k]),sy(v)); else c.moveTo(sx(x[k]),sy(v)); }); c.stroke();
    c.fillStyle=dk?'#e2e8f0':'#222'; peaks.forEach(function(p){ var bi=0,bd=Infinity; for(i=0;i<x.length;i++){ var d=Math.abs(x[i]-p.x); if(d<bd){bd=d;bi=i;} } c.fillText('P'+p.n,sx(p.x)-6,Math.max(Tp-2,sy(y[bi])-4)); }); }
  var last={baseline:'arpls',logLam:'6',snr:'6',promPct:'1',levelPct:'1',smooth:'2',valley:true,area:'cubic',ranges:'',w:true,wb:false};
  function readOpts(){ var rg=[]; $('piR').value.split(/[;\n]+/).forEach(function(t){ var m=/^\s*(-?[\d.eE+-]+)\s*(?:-|to|:|,)\s*(-?[\d.eE+-]+)\s*$/.exec(t); if(m){ var a=+m[1],b=+m[2]; if(isFinite(a)&&isFinite(b)) rg.push([Math.min(a,b),Math.max(a,b)]); } });
    var nf=function(id,d){var v=parseFloat($(id).value);return isFinite(v)?v:d;};
    return {baseline:$('piB').value,logLam:nf('piL',6),snr:nf('piS',6),promPct:nf('piP',0),levelPct:nf('piV',1),smooth:Math.max(0,nf('piM',0)),valley:$('piY').checked,areaMethod:$('piA').value,ranges:rg}; }
  function data(xi,yi){ var p=H2.xy(yi,xi); if(p.x.length<20) throw new Error('Need at least 20 numeric points.'); var idx=p.x.map(function(_,i){return i;}).sort(function(a,b){return p.x[a]-p.x[b];}); return {x:idx.map(function(i){return p.x[i];}),y:idx.map(function(i){return p.y[i];}),rows:idx.map(function(i){return p.rows[i];})}; }
  function table(r){ var h='<table style="border-collapse:collapse;font:11px Consolas,monospace;width:100%"><tr style="background:#eef3f9"><th>#</th><th>centre</th><th>height</th><th>FWHM</th><th>area ± unc</th><th>%</th></tr>';
    r.peaks.slice(0,60).forEach(function(p){ h+='<tr style="border-top:1px solid #ddd"><td>'+p.n+'</td><td>'+fm(p.x)+'</td><td>'+fm(p.h)+'</td><td>'+fm(p.fwhm)+'</td><td>'+fm(p.area)+' ± '+fm(p.unc)+'</td><td>'+(isFinite(p.pct)?p.pct.toFixed(2):'–')+'</td></tr>'; }); return h+'</table>'; }
  function open(){
    var yi0=Math.max(0,H2.cur()),xi0=H2.xcol(yi0),g=function(k){return last[k];}, inp=function(id,v,w){return '<input class="num" id="'+id+'" style="width:'+(w||50)+'px" value="'+esc(v)+'">';}, row='display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:4px 0';
    showPrompt('Peak Integration Pro',
      '<div style="'+row+'"><label>X <select class="num" id="piX">'+H2.opts(xi0,true).replace('value="'+xi0+'"','value="'+xi0+'" selected')+'</select></label><label>Y <select class="num" id="piY0">'+H2.opts(yi0)+'</select></label></div>'+
      '<div style="'+row+'"><label>Baseline <select class="num" id="piB"><option value="arpls">arPLS</option><option value="airpls">airPLS</option><option value="asls">AsLS</option><option value="imodpoly">IModPoly</option><option value="snip">SNIP</option><option value="rolling">rolling ball</option><option value="anchor">anchor points</option><option value="local">straight line under each peak</option><option value="none">none (data already corrected)</option></select></label><label>log10 λ '+inp('piL',g('logLam'),35)+'</label></div>'+
      '<div style="'+row+'"><label>min height (× noise) '+inp('piS',g('snr'),35)+'</label><label>min prominence % of tallest '+inp('piP',g('promPct'),35)+'</label><label>smoothing λ '+inp('piM',g('smooth'),35)+'</label></div>'+
      '<div style="'+row+'"><label>boundary at % of height '+inp('piV',g('levelPct'),35)+'</label><label><input type="checkbox" id="piY"'+(g('valley')?' checked':'')+'> split overlapping peaks at the valley</label></div>'+
      '<div style="'+row+'"><label>Area rule <select class="num" id="piA"><option value="cubic">cubic (exact limits)</option><option value="simpson">Simpson</option><option value="trapezoid">trapezoid</option></select></label></div>'+
      '<label>Manual X ranges instead of auto-detect (e.g. 10-14; 22.5-27) '+inp('piR',g('ranges'),230)+'</label>'+
      '<div style="'+row+'"><label><input type="checkbox" id="piW"'+(g('w')?' checked':'')+'> write peak table to worksheet</label><label><input type="checkbox" id="piWB"'+(g('wb')?' checked':'')+'> write baseline-corrected column</label></div>',
      function(){ try{ var o=readOpts(),xi=+$('piX').value,yi=+$('piY0').value; last={baseline:o.baseline,logLam:$('piL').value,snr:$('piS').value,promPct:$('piP').value,levelPct:$('piV').value,smooth:$('piM').value,valley:o.valley,area:o.areaMethod,ranges:$('piR').value,w:$('piW').checked,wb:$('piWB').checked};
          var d=data(xi,yi),r=analyze(d.x,d.y,o),eased=false; if(!r.peaks.length&&!o.ranges.length){ [{diffNoise:true},{diffNoise:true,snr:Math.min(3,o.snr)},{diffNoise:true,snr:Math.min(3,o.snr),smooth:0,baseline:'none'}].some(function(q){ var t=analyze(d.x,d.y,Object.assign({},o,q)); if(t.peaks.length){ r=t; eased=true; } return eased; }); } if(!r.peaks.length) throw new Error('No peaks found — lower "min height" or "min prominence", or check the baseline.');
          if($('piW').checked){ var pk=r.peaks,col=function(f){return pk.map(f);}; H2.addCols([['Peak #',col(function(p){return p.n;})],['Peak centre',col(function(p){return p.x;})],['Peak height',col(function(p){return p.h;})],['FWHM',col(function(p){return p.fwhm;})],['Peak area',col(function(p){return p.area;})],['Area ± uncertainty',col(function(p){return p.unc;})],['Area %',col(function(p){return p.pct;})],['Left limit',col(function(p){return p.a;})],['Right limit',col(function(p){return p.b;})],['Centroid',col(function(p){return p.cen;})],['Asymmetry (10%)',col(function(p){return p.as10;})],['S/N',col(function(p){return p.sn;})]]); }
          if($('piWB').checked){ var oc=new Array(numRows).fill(''); d.rows.forEach(function(rw,k){ oc[rw]=r.c[k]; }); H2.addCols([['PeakCorr('+columns[yi].name+')',oc]]); }
          setTimeout(function(){ showPrompt('Peak integration results — '+r.peaks.length+' peak(s)','<canvas id="piCv" width="340" height="210" style="width:100%;max-width:340px;border:1px solid #bbb"></canvas><div style="font-size:11px;color:#555;margin:3px 0">Orange = integrated area; red = baseline. Noise σ ≈ '+fm(r.sigma)+'. Total area '+fm(r.total)+'.</div>'+table(r)+'<div style="font-size:11px;color:#555;margin-top:4px">Uncertainty = √(method spread² + noise²). Asymmetry = right/left distance at 10 % height. For overlapped peaks FWHM uses the free side only.</div>',function(){});
            setTimeout(function(){ var cv=$('piCv'); if(cv&&cv.getContext) plot(cv,d.x,d.y,r.z,r.peaks); },20); },0);
          setStatus(r.peaks.length+' peak(s); total area '+fm(r.total)+(eased?'. Your settings found none, so the noise limit or baseline was relaxed; check the plot.':'')); }
        catch(e){ setStatus('Peak integration: '+e.message); } });
    setTimeout(function(){ if(!$('piB')) return; $('piB').value=last.baseline; $('piA').value=last.area; },0);
  }
  window.PSPeakInt={analyze:analyze,open:open};
  R.add('Peak Integration Pro (baseline, boundaries, area, FWHM, centroid)…',open);
  try{ if(window.PSX&&PSX.bump) PSX.bump('v136',234,'Step 10/20 — Peak Integration Pro: Baseline Pro or per-peak straight baseline, prominence-based peak finding, boundaries at % of height or valley split for overlapping peaks, exact-limit cubic / Simpson / trapezoid area with uncertainty, parabolic apex, interpolated FWHM, centroid, asymmetry, S/N, manual ranges, shaded plot'); }catch(e){}
})();

;
/* ===== Step 7/10: Unified On-Graph Peak Picker & Draggable Baseline Anchor Workbench (window._psPeakBase) ===== */
(function(){
  if(window._psPeakBase) return;
  const R = window._psAnalysis;
  const $ = id => document.getElementById(id);
  const esc = s => String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const fmt = v => !isFinite(v) ? '—' : ((Math.abs(v) >= 1e6 || (Math.abs(v) > 0 && Math.abs(v) < 1e-4)) ? v.toExponential(3) : String(+Number(v).toPrecision(5)));

  const st = {
    open: false,
    tab: 'peaks', // peaks | base
    seriesIdx: 0,
    clickAdd: false,
    base: {
      enabled: false,
      method: 'anchor', // anchor | arpls | airpls | asls | imodpoly | snip | rolling
      interp: 'pchip',  // pchip | spline | linear
      logLam: 5,
      nAnchors: 7,
      snapY: true,
      showCorrected: false,
      anchors: [],      // [{ x, y }]
      gridX: [],
      gridZ: [],
      sigma: NaN,
      negFrac: NaN,
      baseFrac: NaN
    },
    peaks: {
      shape: 'gauss',     // gauss | lorentz | pvoigt | emg
      seedMode: 'second_deriv',
      promPct: 5,
      nAuto: 3,
      negative: false,
      subtractBase: true,
      showComps: true,
      items: [],          // [{ x, h, w, xc, fwhm, area, pct }]
      fitRes: null
    },
    drag: null,           // { kind:'anchor'|'peak', idx }
    hover: null,          // { kind, idx }
    lastCurve: null       // cached [{ x, y, r }]
  };

  let hud = null, bound = null, suppressClickUntil = 0;

  function relPos(ch, ev){
    const r = ch.canvas.getBoundingClientRect();
    const kx = r.width ? ch.canvas.width / r.width : 1, ky = r.height ? ch.canvas.height / r.height : 1;
    const dpr = ch.currentDevicePixelRatio || 1;
    return { x: (ev.clientX - r.left) * (kx / dpr), y: (ev.clientY - r.top) * (ky / dpr) };
  }

  function getSeriesData(){
    const cols = window.columns || [];
    const ex = window._excludedRowIndices;
    const ySel = typeof document !== 'undefined' ? [...document.querySelectorAll('.ycheck:checked')].map(c => +c.value).filter(i => cols[i]) : [];
    const yi = (ySel[st.seriesIdx] !== undefined) ? ySel[st.seriesIdx] : (ySel[0] !== undefined ? ySel[0] : cols.findIndex(c => c && c.type === 'Y'));
    if(yi < 0 || !cols[yi]) return null;
    const xi = typeof window.getXColForY === 'function' ? window.getXColForY(yi) : cols.findIndex(c => c && c.type === 'X');
    const pts = [];
    const nR = typeof window.numRows === 'number' ? window.numRows : cols[yi].values.length;
    for(let r = 0; r < nR; r++){
      if(ex && ex.has && ex.has(r)) continue;
      const yv = parseFloat(cols[yi].values[r]);
      if(!isFinite(yv)) continue;
      const xv = (xi >= 0 && cols[xi]) ? parseFloat(cols[xi].values[r]) : (r + 1);
      if(!isFinite(xv)) continue;
      pts.push({ x: xv, y: yv, r });
    }
    pts.sort((a, b) => a.x - b.x);
    if(pts.length < 3) return null;
    return { yi, xi, colName: cols[yi].longName || cols[yi].name, pts, xs: pts.map(p=>p.x), ys: pts.map(p=>p.y) };
  }

  function interpBaselineAt(x){
    const gx = st.base.gridX, gz = st.base.gridZ;
    if(!st.base.enabled || !gx.length || gx.length !== gz.length) return 0;
    if(x <= gx[0]) return gz[0];
    if(x >= gx[gx.length - 1]) return gz[gx.length - 1];
    let lo = 0, hi = gx.length - 2;
    while(lo < hi){
      const mid = (lo + hi + 1) >> 1;
      if(gx[mid] <= x) lo = mid; else hi = mid - 1;
    }
    const dx = gx[lo + 1] - gx[lo];
    const t = dx > 0 ? (x - gx[lo]) / dx : 0;
    return gz[lo] + t * (gz[lo + 1] - gz[lo]);
  }

  function interpAnchors(xs, anchors, interp){
    if(anchors.length < 2) return xs.map(() => anchors[0] ? anchors[0].y : 0);
    const ax = [], ay = [];
    anchors.slice().sort((a,b) => a.x - b.x).forEach(a => {
      if(!ax.length || a.x > ax[ax.length - 1] + 1e-12){ ax.push(a.x); ay.push(a.y); }
    });
    if(ax.length < 2) return xs.map(() => ay[0] || 0);
    const B = window.PSBaseline;
    let fn = null;
    if(interp === 'pchip' && B && B.pchip && ax.length >= 2) fn = B.pchip(ax, ay);
    else if(interp === 'spline' && ax.length >= 3){
      // Natural cubic spline helper
      const n = ax.length, h = [], al = [0], l = [1], mu = [0], z = [0], c = new Array(n).fill(0), b = [], d = [];
      for(let i=0;i<n-1;i++) h.push(ax[i+1] - ax[i]);
      for(let i=1;i<n-1;i++){
        al.push(3 * ((ay[i+1]-ay[i])/h[i] - (ay[i]-ay[i-1])/h[i-1]));
        l.push(2 * (ax[i+1]-ax[i-1]) - h[i-1]*mu[i-1]);
        mu.push(h[i]/l[i]);
        z.push((al[i] - h[i-1]*z[i-1])/l[i]);
      }
      for(let i=n-2;i>=0;i--){ c[i]=z[i]-mu[i]*c[i+1]; b[i]=(ay[i+1]-ay[i])/h[i]-h[i]*(c[i+1]+2*c[i])/3; d[i]=(c[i+1]-c[i])/(3*h[i]); }
      fn = t => {
        const tc = Math.min(Math.max(t, ax[0]), ax[n-1]);
        let lo = 0, hi = n - 2;
        while(lo < hi){ const k = (lo+hi+1)>>1; if(ax[k]<=tc) lo=k; else hi=k-1; }
        const s = tc - ax[lo];
        return ay[lo] + b[lo]*s + c[lo]*s*s + d[lo]*s*s*s;
      };
    }
    if(!fn){
      fn = t => {
        const tc = Math.min(Math.max(t, ax[0]), ax[ax.length - 1]);
        let lo = 0, hi = ax.length - 2;
        while(lo < hi){ const k = (lo+hi+1)>>1; if(ax[k]<=tc) lo=k; else hi=k-1; }
        const s = (tc - ax[lo]) / ((ax[lo+1]-ax[lo]) || 1);
        return ay[lo] + s * (ay[lo+1] - ay[lo]);
      };
    }
    return xs.map(x => fn(Math.min(Math.max(x, ax[0]), ax[ax.length - 1])));
  }

  function recomputeBaseline(reseedAnchors){
    const sd = getSeriesData();
    st.lastCurve = sd;
    if(!sd || !window.PSBaseline) return;
    const xs = sd.xs, ys = sd.ys, n = xs.length;
    st.base.enabled = true;
    if(st.base.method === 'anchor'){
      if(reseedAnchors || st.base.anchors.length < 2){
        const r = window.PSBaseline.compute(xs, ys, {
          method: 'anchor', anchors: Math.max(2, Math.min(24, +st.base.nAnchors || 7)),
          anchorText: '', interp: st.base.interp || 'pchip', clip: false, lam: 1e5, p: 0.01, iter: 50, deg: 3, win: 30
        });
        st.base.anchors = (r.ax || []).map((x, i) => ({ x, y: r.ay[i] }));
      }
      const z = interpAnchors(xs, st.base.anchors, st.base.interp);
      st.base.gridX = xs.slice();
      st.base.gridZ = z;
    } else {
      const r = window.PSBaseline.compute(xs, ys, {
        method: st.base.method, lam: Math.pow(10, +st.base.logLam || 5),
        p: 0.01, iter: 50, deg: 3, win: Math.max(3, Math.round(n / 8)), anchors: 7, anchorText: '', interp: 'pchip', clip: false
      });
      st.base.gridX = xs.slice();
      st.base.gridZ = r.z.slice();
    }
    // Recompute noise & over-subtraction metrics
    const diff = ys.map((y, i) => y - (st.base.gridZ[i] || 0)).sort((a,b)=>a-b);
    const med = diff[Math.floor(diff.length / 2)] || 0;
    const absDev = diff.map(v => Math.abs(v - med)).sort((a,b)=>a-b);
    const sig = 1.4826 * (absDev[Math.floor(absDev.length / 2)] || 0) || 1e-12;
    let neg = 0, baseCnt = 0;
    for(let i = 0; i < n; i++){
      const c = ys[i] - (st.base.gridZ[i] || 0);
      if(c < -3 * sig) neg++;
      if(Math.abs(c) < 3 * sig) baseCnt++;
    }
    st.base.sigma = sig;
    st.base.negFrac = neg / n;
    st.base.baseFrac = baseCnt / n;
    // Update picked peak heights above new baseline
    if(st.peaks.items.length){
      st.peaks.items.forEach(p => {
        const nearest = nearestDataAtX(sd, p.x);
        if(nearest){
          const bz = interpBaselineAt(p.x);
          p.h = st.peaks.negative ? (bz - nearest.y) : (nearest.y - bz);
        }
      });
    }
  }

  function nearestDataAtX(sd, xVal){
    if(!sd || !sd.pts.length) return null;
    const pts = sd.pts;
    let lo = 0, hi = pts.length - 1;
    while(lo < hi){
      const m = (lo + hi) >> 1;
      if(pts[m].x < xVal) lo = m + 1; else hi = m;
    }
    const cand = [pts[Math.max(0, lo - 1)], pts[lo]];
    return cand[0] && Math.abs(cand[0].x - xVal) <= Math.abs(cand[1].x - xVal) ? cand[0] : cand[1];
  }

  function measureLocalPeak(sd, xClick){
    const xs = sd.xs, ys = sd.ys, n = xs.length;
    const xr = (xs[n - 1] - xs[0]) || 1;
    const bzFn = x => (st.base.enabled && st.peaks.subtractBase) ? interpBaselineAt(x) : __psMin(ys);
    const cy = ys.map((y, i) => (st.peaks.negative ? (bzFn(xs[i]) - y) : (y - bzFn(xs[i]))));
    // Snap to strongest local extremum within +-4% X window
    const win = xr * 0.04;
    let bestI = 0, bestDist = Infinity;
    for(let i = 0; i < n; i++){ const d = Math.abs(xs[i] - xClick); if(d < bestDist){ bestDist = d; bestI = i; } }
    let peakI = bestI;
    for(let i = 1; i < n - 1; i++){
      if(Math.abs(xs[i] - xClick) <= win && cy[i] >= cy[i-1] && cy[i] >= cy[i+1] && cy[i] > cy[peakI]) peakI = i;
    }
    const x0 = xs[peakI], h = Math.max(1e-12, cy[peakI]);
    const half = h * 0.5;
    let xL = x0 - xr * 0.03, xR = x0 + xr * 0.03;
    for(let i = peakI; i > 0; i--){
      if(cy[i-1] <= half){ xL = xs[i-1] + (xs[i]-xs[i-1])*(half-cy[i-1])/((cy[i]-cy[i-1])||1); break; }
    }
    for(let i = peakI; i < n - 1; i++){
      if(cy[i+1] <= half){ xR = xs[i] + (xs[i+1]-xs[i])*(cy[i]-half)/((cy[i]-cy[i+1])||1); break; }
    }
    const fwhm = Math.max(xr * 0.01, Math.min(xr * 0.5, xR - xL));
    const area = st.peaks.shape === 'lorentz' ? (h * fwhm * Math.PI / 2) : (h * fwhm * 1.064467);
    return { x: x0, xc: x0, h, w: fwhm, fwhm, area, pct: NaN, fitted: false };
  }

  function refreshPeakAreas(){
    let tot = 0;
    st.peaks.items.forEach(p => {
      if(!p.fitted) p.area = st.peaks.shape === 'lorentz' ? (Math.abs(p.h) * (p.fwhm||1) * Math.PI / 2) : (Math.abs(p.h) * (p.fwhm||1) * 1.064467);
      tot += Math.abs(p.area || 0);
    });
    st.peaks.items.forEach(p => { p.pct = tot > 0 ? 100 * Math.abs(p.area || 0) / tot : NaN; });
  }

  function autoFindPeaks(){
    const sd = getSeriesData();
    st.lastCurve = sd;
    if(!sd){ window.setStatus && setStatus('Plot a numeric X/Y series first.'); return; }
    const ysCorr = sd.ys.map((y, i) => (st.base.enabled && st.peaks.subtractBase) ? (y - interpBaselineAt(sd.xs[i])) : y);
    const nWant = Math.max(1, Math.min(8, +st.peaks.nAuto || 3));
    const sgnY = st.peaks.negative ? ysCorr.map(v => -v) : ysCorr;
    let found = [];
    if(st.peaks.seedMode === 'second_deriv' && window.PS_NLFIT_PRO && PS_NLFIT_PRO.findHiddenPeaks){
      found = PS_NLFIT_PRO.findHiddenPeaks(sd.xs, sgnY, nWant, 'second_deriv') || [];
    } else if(window.PSX && PSX.mpFindPeaks){
      found = PSX.mpFindPeaks(sd.xs, sgnY, nWant) || [];
    } else {
      const xr = (sd.xs[sd.xs.length - 1] - sd.xs[0]) || 1;
      for(let i = 1; i < sgnY.length - 1; i++){
        if(sgnY[i] > sgnY[i-1] && sgnY[i] >= sgnY[i+1]) found.push({ x: sd.xs[i], h: sgnY[i], w: xr / 12 });
      }
      found.sort((a,b)=>b.h - a.h);
      found = found.slice(0, nWant);
    }
    const items = found.map(q => {
      const m = measureLocalPeak(sd, q.x);
      return { x: q.x, xc: q.x, h: isFinite(q.h) ? q.h : m.h, w: Math.max(1e-9, q.w || m.w), fwhm: Math.max(1e-9, q.w || m.w), area: m.area, pct: NaN, fitted: false };
    }).sort((a,b)=>a.x - b.x);
    st.peaks.items = items;
    st.peaks.fitRes = null;
    refreshPeakAreas();
    syncLegacyMarks();
    refreshHud();
    redraw();
    window.setStatus && setStatus('Found ' + items.length + ' peak(s) — drag handles or click Fit Peaks.');
  }

  function fitPickedPeaks(){
    const sd = getSeriesData();
    st.lastCurve = sd;
    if(!sd || !window.PS_NLFIT_PRO || !PS_NLFIT_PRO.fitMultiPeakPro){
      window.setStatus && setStatus('NLFit Pro peak engine unavailable.'); return;
    }
    if(!st.peaks.items.length) autoFindPeaks();
    if(!st.peaks.items.length) return;
    const subBase = st.base.enabled && st.peaks.subtractBase;
    const fitYs = subBase ? sd.ys.map((y, i) => y - interpBaselineAt(sd.xs[i])) : sd.ys.slice();
    const seeds = st.peaks.items.map(p => ({ x: p.x, h: Math.max(1e-9, Math.abs(p.h)), w: Math.max(1e-9, p.w || p.fwhm) }));
    try{
      const res = PS_NLFIT_PRO.fitMultiPeakPro(sd.xs, fitYs, {
        shape: st.peaks.shape || 'gauss',
        baseline: subBase ? 'none' : 'const',
        n: seeds.length,
        seeds,
        negative: !!st.peaks.negative
      });
      st.peaks.fitRes = Object.assign({}, res, { subBase });
      st.peaks.items = res.peaks.map(pk => ({
        x: pk.xc, xc: pk.xc, h: Math.abs(pk.height), w: pk.fwhm, fwhm: pk.fwhm,
        area: pk.area, pct: pk.pct, seXc: pk.seXc, seW: pk.seW, fitted: true, compIdx: pk.idx
      }));
      // Plot total + components onto chart & feed synced Residuals Dock!
      attachPeakFitDatasets(st.peaks.fitRes, subBase, sd, true);
      syncLegacyMarks();
      refreshHud();
      redraw();
      window.setStatus && setStatus('Deconvolved ' + res.nPk + ' ' + res.shape + ' peak(s), R² = ' + res.r2.toFixed(4));
    } catch(err){
      window.setStatus && setStatus('Peak fit: ' + err.message);
    }
  }

  function attachPeakFitDatasets(res, subBase, sd, updateResid){
    if(!res || !window.chart || !chart.data || !chart.scales || !chart.scales.x || chart.scales.x.type === 'category') return;
    chart.data.datasets = chart.data.datasets.filter(d => !d._psMP && !d._psNlFit && !d._isTrend);
    const bz = x => subBase ? interpBaselineAt(x) : res.evalBase(x);
    const evalFull = x => (subBase ? interpBaselineAt(x) : 0) + res.evalTotal(x);
    const gridN = 300;
    const gridX = Array.from({length: gridN}, (_, i) => res.xmin + (res.xmax - res.xmin) * i / (gridN - 1));
    chart.data.datasets.push({
      type: 'line', label: res.shape.toUpperCase() + ' Peak Total (R²=' + res.r2.toFixed(4) + ')',
      data: gridX.map(x => ({ x, y: evalFull(x) })), borderColor: '#dc2626', borderWidth: 2.3,
      pointRadius: 0, fill: false, _isDynamicFit: true, _fitFn: evalFull, _fitN: 300, _psMP: true
    });
    const COL = ['#2b7a3d','#c0592b','#6a3d9a','#1f78b4','#b8860b','#d6336c'];
    res.peaks.forEach((pk, i) => {
      const cf = x => bz(x) + res.evalComp(pk.idx, x);
      chart.data.datasets.push({
        type: 'line', label: 'Peak ' + (i + 1) + ' (' + pk.pct.toFixed(1) + '%)',
        data: gridX.map(x => ({ x, y: cf(x) })), borderColor: COL[i % COL.length], borderWidth: 1.5,
        borderDash: [5, 3], pointRadius: 0, fill: false, _isDynamicFit: true, _fitFn: cf, _fitN: 240, _psMP: true
      });
    });
    chart.update(updateResid ? undefined : 'none');
    if(updateResid && sd){
      window._lastFit = {
        xs: sd.xs, ys: sd.ys, ws: null, weightMode: 'none', weightLabel: 'Peaks',
        rowIndices: sd.pts.map(p => p.r), predictFn: evalFull, type: 'multipeak_' + res.shape,
        modelLabel: res.shape.toUpperCase() + ' x' + res.nPk,
        r2: res.r2, paramNames: ['nPk'], params: [res.nPk], se: [NaN], fixed: [false],
        kFree: res.q ? res.q.length : res.nPk * 3,
        stats: { r2: res.r2, rmse: res.rmse, ssRes: res.sse }
      };
      if(typeof window.psRenderInlineResiduals === 'function') window.psRenderInlineResiduals(window._lastFit);
    }
  }

  function writePeaksToSheet(){
    const H2 = window._psHelpers;
    if(!H2 || typeof H2.addCols !== 'function'){ window.setStatus && setStatus('Worksheet helper unavailable.'); return; }
    if(!st.peaks.items.length){ window.setStatus && setStatus('No picked peaks to write.'); return; }
    const pk = st.peaks.items;
    const cols = [
      ['Peak_No', pk.map((_, i) => i + 1)],
      ['Peak_Xc', pk.map(p => p.xc)],
      ['Peak_Height', pk.map(p => p.h)],
      ['Peak_FWHM', pk.map(p => p.fwhm)],
      ['Peak_Area', pk.map(p => p.area)],
      ['Peak_Pct', pk.map(p => p.pct)]
    ];
    H2.addCols(cols, 'Wrote ' + pk.length + ' peak(s) to worksheet.');
  }

  function writeBaselineToSheet(){
    const sd = getSeriesData();
    const H2 = window._psHelpers;
    if(!sd || !H2 || typeof H2.addCols !== 'function'){ window.setStatus && setStatus('Plot a numeric series first.'); return; }
    recomputeBaseline(false);
    const nR = typeof window.numRows === 'number' ? window.numRows : sd.pts.length;
    const corr = new Array(nR).fill('');
    const baseCol = new Array(nR).fill('');
    sd.pts.forEach((pt, i) => {
      const z = st.base.gridZ[i] || 0;
      baseCol[pt.r] = z;
      corr[pt.r] = pt.y - z;
    });
    const nm = (window.columns && columns[sd.yi]) ? columns[sd.yi].name : 'Y';
    H2.addCols([['BaseCorr(' + nm + ')', corr], ['Baseline(' + nm + ')', baseCol]], 'Baseline (' + st.base.method + ') & corrected column added to worksheet.');
  }

  function syncLegacyMarks(){
    const sd = getSeriesData();
    if(!sd || !st.peaks.items.length){ window._psPeakMarks = null; return; }
    window._psPeakMarks = {
      pts: st.peaks.items.map(p => {
        const bz = (st.base.enabled && st.peaks.subtractBase) ? interpBaselineAt(p.x) : 0;
        const yPlot = bz + (st.peaks.negative ? -Math.abs(p.h) : Math.abs(p.h));
        return { x: p.x, y: isFinite(yPlot) ? yPlot : (nearestDataAtX(sd, p.x)?.y || 0) };
      })
    };
  }

  function addPeakAtData(x, y){
    const sd = getSeriesData();
    st.lastCurve = sd;
    if(!sd) return;
    const m = measureLocalPeak(sd, x);
    st.peaks.items.push(m);
    st.peaks.items.sort((a,b)=>a.x - b.x);
    st.peaks.fitRes = null;
    refreshPeakAreas();
    syncLegacyMarks();
    refreshHud();
    redraw();
    window.setStatus && setStatus('Added peak seed at X = ' + fmt(m.x) + ' (total ' + st.peaks.items.length + ').');
  }

  function addAnchorAtData(x, y){
    const sd = getSeriesData();
    st.lastCurve = sd;
    if(!sd) return;
    st.base.enabled = true;
    st.base.method = 'anchor';
    if(st.base.anchors.length < 2) recomputeBaseline(true);
    let ay = y;
    if(st.base.snapY){ const pt = nearestDataAtX(sd, x); if(pt) ay = pt.y; }
    st.base.anchors.push({ x, y: ay });
    st.base.anchors.sort((a,b)=>a.x - b.x);
    recomputeBaseline(false);
    refreshHud();
    redraw();
    window.setStatus && setStatus('Added baseline anchor at (' + fmt(x) + ', ' + fmt(ay) + ').');
  }

  function getHandleCoords(ch){
    const handles = [];
    if(!ch || !ch.scales || !ch.scales.x || !ch.scales.y || ch.scales.x.type === 'category' || !ch.chartArea) return handles;
    const xs = ch.scales.x, ys = ch.scales.y, ca = ch.chartArea;
    if(st.tab === 'base' && st.base.enabled && st.base.method === 'anchor'){
      st.base.anchors.forEach((a, idx) => {
        const px = xs.getPixelForValue(a.x), py = ys.getPixelForValue(a.y);
        if(isFinite(px) && isFinite(py) && px >= ca.left - 8 && px <= ca.right + 8 && py >= ca.top - 8 && py <= ca.bottom + 8){
          handles.push({ kind: 'anchor', idx, px, py });
        }
      });
    }
    if(st.tab === 'peaks'){
      const sd = st.lastCurve || getSeriesData();
      const minY = sd ? __psMin(sd.ys) : 0;
      st.peaks.items.forEach((p, idx) => {
        const bz = (st.base.enabled && st.peaks.subtractBase) ? interpBaselineAt(p.x) : minY;
        const yApex = bz + (st.peaks.negative ? -Math.abs(p.h) : Math.abs(p.h));
        const px = xs.getPixelForValue(p.x), py = ys.getPixelForValue(yApex);
        if(isFinite(px) && isFinite(py) && px >= ca.left - 8 && px <= ca.right + 8 && py >= ca.top - 18 && py <= ca.bottom + 8){
          handles.push({ kind: 'peak', idx, px, py: Math.max(ca.top + 8, py - 8) });
        }
      });
    }
    return handles;
  }

  function hitTestHandle(px, py){
    const ch = window.chart; if(!ch) return null;
    const hs = getHandleCoords(ch);
    let best = null, bd = 12;
    hs.forEach(h => {
      const d = Math.hypot(h.px - px, h.py - py);
      if(d <= bd){ bd = d; best = h; }
    });
    return best;
  }

  function bind(){
    const cv = $('mainChart');
    if(!cv || bound === cv) return;
    if(bound){
      bound.removeEventListener('mousedown', md);
      bound.removeEventListener('mousemove', mv);
      bound.removeEventListener('click', ck);
    }
    bound = cv;
    cv.addEventListener('mousedown', md);
    cv.addEventListener('mousemove', mv);
    cv.addEventListener('click', ck);
  }

  window.addEventListener('mouseup', () => {
    if(st.drag){
      st.drag = null;
      suppressClickUntil = Date.now() + 180;
      const cv = $('mainChart'); if(cv) cv.style.cursor = st.clickAdd ? 'crosshair' : '';
      refreshHud();
    }
  });

  window.addEventListener('keydown', e => {
    if(!st.open && !st.clickAdd) return;
    const tag = (document.activeElement && document.activeElement.tagName) || '';
    if(/^(INPUT|TEXTAREA|SELECT)$/.test(tag)) return;
    if(e.key === 'Escape'){
      if(st.clickAdd){
        st.clickAdd = false;
        if(window._psTool === 'peakpick' && window._psSetTool) window._psSetTool(null);
        refreshHud(); redraw();
      } else if(st.open){
        close();
      }
    }
  });

  function md(e){
    if(!window.chart || e.button !== 0) return;
    const p = relPos(window.chart, e);
    const h = hitTestHandle(p.x, p.y);
    if(!h) return;
    if(e.altKey){
      e.preventDefault(); e.stopPropagation();
      if(h.kind === 'anchor' && st.base.anchors.length > 2){
        st.base.anchors.splice(h.idx, 1);
        recomputeBaseline(false);
      } else if(h.kind === 'peak'){
        st.peaks.items.splice(h.idx, 1);
        st.peaks.fitRes = null; refreshPeakAreas(); syncLegacyMarks();
      }
      suppressClickUntil = Date.now() + 180;
      refreshHud(); redraw();
      return;
    }
    st.drag = { kind: h.kind, idx: h.idx };
    e.preventDefault(); e.stopPropagation();
    const cv = $('mainChart'); if(cv) cv.style.cursor = 'grabbing';
  }

  function mv(e){
    if(!window.chart) return;
    const ch = window.chart, xs = ch.scales && ch.scales.x, ys = ch.scales && ch.scales.y;
    if(!xs || !ys || xs.type === 'category') return;
    const p = relPos(ch, e);
    if(st.drag){
      const xVal = xs.getValueForPixel(p.x), yVal = ys.getValueForPixel(p.y);
      if(!isFinite(xVal) || !isFinite(yVal)) return;
      const sd = st.lastCurve || getSeriesData();
      if(st.drag.kind === 'anchor' && st.base.anchors[st.drag.idx]){
        const anc = st.base.anchors, i = st.drag.idx;
        const loX = i > 0 ? anc[i-1].x + 1e-9 : (sd ? sd.xs[0] : -Infinity);
        const hiX = i < anc.length - 1 ? anc[i+1].x - 1e-9 : (sd ? sd.xs[sd.xs.length - 1] : Infinity);
        const nx = Math.max(loX, Math.min(hiX, xVal));
        let ny = yVal;
        if(st.base.snapY && sd && !e.shiftKey){
          const pt = nearestDataAtX(sd, nx);
          if(pt) ny = pt.y;
        }
        anc[i].x = nx; anc[i].y = ny;
        recomputeBaseline(false);
        refreshHud(); redraw();
      } else if(st.drag.kind === 'peak' && st.peaks.items[st.drag.idx]){
        const pk = st.peaks.items[st.drag.idx];
        pk.x = xVal; pk.xc = xVal; pk.fitted = false; st.peaks.fitRes = null;
        const bz = (st.base.enabled && st.peaks.subtractBase) ? interpBaselineAt(xVal) : (sd ? __psMin(sd.ys) : 0);
        const pt = sd ? nearestDataAtX(sd, xVal) : null;
        pk.h = Math.max(1e-9, Math.abs((pt && st.base.snapY && !e.shiftKey ? pt.y : yVal) - bz));
        refreshPeakAreas(); syncLegacyMarks();
        refreshHud(); redraw();
      }
      return;
    }
    const h = hitTestHandle(p.x, p.y);
    const prevKey = st.hover ? (st.hover.kind + ':' + st.hover.idx) : '';
    const nextKey = h ? (h.kind + ':' + h.idx) : '';
    st.hover = h ? { kind: h.kind, idx: h.idx } : null;
    const cv = $('mainChart');
    if(cv && (h || !window._psTool || window._psTool === 'peakpick')){
      cv.style.cursor = h ? 'grab' : (st.clickAdd ? 'crosshair' : '');
    }
    if(prevKey !== nextKey) redraw();
  }

  function ck(e){
    if(!st.open || !st.clickAdd || !window.chart) return;
    if(Date.now() < suppressClickUntil) return;
    if(window._psTool && window._psTool !== 'peakpick') return;
    const ch = window.chart, xs = ch.scales && ch.scales.x, ys = ch.scales && ch.scales.y, ca = ch.chartArea;
    if(!xs || !ys || !ca || xs.type === 'category') return;
    const p = relPos(ch, e);
    if(p.x < ca.left || p.x > ca.right || p.y < ca.top || p.y > ca.bottom) return;
    if(hitTestHandle(p.x, p.y)) return;
    const xVal = xs.getValueForPixel(p.x), yVal = ys.getValueForPixel(p.y);
    if(!isFinite(xVal) || !isFinite(yVal)) return;
    if(st.tab === 'base') addAnchorAtData(xVal, yVal);
    else addPeakAtData(xVal, yVal);
  }

  function redraw(){ try{ if(window.chart) chart.draw(); }catch(_){} }

  function ensureHud(){
    if(hud) return hud;
    hud = document.createElement('div');
    hud.id = 'psPeakBaseHud';
    hud.innerHTML =
      '<div id="psPBHead"><span>⛰ Peak Picker &amp; Baseline</span><button type="button" id="psPBClose" title="Close (Esc)">✕</button></div>' +
      '<div id="psPBTabs">' +
        '<button type="button" class="ps-pb-tab active" data-tab="peaks">⛰ Peak Picker</button>' +
        '<button type="button" class="ps-pb-tab" data-tab="base">〰 Baseline Handles</button>' +
      '</div>' +
      '<div id="psPBBody"></div>';
    document.body.appendChild(hud);
    $('psPBClose').onclick = () => close();
    hud.querySelectorAll('.ps-pb-tab').forEach(btn => {
      btn.onclick = () => {
        st.tab = btn.dataset.tab || 'peaks';
        if(st.tab === 'base' && !st.base.enabled) recomputeBaseline(true);
        refreshHud(); redraw();
      };
    });
    // Draggable HUD header
    let hdDrag = null;
    $('psPBHead').addEventListener('mousedown', e => {
      if(e.target && e.target.id === 'psPBClose') return;
      const r = hud.getBoundingClientRect();
      hdDrag = { dx: e.clientX - r.left, dy: e.clientY - r.top };
      hud.style.left = r.left + 'px'; hud.style.top = r.top + 'px'; hud.style.bottom = 'auto';
    });
    window.addEventListener('mousemove', e => {
      if(!hdDrag || !hud) return;
      hud.style.left = Math.max(4, Math.min(window.innerWidth - 100, e.clientX - hdDrag.dx)) + 'px';
      hud.style.top = Math.max(4, Math.min(window.innerHeight - 60, e.clientY - hdDrag.dy)) + 'px';
    });
    window.addEventListener('mouseup', () => { hdDrag = null; });
    return hud;
  }

  function refreshHud(){
    if(!hud) return;
    hud.querySelectorAll('.ps-pb-tab').forEach(b => b.classList.toggle('active', b.dataset.tab === st.tab));
    const body = $('psPBBody');
    if(!body) return;
    const sd = st.lastCurve || getSeriesData();
    const serName = sd ? esc(sd.colName) : '(no numeric Y)';
    if(st.tab === 'peaks'){
      const pRows = st.peaks.items.map((p, i) =>
        '<tr><td>' + (i+1) + '</td><td>' + fmt(p.xc) + '</td><td>' + fmt(p.h) + '</td><td>' + fmt(p.fwhm) + '</td><td>' + fmt(p.area) + '</td><td><button type="button" class="btn ps-pk-del" data-i="' + i + '" title="Remove peak">×</button></td></tr>'
      ).join('') || '<tr><td colspan="6" style="text-align:center;opacity:.7;padding:6px">Click Auto-Find or enable Click Add on graph</td></tr>';
      body.innerHTML =
        '<div class="ps-pb-row"><span class="ps-pb-info">Series: <b>' + serName + '</b></span><label style="margin-left:auto"><input type="checkbox" id="psPbSubBase"' + (st.peaks.subtractBase ? ' checked' : '') + '> Use Baseline</label></div>' +
        '<div class="ps-pb-row">' +
          '<label>Shape <select id="psPbShape"><option value="gauss">Gaussian</option><option value="lorentz">Lorentzian</option><option value="pvoigt">Pseudo-Voigt</option><option value="emg">EMG</option></select></label>' +
          '<label>Max <input type="number" class="num" id="psPbNAuto" min="1" max="8" value="' + st.peaks.nAuto + '" style="width:42px"></label>' +
          '<label><input type="checkbox" id="psPbNeg"' + (st.peaks.negative ? ' checked' : '') + '> Dips</label>' +
        '</div>' +
        '<div class="ps-pb-row">' +
          '<button type="button" class="btn' + (st.clickAdd ? ' on' : '') + '" id="psPbAddBtn" title="Click graph to place peak seeds; Alt+Click deletes">' + (st.clickAdd ? '⌖ Clicking On' : '＋ Click Add') + '</button>' +
          '<button type="button" class="btn" id="psPbFindBtn">Auto-Find</button>' +
          '<button type="button" class="btn primary" id="psPbFitBtn">Fit Peaks (LM)</button>' +
        '</div>' +
        '<div class="ps-pb-tblwrap"><table class="ps-pb-tbl"><thead><tr><th>#</th><th>Xc</th><th>Height</th><th>FWHM</th><th>Area</th><th></th></tr></thead><tbody>' + pRows + '</tbody></table></div>' +
        '<div class="ps-pb-row">' +
          '<label><input type="checkbox" id="psPbComps"' + (st.peaks.showComps ? ' checked' : '') + '> Shade Components</label>' +
          '<button type="button" class="btn" id="psPbWriteBtn" style="margin-left:auto">Sheet</button>' +
          '<button type="button" class="btn" id="psPbClrBtn">Clear</button>' +
        '</div>' +
        (st.peaks.fitRes ? '<div class="ps-pb-info">Fit R² = <b>' + st.peaks.fitRes.r2.toFixed(4) + '</b> · RMSE = ' + fmt(st.peaks.fitRes.rmse) + '</div>' : '<div class="ps-pb-info">Tip: Drag ▼ handles on graph to adjust peak positions; Alt+Click removes.</div>');

      $('psPbShape').value = st.peaks.shape;
      $('psPbShape').onchange = () => { st.peaks.shape = $('psPbShape').value; st.peaks.fitRes = null; refreshPeakAreas(); refreshHud(); redraw(); };
      $('psPbNAuto').onchange = () => { st.peaks.nAuto = Math.max(1, Math.min(8, parseInt($('psPbNAuto').value, 10) || 3)); };
      $('psPbNeg').onchange = () => { st.peaks.negative = !!$('psPbNeg').checked; autoFindPeaks(); };
      $('psPbSubBase').onchange = () => { st.peaks.subtractBase = !!$('psPbSubBase').checked; if(st.peaks.subtractBase && !st.base.enabled) recomputeBaseline(true); refreshHud(); redraw(); };
      $('psPbComps').onchange = () => { st.peaks.showComps = !!$('psPbComps').checked; redraw(); };
      $('psPbAddBtn').onclick = () => {
        st.clickAdd = !st.clickAdd;
        if(window._psSetTool) window._psSetTool(st.clickAdd ? 'peakpick' : null);
        refreshHud();
      };
      $('psPbFindBtn').onclick = autoFindPeaks;
      $('psPbFitBtn').onclick = fitPickedPeaks;
      $('psPbWriteBtn').onclick = writePeaksToSheet;
      $('psPbClrBtn').onclick = () => {
        st.peaks.items = []; st.peaks.fitRes = null; window._psPeakMarks = null;
        if(window.chart && chart.data){ chart.data.datasets = chart.data.datasets.filter(d => !d._psMP); chart.update(); }
        refreshHud(); redraw();
      };
      body.querySelectorAll('.ps-pk-del').forEach(b => {
        b.onclick = () => { st.peaks.items.splice(+b.dataset.i, 1); st.peaks.fitRes = null; refreshPeakAreas(); syncLegacyMarks(); refreshHud(); redraw(); };
      });
    } else {
      const aRows = st.base.method === 'anchor'
        ? (st.base.anchors.map((a, i) => '<tr><td>A' + (i+1) + '</td><td>' + fmt(a.x) + '</td><td>' + fmt(a.y) + '</td><td>' + (st.base.anchors.length > 2 ? '<button type="button" class="btn ps-an-del" data-i="' + i + '">×</button>' : '') + '</td></tr>').join(''))
        : '<tr><td colspan="4" style="text-align:center;opacity:.7;padding:6px">Automatic ' + esc(st.base.method) + ' baseline active (' + st.base.gridX.length + ' pts)</td></tr>';
      body.innerHTML =
        '<div class="ps-pb-row">' +
          '<label>Method <select id="psPbBMethod"><option value="anchor">Interactive Anchors</option><option value="arpls">arPLS (smooth)</option><option value="airpls">airPLS</option><option value="asls">AsLS</option><option value="imodpoly">IModPoly</option><option value="snip">SNIP</option><option value="rolling">Rolling Ball</option></select></label>' +
        '</div>' +
        '<div class="ps-pb-row">' +
          '<label>Interp <select id="psPbBInterp"><option value="pchip">PCHIP</option><option value="spline">Cubic Spline</option><option value="linear">Linear</option></select></label>' +
          '<label>Anchors <input type="number" class="num" id="psPbBAnch" min="2" max="24" value="' + st.base.nAnchors + '" style="width:42px"></label>' +
          '<label>logλ <input type="number" class="num" id="psPbBLam" min="1" max="9" step="0.5" value="' + st.base.logLam + '" style="width:44px"></label>' +
        '</div>' +
        '<div class="ps-pb-row">' +
          '<button type="button" class="btn' + (st.clickAdd ? ' on' : '') + '" id="psPbBAddBtn" title="Click graph to insert baseline anchor; Drag circles; Alt+Click removes">' + (st.clickAdd ? '⌖ Add Anchor' : '＋ Add Anchor') + '</button>' +
          '<button type="button" class="btn" id="psPbBSeedBtn">Re-Seed</button>' +
          '<button type="button" class="btn primary" id="psPbBSubBtn">Subtract → Sheet</button>' +
        '</div>' +
        '<div class="ps-pb-row">' +
          '<label><input type="checkbox" id="psPbBSnap"' + (st.base.snapY ? ' checked' : '') + '> Snap Y to curve</label>' +
          '<label><input type="checkbox" id="psPbBCorr"' + (st.base.showCorrected ? ' checked' : '') + '> Preview Corrected</label>' +
          '<button type="button" class="btn" id="psPbBClrBtn" style="margin-left:auto">Hide</button>' +
        '</div>' +
        '<div class="ps-pb-tblwrap"><table class="ps-pb-tbl"><thead><tr><th>Pt</th><th>X</th><th>Baseline Y</th><th></th></tr></thead><tbody>' + aRows + '</tbody></table></div>' +
        '<div class="ps-pb-info">σ ≈ ' + fmt(st.base.sigma) + ' · Over-sub ' + (isFinite(st.base.negFrac) ? (100 * st.base.negFrac).toFixed(1) + '%' : '—') + ' · Drag circles on graph (Shift = free Y).</div>';

      $('psPbBMethod').value = st.base.method;
      $('psPbBInterp').value = st.base.interp;
      $('psPbBMethod').onchange = () => { st.base.method = $('psPbBMethod').value; recomputeBaseline(true); refreshHud(); redraw(); };
      $('psPbBInterp').onchange = () => { st.base.interp = $('psPbBInterp').value; recomputeBaseline(false); refreshHud(); redraw(); };
      $('psPbBAnch').onchange = () => { st.base.nAnchors = Math.max(2, Math.min(24, parseInt($('psPbBAnch').value, 10) || 7)); recomputeBaseline(true); refreshHud(); redraw(); };
      $('psPbBLam').onchange = () => { const v = parseFloat($('psPbBLam').value); st.base.logLam = isFinite(v) ? v : 5; recomputeBaseline(false); refreshHud(); redraw(); };
      $('psPbBSnap').onchange = () => { st.base.snapY = !!$('psPbBSnap').checked; };
      $('psPbBCorr').onchange = () => { st.base.showCorrected = !!$('psPbBCorr').checked; redraw(); };
      $('psPbBAddBtn').onclick = () => {
        st.clickAdd = !st.clickAdd;
        if(window._psSetTool) window._psSetTool(st.clickAdd ? 'peakpick' : null);
        refreshHud();
      };
      $('psPbBSeedBtn').onclick = () => { recomputeBaseline(true); refreshHud(); redraw(); };
      $('psPbBSubBtn').onclick = writeBaselineToSheet;
      $('psPbBClrBtn').onclick = () => { st.base.enabled = false; st.base.showCorrected = false; refreshHud(); redraw(); };
      body.querySelectorAll('.ps-an-del').forEach(b => {
        b.onclick = () => { if(st.base.anchors.length > 2){ st.base.anchors.splice(+b.dataset.i, 1); recomputeBaseline(false); refreshHud(); redraw(); } };
      });
    }
  }

  function open(opts){
    opts = opts || {};
    if(typeof window.switchView === 'function') window.switchView('graph');
    const ct = $('chartTypeSelect');
    if(ct && ct.value === 'line' && (!window.chart || !chart.scales || !chart.scales.x || chart.scales.x.type === 'category')){
      ct.value = 'scatter';
      if(typeof window.plotGraph === 'function') window.plotGraph();
    } else if(!window.chart && typeof window.plotGraph === 'function'){
      window.plotGraph();
    }
    if(opts.tab) st.tab = opts.tab;
    if(opts.method) st.base.method = opts.method;
    if(opts.interp) st.base.interp = opts.interp;
    if(opts.logLam !== undefined) st.base.logLam = opts.logLam;
    if(Array.isArray(opts.seedPts) && opts.seedPts.length){
      st.peaks.items = opts.seedPts.map(p => ({ x: p.x, xc: p.x, h: p.h || 1, w: p.w || 1, fwhm: p.w || 1, area: NaN, pct: NaN, fitted: false }));
      refreshPeakAreas(); syncLegacyMarks();
    }
    st.open = true;
    st.clickAdd = true;
    if(window._psSetTool) window._psSetTool('peakpick');
    if(st.tab === 'base' || opts.method){
      recomputeBaseline(st.base.anchors.length < 2 || !!opts.method);
    } else if(st.base.enabled && !st.base.gridX.length){
      recomputeBaseline(true);
    }
    st.lastCurve = getSeriesData();
    ensureHud(); hud.style.display = 'block';
    bind(); refreshHud(); redraw();
    const qb = $('psQuickPeakBtn'); if(qb) qb.classList.add('on');
    window.setStatus && setStatus(st.tab === 'base' ? 'Baseline handles ready: drag anchor circles on graph or click to insert.' : 'Peak Picker ready: click graph to add peak seeds, drag ▼ handles, or Auto-Find.');
  }

  function close(){
    st.open = false;
    st.clickAdd = false;
    if(hud) hud.style.display = 'none';
    if(window._psTool === 'peakpick' && window._psSetTool) window._psSetTool(null);
    const qb = $('psQuickPeakBtn'); if(qb) qb.classList.remove('on');
    redraw();
  }

  function toggle(opts){ if(st.open) close(); else open(opts); }

  const plugin = {
    id: 'psPeakBaselineOverlay',
    afterDatasetsDraw(ch){
      if(!ch || !ch.canvas || ch.canvas.id !== 'mainChart' || !ch.scales || !ch.scales.x || !ch.scales.y || ch.scales.x.type === 'category' || !ch.chartArea) return;
      const hasAnything = st.base.enabled || st.peaks.items.length;
      if(!hasAnything) return;
      const ctx = ch.ctx, xs = ch.scales.x, ys = ch.scales.y, ca = ch.chartArea;
      const expLight = window._psExportBgOverride && /^#f{3,6}$/i.test(String(window._psExportBgOverride).trim());
      const dark = !expLight && (window._psEffectiveDark ? window._psEffectiveDark() : document.body.getAttribute('data-theme') === 'dark');
      const hideHandles = !!window._psSkipSelectionHandles;

      ctx.save();
      ctx.beginPath(); ctx.rect(ca.left, ca.top, ca.right - ca.left, ca.bottom - ca.top); ctx.clip();

      // 1. Baseline curve & optional Baseline-Corrected preview trace
      if(st.base.enabled && st.base.gridX.length >= 2){
        if(st.base.showCorrected && st.lastCurve && st.lastCurve.pts.length === st.base.gridZ.length){
          ctx.strokeStyle = dark ? '#34d399' : '#059669';
          ctx.lineWidth = 1.6; ctx.setLineDash([]);
          ctx.beginPath();
          st.lastCurve.pts.forEach((pt, i) => {
            const px = xs.getPixelForValue(pt.x), py = ys.getPixelForValue(pt.y - st.base.gridZ[i]);
            i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
          });
          ctx.stroke();
        }
        ctx.strokeStyle = dark ? '#fbbf24' : '#d97706';
        ctx.lineWidth = 2.0; ctx.setLineDash([6, 4]);
        ctx.beginPath();
        st.base.gridX.forEach((xv, i) => {
          const px = xs.getPixelForValue(xv), py = ys.getPixelForValue(st.base.gridZ[i]);
          i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
        });
        ctx.stroke();
        ctx.setLineDash([]);

        if(!hideHandles && st.tab === 'base' && st.base.method === 'anchor'){
          st.base.anchors.forEach((a, i) => {
            const px = xs.getPixelForValue(a.x), py = ys.getPixelForValue(a.y);
            const isAct = (st.drag && st.drag.kind === 'anchor' && st.drag.idx === i) || (st.hover && st.hover.kind === 'anchor' && st.hover.idx === i);
            ctx.fillStyle = dark ? '#0f172a' : '#ffffff';
            ctx.beginPath(); ctx.arc(px, py, isAct ? 7 : 5.5, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = isAct ? '#38bdf8' : (dark ? '#fbbf24' : '#b45309');
            ctx.lineWidth = isAct ? 2.6 : 2.0;
            ctx.stroke();
            ctx.fillStyle = dark ? '#fef3c7' : '#92400e';
            const placeAbove = py > ca.bottom - 18;
            ctx.font = 'bold 9.5px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = placeAbove ? 'bottom' : 'top';
            ctx.fillText('A' + (i + 1), px, placeAbove ? Math.max(ca.top + 12, py - 8) : Math.min(ca.bottom - 12, py + 7));
          });
        }
      }

      // 2. Peak Picker shaded component previews + draggable apex handles
      const sd = st.lastCurve || getSeriesData();
      const minY = sd ? __psMin(sd.ys) : 0;
      const PAL = ['#0284c7', '#16a34a', '#9333ea', '#e11d48', '#d97706', '#0d9488'];
      st.peaks.items.forEach((p, i) => {
        const col = PAL[i % PAL.length];
        const bzFn = x => (st.base.enabled && st.peaks.subtractBase) ? interpBaselineAt(x) : (st.peaks.fitRes ? st.peaks.fitRes.evalBase(x) : minY);
        const sgn = st.peaks.negative ? -1 : 1;
        if(st.peaks.showComps && isFinite(p.fwhm) && p.fwhm > 0){
          const loX = p.xc - p.fwhm * 2.2, hiX = p.xc + p.fwhm * 2.2, steps = 42;
          const compVal = (x) => {
            if(st.peaks.fitRes && p.fitted && p.compIdx !== undefined){
              return bzFn(x) + st.peaks.fitRes.evalComp(p.compIdx, x);
            }
            const u = (x - p.xc) / p.fwhm;
            const k = st.peaks.shape === 'lorentz' ? (1 / (1 + 4 * u * u)) : Math.exp(-4 * Math.LN2 * u * u);
            return bzFn(x) + sgn * Math.abs(p.h) * k;
          };
          ctx.beginPath();
          for(let k = 0; k <= steps; k++){
            const xv = loX + (hiX - loX) * k / steps;
            const px = xs.getPixelForValue(xv), py = ys.getPixelForValue(compVal(xv));
            k ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
          }
          for(let k = steps; k >= 0; k--){
            const xv = loX + (hiX - loX) * k / steps;
            ctx.lineTo(xs.getPixelForValue(xv), ys.getPixelForValue(bzFn(xv)));
          }
          ctx.closePath();
          ctx.fillStyle = col + '26';
          ctx.fill();
          ctx.strokeStyle = col; ctx.lineWidth = 1.25; ctx.setLineDash([4, 3]);
          ctx.beginPath();
          for(let k = 0; k <= steps; k++){
            const xv = loX + (hiX - loX) * k / steps;
            const px = xs.getPixelForValue(xv), py = ys.getPixelForValue(compVal(xv));
            k ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
          }
          ctx.stroke(); ctx.setLineDash([]);
        }
        const yApex = bzFn(p.xc) + sgn * Math.abs(p.h);
        const yBase = bzFn(p.xc);
        const px = xs.getPixelForValue(p.xc), pyA = ys.getPixelForValue(yApex), pyB = ys.getPixelForValue(yBase);
        if(!isFinite(px) || !isFinite(pyA)) return;
        ctx.strokeStyle = col + '99'; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.moveTo(px, pyA); ctx.lineTo(px, pyB); ctx.stroke(); ctx.setLineDash([]);
        if(!hideHandles){
          const isAct = (st.drag && st.drag.kind === 'peak' && st.drag.idx === i) || (st.hover && st.hover.kind === 'peak' && st.hover.idx === i);
          const triTipY = Math.max(ca.top + 14, pyA - 3);
          ctx.fillStyle = isAct ? '#dc2626' : col;
          ctx.beginPath(); ctx.moveTo(px, triTipY); ctx.lineTo(px - 6, triTipY - 9); ctx.lineTo(px + 6, triTipY - 9); ctx.closePath(); ctx.fill();
          ctx.fillStyle = dark ? '#f1f5f9' : '#0f172a';
          ctx.font = 'bold 10.5px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
          ctx.fillText('P' + (i + 1) + (p.fitted ? '' : '*'), px, Math.max(ca.top + 11, triTipY - 11));
        }
      });

      ctx.restore();
    }
  };

  if(window.Chart && Chart.register) try{ Chart.register(plugin); }catch(_){}
  if(window.__libsReady && window.__libsReady.then) window.__libsReady.then(ok => { if(ok && window.Chart) try{ Chart.register(plugin); }catch(_){} });

  if(R && R.add){
    R.add('⛰ Peak Picker & Draggable Baseline…', () => open({ tab: 'peaks' }));
  }
  try{
    if(typeof MENUS !== 'undefined' && MENUS.Plot) MENUS.Plot.push(['⛰ Peak Picker & Draggable Baseline…', () => open({ tab: 'peaks' })]);
  }catch(_){}

  window._psPeakBase = {
    open, close, toggle, autoFindPeaks, fitPickedPeaks, writePeaksToSheet, writeBaselineToSheet,
    addPeakAtData, addAnchorAtData, hitTestHandle,
    redraw,
    onPlot(){ bind(); st.lastCurve = getSeriesData(); if(st.base.enabled && st.base.anchors.length >= 2) recomputeBaseline(false); if(st.peaks.fitRes) attachPeakFitDatasets(st.peaks.fitRes, st.peaks.fitRes.subBase, st.lastCurve, false); refreshHud(); },
    getPeakSeeds(){ return st.peaks.items.map(p => ({ x: p.xc, h: Math.abs(p.h), w: p.w || p.fwhm })); },
    exportState(){
      return {
        tab: st.tab,
        base: { enabled: st.base.enabled, method: st.base.method, interp: st.base.interp, logLam: st.base.logLam, nAnchors: st.base.nAnchors, snapY: st.base.snapY, showCorrected: st.base.showCorrected, anchors: st.base.anchors.map(a => ({ x: a.x, y: a.y })) },
        peaks: { shape: st.peaks.shape, nAuto: st.peaks.nAuto, negative: st.peaks.negative, subtractBase: st.peaks.subtractBase, showComps: st.peaks.showComps, items: st.peaks.items.map(p => ({ x: p.x, xc: p.xc, h: p.h, w: p.w, fwhm: p.fwhm, area: p.area, pct: p.pct })) }
      };
    },
    importState(data){
      if(!data){
        st.base.enabled = false; st.base.anchors = []; st.base.gridX = []; st.base.gridZ = [];
        st.peaks.items = []; st.peaks.fitRes = null;
        if(hud && st.open) refreshHud();
        return;
      }
      if(data.tab) st.tab = data.tab;
      if(data.base) Object.assign(st.base, data.base);
      if(data.peaks){ Object.assign(st.peaks, data.peaks); st.peaks.fitRes = null; }
      if(st.base.enabled && st.base.anchors.length >= 2) recomputeBaseline(false);
      if(hud && st.open) refreshHud();
    },
    getState: () => st
  };
})();
