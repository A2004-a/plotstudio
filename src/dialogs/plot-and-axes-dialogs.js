/* ===== PlotStudio Pro Unified Plot Details + Step 9/10 Marker Fill / Shapes / Stepped / Area Fill / Drop Lines / Dual-Layer Switch ===== */
(function(){
  const H=window.__psIcons; if(!H) return;
  const oldLayers=H.layers;
  const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const DASH={solid:[],dash:[8,5],dot:[2,4],dashdot:[8,4,2,4],none:[]};
  window._psDetails=window._psDetails||{};
  const toHex=c=>{
    if(Array.isArray(c)) c=c[0];
    if(typeof c!=='string') return '#2c6e9e';
    if(/^#[0-9a-f]{6}/i.test(c)) return c.slice(0,7);
    if(/^#[0-9a-f]{3}$/i.test(c)) return '#'+c.slice(1).split('').map(x=>x+x).join('');
    const m=c.match(/rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)/); if(m) return '#'+[m[1],m[2],m[3]].map(v=>(+v).toString(16).padStart(2,'0')).join('');
    return '#2c6e9e';
  };
  const hexRgba=(h, a)=>{
    const hx=toHex(h).slice(1);
    const r=parseInt(hx.slice(0,2),16)||0, g=parseInt(hx.slice(2,4),16)||0, b=parseInt(hx.slice(4,6),16)||0;
    return `rgba(${r},${g},${b},${a})`;
  };
  const paperColor=()=>{
    try{ return (document.body.getAttribute('data-theme')==='dark') ? '#1e242c' : '#ffffff'; }catch(_){ return '#ffffff'; }
  };

  Chart.register({id:'psPlotDetails',beforeUpdate(c){
    if(c.canvas.id!=='mainChart') return;
    c.data.datasets.forEach(d=>{
      if(d._psOrigLabel===undefined && d.label!==undefined) d._psOrigLabel=d.label;
      if(d._psKey===undefined) d._psKey=d.label;
      const o=window._psDetails[d._psKey] || window._psDetails[d._psOrigLabel]; if(!o) return;
      if(o.label) d.label=o.label;
      const baseCol=toHex(o.color||d.borderColor||'#2c6e9e');
      if(o.color) d.borderColor=o.color;

      // Line dash & visibility (showLine=false if dash==='none')
      if(o.dash==='none'){ d.showLine=false; d.borderDash=[]; }
      else if(o.dash){ if(c.config.type==='line'||c.config.type==='scatter'||d.type==='line') d.showLine=(o.width===0)?false:true; d.borderDash=DASH[o.dash]||[]; }

      // Line width & connection mode (linear / smooth / step)
      if(o.width!==undefined){ d.borderWidth=o.width; if(o.width===0 && !o.dash) d.showLine=false; }
      if(o.connect==='smooth'){ d.tension=0.38; d.stepped=false; }
      else if(o.connect==='step'){ d.tension=0; d.stepped='before'; }
      else if(o.connect==='linear'){ d.tension=0; d.stepped=false; }

      // Marker shape & radius
      if(o.marker==='none'){ d.pointRadius=0; d.pointHoverRadius=0; }
      else {
        if(o.marker) d.pointStyle=o.marker;
        if(o.radius!==undefined){ d.pointRadius=o.radius; d.pointHoverRadius=o.radius+2; }
        else if(o.marker && !(d.pointRadius>0)){ d.pointRadius=4; d.pointHoverRadius=6; }
      }

      // Publication Symbol Fill: Solid / Open (Hollow) / Tint
      const fillMode=o.symbolFill||'solid';
      const edgeW=(o.edgeWidth!==undefined && isFinite(o.edgeWidth)) ? o.edgeWidth : (fillMode==='open' ? 1.8 : 1.2);
      if(fillMode==='open'){
        d.pointBackgroundColor=paperColor();
        d.pointBorderColor=baseCol;
        d.pointBorderWidth=edgeW;
      } else if(fillMode==='tint'){
        d.pointBackgroundColor=hexRgba(baseCol, 0.35);
        d.pointBorderColor=baseCol;
        d.pointBorderWidth=edgeW;
      } else if(o.color || o.edgeWidth!==undefined){
        d.pointBackgroundColor=baseCol;
        d.pointBorderColor=baseCol;
        d.pointBorderWidth=edgeW;
      }

      // Area Fill
      if(o.fillArea===true){
        d.fill='origin';
        d.backgroundColor=hexRgba(baseCol, 0.22);
      } else if(o.fillArea===false){
        d.fill=false;
        if(o.color) d.backgroundColor=(c.config.type==='bar'||d.type==='bar') ? o.color : hexRgba(baseCol, 0.85);
      } else if(o.color){
        d.backgroundColor=(d.fill||c.config.type==='bar'||d.type==='bar') ? (c.config.type==='bar'||d.type==='bar'?o.color:hexRgba(baseCol,0.28)) : o.color;
      }

      if(o.hidden!==undefined) d.hidden=o.hidden;
    });
  }});

  // PlotStudio Drop Lines plugin (vertical to X-axis / horizontal to Y-axis behind datasets)
  Chart.register({id:'psDropLines',beforeDatasetsDraw(c){
    if(c.canvas.id!=='mainChart'||!c.chartArea||!c.scales) return;
    const ca=c.chartArea, ctx=c.ctx, sx=c.scales.x;
    let drewAny=false;
    (c.data.datasets||[]).forEach((d, di)=>{
      if(!c.isDatasetVisible(di)) return;
      const key=d._psKey!==undefined?d._psKey:d.label;
      const o=window._psDetails && window._psDetails[key];
      const dl=o && o.dropLine;
      if(!dl || dl==='none') return;
      const sy=c.scales[d.yAxisID||'y'];
      const meta=c.getDatasetMeta(di);
      if(!sy || !sx || !meta || !meta.data) return;
      if(!drewAny){ ctx.save(); ctx.beginPath(); ctx.rect(ca.left, ca.top, ca.right-ca.left, ca.bottom-ca.top); ctx.clip(); drewAny=true; }
      const col=toHex(o.color || d.borderColor || '#2c6e9e');
      ctx.strokeStyle=hexRgba(col, 0.72);
      ctx.lineWidth=Math.max(0.8, (o.dropWidth||1.1));
      if((o.dropDash||'dash')==='dot') ctx.setLineDash([2,3]);
      else if((o.dropDash||'dash')==='solid') ctx.setLineDash([]);
      else ctx.setLineDash([4,3]);

      const yBaseVal=(sy.min<=0 && sy.max>=0) ? 0 : sy.min;
      const yBase=Math.min(ca.bottom, Math.max(ca.top, sy.getPixelForValue(yBaseVal)));
      const xBaseVal=(sx.type!=='category' && sx.min<=0 && sx.max>=0) ? 0 : sx.min;
      const xBase=(sx.type==='category') ? ca.left : Math.min(ca.right, Math.max(ca.left, sx.getPixelForValue(xBaseVal)));

      ctx.beginPath();
      meta.data.forEach(pt=>{
        if(!pt || !isFinite(pt.x) || !isFinite(pt.y)) return;
        if(dl==='v' || dl==='vh'){ ctx.moveTo(pt.x, pt.y); ctx.lineTo(pt.x, yBase); }
        if(dl==='h' || dl==='vh'){ ctx.moveTo(pt.x, pt.y); ctx.lineTo(xBase, pt.y); }
      });
      ctx.stroke();
    });
    if(drewAny) ctx.restore();
  }});

  const SHAPES=[['','Auto'],['circle','Circle ●'],['rect','Square ■'],['triangle','Triangle ▲'],['rectRot','Diamond ◆'],['cross','Plus +'],['crossRot','Cross ×'],['star','Star ★'],['line','Dash —'],['none','None']];
  const FILLS=[['solid','Solid'],['open','Open (Hollow)'],['tint','Tint (35%)']];
  const CONNS=[['','Auto'],['linear','Linear'],['smooth','Smooth (Spline)'],['step','Stepped']];
  const DROPS=[['none','None'],['v','Vertical ↓'],['h','Horizontal ←'],['vh','Both (Crosshair)']];

  H.layers=function(){
    if(!chart) return setStatus('Plot a graph first, then open Plot Details.');
    if(['pie','doughnut','polarArea'].includes(chart.config.type)||!chart.data.datasets.length) return oldLayers&&oldLayers();
    const ax2=window._axis2Cols||new Set();
    const rows=chart.data.datasets.map((d,i)=>{
      const key=d._psKey!==undefined?d._psKey:d.label, o=window._psDetails[key]||{};
      const w=o.width!==undefined?o.width:(d.borderWidth!==undefined?d.borderWidth:2);
      const r=o.radius!==undefined?o.radius:(typeof d.pointRadius==='number'?d.pointRadius:3);
      const bd=Array.isArray(d.borderDash)&&d.borderDash.length?d.borderDash.join():'';
      const ds=o.dash||(d.showLine===false?'none':(bd==='8,5'?'dash':bd==='2,4'?'dot':bd==='8,4,2,4'?'dashdot':'solid'));
      const mk=o.marker!==undefined?o.marker:(d.pointRadius===0?'none':(typeof d.pointStyle==='string'?d.pointStyle:''));
      const sf=o.symbolFill||'solid';
      const cn=o.connect||(d.stepped?'step':(d.tension>0?'smooth':''));
      const dl=o.dropLine||'none';
      const ew=o.edgeWidth!==undefined?o.edgeWidth:'';
      const isRight=d._ci!==undefined ? ax2.has(d._ci) : (d.yAxisID==='y1');
      const opts=(arr,cur)=>arr.map(a=>'<option value="'+a[0]+'"'+(a[0]===cur?' selected':'')+'>'+a[1]+'</option>').join('');
      return '<div class="ps-pd-card" style="border:1px solid var(--o-line,#cbd5e1);border-radius:4px;padding:7px 8px;margin-bottom:7px;" data-i="'+i+'">'+
        '<div style="display:flex;gap:6px;align-items:center;">'+
          '<input type="checkbox" class="pdV" title="Show/Hide series"'+(chart.isDatasetVisible(i)?' checked':'')+'>'+
          '<input class="num pdN" style="flex:1;min-width:0;font-weight:600;" value="'+esc(d.label||('Series '+(i+1)))+'">'+
          (d._ci!==undefined ? '<label class="mini">Axis <select class="num pdAx"><option value="L"'+(isRight?'':' selected')+'>Left Y</option><option value="R"'+(isRight?' selected':'')+'>Right Y2</option></select></label>' : '')+
        '</div>'+
        '<div style="display:flex;gap:7px;flex-wrap:wrap;margin-top:6px;align-items:center;font-size:11px;">'+
          '<label>Color <input type="color" class="pdC" value="'+toHex(o.color||d.borderColor)+'" style="width:32px;height:21px;padding:0"></label>'+
          '<label>Line <select class="num pdD">'+opts([['solid','Solid'],['dash','Dash'],['dot','Dot'],['dashdot','Dash-dot'],['none','None']],ds)+'</select></label>'+
          '<label>Width <input type="number" class="num pdW" min="0" max="12" step="0.5" value="'+w+'" style="width:44px"></label>'+
          '<label>Connect <select class="num pdCon">'+opts(CONNS,cn)+'</select></label>'+
        '</div>'+
        '<div style="display:flex;gap:7px;flex-wrap:wrap;margin-top:5px;align-items:center;font-size:11px;">'+
          '<label>Marker <select class="num pdMk">'+opts(SHAPES,mk)+'</select></label>'+
          '<label>Size <input type="number" class="num pdR" min="0" max="20" step="0.5" value="'+r+'" style="width:44px"></label>'+
          '<label>Fill <select class="num pdSf">'+opts(FILLS,sf)+'</select></label>'+
          '<label>Edge <input type="number" class="num pdEw" min="0.5" max="6" step="0.5" placeholder="auto" value="'+ew+'" style="width:44px"></label>'+
          '<label>Drop <select class="num pdDl">'+opts(DROPS,dl)+'</select></label>'+
          '<label><input type="checkbox" class="pdFa"'+(o.fillArea?' checked':'')+'> Area fill</label>'+
        '</div></div>';
    }).join('');
    showPrompt('Unified Plot Details (Publication Style) — '+chart.data.datasets.length+' series',
      '<div style="max-height:56vh;overflow:auto;">'+rows+'</div>'+
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;">'+
        '<span class="small" style="opacity:.8;">Isolated per graph · survives re-plot &amp; saves in project JSON.</span>'+
        '<button type="button" class="btn" id="pdResetAllBtn">Reset Series Styling</button>'+
      '</div>',
      ()=>{
        snapshotState();
        let layerChanged=false;
        window._axis2Cols=window._axis2Cols||new Set();
        document.querySelectorAll('#promptBody [data-i]').forEach(box=>{
          const i=+box.dataset.i, d=chart.data.datasets[i]; if(!d) return;
          const key=d._psKey!==undefined?d._psKey:d.label, q=s=>box.querySelector(s);
          const nm=q('.pdN').value.trim();
          const ewVal=parseFloat(q('.pdEw').value);
          const obj={
            label: nm&&nm!==key ? nm : undefined,
            color: q('.pdC').value,
            width: parseFloat(q('.pdW').value),
            radius: parseFloat(q('.pdR').value),
            dash: q('.pdD').value,
            connect: q('.pdCon').value || undefined,
            marker: q('.pdMk').value || undefined,
            symbolFill: q('.pdSf').value || 'solid',
            edgeWidth: isFinite(ewVal) ? ewVal : undefined,
            dropLine: q('.pdDl').value || 'none',
            fillArea: !!q('.pdFa').checked,
            hidden: !q('.pdV').checked
          };
          if(isNaN(obj.width)) delete obj.width;
          if(isNaN(obj.radius)) delete obj.radius;
          window._psDetails[key]=obj;
          const axEl=q('.pdAx');
          if(axEl && d._ci!==undefined){
            const wantR=axEl.value==='R', hadR=window._axis2Cols.has(d._ci);
            if(wantR!==hadR){ if(wantR) window._axis2Cols.add(d._ci); else window._axis2Cols.delete(d._ci); layerChanged=true; }
          }
        });
        if(layerChanged){
          document.querySelectorAll('.axisToggle').forEach(ch=>ch.classList.toggle('on', window._axis2Cols.has(+ch.dataset.ci)));
          plotGraph();
        } else {
          chart.update();
        }
        syncActiveGraphFromUI();
        scheduleAutosave();
        setStatus('Unified Plot Details applied.');
      });
    const rstBtn=document.getElementById('pdResetAllBtn');
    if(rstBtn){
      rstBtn.onclick=()=>{
        snapshotState();
        chart.data.datasets.forEach(d=>{ const key=d._psKey!==undefined?d._psKey:d.label; if(key) delete window._psDetails[key]; });
        document.getElementById('promptModal').classList.remove('show');
        plotGraph(); syncActiveGraphFromUI(); scheduleAutosave();
        setStatus('Reset Plot Details styling for active graph.');
      };
    }
  };
})();
;
/* ===== v21 step 5: Axes dialog (Axis icon) — title, range, log/linear, reverse, tick step, decimals, grid; applied on every re-plot ===== */
(function(){
  const H=window.__psIcons; if(!H) return;
  const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  window._psAxis=window._psAxis||{};
  const num=v=>{ v=String(v).trim(); if(v==='') return undefined; const n=parseFloat(v); return isNaN(n)?undefined:n; };

  function apply(c){
    ['x','y','y1'].forEach(k=>{
      const o=window._psAxis[k], s=c.options.scales&&c.options.scales[k]; if(!o||!s) return;
      const isCat=s.type==='category';
      if(o.title!==undefined&&o.title!==''){ s.title.display=true; s.title.text=o.title; }
      const managed=window._psAxisMasterManaged && window._psAxisMasterManaged(k);
      if(!managed){
        if(o.min!==undefined) s.min=o.min; if(o.max!==undefined) s.max=o.max;
        if(!isCat){
          if(o.scale==='log') s.type='logarithmic'; else if(o.scale==='linear'&&s.type==='logarithmic') s.type='linear';
        }
        if(o.step!==undefined&&!isCat&&s.type!=='logarithmic') s.ticks.stepSize=o.step;
        if(o.dec!==undefined&&!isCat){ const d=o.dec; s.ticks.callback=function(v){ return Number(v).toFixed(d); }; }
      }
      if(o.reverse!==undefined) s.reverse=o.reverse;
      if(o.grid!==undefined) s.grid.display=o.grid;
    });
  }
  Chart.register({id:'psAxes',beforeUpdate(c){
    if(c.canvas.id!=='mainChart'||c._psAxisDone) return;
    c._psAxisDone=true; apply(c);
  }});

  H.axis=function(){
    if(!chart||!chart.scales||!chart.scales.x||!chart.scales.y) return setStatus('Plot an X/Y graph first, then open Axes.');
    const part=(k,name)=>{
      const sc=chart.scales[k], o=window._psAxis[k]||{}, cat=sc.type==='category';
      const cur=cat?'':(Math.round(sc.min*1e4)/1e4+' to '+Math.round(sc.max*1e4)/1e4);
      const cur0=document.getElementById(k==='x'?'xAxisLabelInput':'yAxisLabelInput');
      return '<fieldset style="border:1px solid #bbb;padding:6px;margin:0 0 8px"><legend><b>'+name+' axis</b>'+(cat?' (categories)':'')+'</legend>'+
        '<label>Title<br><input class="num" style="width:100%" id="ax'+k+'T" value="'+esc(o.title!==undefined?o.title:(sc.options.title&&sc.options.title.text||''))+'"></label>'+
        '<div style="display:flex;gap:6px;margin-top:5px"><label style="flex:1">Min<br><input class="num" style="width:100%" id="ax'+k+'Mn" value="'+(o.min!==undefined?o.min:'')+'" placeholder="auto"></label>'+
        '<label style="flex:1">Max<br><input class="num" style="width:100%" id="ax'+k+'Mx" value="'+(o.max!==undefined?o.max:'')+'" placeholder="auto"></label></div>'+
        (cat?'':'<div class="small" style="margin:2px 0">Current range: '+cur+'</div>')+
        '<div style="display:flex;gap:6px;margin-top:5px"><label style="flex:1">Scale<br><select class="num" style="width:100%" id="ax'+k+'Sc"'+(cat?' disabled':'')+'><option value="linear"'+((o.scale||sc.type)!=='log'&&sc.type!=='logarithmic'?' selected':'')+'>Linear</option><option value="log"'+((o.scale==='log')||sc.type==='logarithmic'?' selected':'')+'>Log10</option></select></label>'+
        '<label style="flex:1">Tick step<br><input class="num" style="width:100%" id="ax'+k+'St" value="'+(o.step!==undefined?o.step:'')+'" placeholder="auto"'+(cat?' disabled':'')+'></label>'+
        '<label style="flex:1">Decimals<br><input class="num" style="width:100%" id="ax'+k+'Dc" value="'+(o.dec!==undefined?o.dec:'')+'" placeholder="auto"'+(cat?' disabled':'')+'></label></div>'+
        '<div style="display:flex;gap:12px;margin-top:5px"><label><input type="checkbox" id="ax'+k+'Rv"'+(o.reverse?' checked':'')+'> Reverse</label><label><input type="checkbox" id="ax'+k+'Gr"'+(o.grid===false?'':' checked')+'> Grid lines</label></div></fieldset>';
    };
    showPrompt('Axes',
      '<div style="max-height:60vh;overflow:auto">'+part('x','X')+part('y','Y')+'<label><input type="checkbox" id="axReset"> Reset both axes to automatic</label></div>',
      ()=>{
        const $=id=>document.getElementById(id);
        if($('axReset').checked){ window._psAxis={}; plotGraph(); return setStatus('Axes reset to automatic.'); }
        ['x','y'].forEach(k=>{
          const cat=chart.scales[k].type==='category';
          const o={title:$('ax'+k+'T').value.trim(),min:num($('ax'+k+'Mn').value),max:num($('ax'+k+'Mx').value),reverse:$('ax'+k+'Rv').checked,grid:$('ax'+k+'Gr').checked};
          if(!cat){ o.scale=$('ax'+k+'Sc').value; o.step=num($('ax'+k+'St').value); const d=num($('ax'+k+'Dc').value); o.dec=(d>=0&&d<=10)?Math.floor(d):undefined; }
          if(o.min!==undefined&&o.max!==undefined&&o.min>=o.max){ setStatus('Axis '+k.toUpperCase()+': Min must be smaller than Max — that axis was left unchanged.'); return; }
          if(o.scale==='log'&&((o.min!==undefined&&o.min<=0)||(o.max!==undefined&&o.max<=0))){ setStatus('Log axis needs Min/Max above 0 — that axis was left unchanged.'); return; }
          window._psAxis[k]=o;
        });
        /* re-plot so every option (type, ticks) is rebuilt cleanly */
        plotGraph(); setStatus('Axes applied. They are kept for every re-plot (use the dialog to reset).');
      });
  };
})();
;
/* ===== step 78: full Axis dialog — Scale / Title / Labels / Line & ticks / Grid tabs for X, Y and right-Y; minor ticks & minor grid; plot frame; double-click an axis to open ===== */
(function(){
  const H=window.__psIcons; if(!H||!window.Chart) return;
  const $=id=>document.getElementById(id);
  const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const num=v=>{ v=String(v).trim(); if(v==='') return undefined; const n=parseFloat(v); return isNaN(n)?undefined:n; };
  const KEYS=['x','y','y1'], NAMES={x:'X axis (bottom)',y:'Y axis (left)',y1:'Right Y axis'};
  const DASH={solid:[],dash:[6,4],dot:[2,3],dashdot:[8,3,2,3]};
  window._psAxis=window._psAxis||{}; window._psAxisFrame=window._psAxisFrame||(()=>{try{return{on:localStorage.getItem('ps_frame')!=='0'};}catch(_){return{on:true};}})();

  /* ---- apply the new options when a chart is created (works on the plain config) ---- */
  Chart.register({id:'psAxes78',
    beforeInit(c){
      try{
        if(c.canvas.id!=='mainChart') return; const sc=c.config.options&&c.config.options.scales; if(!sc) return;
        KEYS.forEach(k=>{
          const o=window._psAxis[k], s=sc[k]; if(!o||!s) return;
          if(o.tSize!==undefined||o.tBold!==undefined||o.tColor){ const t=s.title=Object.assign({},s.title); t.font=Object.assign({},t.font,{size:o.tSize||12,weight:o.tBold?'bold':'normal'}); if(o.tColor) t.color=o.tColor; }
          const tk=s.ticks=Object.assign({},s.ticks);
          if(o.lShow===false) tk.display=false;
          if(o.lSize) tk.font=Object.assign({},tk.font,{size:o.lSize});
          if(o.lColor) tk.color=o.lColor;
          if(o.rot!==undefined&&k==='x'){ tk.minRotation=o.rot; tk.maxRotation=o.rot; }
          const b=s.border=Object.assign({},s.border); if(o.lineShow===false) b.display=false; if(o.lineW) b.width=o.lineW; if(o.lineC) b.color=o.lineC;
          const g=s.grid=Object.assign({},s.grid); if(o.gridC) g.color=o.gridC; if(o.gridW) g.lineWidth=o.gridW; if(o.gridD&&DASH[o.gridD]) g.borderDash=DASH[o.gridD]; if(o.tickLen!==undefined) g.tickLength=o.tickLen;
        });
      }catch(e){}
    },
    beforeDatasetsDraw(c){ drawMinor(c,true); },
    afterDraw(c){ drawMinor(c,false); drawFrame(c); }
  });
  function minors(s,n){
    const out=[]; if(!s||!(n>0)||s.type==='category'||s.type==='time'||s.type==='timeseries') return out; const mn=s.min,mx=s.max; if(!(mx>mn)) return out;
    if(s.type==='logarithmic'){ if(!(mn>0)) return out; for(let d=Math.floor(Math.log10(mn));d<=Math.ceil(Math.log10(mx));d++) for(let m=2;m<=9;m++){ const v=m*Math.pow(10,d); if(v>mn&&v<mx) out.push(v); } return out; }
    const t=s.ticks; if(!t||t.length<2) return out; const step=Math.abs(t[1].value-t[0].value); if(!(step>0)) return out;
    const sub=step/(n+1), start=Math.floor(mn/step)*step, cnt=Math.min(4000,Math.ceil((mx-start)/sub)+1);
    for(let i=0;i<=cnt;i++){ const v=start+i*sub, r=v/step; if(v>=mn&&v<=mx&&Math.abs(r-Math.round(r))>1e-6) out.push(v); }
    return out;
  }
  function drawMinor(c,grid){
    if(window._psAxisMasterActive||c.canvas.id!=='mainChart'||!c.chartArea) return; const ca=c.chartArea, ctx=c.ctx;
    KEYS.forEach(k=>{
      const o=window._psAxis[k], s=c.scales[k]; if(!o||!s||!(o.minor>0)) return; const vals=minors(s,o.minor); if(!vals.length) return;
      const horiz=(k==='x'); ctx.save(); ctx.beginPath();
      if(grid){ if(!o.minorGrid){ ctx.restore(); return; } ctx.rect(ca.left,ca.top,ca.right-ca.left,ca.bottom-ca.top); ctx.clip(); ctx.beginPath(); ctx.strokeStyle=o.gridC||'#88888855'; ctx.globalAlpha=.6; ctx.lineWidth=.6;
        vals.forEach(v=>{ const p=s.getPixelForValue(v); if(!isFinite(p)) return; if(horiz){ ctx.moveTo(p,ca.top); ctx.lineTo(p,ca.bottom); } else { ctx.moveTo(ca.left,p); ctx.lineTo(ca.right,p); } }); }
      else { ctx.strokeStyle=o.lineC||'#444'; ctx.lineWidth=1; const L=4;
        vals.forEach(v=>{ const p=s.getPixelForValue(v); if(!isFinite(p)) return;
          if(horiz){ ctx.moveTo(p,ca.bottom); ctx.lineTo(p,ca.bottom+L); } else if(k==='y1'){ ctx.moveTo(ca.right,p); ctx.lineTo(ca.right+L,p); } else { ctx.moveTo(ca.left,p); ctx.lineTo(ca.left-L,p); } }); }
      ctx.stroke(); ctx.restore();
    });
  }
  function drawFrame(c){
    const F=window._psAxisFrame; if(window._psAxisMasterActive||!F||!F.on||c.canvas.id!=='mainChart'||!c.chartArea) return; const ca=c.chartArea, ctx=c.ctx, ox=(window._psAxis.x||{}), oy=(window._psAxis.y||{});
    ctx.save(); ctx.strokeStyle=ox.lineC||oy.lineC||'#444'; ctx.lineWidth=ox.lineW||oy.lineW||1; ctx.strokeRect(ca.left,ca.top,ca.right-ca.left,ca.bottom-ca.top); ctx.restore();
  }

  /* ---- the dialog ---- */
  const TABS=[['sc','Scale'],['ti','Title'],['lb','Labels'],['ln','Line & ticks'],['gr','Grid']];
  let W={}, cur='x', tab='sc';
  const F=(id,label,html,w)=>'<label style="flex:'+(w||1)+';min-width:0">'+label+'<br>'+html+'</label>';
  const I=(id,v,ph,ex)=>'<input class="num" style="width:100%" id="ad_'+id+'" value="'+(v===undefined?'':esc(v))+'" placeholder="'+(ph||'auto')+'" '+(ex||'')+'>';
  const C=(id,v,def)=>'<input type="color" id="ad_'+id+'" value="'+(v||def)+'" data-t="'+(v?1:0)+'" style="width:100%;height:28px;padding:0">';
  const CK=(id,on,label)=>'<label style="display:flex;gap:5px;align-items:center"><input type="checkbox" id="ad_'+id+'"'+(on?' checked':'')+'> '+label+'</label>';
  const ROW=h=>'<div style="display:flex;gap:6px;margin-top:6px;align-items:flex-end">'+h+'</div>';
  function pane(k,t){
    const sc=chart.scales[k], o=W[k]||{}, cat=!sc||sc.type==='category', dis=cat?' disabled':'';
    if(t==='sc'){ const rng=cat?'categories':(Math.round(sc.min*1e4)/1e4+' to '+Math.round(sc.max*1e4)/1e4);
      return ROW(F('Mn','From',I('Mn',o.min,'auto',dis))+F('Mx','To',I('Mx',o.max,'auto',dis)))+'<div class="small" style="margin:3px 0">Current range: '+rng+'</div>'+
        ROW(F('Sc','Type','<select class="num" style="width:100%" id="ad_Sc"'+dis+'><option value="linear"'+(o.scale==='log'||(!o.scale&&sc&&sc.type==='logarithmic')?'':' selected')+'>Linear</option><option value="log"'+(o.scale==='log'||(!o.scale&&sc&&sc.type==='logarithmic')?' selected':'')+'>Log10</option></select>')+F('St','Major tick step',I('St',o.step,'auto',dis))+F('Mi','Minor ticks / interval','<select class="num" style="width:100%" id="ad_Mi"'+dis+'>'+[0,1,2,3,4,9].map(n=>'<option value="'+n+'"'+((o.minor||0)===n?' selected':'')+'>'+n+'</option>').join('')+'</select>'))+
        ROW(CK('Rv',o.reverse,'Reverse direction'));
    }
    if(t==='ti'){ const cur0=o.title!==undefined?o.title:(sc&&sc.options&&sc.options.title&&sc.options.title.text||'');
      return ROW(F('T','Title text',I('T',cur0,'(auto)'),1))+ROW(F('TS','Size',I('TS',o.tSize,'12'))+F('TC','Color',C('TC',o.tColor,'#222222'))+CK('TB',o.tBold,'Bold'));
    }
    if(t==='lb'){ return ROW(CK('LS',o.lShow!==false,'Show tick labels'))+ROW(F('LZ','Size',I('LZ',o.lSize,'12'))+F('LC','Color',C('LC',o.lColor,'#444444'))+F('RT','Rotation °',I('RT',o.rot,'auto',(k==='x'?'':' disabled'))))+
        '<div style="margin-top:8px"><button type="button" class="btn" id="ad_fmt">Number format, prefix / suffix…</button></div>';
    }
    if(t==='ln'){ return ROW(CK('LnS',o.lineShow!==false,'Show axis line'))+ROW(F('LnW','Line width',I('LnW',o.lineW,'1'))+F('LnC','Color',C('LnC',o.lineC,'#444444'))+F('TL','Major tick length',I('TL',o.tickLen,'8')));
    }
    return ROW(CK('Gr',o.grid!==false,'Major grid lines'))+ROW(F('GC','Color',C('GC',o.gridC,'#888888'))+F('GW','Width',I('GW',o.gridW,'1'))+F('GD','Style','<select class="num" style="width:100%" id="ad_GD">'+Object.keys(DASH).map(d=>'<option value="'+d+'"'+((o.gridD||'solid')===d?' selected':'')+'>'+d+'</option>').join('')+'</select>'))+ROW(CK('MG',o.minorGrid,'Minor grid lines (needs minor ticks on the Scale tab)'));
  }
  function read(k,t){
    const o=W[k]=W[k]||{}, v=id=>$('ad_'+id), col=(id,key)=>{ const e=v(id); if(e&&e.dataset.t==='1') o[key]=e.value; };
    if(!v('Mn')&&!v('T')&&!v('LS')&&!v('LnS')&&!v('Gr')) return;
    if(t==='sc'&&v('Mn')){ o.min=num(v('Mn').value); o.max=num(v('Mx').value); o.reverse=v('Rv').checked; if(!v('Mn').disabled){ o.scale=v('Sc').value; o.step=num(v('St').value); o.minor=+v('Mi').value||0; } }
    if(t==='ti'&&v('T')){ o.title=v('T').value.trim(); o.tSize=num(v('TS').value); o.tBold=v('TB').checked; col('TC','tColor'); }
    if(t==='lb'&&v('LS')){ o.lShow=v('LS').checked; o.lSize=num(v('LZ').value); col('LC','lColor'); if(!v('RT').disabled) o.rot=num(v('RT').value); }
    if(t==='ln'&&v('LnS')){ o.lineShow=v('LnS').checked; o.lineW=num(v('LnW').value); col('LnC','lineC'); o.tickLen=num(v('TL').value); }
    if(t==='gr'&&v('Gr')){ o.grid=v('Gr').checked; col('GC','gridC'); o.gridW=num(v('GW').value); o.gridD=v('GD').value==='solid'?undefined:v('GD').value; o.minorGrid=v('MG').checked; }
  }
  function paint(){
    const box=$('adBody'); if(!box) return; box.innerHTML=pane(cur,tab);
    box.querySelectorAll('input[type=color]').forEach(e=>{ e.oninput=()=>{ e.dataset.t='1'; }; });
    const b=$('ad_fmt'); if(b) b.onclick=()=>{ read(cur,tab); if(window._psTickUI&&window._psTickUI.open){ $('promptModal').classList.remove('show'); window._psTickUI.open(); } else setStatus('Use Format › Tick Labels… for number formats.'); };
    document.querySelectorAll('#adTabs button').forEach(x=>{ x.style.cssText='flex:1;padding:5px 2px;border:1px solid #aaa;background:'+(x.dataset.t===tab?'#dcecfa':'#f4f4f4')+';font:12px Arial;cursor:pointer'; });
  }
  H.axis=function(focus){
    if(!chart||!chart.scales||!chart.scales.x||!chart.scales.y) return setStatus('Plot an X/Y graph first, then open Axes.');
    const avail=KEYS.filter(k=>chart.scales[k]); cur=(focus&&avail.includes(focus))?focus:'x'; tab='sc';
    W={}; avail.forEach(k=>{ W[k]=Object.assign({},window._psAxis[k]); });
    const frame=window._psAxisFrame.on;
    showPrompt('Axes',
      '<div style="max-height:64vh;overflow:auto"><div style="display:flex;gap:6px;align-items:center"><b>Axis:</b><select class="num" id="adAx" style="flex:1">'+avail.map(k=>'<option value="'+k+'"'+(k===cur?' selected':'')+'>'+NAMES[k]+'</option>').join('')+'</select></div>'+
      '<div id="adTabs" style="display:flex;margin-top:8px">'+TABS.map(t=>'<button type="button" data-t="'+t[0]+'">'+t[1]+'</button>').join('')+'</div>'+
      '<fieldset style="border:1px solid #bbb;padding:6px;margin:6px 0"><div id="adBody"></div></fieldset>'+
      '<label style="display:flex;gap:5px;align-items:center"><input type="checkbox" id="adFr"'+(frame?' checked':'')+'> Draw a frame around the plot (top and right lines)</label>'+
      '<label style="display:flex;gap:5px;align-items:center;margin-top:5px"><input type="checkbox" id="adRs"> Reset all axes to automatic</label></div>',
      ()=>{
        read(cur,tab);
        if($('adRs').checked){ window._psAxis={}; window._psAxisFrame={on:false}; if(typeof window._psSetToolbarFrame==='function') window._psSetToolbarFrame(false); plotGraph(); return setStatus('Axes reset to automatic.'); }
        const bad=[];
        avail.forEach(k=>{ const o=W[k]; if(!o) return;
          if(o.min!==undefined&&o.max!==undefined&&o.min>=o.max){ bad.push(k.toUpperCase()+': From must be below To'); return; }
          if(o.scale==='log'&&((o.min!==undefined&&o.min<=0)||(o.max!==undefined&&o.max<=0))){ bad.push(k.toUpperCase()+': log axis needs values above 0'); return; }
          if(o.step!==undefined&&!(o.step>0)){ o.step=undefined; }
          if(o.rot!==undefined) o.rot=Math.max(0,Math.min(90,o.rot));
          window._psAxis[k]=o; });
        window._psAxisFrame={on:$('adFr').checked}; if(typeof window._psSetToolbarFrame==='function') window._psSetToolbarFrame(window._psAxisFrame.on);
        plotGraph(); setStatus(bad.length?('Axes applied, but skipped: '+bad.join('; ')+'.'):'Axes applied. Double-click any axis to reopen this dialog.');
      });
    setTimeout(()=>{ const sel=$('adAx'); if(!sel) return; paint();
      sel.onchange=()=>{ read(cur,tab); cur=sel.value; paint(); };
      document.querySelectorAll('#adTabs button').forEach(b=>{ b.onclick=()=>{ read(cur,tab); tab=b.dataset.t; paint(); }; });
    },40);
  };

  /* ---- double-click an axis on the graph to open the dialog on that axis ---- */
  function hook(){
    const cv=$('mainChart'); if(!cv||cv._ps78) return; cv._ps78=1;
    cv.addEventListener('dblclick',e=>{
      if(!window.chart||!chart.chartArea||window._psTool==='polyline') return; const ca=chart.chartArea, r=cv.getBoundingClientRect(), x=(e.clientX-r.left)*(chart.width/r.width), y=(e.clientY-r.top)*(chart.height/r.height);
      let k=null; if(y>ca.bottom&&x>=ca.left-8&&x<=ca.right+8) k='x'; else if(x<ca.left&&y>=ca.top-8&&y<=ca.bottom+8) k='y'; else if(x>ca.right&&chart.scales.y1&&y>=ca.top-8&&y<=ca.bottom+8) k='y1';
      if(k){ e.preventDefault(); H.axis(k); }
    });
  }
  hook(); setTimeout(hook,800); document.addEventListener('DOMContentLoaded',hook);
  /* menu entry in Format */
  const addMenu=()=>{ if(window._psFormat&&!window._psAxis78Menu){ window._psAxis78Menu=1; window._psFormat.add('Axes (full dialog)…',()=>H.axis()); } };
  addMenu(); setTimeout(addMenu,1200); window.addEventListener('load',()=>setTimeout(addMenu,300));
})();
/* ===== step 101: Format › Axis Quick Tools — equal 1:1 scale, pad ranges by %, round ranges to nice numbers ===== */
(function(){
  const $=id=>document.getElementById(id);
  const KEYS=['x','y','y1'];
  function extents(k){
    let lo=Infinity, hi=-Infinity; const add=v=>{ if(isFinite(v)){ if(v<lo) lo=v; if(v>hi) hi=v; } };
    (chart.data.datasets||[]).forEach(ds=>{
      if(ds._isDynamicFit||ds._isFit) return; const onY1=ds.yAxisID==='y1'; if(k==='y'&&onY1) return; if(k==='y1'&&!onY1) return;
      (ds.data||[]).forEach(pt=>{ if(pt&&typeof pt==='object'){ const v=k==='x'?pt.x:pt.y; add(+v); } });
    });
    if(k!=='y1') [].concat(window._psErrBars||[]).forEach(o=>{ if(!o||o.hidden||!o.pts) return;
      o.pts.forEach(q=>{ if(k==='x'){ if(q.ex1!=null){ add(q.x-q.ex1); add(q.x+q.ex2); } } else { const a=q.ey1!=null?q.ey1:q.e, b=q.ey2!=null?q.ey2:q.e; if(a!=null&&isFinite(a)){ add(q.y-a); add(q.y+b); } } }); });
    return hi>lo?[lo,hi]:null;
  }
  function setRange(k,mn,mx){ const o=window._psAxis[k]=Object.assign({},window._psAxis[k]); o.min=mn; o.max=mx; }
  function niceStep(sc){ const t=sc.ticks; return t&&t.length>1?Math.abs(t[1].value-t[0].value):0; }
  function run(){
    const act=$('aqA').value, pct=Math.max(0,Math.min(50,parseFloat($('aqP').value)||0)), done=[];
    window._psAxis=window._psAxis||{};
    if(act==='equal'){
      const sx=chart.scales.x, sy=chart.scales.y, ca=chart.chartArea;
      if(!sx||!sy||sx.type==='logarithmic'||sy.type==='logarithmic'||sx.type==='category') return setStatus('Equal scale needs linear numeric X and Y axes.');
      const w=ca.right-ca.left, h=ca.bottom-ca.top, xr=sx.max-sx.min, yr=sy.max-sy.min, ppu=Math.min(w/xr,h/yr), nxr=w/ppu, nyr=h/ppu, cx=(sx.max+sx.min)/2, cy=(sy.max+sy.min)/2;
      setRange('x',cx-nxr/2,cx+nxr/2); setRange('y',cy-nyr/2,cy+nyr/2); done.push('X and Y now use the same units per pixel (1:1)');
    } else {
      KEYS.forEach(k=>{
        const sc=chart.scales[k]; if(!sc||sc.type==='category') return;
        if(act==='pad'){ const e=extents(k); if(!e) return; let lo=e[0], hi=e[1];
          if(sc.type==='logarithmic'){ if(lo<=0) return; const f=Math.pow(hi/lo,pct/100); setRange(k,lo/f,hi*f); }
          else { const d=(hi-lo)*pct/100; setRange(k,lo-d,hi+d); } done.push(k.toUpperCase()); }
        else if(act==='nice'){
          if(sc.type==='logarithmic'){ if(!(sc.min>0)) return; setRange(k,Math.pow(10,Math.floor(Math.log10(sc.min))),Math.pow(10,Math.ceil(Math.log10(sc.max)))); done.push(k.toUpperCase()); }
          else { const st=niceStep(sc); if(!(st>0)) return; setRange(k,Math.floor(sc.min/st+1e-9)*st,Math.ceil(sc.max/st-1e-9)*st); done.push(k.toUpperCase()); } }
      });
      if(!done.length) return setStatus('Nothing to change on these axes.');
    }
    plotGraph();
    setStatus(act==='equal'?done[0]+'. Resizing the window can break 1:1 - run it again.':(act==='pad'?'Padded '+done.join(', ')+' by '+pct+'%.':'Rounded '+done.join(', ')+' to tidy tick values.')+' Use Format \u203a Axes (full dialog) to reset.');
  }
  function open(){
    if(!window.chart||!chart.scales||!chart.scales.x||!chart.scales.y) return setStatus('Plot an X/Y graph first.');
    showPrompt('Axis Quick Tools',
      '<label>Action<br><select class="num" id="aqA" style="width:100%"><option value="pad">Fit ranges to data with padding</option><option value="nice">Round ranges to tidy tick values</option><option value="equal">Equal scale 1:1 (same units per pixel on X and Y)</option></select></label><br><br>'+
      '<label>Padding % (for "Fit ranges to data")<br><input class="num" id="aqP" value="5" style="width:80px"></label>'+
      '<div class="small" style="margin-top:8px">Fit uses all data points plus any X/Y error bars. Applies to X, Y and the right Y axis. Log axes are padded multiplicatively.</div>',
      run);
  }
  window._psAxisQuick=open;
  const addMenu=()=>{ if(window._psFormat&&!window._psAxisQuickMenu){ window._psAxisQuickMenu=1; window._psFormat.add('Axis Quick Tools…',open); } };
  addMenu(); setTimeout(addMenu,1200); window.addEventListener('load',()=>setTimeout(addMenu,300));
})();
;
/* ===== step 79: right-click (or long-press) context menu on the graph — axis, legend, data point and plot-area menus ===== */
(function(){
  const H=window.__psIcons||{}; const $=id=>document.getElementById(id);
  const f5=v=>(v===undefined||v===null||isNaN(v))?'—':String(+Number(v).toPrecision(5));
  let menu=null;
  const closeMenu=()=>{ if(menu){ menu.remove(); menu=null; } };
  const click=id=>()=>{ const b=$(id); if(b) b.click(); };
  const replot=()=>{ try{ if(typeof syncActiveGraphFromUI==='function') syncActiveGraphFromUI(); }catch(e){} if(typeof plotGraph==='function') plotGraph(); };
  const ax=k=>(window._psAxis[k]=window._psAxis[k]||{});
  const findIn=(list,label)=>(list||[]).find(i=>i.label===label);
  const runA=l=>()=>{ const it=findIn(window._psAnalysisList,l); if(it) it.fn(); else setStatus('That command is not available in this build.'); };
  const runF=l=>()=>{ const it=findIn(window._psFormatList,l); if(it) it.fn(); else setStatus('That command is not available in this build.'); };

  function pos(e){ const cv=$('mainChart'), r=cv.getBoundingClientRect(); return {x:(e.clientX-r.left)*(chart.width/r.width), y:(e.clientY-r.top)*(chart.height/r.height)}; }
  function nearest(p){
    let best=null; chart.getSortedVisibleDatasetMetas().forEach(m=>{ const ds=chart.data.datasets[m.index]; if(!ds||ds._isDynamicFit||ds._psBand||/^95% (CI|PI)/.test(ds.label||'')) return;
      (m.data||[]).forEach((el,j)=>{ if(!el||el.skip||el.x===undefined) return; const d=Math.hypot(el.x-p.x,el.y-p.y); if(d<=14&&(!best||d<best.d)) best={d,ds:ds.label||('Series '+(m.index+1)),i:m.index,j,m}; }); });
    if(!best) return null; const pr=best.m.controller.getParsed(best.j); if(!pr) return null; best.px=window.PS83?PS83.inv('x',pr.x,chart):pr.x; best.py=window.PS83?PS83.inv('y',pr.y,chart):pr.y; return best;
  }
  function build(p){
    const ca=chart.chartArea, items=[], xs=chart.scales.x, ys=chart.scales.y, num=xs&&xs.type!=='category'&&ys&&ys.type!=='category';
    const sep=()=>items.push({sep:1}), hd=t=>items.push({head:t});
    const inX=p.y>ca.bottom&&p.x>=ca.left-8&&p.x<=ca.right+8, inY=p.x<ca.left&&p.y>=ca.top-8&&p.y<=ca.bottom+8, inY1=chart.scales.y1&&p.x>ca.right&&p.y>=ca.top-8&&p.y<=ca.bottom+8;
    const axisItems=k=>{ const sc=chart.scales[k], o=ax(k), cat=sc.type==='category', isLog=sc.type==='logarithmic';
      hd(({x:'X axis',y:'Y axis',y1:'Right Y axis'})[k]);
      items.push({label:'Axis dialog…',fn:()=>H.axis(k)});
      if(!cat){ items.push({label:'Autoscale this axis',fn:()=>{ delete ax(k).min; delete ax(k).max; if(typeof resetChartZoom==='function') resetChartZoom(); replot(); }});
        items.push({label:isLog?'Switch to linear scale':'Switch to log10 scale',fn:()=>{ if(k==='y'){ const cb=$('logY'); cb.checked=!cb.checked; } else ax(k).scale=isLog?'linear':'log'; replot(); }}); }
      items.push({label:o.reverse?'Normal direction':'Reverse direction',fn:()=>{ ax(k).reverse=!o.reverse; replot(); }});
      items.push({label:o.grid===false?'Show grid lines':'Hide grid lines',fn:()=>{ ax(k).grid=(o.grid===false); replot(); }});
      if(!cat) items.push({label:(o.minor>0)?'Remove minor ticks':'Add minor ticks',fn:()=>{ ax(k).minor=(o.minor>0)?0:4; replot(); }});
      if(window._psTickUI&&window._psTickUI.open) items.push({label:'Number format…',fn:()=>window._psTickUI.open()}); };
    if(inX) axisItems('x'); else if(inY) axisItems('y'); else if(inY1) axisItems('y1');
    else if(chart.legend&&p.x>=chart.legend.left&&p.x<=chart.legend.right&&p.y>=chart.legend.top&&p.y<=chart.legend.bottom){
      hd('Legend'); items.push({label:'Hide legend',fn:()=>{ const c=$('showLegend'); if(c){ c.checked=false; replot(); } }});
      if(findIn(window._psFormatList,'Legend…')) items.push({label:'Legend settings…',fn:runF('Legend…')}); }
    else {
      const inPlot=p.x>=ca.left&&p.x<=ca.right&&p.y>=ca.top&&p.y<=ca.bottom;
      const np=inPlot?nearest(p):null;
      const gh=(inPlot&&typeof window._psFindGhostAtPixel==='function')?window._psFindGhostAtPixel(chart,p.x,p.y,14):null;
      const exSz=(window._excludedRowIndices&&window._excludedRowIndices.size)||0;
      if(gh&&(!np||gh.d<=np.d)){
        hd('Masked point · Row #'+(gh.r+1)+' ('+gh.colName+')');
        items.push({label:'○ Unmask row #'+(gh.r+1),fn:()=>{ if(window._psApplyRowMaskSet) window._psApplyRowMaskSet([gh.r],'unmask','context menu'); }});
        if(exSz>1) items.push({label:'○ Unmask all ('+exSz+') rows',fn:()=>{ if(window.__psIcons&&window.__psIcons.unmaskAll) window.__psIcons.unmaskAll(); }});
        sep();
      } else if(np){
        const rIdx=typeof window._psRowIdxOfPoint==='function'?window._psRowIdxOfPoint(chart,np.i,np.j):-1;
        hd(np.ds+(rIdx>=0?' [Row #'+(rIdx+1)+']':'')+'  ('+(xs.type==='category'?xs.getLabelForValue(np.px):f5(np.px))+', '+f5(np.py)+')');
        items.push({label:'Copy point value',fn:()=>{ const t=(xs.type==='category'?xs.getLabelForValue(np.px):np.px)+'\t'+np.py; (navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(()=>setStatus('Copied: '+t.replace('\t',', ')),()=>setStatus('Clipboard not available here.')); }});
        if(num) items.push({label:'Label this point',fn:()=>{ snapshotState(); graphAnnotations.push({id:'a'+Date.now(),type:'text',x:np.px,y:np.py,text:'('+f5(np.px)+', '+f5(np.py)+')',color:'#1c2530'}); renderAnnotationList(); chart.update(); }});
        if(rIdx>=0&&typeof window._psApplyRowMaskSet==='function') items.push({label:'⊘ Mask row #'+(rIdx+1)+' (exclude from plot & fits)',fn:()=>window._psApplyRowMaskSet([rIdx],'mask','row #'+(rIdx+1))});
        if(window._psCursors&&typeof window._psCursors.pinPoint==='function'){
          items.push({label:'⌖ Pin to Cursor C1',fn:()=>window._psCursors.pinPoint(0,np.i,np.j)});
          items.push({label:'⌖ Pin to Cursor C2',fn:()=>window._psCursors.pinPoint(1,np.i,np.j)});
        }
        if(exSz>0) items.push({label:'○ Unmask all ('+exSz+') rows',fn:()=>{ if(window.__psIcons&&window.__psIcons.unmaskAll) window.__psIcons.unmaskAll(); }});
        sep();
      } else if(exSz>0&&inPlot){
        items.push({label:'○ Unmask all ('+exSz+') masked rows',fn:()=>{ if(window.__psIcons&&window.__psIcons.unmaskAll) window.__psIcons.unmaskAll(); }});
        sep();
      }
      if(num&&inPlot){ const vx=xs.getValueForPixel(p.x), vy=ys.getValueForPixel(p.y);
        if(!np) hd('x = '+f5(vx)+',  y = '+f5(vy));
        items.push({label:'Add text here…',fn:()=>showPrompt('Add Text Label','<label>Text<br><input class="num" style="width:100%" id="ctxTxt" placeholder="e.g. Peak response"></label>',()=>{ const t=$('ctxTxt').value; if(!t) return setStatus('Type some text first.'); snapshotState(); graphAnnotations.push({id:'a'+Date.now(),type:'text',x:vx,y:vy,text:t,color:'#1c2530'}); renderAnnotationList(); chart.update(); })});
        items.push({label:'Horizontal line at y = '+f5(vy),fn:()=>{ snapshotState(); graphAnnotations.push({id:'a'+Date.now(),type:'hline',value:vy,text:'',color:'#a4372f'}); renderAnnotationList(); chart.update(); }});
        items.push({label:'Vertical line at x = '+f5(vx),fn:()=>{ snapshotState(); graphAnnotations.push({id:'a'+Date.now(),type:'vline',value:vx,text:'',color:'#0f5c8c'}); renderAnnotationList(); chart.update(); }});
        if(window._psPeakBase){
          items.push({label:'⛰ Add Peak Seed at x = '+f5(vx),fn:()=>{ window._psPeakBase.open({ tab:'peaks' }); window._psPeakBase.addPeakAtData(vx,vy); }});
          items.push({label:'〰 Add Baseline Anchor Here',fn:()=>{ window._psPeakBase.open({ tab:'base' }); window._psPeakBase.addAnchorAtData(vx,vy); }});
        }
        sep(); }
      else if(!np) hd('Graph');
      items.push({label:'Reset zoom',fn:click('resetZoomBtn')});
      const ct=$('chartTypeSelect');
      if(ct&&ct.options.length) items.push({label:'Graph type',sub:[...ct.options].map(o=>({label:o.textContent,fn:()=>{ ct.value=o.value; ct.dispatchEvent(new Event('change')); replot(); },on:o.value===ct.value}))});
      const sg=$('showGrid');
      if(sg) items.push({label:'Gridlines',sub:[...sg.options].map(o=>({label:o.textContent,fn:()=>{ sg.value=o.value; sg.dispatchEvent(new Event('change')); },on:o.value===sg.value}))});
      const lg=$('showLegend'), ly=$('logY');
      if(lg) items.push({label:lg.checked?'Hide legend':'Show legend',fn:()=>{ lg.checked=!lg.checked; replot(); }});
      if(ly) items.push({label:ly.checked?'Linear Y axis':'Log Y axis',fn:()=>{ ly.checked=!ly.checked; replot(); }});
      sep();
      const fitSub=[{label:'Add linear trendline',fn:click('addTrendBtn')}];
      if(window._psPeakBase) fitSub.push({label:'⛰ Peak Picker & Baseline…',fn:()=>window._psPeakBase.open({ tab:'peaks' })});
      if(window._psResidDock) fitSub.push({label:window._psResidDock.isOpen()?'Hide Residuals Strip':'Show Residuals Strip',fn:()=>{ const d=window._psResidDock; if(d.isOpen()) d.hide(true); else if(window._lastFit) d.show(window._lastFit); else setStatus('Run a fit first.'); }});
      ['Curve Fit… (10 models)','Compare Fit Models (AICc)…','Inverse Prediction (find X for Y)…','Error Bars…','Manage Error Bars…','Linear Fit with X & Y Errors…','Clear All Fit Lines'].forEach(l=>{ if(findIn(window._psAnalysisList,l)) fitSub.push({label:l.replace(/ \(10 models\)/,''),fn:runA(l)}); });
      items.push({label:'Fit & analysis',sub:fitSub});
      if((window._psFormatList||[]).length) items.push({label:'Format',sub:window._psFormatList.map(it=>({label:it.label,fn:it.fn}))});
      if((window._psAnalysisList||[]).length) items.push({label:'All analysis commands',sub:window._psAnalysisList.map(it=>({label:it.label,fn:it.fn}))});
      sep();
      items.push({label:'Copy graph as image',fn:()=>{ const cv=$('mainChart'); if(!navigator.clipboard||!window.ClipboardItem) return setStatus('Image copy not supported here — use Export PNG.'); cv.toBlob(b=>{ if(!b) return setStatus('Nothing to copy.'); navigator.clipboard.write([new ClipboardItem({'image/png':b})]).then(()=>setStatus('Graph copied to clipboard.'),()=>setStatus('Copy was blocked by the browser — use Export PNG.')); }); }});
      items.push({label:'Export PNG',fn:click('tbExportPng')});
      if($('tbExportCsv')) items.push({label:'Export data as CSV',fn:click('tbExportCsv')}); }
    return items;
  }
  function show(e){
    if(!window.chart||!chart.chartArea||!$('mainChart')||window._psTool==='polyline') return false;
    const p=pos(e); closeMenu(); const items=build(p); if(!items.length) return false;
    const dk=document.body.getAttribute('data-theme')==='dark';
    menu=document.createElement('div'); menu.id='psCtxMenu';
    menu.style.cssText='position:fixed;z-index:100001;background:'+(dk?'#1e242c':'#fff')+';border:1px solid '+(dk?'#475569':'#888')+';box-shadow:2px 4px 14px rgba(0,0,0,.38);padding:3px 0;min-width:210px;max-width:min(330px,92vw);max-height:72vh;overflow:auto;font:13px Arial,sans-serif;color:'+(dk?'#e2e8f0':'#111');
    const row=(it,parent)=>{
      if(it.sep){ const s=document.createElement('div'); s.style.cssText='height:1px;background:'+(dk?'#334155':'#ddd')+';margin:3px 0'; parent.appendChild(s); return; }
      const d=document.createElement('div');
      if(it.head){ d.textContent=it.head; d.style.cssText='padding:4px 14px;font-size:11px;color:'+(dk?'#94a3b8':'#666')+';font-weight:bold;border-bottom:1px solid '+(dk?'#334155':'#eee')+';margin-bottom:2px'; parent.appendChild(d); return; }
      d.style.cssText='padding:6px 14px;cursor:pointer;white-space:nowrap;display:flex;justify-content:space-between;gap:12px'; d.textContent=(it.on?'✓ ':'')+it.label;
      d.onmouseenter=()=>d.style.background=dk?'#2b4159':'#dcecfa'; d.onmouseleave=()=>d.style.background='';
      parent.appendChild(d);
      if(it.sub){ const arrow=document.createElement('span'); arrow.textContent='▸'; d.appendChild(arrow);
        const box=document.createElement('div'); box.style.cssText='display:none;background:'+(dk?'#151a21':'#f7fafc')+';border-left:3px solid #3a9bbd;max-height:34vh;overflow:auto'; parent.appendChild(box);
        it.sub.forEach(s=>row(s,box)); box.querySelectorAll('div').forEach(x=>{ x.style.paddingLeft='22px'; });
        d.onclick=ev=>{ ev.stopPropagation(); const open=box.style.display==='none'; box.style.display=open?'block':'none'; arrow.textContent=open?'▾':'▸'; }; }
      else d.onclick=ev=>{ ev.stopPropagation(); closeMenu(); try{ it.fn(); }catch(err){ setStatus('Error: '+err.message); } };
    };
    items.forEach(it=>row(it,menu)); document.body.appendChild(menu);
    const w=menu.offsetWidth,h=menu.offsetHeight; menu.style.left=Math.max(4,Math.min(e.clientX,innerWidth-w-4))+'px'; menu.style.top=Math.max(4,Math.min(e.clientY,innerHeight-h-4))+'px';
    return true;
  }
  document.addEventListener('mousedown',e=>{ if(menu&&!menu.contains(e.target)) closeMenu(); },true);
  document.addEventListener('touchstart',e=>{ if(menu&&!menu.contains(e.target)) closeMenu(); },{capture:true,passive:true});
  document.addEventListener('keydown',e=>{ if(e.key==='Escape') closeMenu(); });
  window.addEventListener('resize',closeMenu); window.addEventListener('blur',closeMenu);
  function hook(){
    const cv=$('mainChart'); if(!cv||cv._ps79) return; cv._ps79=1;
    cv.addEventListener('contextmenu',e=>{ if(show(e)) e.preventDefault(); });
    /* long-press fallback for touch screens that do not send "contextmenu" */
    let t=null,sx=0,sy=0,fired=false;
    cv.addEventListener('touchstart',e=>{ if(e.touches.length!==1) return; const q=e.touches[0]; sx=q.clientX; sy=q.clientY; fired=false; clearTimeout(t); t=setTimeout(()=>{ fired=show({clientX:sx,clientY:sy}); },600); },{passive:true});
    cv.addEventListener('touchmove',e=>{ const q=e.touches[0]; if(q&&Math.hypot(q.clientX-sx,q.clientY-sy)>8) clearTimeout(t); },{passive:true});
    cv.addEventListener('touchend',e=>{ clearTimeout(t); if(fired){ e.preventDefault(); fired=false; } });
  }
  hook(); setTimeout(hook,800); document.addEventListener('DOMContentLoaded',hook);
  window._psCtxMenu={show,close:closeMenu,build};
})();
