(function(){
  const S=b=>'<svg viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" fill="none" stroke-linecap="round" stroke-linejoin="round">'+b+'</svg>';
  const PG='<path d="M3 1.5h7l3 3v10H3z" fill="#fff" stroke="#666"/>';
  const AX='<path d="M2.5 2v11.5H14" stroke="#444"/>';
  const FLP='<path d="M2 2h10l2 2v10H2z" fill="#3b6fb6" stroke="#244a80"/><rect x="4.5" y="2.5" width="6" height="3.5" fill="#fff" stroke="none"/><rect x="4" y="9" width="8" height="5" fill="#dfe6f2" stroke="none"/>';
  const FOLD='<path d="M1.5 4h5l1.5 1.5h6.5V13h-13z" fill="#f2c94c" stroke="#a67c00"/>';
  const MG='<circle cx="6.5" cy="6.5" r="3.5" fill="#e8f4ff" stroke="#333"/><path d="M9.2 9.2L14 14" stroke="#333" stroke-width="1.8"/>';
  const ARW=(d)=>'<path d="'+d+'" stroke="#333" stroke-width="1.4"/>';
  const I={
    new:PG+'<path d="M11 9v5M8.5 11.5h5" stroke="#2a9d3a" stroke-width="2"/>',
    book:'<rect x="2" y="3" width="12" height="10" fill="#fff" stroke="#2b7a9b"/><path d="M2 6h12M6 3v10" stroke="#2b7a9b"/><rect x="2.5" y="3.5" width="3" height="2" fill="#ffe97a" stroke="none"/>',
    sheet:'<rect x="2" y="2" width="12" height="12" fill="#fff" stroke="#555"/><path d="M2 5h12M2 8h12M2 11h12M6 2v12M10 2v12" stroke="#999"/><rect x="2.5" y="2.5" width="3" height="2" fill="#ffe97a" stroke="none"/>',
    graph:PG+'<path d="M5 12l2-3 2 1.5 2-4" stroke="#d33" stroke-width="1.4"/>',
    matrix:'<rect x="2" y="2" width="12" height="12" fill="#fff" stroke="#555"/><g fill="#4a7ab8" stroke="none"><rect x="4" y="4" width="2" height="2"/><rect x="7" y="4" width="2" height="2"/><rect x="10" y="4" width="2" height="2"/><rect x="4" y="7" width="2" height="2"/><rect x="7" y="7" width="2" height="2" fill="#d33"/><rect x="10" y="7" width="2" height="2"/><rect x="4" y="10" width="2" height="2"/><rect x="7" y="10" width="2" height="2"/><rect x="10" y="10" width="2" height="2"/></g>',
    open:FOLD, tmpl:FOLD+'<path d="M9 9h4M9 11h4" stroke="#a67c00"/>',
    save:FLP, saveall:'<path d="M4 1.5h9v9" stroke="#244a80"/>'+FLP.replace('M2 2','M1.5 4.5').replace('10l2 2v10H2z','10l2 2v9H1.5z'),
    print:'<rect x="4" y="2" width="8" height="4" fill="#fff" stroke="#555"/><rect x="2" y="6" width="12" height="6" rx="1" fill="#bbb" stroke="#555"/><rect x="4" y="10" width="8" height="4" fill="#fff" stroke="#555"/>',
    preview:PG+'<circle cx="9" cy="9" r="2.5" fill="#e8f4ff" stroke="#333"/><path d="M11 11l3 3" stroke="#333" stroke-width="1.6"/>',
    copypage:'<rect x="2.5" y="2.5" width="7" height="9" fill="#fff" stroke="#666"/><rect x="6.5" y="5.5" width="7" height="9" fill="#fff" stroke="#666"/>',
    paste:'<rect x="3" y="3" width="10" height="11" rx="1" fill="#d9b26b" stroke="#8a6a2a"/><rect x="6" y="1.5" width="4" height="3" fill="#888" stroke="#444"/><rect x="5" y="7" width="6" height="6" fill="#fff" stroke="#666"/>',
    cut:'<circle cx="4.5" cy="12" r="2" stroke="#c22"/><circle cx="11.5" cy="12" r="2" stroke="#c22"/><path d="M5.5 10L11 2M10.5 10L5 2" stroke="#555"/>',
    copy:'<rect x="2.5" y="2.5" width="7" height="9" fill="#fff" stroke="#666"/><rect x="6.5" y="5.5" width="7" height="9" fill="#e8f0ff" stroke="#3b6fb6"/>',
    del:'<path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="#d22" stroke-width="2"/>',
    undo:'<path d="M5 6H10a3.5 3.5 0 010 7H6" stroke="#2f6fb5" stroke-width="1.8"/><path d="M7.5 2.5L4 6l3.5 3.5" stroke="#2f6fb5" stroke-width="1.8"/>',
    redo:'<path d="M11 6H6a3.5 3.5 0 000 7h4" stroke="#2f6fb5" stroke-width="1.8"/><path d="M8.5 2.5L12 6 8.5 9.5" stroke="#2f6fb5" stroke-width="1.8"/>',
    import:'<path d="M8 2v8M4.5 7L8 10.5 11.5 7" stroke="#2a8a3a" stroke-width="1.8"/><path d="M2.5 13.5h11" stroke="#444"/>',
    export:'<path d="M8 11V3M4.5 6L8 2.5 11.5 6" stroke="#c0392b" stroke-width="1.8"/><path d="M2.5 13.5h11" stroke="#444"/>',
    merge:'<rect x="1.5" y="2" width="6" height="5" fill="#fff" stroke="#555"/><rect x="8.5" y="2" width="6" height="5" fill="#fff" stroke="#555"/><rect x="4" y="9" width="8" height="5" fill="#fff" stroke="#555"/><path d="M3 5l2 1.5M13 5l-2 1.5" stroke="#d33"/>',
    stats:AX+'<path d="M5 12V8M8 12V4M11 12V7" stroke="#3b7dd8" stroke-width="2"/>',
    fit:AX+'<path d="M4 11C6 4 9 4 13 9" stroke="#d33" stroke-width="1.6"/><g fill="#333" stroke="none"><circle cx="5" cy="9" r="1"/><circle cx="8" cy="6" r="1"/><circle cx="11" cy="8" r="1"/></g>',
    peaks:AX+'<path d="M3.5 12l3-7 2 4 2-6 3 9" stroke="#2b8a3e" stroke-width="1.5"/>',
    find:MG, 
    line:AX+'<path d="M4 11l3-4 3 2 3-5" stroke="#d33" stroke-width="1.6"/>',
    scatter:AX+'<g fill="#3366cc" stroke="none"><circle cx="5" cy="10" r="1.2"/><circle cx="7.5" cy="6.5" r="1.2"/><circle cx="10" cy="9" r="1.2"/><circle cx="12.5" cy="4.5" r="1.2"/></g>',
    linesym:AX+'<path d="M4.5 10l3-4 3 2.5 2.5-4.5" stroke="#d33" stroke-width="1.2"/><g fill="#3366cc" stroke="none"><circle cx="4.5" cy="10" r="1.3"/><circle cx="7.5" cy="6" r="1.3"/><circle cx="10.5" cy="8.5" r="1.3"/><circle cx="13" cy="4" r="1.3"/></g>',
    column:AX+'<g fill="#d33" stroke="none"><rect x="4.5" y="8" width="2.2" height="5"/><rect x="7.6" y="4" width="2.2" height="9"/><rect x="10.7" y="6.5" width="2.2" height="6.5"/></g>',
    bar:AX+'<g fill="#3366cc" stroke="none"><rect x="3.5" y="3.5" width="5" height="2.2"/><rect x="3.5" y="6.8" width="9" height="2.2"/><rect x="3.5" y="10" width="7" height="2.2"/></g>',
    area:AX+'<path d="M3.5 12.5L6 7l3 3 4-6v8.5z" fill="#9ec5f2" stroke="#3366cc"/>',
    pie:'<circle cx="8" cy="8" r="6" fill="#f2c94c" stroke="#555"/><path d="M8 8V2a6 6 0 015.5 8z" fill="#d33" stroke="#555"/><path d="M8 8l5.5 2A6 6 0 018 14z" fill="#3b7dd8" stroke="#555"/>',
    box:AX+'<rect x="6" y="5" width="4" height="5" fill="#c9e3ff" stroke="#3366cc"/><path d="M8 3v2M8 10v3M7 3h2M7 13h2M6 7.5h4" stroke="#3366cc"/>',
    hist:AX+'<g fill="#7ab55c" stroke="#3b7a2b"><rect x="4" y="9" width="2" height="4"/><rect x="6" y="5" width="2" height="8"/><rect x="8" y="3" width="2" height="10"/><rect x="10" y="7" width="2" height="6"/></g>',
    contour:'<rect x="2" y="2" width="12" height="12" fill="#fff" stroke="#555"/><ellipse cx="8" cy="8" rx="4.5" ry="3" stroke="#d33"/><ellipse cx="8" cy="8" rx="2.2" ry="1.4" stroke="#3366cc"/>',
    surface:'<path d="M2 11l6-3 6 3-6 3z" fill="#bfe0ff" stroke="#3366cc"/><path d="M2 11V7l6-3 6 3v4" stroke="#3366cc"/><path d="M8 4v10" stroke="#3366cc"/>',
    polar:'<circle cx="8" cy="8" r="6" stroke="#555"/><circle cx="8" cy="8" r="3" stroke="#aaa"/><path d="M8 2v12M2 8h12M8 8l4-3" stroke="#d33"/>',
    sortasc:'<path d="M4 3v9M2 10l2 2.5L6 10" stroke="#2f6fb5" stroke-width="1.4"/><path d="M8 4h2M8 7h4M8 10h6" stroke="#333" stroke-width="1.5"/>',
    sortdesc:'<path d="M4 3v9M2 10l2 2.5L6 10" stroke="#c0392b" stroke-width="1.4"/><path d="M8 4h6M8 7h4M8 10h2" stroke="#333" stroke-width="1.5"/>',
    filter:'<path d="M2 3h12L9.5 8.5V13l-3-1.5V8.5z" fill="#cfe3fb" stroke="#3366cc"/>',
    mask:'<rect x="2" y="3" width="12" height="10" fill="#fff" stroke="#555"/><path d="M2 3l12 10M14 3L2 13" stroke="#d33"/>',
    transpose:'<rect x="2" y="2" width="12" height="12" fill="#fff" stroke="#555"/><path d="M2 2l12 12" stroke="#3366cc"/><path d="M5 9v3M8 11h3" stroke="#d33"/>',
    fx:'<text x="1" y="12" font-family="Georgia,serif" font-style="italic" font-weight="700" font-size="11" fill="#2f6fb5" stroke="none">f(x)</text>',
    normalize:AX+'<path d="M4 12h9M4 4h9" stroke="#999" stroke-dasharray="2 1.5"/><path d="M4 11c3 0 3-6 9-6" stroke="#d33" stroke-width="1.5"/>',
    smooth:AX+'<path d="M4 10l1.5-3 1.5 3 1.5-3 1.5 3 1.5-3" stroke="#bbb"/><path d="M4 9C7 4 10 12 13 6" stroke="#2b8a3e" stroke-width="1.6"/>',
    fft:AX+'<path d="M4 12V9M6 12V4M8 12V8M10 12V6M12 12V10" stroke="#8e44ad" stroke-width="1.6"/>',
    baseline:AX+'<path d="M3.5 11c3-1 5 0 9.5-3" stroke="#d33" stroke-dasharray="2 1.5"/><path d="M4 10l2-4 2 3 2-5 2 4" stroke="#3366cc"/>',
    // left tool column
    pointer:'<path d="M4 2l8 6.5-3.5.7 2 4-1.6.8-2-4L5 12z" fill="#fff" stroke="#222"/>',
    zoomin:MG+'<path d="M5 6.5h3M6.5 5v3" stroke="#333"/>', zoomout:MG+'<path d="M5 6.5h3" stroke="#333"/>',
    pan:'<path d="M5 8V4.5a1 1 0 012 0V8m0-4a1 1 0 012 0v4m0-3a1 1 0 012 0v5c0 2-1.5 3.5-3.5 3.5S5 13 4 11L3 9a1 1 0 011.5-1L5 9" fill="#fff" stroke="#333"/>',
    reader:'<path d="M8 2v12M2 8h12" stroke="#333"/><circle cx="8" cy="8" r="3" stroke="#d33"/>',
    selector:'<path d="M2 8h12" stroke="#333"/><path d="M5 5v6M11 5v6" stroke="#d33" stroke-width="1.6"/><path d="M5 8h6" stroke="#d33" stroke-width="3" opacity=".35"/>',
    maskpts:'<rect x="2.5" y="2.5" width="11" height="11" stroke="#dc2626" stroke-dasharray="2 1.5"/><circle cx="6.5" cy="8.5" r="2" fill="#2f6fb5" stroke="none"/><path d="M9.2 4.8l3 3M12.2 4.8l-3 3" stroke="#dc2626" stroke-width="1.5"/>',
    screen:'<circle cx="8" cy="8" r="4" stroke="#333"/><path d="M8 1.5v4M8 10.5v4M1.5 8h4M10.5 8h4" stroke="#333"/><circle cx="8" cy="8" r="1" fill="#d33" stroke="none"/>',
    roi:'<rect x="3" y="3" width="10" height="10" stroke="#3366cc" stroke-dasharray="2 1.5"/><circle cx="3" cy="3" r="1.2" fill="#3366cc"/><circle cx="13" cy="13" r="1.2" fill="#3366cc"/>',
    text:'<text x="3.5" y="13" font-family="Georgia,serif" font-weight="700" font-size="13" fill="#222" stroke="none">T</text>',
    arrow:'<path d="M3 13L12 4M7 4h5v5" stroke="#222" stroke-width="1.6"/>',
    hline:'<path d="M2 13L14 3" stroke="#222" stroke-width="1.4"/>',
    rect:'<rect x="2.5" y="4" width="11" height="8" fill="#cfe3fb" stroke="#3366cc"/>',
    ellipse:'<ellipse cx="8" cy="8" rx="6" ry="4.5" fill="#fde2d6" stroke="#c0592b"/>',
    polyline:'<path d="M2.5 12l3-7 4 5 4-7" stroke="#222"/><g fill="#fff" stroke="#222"><rect x="1.5" y="11" width="2" height="2"/><rect x="4.5" y="4" width="2" height="2"/><rect x="8.5" y="9" width="2" height="2"/><rect x="12.5" y="2.5" width="2" height="2"/></g>',
    curve:'<path d="M2.5 12C5 2 9 2 13.5 12" stroke="#222"/>',
    ruler:'<rect x="1.5" y="6" width="13" height="4" fill="#f6e38a" stroke="#8a7a1a"/><path d="M4 6v2M6.5 6v3M9 6v2M11.5 6v3" stroke="#8a7a1a"/>',
    stamp:'<path d="M8 2l2 4h4l-3.2 2.6L12 13 8 10.5 4 13l1.2-4.4L2 6h4z" fill="#f2c94c" stroke="#a67c00"/>',
    layers:'<path d="M8 2l6 3-6 3-6-3z" fill="#cfe3fb" stroke="#3366cc"/><path d="M2 8l6 3 6-3M2 11l6 3 6-3" stroke="#3366cc"/>',
    legend:'<rect x="2" y="3" width="12" height="10" fill="#fff" stroke="#555"/><path d="M4 6h3M4 9h3M4 12h0" stroke="#d33" stroke-width="1.6"/><path d="M9 6h4M9 9h3" stroke="#555"/>',
    // format row
    fill:'<path d="M3 9l5-6 5 5-5 5z" fill="#fff" stroke="#333"/><path d="M13 11c1 1.4 1 2.5 0 3-1-.5-1-1.6 0-3z" fill="#2f6fb5" stroke="#2f6fb5"/><rect x="1.5" y="14" width="13" height="1.5" fill="#ffd400" stroke="none"/>',
    pattern:'<rect x="2" y="2" width="12" height="12" fill="#fff" stroke="#555"/><path d="M2 8l6-6M2 13l11-11M5 14l9-9M10 14l4-4" stroke="#555"/>',
    linecol:'<path d="M3 13L11 3l2 1.5-8 10z" fill="#fff" stroke="#333"/><rect x="1.5" y="14" width="13" height="1.5" fill="#d33" stroke="none"/>',
    border:'<rect x="2.5" y="2.5" width="11" height="11" stroke="#333"/><path d="M8 2.5v11M2.5 8h11" stroke="#aaa" stroke-dasharray="1.5 1.5"/>',
    bold:'<text x="3.5" y="13" font-family="Arial" font-weight="900" font-size="13" fill="#222" stroke="none">B</text>',
    italic:'<text x="5" y="13" font-family="Georgia,serif" font-style="italic" font-size="13" fill="#222" stroke="none">I</text>',
    underline:'<text x="3.5" y="12" font-family="Arial" font-size="12" fill="#222" stroke="none">U</text><path d="M3 14.5h9" stroke="#222"/>',
    alignl:'<path d="M2 3.5h12M2 6.5h8M2 9.5h12M2 12.5h8" stroke="#333"/>', alignc:'<path d="M2 3.5h12M4 6.5h8M2 9.5h12M4 12.5h8" stroke="#333"/>', alignr:'<path d="M2 3.5h12M6 6.5h8M2 9.5h12M6 12.5h8" stroke="#333"/>',
    grid:'<rect x="2" y="2" width="12" height="12" stroke="#555"/><path d="M2 6h12M2 10h12M6 2v12M10 2v12" stroke="#bbb"/>',
    axis:'<path d="M3 2v11h11" stroke="#333" stroke-width="1.4"/><path d="M3 5h2M3 8h2M6 13v-2M9 13v-2M12 13v-2" stroke="#333"/>',
    // bottom bar
    dotline:'<path d="M2 13L14 3" stroke="#222" stroke-dasharray="1.5 2" stroke-width="1.6"/>',
    dashline:'<path d="M2 13L14 3" stroke="#222" stroke-dasharray="4 2" stroke-width="1.4"/>',
    colors:'<rect x="2" y="9" width="3" height="5" fill="#d33" stroke="none"/><rect x="6.5" y="4" width="3" height="10" fill="#3366cc" stroke="none"/><rect x="11" y="7" width="3" height="7" fill="#2b8a3e" stroke="none"/>',
    front:'<rect x="2.5" y="2.5" width="8" height="8" fill="#fff" stroke="#666"/><rect x="5.5" y="5.5" width="8" height="8" fill="#9ec5f2" stroke="#3366cc"/>',
    back:'<rect x="5.5" y="5.5" width="8" height="8" fill="#fff" stroke="#666"/><rect x="2.5" y="2.5" width="8" height="8" fill="#9ec5f2" stroke="#3366cc"/>',
    group:'<rect x="2" y="2" width="5" height="5" fill="#cfe3fb" stroke="#3366cc"/><rect x="9" y="9" width="5" height="5" fill="#fde2d6" stroke="#c0592b"/><rect x="1" y="1" width="14" height="14" stroke="#555" stroke-dasharray="2 1.5"/>',
    lock:'<rect x="3.5" y="7" width="9" height="7" rx="1" fill="#f2c94c" stroke="#8a6a00"/><path d="M5.5 7V5a2.5 2.5 0 015 0v2" stroke="#555"/>',
    al_l:'<path d="M2.5 2v12" stroke="#333"/><rect x="4" y="3.5" width="8" height="3" fill="#9ec5f2" stroke="#3366cc"/><rect x="4" y="9" width="5" height="3" fill="#9ec5f2" stroke="#3366cc"/>',
    al_r:'<path d="M13.5 2v12" stroke="#333"/><rect x="4" y="3.5" width="8" height="3" fill="#9ec5f2" stroke="#3366cc"/><rect x="7" y="9" width="5" height="3" fill="#9ec5f2" stroke="#3366cc"/>',
    al_t:'<path d="M2 2.5h12" stroke="#333"/><rect x="3.5" y="4" width="3" height="8" fill="#9ec5f2" stroke="#3366cc"/><rect x="9" y="4" width="3" height="5" fill="#9ec5f2" stroke="#3366cc"/>',
    al_b:'<path d="M2 13.5h12" stroke="#333"/><rect x="3.5" y="4" width="3" height="8" fill="#9ec5f2" stroke="#3366cc"/><rect x="9" y="7" width="3" height="5" fill="#9ec5f2" stroke="#3366cc"/>',
    dist:'<path d="M2.5 2v12M13.5 2v12" stroke="#333"/><rect x="6.5" y="4" width="3" height="8" fill="#9ec5f2" stroke="#3366cc"/>',
    rot:'<path d="M12.5 8A4.5 4.5 0 118 3.5" stroke="#333" stroke-width="1.5"/><path d="M8 1l2.5 2.5L8 6" stroke="#333" stroke-width="1.5"/>',
    flip:'<path d="M8 2v12" stroke="#333" stroke-dasharray="2 1.5"/><path d="M2.5 11V5l4 3zM13.5 11V5l-4 3z" fill="#9ec5f2" stroke="#3366cc"/>'
  };
  const msg=t=>{const m=document.getElementById('statMsg'); if(m) m.textContent=t;};
  /* a few demo icons borrow the app's existing real buttons when they exist */
  const REAL={undo:'tbUndo',redo:'tbRedo',import:'tbImport',export:'tbExportPng',line:null};
  function btn(it,toolMode){
    const b=document.createElement('button'); b.type='button'; b.className='oi-b'; b.title=it[1]; b.innerHTML=S(I[it[0]]||I.new);
    b.onclick=()=>{
      if(toolMode){ b.parentNode.querySelectorAll('.oi-b.on').forEach(x=>x.classList.remove('on')); b.classList.add('on'); }
      const h=window.__psIcons&&window.__psIcons[it[0]]; if(h){ h(toolMode); return; }
      const rid=REAL[it[0]], real=rid&&document.getElementById(rid);
      if(real){ real.click(); return; }
      if(window.PS_LAB_POLISH_PRO&&window.PS_LAB_POLISH_PRO.handleIconFallback) window.PS_LAB_POLISH_PRO.handleIconFallback(it[0],it[1]); else msg(it[1]);
    };
    return b;
  }
  function sel(opts,w){ const s=document.createElement('select'); s.className='oi-sel'+(w?' w':''); opts.forEach(o=>{const e=document.createElement('option'); e.textContent=o; s.appendChild(e);}); s.onchange=()=>msg('Selected: '+s.value); return s; }
  function fill(row,items,toolMode){
    items.forEach(it=>{
      if(it==='|'){ const s=document.createElement('span'); s.className='oi-sep'; row.appendChild(s); }
      else if(Array.isArray(it)&&it[0]==='sel') row.appendChild(sel(it[1],it[2]));
      else row.appendChild(btn(it,toolMode));
    });
  }
  const R1=[['new','New Project'],['book','New Workbook'],['sheet','New Worksheet'],['graph','New Graph'],['matrix','New Matrix'],'|',
    ['open','Open'],['tmpl','Open Template'],['save','Save Project'],['saveall','Save All'],'|',
    ['print','Print'],['preview','Print Preview'],['copypage','Copy Page'],'|',
    ['sel',['100%','25%','50%','75%','150%','200%'],true],'|',
    ['import','Import Data'],['export','Export Graph'],['merge','Merge Graphs'],'|',
    ['stats','Statistics on Columns'],['fit','Nonlinear Curve Fit'],['peaks','Peak Analyzer'],['find','Find']];
  const R2=[['line','Line'],['scatter','Scatter'],['linesym','Line + Symbol'],['column','Column'],['bar','Bar'],['area','Area'],['pie','Pie'],['box','Box Chart'],['hist','Histogram'],['contour','Contour'],['surface','3D Surface'],['polar','Polar'],'|',
    ['sortasc','Sort Ascending'],['sortdesc','Sort Descending'],['filter','Filter'],['mask','Mask'],['transpose','Transpose'],['fx','Set Column Values'],'|',
    ['normalize','Normalize'],['smooth','Smooth'],['fft','FFT'],['baseline','Baseline'],'|',
    ['undo','Undo'],['redo','Redo'],['cut','Cut'],['copy','Copy'],['paste','Paste'],['del','Delete']];
  const R3=[['fill','Fill Color'],['pattern','Pattern'],['linecol','Line Color'],['sel',['Solid','Dash','Dot','Dash Dot'],true],['sel',['0.5','1','1.5','2','3'],true],['border','Border Color'],'|',
    ['sel',['Arial','Times New Roman','Calibri','Courier New'],true],['sel',['9','10','12','14','18','24'],true],['bold','Bold'],['italic','Italic'],['underline','Underline'],'|',
    ['alignl','Align Left'],['alignc','Align Center'],['alignr','Align Right'],'|',['grid','Grid Lines'],['axis','Axis'],['legend','Legend'],['layers','Layers'],['stamp','Mark']];
  const TOOLS=[['pointer','Pointer'],['zoomin','Zoom In'],['zoomout','Zoom Out'],['pan','Pan'],'|',['reader','Data Reader'],['maskpts','Mask Points on Graph'],['selector','Data Selector'],['screen','Screen Reader'],['roi','Region of Interest'],'|',
    ['polyline','Polyline'],['curve','Curve'],'|',['ruler','Ruler']];
  const BOT=[['hline','Line'],['arrow','Arrow'],['rect','Rectangle'],['ellipse','Ellipse'],['text','Text'],['colors','Plot Colors'],'|',
    ['front','Bring to Front'],['back','Send to Back'],['group','Group'],['lock','Lock'],'|',
    ['al_l','Align Left'],['al_r','Align Right'],['al_t','Align Top'],['al_b','Align Bottom'],['dist','Distribute'],'|',['rot','Rotate'],['flip','Flip'],['sel',['10','12','14','18','24'],true]];

  function build(){
    if(document.getElementById('oIcons')) return;
    const mb=document.getElementById('menubar'), tb=document.getElementById('toolbar'), body=document.getElementById('body'), sb=document.getElementById('statusbar');
    if(!mb||!body) return;
    const wrap=document.createElement('div'); wrap.id='oIcons'; wrap.style.flex='none';
    [R1,R2,R3].forEach(r=>{ const row=document.createElement('div'); row.className='oi-row'; fill(row,r); wrap.appendChild(row); });
    (tb && tb.parentNode ? tb.parentNode : (mb.parentNode || body)).insertBefore(wrap, (tb && tb.parentNode) ? tb : mb.nextSibling);
    /* left: vertical tabs + tool column */
    const vl=document.createElement('div'); vl.id='oVL'; vl.className='oi-vtabs';
    ['Project Explorer (1)','Messages Log','Smart Hint Log'].forEach(n=>{ const b=document.createElement('button'); b.textContent=n; b.onclick=()=>{ if(window.PS_LAB_POLISH_PRO&&window.PS_LAB_POLISH_PRO.handlePanelTab) window.PS_LAB_POLISH_PRO.handlePanelTab(n); else msg(n); }; vl.appendChild(b); });
    const tools=document.createElement('div'); tools.id='oTools'; fill(tools,TOOLS,true);
    tools.querySelector('.oi-b').classList.add('on');
    body.insertBefore(tools, body.firstChild); body.insertBefore(vl, body.firstChild);
    /* right: vertical tabs */
    const vr=document.createElement('div'); vr.id='oVR'; vr.className='oi-vtabs';
    ['Apps','Object Manager'].forEach(n=>{ const b=document.createElement('button'); b.textContent=n; b.onclick=()=>{ if(window.PS_LAB_POLISH_PRO&&window.PS_LAB_POLISH_PRO.handlePanelTab) window.PS_LAB_POLISH_PRO.handlePanelTab(n); else msg(n); }; vr.appendChild(b); });
    body.appendChild(vr);
    /* bottom drawing/alignment bar */
    if(sb){ const bot=document.createElement('div'); bot.id='oBot'; fill(bot,BOT); sb.parentNode.insertBefore(bot,sb); }
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',build); else build();
})();
;
/* ===== Real menus + Search (replaces the "not implemented yet" stubs) ===== */
(function(){
  const H=()=>window.__psIcons||{};
  const run=k=>()=>{ const f=H()[k]; if(f) f(); else setStatus('Action not available.'); };
  const click=id=>()=>{ const e=document.getElementById(id); if(e) e.click(); };
  const view=v=>()=>{ switchView(v); if(v==='graph'&&!chart) plotGraph(); };
  const tab=n=>()=>{ const b=[...document.querySelectorAll('#oVL button,#oVR button')].find(x=>x.textContent.startsWith(n)); if(b) b.click(); };

  let _pair=null; /* columns chosen in the two-column dialog */
  const cc=()=>{ if(_pair) return _pair[0]; const f=selFocus||selAnchor; const i=f?f.ci:psDefaultCol(); return columns[i]?i:-1; };
  const nxt=ci=>_pair?_pair[1]:(columns[ci+1]?ci+1:ci-1);
  const pick2=(title,fn,note)=>()=>{
    const all=columns.map((c,i)=>i).filter(i=>goodNums(columns[i]).length>=2); if(all.length<2) return setStatus('Need two columns with 2 or more numbers each.');
    const ys=all.filter(i=>columns[i].type!=='X'), pool=ys.length>=2?ys:all, cur=cc(), a=pool.includes(cur)?cur:pool[0], b=pool.find(i=>i>a)??pool.find(i=>i!==a);
    const sel=(id,lab,v)=>'<label>'+lab+'<br><select id="'+id+'" style="width:100%">'+all.map(i=>'<option value="'+i+'"'+(i===v?' selected':'')+'>'+psEsc(columns[i].name+(columns[i].longName&&columns[i].longName!==columns[i].name?' · '+columns[i].longName:''))+'</option>').join('')+'</select></label>';
    showPrompt(title,sel('p2A','First column',a)+'<div style="height:8px"></div>'+sel('p2B','Second column',b)+(note?'<div class="small" style="margin-top:8px">'+note+'</div>':''),()=>{
      const x=+document.getElementById('p2A').value,y=+document.getElementById('p2B').value; if(x===y) return setStatus('Choose two different columns.');
      _pair=[x,y]; try{ fn(); }finally{ _pair=null; } }); };
  const xNote=ix=>columns.some((c,i)=>c.type==='X'&&goodNums(c).length>1&&!ix.includes(i))?' The X column is left out.':'';
  const picked=()=>selFocus||selAnchor ? true : (setStatus('Click a cell in the column first.'), false);
  const rowsChanged=(msg)=>{ renderSheet(); scheduleAutosave(); setStatus(msg); };
  const emptyRow=i=>columns.every(c=>String(c.values[i]??'').trim()==='');
  const reorder=(keep)=>{ columns.forEach(c=>{ c.values=keep.map(i=>c.values[i]??''); }); numRows=keep.length; };
  function delEmptyRows(){ const keep=[]; for(let i=0;i<numRows;i++) if(!emptyRow(i)) keep.push(i);
    if(!keep.length) return setStatus('Worksheet is empty — nothing to keep.');
    const n=numRows-keep.length; if(!n) return setStatus('No empty rows found.');
    snapshotState(); reorder(keep); rowsChanged('Deleted '+n+' empty row(s).'); }
  function delDupRows(){ const seen=new Set(), keep=[];
    for(let i=0;i<numRows;i++){ if(emptyRow(i)){ keep.push(i); continue; }
      const k=columns.map(c=>String(c.values[i]??'')).join('\u0001'); if(!seen.has(k)){ seen.add(k); keep.push(i); } }
    const n=numRows-keep.length; if(!n) return setStatus('No duplicate rows found.');
    snapshotState(); reorder(keep); rowsChanged('Removed '+n+' duplicate row(s).'); }
  function revRows(){ if(numRows<2) return setStatus('Need at least 2 rows.');
    snapshotState(); const idx=[...Array(numRows).keys()].reverse(); reorder(idx); rowsChanged('Reversed row order.'); }
  function cumCol(){ const ci=cc(); if(ci<0) return setStatus('Select a column first.');
    const c=columns[ci], ex=window._excludedRowIndices; if(!c.values.some((v,ri)=>!(ex&&ex.has(ri))&&!isNaN(parseFloat(v)))) return setStatus('Column '+c.name+' has no unmasked numbers.');
    snapshotState(); let t=0; const vals=c.values.map((v,ri)=>{ if(ex&&ex.has(ri)) return ''; const n=parseFloat(v); if(isNaN(n)) return ''; t+=n; return +t.toPrecision(10); });
    const idx=columns.length, name=colLetter(idx%26)+(idx>=26?Math.floor(idx/26):'');
    columns.push({name,longName:'CumSum('+c.name+')',type:'Y',values:vals});
    rowsChanged('Added column '+name+' = cumulative sum of '+c.name+'.'); }
  function fontStep(d){ const f=Math.max(6,Math.min(32,(Chart.defaults.font.size||12)+d)); Chart.defaults.font.size=f; if(chart) chart.update(); setStatus('Chart font size: '+f+' px.'); }
  function theme(v){ const sel=document.getElementById('paletteSelect'); sel.value=v; sel.dispatchEvent(new Event('change')); setStatus('Theme: '+sel.options[sel.selectedIndex].textContent+'.'); }
  function csvText(){ let rows=[columns.map(c=>c.longName||c.name)];
    for(let i=0;i<numRows;i++){ const r=columns.map(c=>String(c.values[i]??'')); if(r.some(x=>x.trim()!=='')) rows.push(r); }
    return rows.map(r=>r.map(x=>/[",\n]/.test(x)?'"'+x.replace(/"/g,'""')+'"':x).join(',')).join('\n'); }
  function copyText(t,ok){ const fb=()=>{ const a=document.createElement('textarea'); a.value=t; document.body.appendChild(a); a.select(); let g=false; try{g=document.execCommand('copy');}catch(e){} a.remove(); setStatus(g?ok:'Clipboard blocked — use Data › Export CSV.'); };
    if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(()=>setStatus(ok),fb); else fb(); }
  function copyGraph(){ switchView('graph'); if(!(window.PSExport?window.PSExport.hasGraph():chart)) plotGraph(); if(window.PSExport) return window.PSExport.copyPage(); const cv=document.getElementById('mainChart');
    if(!cv||!navigator.clipboard||!window.ClipboardItem) return setStatus('Image copy not supported here — use Export PNG.');
    cv.toBlob(b=>{ if(!b) return setStatus('Nothing to copy.'); navigator.clipboard.write([new ClipboardItem({'image/png':b})]).then(()=>setStatus('Graph copied to clipboard as PNG.'),()=>setStatus('Clipboard blocked — use Export PNG.')); }); }
  function fullscreen(){ const d=document, mac=window.webkit&&webkit.messageHandlers&&webkit.messageHandlers.psWindow; if(mac){ mac.postMessage('fullscreen'); return setStatus('Full screen: use the same command to leave.'); } if(d.fullscreenElement) d.exitFullscreen(); else if(d.documentElement.requestFullscreen) d.documentElement.requestFullscreen().catch(()=>setStatus('Fullscreen blocked by the browser.')); else setStatus('Fullscreen not supported.'); }
  const MENUS={
    Edit:[['Undo  Ctrl+Z',click('tbUndo')],['Redo  Ctrl+Y',click('tbRedo')],'-',['Cut',run('cut')],['Copy',run('copy')],['Paste',run('paste')],['Delete',run('del')],'-',['Find…',run('find')]],
    View:[['Worksheet',view('sheet')],['Graph',view('graph')],'-',['Box Zoom (marquee)',run('boxzoom')],['Zoom In',run('zoomin')],['Zoom Out',run('zoomout')],['Zoom Back',run('zoomback')],['Print Preview',run('preview')],'-',['Project Explorer',tab('Project Explorer')],['Apps panel',tab('Apps')],['Object Manager',tab('Object Manager')],['Messages Log',tab('Messages Log')],'-',['Grid lines',run('grid')],['Legend',run('legend')]],
    Data:[['Import Data…',click('tbImport')],['Export CSV',click('tbExportCsv')],'-',['Sort Ascending',run('sortasc')],['Sort Descending',run('sortdesc')],['Filter…',run('filter')],['Mask / Unmask Rows',run('mask')],['Unmask All Rows',run('unmaskAll')],['Transpose',run('transpose')]],
    Plot:[['Line',run('line')],['Scatter',run('scatter')],['Line + Symbol',run('linesym')],['Column',run('column')],['Bar',run('bar')],['Area',run('area')],['Pie',run('pie')],['Box Chart',run('box')],['Histogram',run('hist')],['Polar',run('polar')]],
    Column:[['Add Column',click('tbAddCol')],['Add 10 Rows',click('tbAddRow')],'-',['Set Column Values…',run('fx')],['Normalize (0–1)',run('normalize')],['Smooth (Savitzky–Golay)…',run('smooth')]],
    Statistics:[['Statistics on Column',run('stats')],['Nonlinear Curve Fit',run('fit')],['Peak Analyzer',run('peaks')],['FFT',run('fft')],['Baseline',run('baseline')]],
    Format:[['Bold',run('bold')],['Italic',run('italic')],['Underline',run('underline')],'-',['Align Left',run('alignl')],['Align Center',run('alignc')],['Align Right',run('alignr')],'-',['Fill Color',run('fill')],['Line Color',run('linecol')],['Pattern',run('pattern')]],
    Tools:[['Pointer',run('pointer')],['Data Reader',run('reader')],['Pan',run('pan')],['Ruler',run('ruler')],['Mark',run('stamp')],'-',['Text / Note…',()=>H().text&&H().text(true)],['Boxed Stat Note',()=>{ switchView('graph'); if(!chart) plotGraph(); if(window.psAddStatBox) psAddStatBox('Stat Note\nMean = ...'); }],['Arrow',run('arrow')],['Rectangle',run('rect')],['Ellipse',run('ellipse')],['Region of Interest',run('roi')]],
    Restructure:[['Delete Empty Rows',delEmptyRows],['Remove Duplicate Rows',delDupRows],['Reverse Row Order',revRows],['Cumulative Sum → New Column',cumCol],'-',['Transpose',run('transpose')]],
    Preferences:[['Theme: Classic',()=>theme('classic')],['Theme: Cool Blue',()=>theme('cool')],['Theme: Warm Earth',()=>theme('warm')],['Theme: Mono Ink',()=>theme('mono')],['Theme: Vivid Lab',()=>theme('vivid')],['Theme: Black',()=>theme('black')],'-',['Chart font size +',()=>fontStep(1)],['Chart font size −',()=>fontStep(-1)]],
    Connectivity:[['Copy Data as CSV',()=>copyText(csvText(),'Copied worksheet as CSV to clipboard.')],['Copy Graph as Image',copyGraph],'-',['Export CSV file',click('tbExportCsv')],['Export PNG file',click('tbExportPng')]],
    Window:[['Worksheet',view('sheet')],['Graph',view('graph')],'-',['Toggle Fullscreen',fullscreen]],
    Help:[['About PlotStudio',()=>showPrompt('About PlotStudio','<div class="small">PlotStudio — Publication graphing in one HTML file. Use the menus or the Search box to reach any command.</div>',()=>{})],['Keyboard shortcuts',()=>showPrompt('Keyboard shortcuts','<div class="small">Ctrl+Z / Ctrl+Y — Undo / Redo<br>Enter in Search box — run best match<br>Esc — close menus</div>',()=>{})]]
  };

  /* ---- round 3: stats reports, data cleanup, column tools, find & replace ---- */
  const f4=v=>(v===undefined||v===null||isNaN(v))?'—':String(+Number(v).toPrecision(5));
  const nv=c=>{ const ex=window._excludedRowIndices; return (c&&c.values||[]).map((v,ri)=>(ex&&ex.has(ri))?NaN:parseFloat(v)); };
  const goodNums=c=>nv(c).filter(v=>!isNaN(v));
  const reportLog=[]; let replaying=false;
  const report=(title,head,rows,note)=>{
    if(!replaying){ reportLog.unshift({title,head,rows,note}); if(reportLog.length>20) reportLog.pop(); }
    const tblHtml='<table class="ps-rep-tbl"><thead><tr>'+head.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+
      rows.map(r=>'<tr>'+r.map(x=>'<td style="text-align:right">'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
    showPrompt(title,
      '<div style="overflow:auto;max-height:55vh">'+tblHtml+'</div>'+(note?'<div class="small" style="margin-top:6px">'+note+'</div>':'')+
      '<div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap"><button type="button" class="btn" id="pRepCopy">Copy table</button> <button type="button" class="btn" id="pRepCsv">Download CSV</button> <button type="button" class="btn" id="pRepSheet">📄 Report Sheet</button></div>',()=>{});
    const plain=x=>String(x).replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>');
    const csv=()=>[head].concat(rows).map(r=>r.map(x=>{ const t=plain(x); return /[",\n]/.test(t)?'"'+t.replace(/"/g,'""')+'"':t; }).join(',')).join('\n');
    setTimeout(()=>{ const c=document.getElementById('pRepCopy'), d=document.getElementById('pRepCsv'), rs=document.getElementById('pRepSheet'); if(!c||!d) return;
      c.onclick=()=>copyText(csv(),'Copied "'+title+'" table to clipboard.');
      d.onclick=()=>{ const url=URL.createObjectURL(new Blob([csv()],{type:'text/csv'})); triggerDownload(url,title.replace(/[^\w\-]+/g,'_').slice(0,60)+'.csv'); setTimeout(()=>URL.revokeObjectURL(url),4000); setStatus('Downloaded "'+title+'" as CSV.'); };
      if(rs) rs.onclick=()=>{ if(typeof window.psCreateReportSheet==='function'){ window.psCreateReportSheet({title, category:'STATISTICS', tables:[{title, headers:head, rows:rows.map(r=>r.map(plain))}], notes:note||''}); if(typeof switchView==='function') switchView('report'); } }; },30);
  };
  function descAll(){
    const rows=columns.map(c=>{ const a=goodNums(c); return a.length?[c.longName||c.name,a.length,f4(mean(a)),f4(stdev(a)),f4(__psMin([...a])),f4(median(a)),f4(__psMax([...a]))]:[c.longName||c.name,0,'—','—','—','—','—']; });
    if(!columns.length) return setStatus('No columns.');
    report('Descriptive Statistics',['Column','N','Mean','SD','Min','Median','Max'],rows,'Non-numeric cells are ignored.'); }
  function pearson(a,b){ const p=[]; for(let i=0;i<a.length;i++) if(!isNaN(a[i])&&!isNaN(b[i])) p.push([a[i],b[i]]);
    if(p.length<3) return null; const mx=p.reduce((s,q)=>s+q[0],0)/p.length, my=p.reduce((s,q)=>s+q[1],0)/p.length;
    let sxy=0,sxx=0,syy=0; p.forEach(q=>{ sxy+=(q[0]-mx)*(q[1]-my); sxx+=(q[0]-mx)**2; syy+=(q[1]-my)**2; });
    return {r:(sxx&&syy)?sxy/Math.sqrt(sxx*syy):NaN,n:p.length,mx,my,sxy,sxx,syy}; }
  function corrMatrix(){
    const cs=columns.filter(c=>goodNums(c).length>=3); if(cs.length<2) return setStatus('Need at least 2 numeric columns (3+ numbers each).');
    const rows=cs.map(a=>[a.longName||a.name].concat(cs.map(b=>{ const p=pearson(nv(a),nv(b)); return p?f4(p.r):'—'; })));
    report('Correlation Matrix (Pearson r)',[''].concat(cs.map(c=>c.longName||c.name)),rows,'Uses rows where both columns are numeric.'); }
  function regression(){
    const ci=cc(); if(ci<0) return setStatus('Select the Y column first.');
    let xi=columns.findIndex(c=>c.type==='X'); if(xi<0||xi===ci) xi=ci===0?1:0;
    if(!columns[xi]) return setStatus('Need an X column and a Y column.');
    const p=pearson(nv(columns[xi]),nv(columns[ci])); if(!p||!p.sxx) return setStatus('Not enough numeric (x,y) pairs for regression.');
    const m=p.sxy/p.sxx, b=p.my-m*p.mx, r2=p.syy?p.r*p.r:NaN;
    report('Linear Regression',['Quantity','Value'],[['Model','y = '+f4(m)+'·x + '+f4(b)],['Slope',f4(m)],['Intercept',f4(b)],['R²',f4(r2)],['Pearson r',f4(p.r)],['N',p.n]],
      'Y = '+(columns[ci].longName||columns[ci].name)+', X = '+(columns[xi].longName||columns[xi].name)); }
  function fillDown(){ const ci=cc(); if(ci<0) return setStatus('Select a column first.'); const c=columns[ci]; let last=null,n=0;
    const vals=c.values.map(v=>{ if(String(v).trim()===''){ if(last!==null){ n++; return last; } return v; } last=v; return v; });
    if(!n) return setStatus('No blank cells to fill below a value in column '+c.name+'.');
    snapshotState(); c.values=vals; rowsChanged('Filled '+n+' blank cell(s) down in column '+c.name+'.'); }
  function dropOutliers(){ const ci=cc(); if(ci<0) return setStatus('Select a column first.'); const c=columns[ci], a=goodNums(c);
    if(a.length<4) return setStatus('Need at least 4 numbers.'); const m=mean(a), sd=stdev(a); if(!sd) return setStatus('No spread — no outliers.');
    const keep=[]; for(let i=0;i<numRows;i++){ const v=parseFloat(c.values[i]); if(isNaN(v)||Math.abs(v-m)<=3*sd) keep.push(i); }
    const n=numRows-keep.length; if(!n) return setStatus('No outliers beyond 3 SD in column '+c.name+'.');
    snapshotState(); reorder(keep); rowsChanged('Deleted '+n+' row(s) with |z| > 3 in column '+c.name+'.'); }
  function renameCol(){ const ci=cc(); if(ci<0) return setStatus('Select a column first.'); const c=columns[ci];
    showPrompt('Rename Column','<label>Long name<br><input class="num" style="width:100%" id="pRenCol" value="'+String(c.longName||c.name).replace(/"/g,'&quot;')+'"></label>',()=>{
      const t=document.getElementById('pRenCol').value.trim(); if(!t) return setStatus('Name cannot be empty.');
      snapshotState(); c.longName=t; rowsChanged('Renamed column '+c.name+' to "'+t+'".'); }); }
  function dupCol(){ if(!picked()) return; const ci=cc(); if(ci<0) return setStatus('Select a column first.'); const c=columns[ci], idx=columns.length;
    snapshotState(); columns.push({name:colLetter(idx%26)+(idx>=26?Math.floor(idx/26):''),longName:(c.longName||c.name)+' (copy)',type:'Y',values:c.values.slice()});
    rowsChanged('Duplicated column '+c.name+'.'); }
  function delCol(){ if(!picked()) return; const ci=cc(); if(ci<0) return setStatus('Select a column first.'); if(columns.length<2) return setStatus('Keep at least one column.');
    const nm=columns[ci].name; snapshotState(); columns.splice(ci,1); selAnchor=selFocus=null; rowsChanged('Deleted column '+nm+'.'); }
  function findReplace(){
    showPrompt('Find & Replace (whole worksheet)','<label>Find<br><input class="num" style="width:100%" id="pFrF"></label><br><br><label>Replace with<br><input class="num" style="width:100%" id="pFrR"></label>',()=>{
      const f=document.getElementById('pFrF').value, r=document.getElementById('pFrR').value; if(!f) return setStatus('Enter text to find.');
      let n=0; const done=[]; columns.forEach(c=>c.values.forEach((v,i)=>{ const t=String(v); if(t.includes(f)) done.push([c,i,t.split(f).join(r)]); }));
      if(!done.length) return setStatus('"'+f+'" not found.'); snapshotState(); done.forEach(d=>{ d[0].values[d[1]]=d[2]; n++; });
      rowsChanged('Replaced "'+f+'" in '+n+' cell(s).'); }); }
  MENUS.Statistics.push('-',['Descriptive Stats (all columns)',descAll],['Correlation Matrix',corrMatrix],['Linear Regression (X vs selected Y)',regression]);
  MENUS.Data.push('-',['Fill Blanks Down',fillDown],['Delete Outlier Rows (>3 SD)',dropOutliers]);
  MENUS.Column.push('-',['Rename Column…',renameCol],['Duplicate Column',dupCol],['Delete Column',delCol]);
  MENUS.Edit.push('-',['Find & Replace…',findReplace]);

  /* ---- round 4: significance tests, CI, shape stats, calculated columns ---- */
  const tP=(t,df)=>betai(df/2,0.5,df/(df+t*t));
  const tCrit=(df,alpha)=>{ let lo=0,hi=200; for(let i=0;i<80;i++){ const mid=(lo+hi)/2; if(tP(mid,df)>alpha) lo=mid; else hi=mid; } return (lo+hi)/2; };
  const pTxt=p=>p<0.0001?'< 0.0001':f4(p);
  const cname=c=>c.longName||c.name;
  function oneT(){ const ci=cc(); if(ci<0) return setStatus('Select a column first.'); const a=goodNums(columns[ci]);
    if(a.length<2) return setStatus('Need at least 2 numbers.');
    showPrompt('One-Sample t-test','<label>Hypothesized mean (μ₀)<br><input class="num" style="width:100%" id="pMu0" value="0"></label>',()=>{
      const mu=parseFloat(document.getElementById('pMu0').value); if(isNaN(mu)) return setStatus('Enter a number for μ₀.');
      const n=a.length,m=mean(a),sd=stdev(a); if(!sd) return setStatus('All values equal — t-test undefined.');
      const t=(m-mu)/(sd/Math.sqrt(n)), df=n-1;
      report('One-Sample t-test — '+cname(columns[ci]),['Quantity','Value'],[['N',n],['Mean',f4(m)],['SD',f4(sd)],['μ₀',f4(mu)],['t',f4(t)],['df',df],['p (two-tailed)',pTxt(tP(t,df))]],
        tP(t,df)<0.05?'Significant at α = 0.05.':'Not significant at α = 0.05.'); }); }
  function welch(){ const ci=cc(); if(ci<0) return setStatus('Select the first column.'); const j=nxt(ci);
    if(!columns[j]) return setStatus('Need two columns to compare.'); const A=goodNums(columns[ci]), B=goodNums(columns[j]);
    if(A.length<2||B.length<2) return setStatus('Each column needs at least 2 numbers.');
    const va=stdev(A)**2/A.length, vb=stdev(B)**2/B.length; if(!(va+vb)) return setStatus('No variance — t-test undefined.');
    const t=(mean(A)-mean(B))/Math.sqrt(va+vb), df=(va+vb)**2/(va*va/(A.length-1)+vb*vb/(B.length-1)), p=tP(t,df);
    report('Welch Two-Sample t-test',['Quantity','Value'],[['Group 1',cname(columns[ci])+' (n='+A.length+', mean '+f4(mean(A))+')'],['Group 2',cname(columns[j])+' (n='+B.length+', mean '+f4(mean(B))+')'],['t',f4(t)],['df',f4(df)],['p (two-tailed)',pTxt(p)]],
      p<0.05?'Means differ significantly at α = 0.05.':'No significant difference at α = 0.05.'); }
  function corrSig(){ const ci=cc(); if(ci<0) return setStatus('Select the Y column first.'); let xi=columns.findIndex(c=>c.type==='X'); if(xi<0||xi===ci) xi=ci===0?1:0;
    if(!columns[xi]) return setStatus('Need an X and a Y column.'); const p=pearson(nv(columns[xi]),nv(columns[ci])); if(!p||p.n<3) return setStatus('Need at least 3 numeric pairs.');
    const r=p.r, df=p.n-2, t=r*Math.sqrt(df/Math.max(1e-12,1-r*r)), pv=Math.abs(r)>=1?0:tP(t,df);
    report('Correlation Significance',['Quantity','Value'],[['X',cname(columns[xi])],['Y',cname(columns[ci])],['r',f4(r)],['N',p.n],['t',f4(t)],['p (two-tailed)',pTxt(pv)]]); }
  function ciMean(){ const ci=cc(); if(ci<0) return setStatus('Select a column first.'); const a=goodNums(columns[ci]); if(a.length<2) return setStatus('Need at least 2 numbers.');
    const n=a.length,m=mean(a),se=stdev(a)/Math.sqrt(n),h=tCrit(n-1,0.05)*se;
    report('95% Confidence Interval — '+cname(columns[ci]),['Quantity','Value'],[['N',n],['Mean',f4(m)],['Std. error',f4(se)],['Lower 95%',f4(m-h)],['Upper 95%',f4(m+h)]],'Student-t interval, df = '+(n-1)+'.'); }
  function shape(){ const ci=cc(); if(ci<0) return setStatus('Select a column first.'); const a=goodNums(columns[ci]); if(a.length<4) return setStatus('Need at least 4 numbers.');
    const n=a.length,m=mean(a); let m2=0,m3=0,m4=0; a.forEach(v=>{ const d=v-m; m2+=d*d; m3+=d**3; m4+=d**4; }); m2/=n; m3/=n; m4/=n; if(!m2) return setStatus('All values equal.');
    const g1=m3/m2**1.5, g2=m4/(m2*m2)-3, sk=n>2?g1*Math.sqrt(n*(n-1))/(n-2):g1, ku=n>3?((n-1)/((n-2)*(n-3)))*((n+1)*g2+6):g2;
    report('Skewness & Kurtosis — '+cname(columns[ci]),['Quantity','Value'],[['N',n],['Skewness (G1, bias-corrected)',f4(sk)],['Excess kurtosis (G2, bias-corrected)',f4(ku)],['Skewness (g1, population)',f4(g1)],['Excess kurtosis (g2, population)',f4(g2)]],'G1/G2 follow standard bias-corrected G1/G2 convention. Both near 0 suggests an approximately normal shape.'); }
  function calcCol(label,fn,msg){ const ci=cc(); if(ci<0) return setStatus('Select a column first.'); const c=columns[ci], n=nv(c);
    if(!n.some(v=>!isNaN(v))) return setStatus('Column '+c.name+' has no numbers.'); const vals=fn(n); if(!vals) return;
    snapshotState(); const idx=columns.length; columns.push({name:colLetter(idx%26)+(idx>=26?Math.floor(idx/26):''),longName:label+'('+c.name+')',type:'Y',values:vals.map(v=>(v===''||v===null||isNaN(v))?'':String(+Number(v).toPrecision(10)))});
    rowsChanged(msg+' — new column '+columns[idx].name+'.'); }
  const rankCol=()=>calcCol('Rank',n=>{ const idx=n.map((v,i)=>[v,i]).filter(q=>!isNaN(q[0])).sort((x,y)=>x[0]-y[0]), out=n.map(()=>''); let i=0;
    while(i<idx.length){ let j=i; while(j+1<idx.length&&idx[j+1][0]===idx[i][0]) j++; const r=(i+j)/2+1; for(let k=i;k<=j;k++) out[idx[k][1]]=r; i=j+1; } return out; },'Ranked (ties averaged)');
  const logCol=()=>calcCol('ln',n=>{ if(!n.some(v=>v>0)) { setStatus('Need positive numbers for ln.'); return null; } return n.map(v=>v>0?Math.log(v):''); },'Natural log (non-positive values left blank)');
  const pctCol=()=>calcCol('%Δ',n=>n.map((v,i)=>(i&&!isNaN(v)&&!isNaN(n[i-1])&&n[i-1]!==0)?(v-n[i-1])/Math.abs(n[i-1])*100:''),'Percent change from previous row');
  const zCol=()=>calcCol('Z',n=>{ const a=n.filter(v=>!isNaN(v)); if(a.length<2||!stdev(a)){ setStatus('Need spread in the data for z-scores.'); return null; } const m=mean(a),sd=stdev(a); return n.map(v=>isNaN(v)?'':(v-m)/sd); },'Z-scores');
  const diffCol=()=>calcCol('Δ',n=>n.map((v,i)=>(i&&!isNaN(v)&&!isNaN(n[i-1]))?v-n[i-1]:''),'First difference');
  MENUS.Statistics.push('-',['One-Sample t-test…',oneT],['Welch t-test (two columns)…',pick2('Welch t-test',welch)],['Correlation Significance (p-value)',corrSig],['95% Confidence Interval of Mean',ciMean],['Skewness & Kurtosis',shape]);
  MENUS.Column.push('-',['New Column: Rank',rankCol],['New Column: ln(x)',logCol],['New Column: % Change',pctCol],['New Column: Z-score',zCol],['New Column: Difference',diffCol]);

  /* ---- round 5: ANOVA, normality, quartiles, outliers, paired/Spearman, smoothing, frequency table ---- */
  const rkArr=a=>{ const idx=a.map((v,i)=>[v,i]).filter(q=>!isNaN(q[0])).sort((x,y)=>x[0]-y[0]), out=a.map(()=>NaN); let i=0;
    while(i<idx.length){ let j=i; while(j+1<idx.length&&idx[j+1][0]===idx[i][0]) j++; for(let k=i;k<=j;k++) out[idx[k][1]]=(i+j)/2+1; i=j+1; } return out; };
  const quant=(sorted,p)=>{ const h=(sorted.length-1)*p, lo=Math.floor(h), hi=Math.ceil(h); return sorted[lo]+(sorted[hi]-sorted[lo])*(h-lo); };
  function anovaAll(){ const ix=psGroupCols(2), g=ix.map(i=>({n:cname(columns[i]),a:goodNums(columns[i])}));
    if(g.length<2) return setStatus('ANOVA needs at least 2 columns with 2+ numbers each.');
    const N=g.reduce((s,q)=>s+q.a.length,0), k=g.length, gm=g.reduce((s,q)=>s+q.a.reduce((x,y)=>x+y,0),0)/N;
    const ssb=g.reduce((s,q)=>s+q.a.length*(mean(q.a)-gm)**2,0), ssw=g.reduce((s,q)=>s+q.a.reduce((x,v)=>x+(v-mean(q.a))**2,0),0);
    if(!ssw||N<=k) return setStatus('No within-group variance — ANOVA undefined.');
    const msb=ssb/(k-1), msw=ssw/(N-k), F=msb/msw, p=fDistPValue(F,k-1,N-k);
    report('One-Way ANOVA (each numeric column = one group)',['Source','SS','df','MS','F','p'],[['Between',f4(ssb),k-1,f4(msb),f4(F),pTxt(p)],['Within',f4(ssw),N-k,f4(msw),'',''],['Total',f4(ssb+ssw),N-1,'','','']],
      g.map(q=>q.n+' (n='+q.a.length+', mean '+f4(mean(q.a))+')').join('<br>')+'<br>'+xNote(ix)); }
  function normality(){ const ci=cc(); if(ci<0) return setStatus('Select a column first.'); const a=goodNums(columns[ci]); if(a.length<8) return setStatus('Normality test needs at least 8 numbers.');
    const n=a.length,m=mean(a); let m2=0,m3=0,m4=0; a.forEach(v=>{ const d=v-m; m2+=d*d; m3+=d**3; m4+=d**4; }); m2/=n; m3/=n; m4/=n; if(!m2) return setStatus('All values equal.');
    const S=m3/m2**1.5, K=m4/(m2*m2)-3, JB=n/6*(S*S+K*K/4), p=Math.exp(-JB/2);
    report('Normality — Jarque–Bera — '+cname(columns[ci]),['Quantity','Value'],[['N',n],['Skewness',f4(S)],['Excess kurtosis',f4(K)],['JB statistic',f4(JB)],['p-value',pTxt(p)]],
      p<0.05?'Evidence against normality at α = 0.05.':'No evidence against normality at α = 0.05. (Asymptotic test — less reliable for small N.)'); }
  function quartiles(){ const ci=cc(); if(ci<0) return setStatus('Select a column first.'); const a=goodNums(columns[ci]).sort((x,y)=>x-y); if(a.length<2) return setStatus('Need at least 2 numbers.');
    const q1=quant(a,.25),q3=quant(a,.75);
    report('Quartiles & Percentiles — '+cname(columns[ci]),['Quantity','Value'],[['N',a.length],['Min',f4(a[0])],['5th pct',f4(quant(a,.05))],['Q1',f4(q1)],['Median',f4(quant(a,.5))],['Q3',f4(q3)],['95th pct',f4(quant(a,.95))],['Max',f4(a[a.length-1])],['IQR',f4(q3-q1)]]); }
  function iqrOut(){ const ci=cc(); if(ci<0) return setStatus('Select a column first.'); const c=columns[ci], a=goodNums(c).sort((x,y)=>x-y); if(a.length<4) return setStatus('Need at least 4 numbers.');
    const q1=quant(a,.25),q3=quant(a,.75),i=q3-q1,lo=q1-1.5*i,hi=q3+1.5*i, rows=[];
    c.values.forEach((v,r)=>{ const x=parseFloat(v); if(!isNaN(x)&&(x<lo||x>hi)) rows.push([r+1,f4(x),x<lo?'low':'high']); });
    if(!rows.length) return setStatus('No IQR outliers in column '+c.name+' (fences '+f4(lo)+' to '+f4(hi)+').');
    report('IQR Outliers — '+cname(c),['Row','Value','Side'],rows.slice(0,40),'Fences: '+f4(lo)+' to '+f4(hi)+' (1.5 × IQR). '+rows.length+' flagged; nothing was changed.'); }
  function pairedT(){ const ci=cc(); if(ci<0) return setStatus('Select the first column.'); const j=nxt(ci); if(!columns[j]) return setStatus('Need two columns.');
    const x=nv(columns[ci]), y=nv(columns[j]), d=[]; for(let i=0;i<numRows;i++) if(!isNaN(x[i])&&!isNaN(y[i])) d.push(x[i]-y[i]);
    if(d.length<2) return setStatus('Need at least 2 complete pairs.'); const sd=stdev(d); if(!sd) return setStatus('Differences are all equal — t undefined.');
    const n=d.length,t=mean(d)/(sd/Math.sqrt(n)),p=tP(t,n-1);
    report('Paired t-test',['Quantity','Value'],[['Pair',cname(columns[ci])+' − '+cname(columns[j])],['Pairs',n],['Mean difference',f4(mean(d))],['t',f4(t)],['df',n-1],['p (two-tailed)',pTxt(p)]],p<0.05?'Significant at α = 0.05.':'Not significant at α = 0.05.'); }
  function spearman(){ const ci=cc(); if(ci<0) return setStatus('Select the Y column first.'); let xi=columns.findIndex(c=>c.type==='X'); if(xi<0||xi===ci) xi=ci===0?1:0; if(!columns[xi]) return setStatus('Need an X and a Y column.');
    const X=nv(columns[xi]),Y=nv(columns[ci]),px=[],py=[]; for(let i=0;i<numRows;i++) if(!isNaN(X[i])&&!isNaN(Y[i])){ px.push(X[i]); py.push(Y[i]); }
    if(px.length<3) return setStatus('Need at least 3 numeric pairs.'); const p=pearson(rkArr(px),rkArr(py)); if(!p||isNaN(p.r)) return setStatus('Ranks have no spread — ρ undefined.');
    const r=p.r,df=px.length-2,t=r*Math.sqrt(df/Math.max(1e-12,1-r*r)),pv=Math.abs(r)>=1?0:tP(t,df);
    report('Spearman Rank Correlation',['Quantity','Value'],[['X',cname(columns[xi])],['Y',cname(columns[ci])],['ρ (rho)',f4(r)],['N',px.length],['p (two-tailed, t approx.)',pTxt(pv)]],'Good for monotonic but non-linear trends.'); }
  function movAvg(){ const ci=cc(); if(ci<0) return setStatus('Select a column first.');
    showPrompt('Moving Average','<label>Window size (points)<br><input class="num" style="width:100%" id="pMaW" value="3"></label>',()=>{
      const w=parseInt(document.getElementById('pMaW').value); if(!(w>=2&&w<=numRows)) return setStatus('Window must be between 2 and '+numRows+'.');
      calcCol('MA'+w,n=>n.map((v,i)=>{ if(i<w-1) return ''; let t=0; for(let k=i-w+1;k<=i;k++){ if(isNaN(n[k])) return ''; t+=n[k]; } return t/w; }),w+'-point trailing moving average'); }); }
  function expSmooth(){ const ci=cc(); if(ci<0) return setStatus('Select a column first.');
    showPrompt('Exponential Smoothing','<label>Alpha (0–1, higher = less smoothing)<br><input class="num" style="width:100%" id="pExA" value="0.3"></label>',()=>{
      const al=parseFloat(document.getElementById('pExA').value); if(!(al>0&&al<=1)) return setStatus('Alpha must be between 0 and 1.');
      calcCol('EMA',n=>{ let s=null; return n.map(v=>{ if(isNaN(v)) return ''; s=(s===null)?v:al*v+(1-al)*s; return s; }); },'Exponential smoothing (α='+al+')'); }); }
  const pctTotal=()=>calcCol('%Sum',n=>{ const t=n.filter(v=>!isNaN(v)).reduce((a,b)=>a+b,0); if(!t){ setStatus('Column sums to zero — cannot express as % of total.'); return null; } return n.map(v=>isNaN(v)?'':v/t*100); },'Percent of column total');
  function freqTable(){ const ci=cc(); if(ci<0) return setStatus('Select a column first.'); const a=goodNums(columns[ci]); if(a.length<2) return setStatus('Need at least 2 numbers.');
    showPrompt('Frequency Table','<label>Number of bins<br><input class="num" style="width:100%" id="pFtB" value="'+Math.max(3,Math.min(15,Math.ceil(Math.sqrt(a.length))))+'"></label>',()=>{
      const k=parseInt(document.getElementById('pFtB').value); if(!(k>=2&&k<=50)) return setStatus('Bins must be between 2 and 50.');
      const mn=__psMin([...a]),mx=__psMax([...a]); if(mn===mx) return setStatus('All values equal.'); const w=(mx-mn)/k, cnt=new Array(k).fill(0);
      a.forEach(v=>{ cnt[Math.min(k-1,Math.floor((v-mn)/w))]++; }); let cum=0;
      report('Frequency Table — '+cname(columns[ci]),['Bin range','Count','%','Cumulative %'],cnt.map((c,i)=>{ cum+=c; return [f4(mn+i*w)+' – '+f4(mn+(i+1)*w),c,f4(c/a.length*100),f4(cum/a.length*100)]; }),'Bin width '+f4(w)+'; last bin includes the maximum.'); }); }
  MENUS.Statistics.push('-',['One-Way ANOVA (all numeric columns)',anovaAll],['Normality Test (Jarque–Bera)',normality],['Paired t-test (two columns)…',pick2('Paired t-test',pairedT,'Each row is one pair.')],['Spearman Rank Correlation',spearman],['Quartiles & Percentiles',quartiles],['IQR Outlier Report',iqrOut],['Frequency Table…',freqTable]);
  MENUS.Column.push('-',['New Column: Moving Average…',movAvg],['New Column: Exp. Smoothing…',expSmooth],['New Column: % of Total',pctTotal]);

  /* ---- round 6: F-test, chi-square, Mann-Whitney, regression details/predict/residuals, rounding, text cleanup, extended summary ---- */
  function gammaQ(a,x){ if(x<=0) return 1; const lg=-x+a*Math.log(x)-gammln(a);
    if(x<a+1){ let ap=a,sum=1/a,del=sum; for(let n=0;n<500;n++){ ap++; del*=x/ap; sum+=del; if(Math.abs(del)<Math.abs(sum)*1e-13) break; } return Math.max(0,1-sum*Math.exp(lg)); }
    let b=x+1-a,c=1e300,d=1/b,h=d; for(let i=1;i<500;i++){ const an=-i*(i-a); b+=2; d=an*d+b; if(Math.abs(d)<1e-300) d=1e-300; c=b+an/c; if(Math.abs(c)<1e-300) c=1e-300; d=1/d; const dl=d*c; h*=dl; if(Math.abs(dl-1)<1e-13) break; }
    return Math.exp(lg)*h; }
  const chiP=(x,df)=>gammaQ(df/2,x/2), zP2=z=>gammaQ(0.5,z*z/2);
  function regData(){ const ci=cc(); if(ci<0){ setStatus('Select the Y column first.'); return null; } let xi=columns.findIndex(c=>c.type==='X'); if(xi<0||xi===ci) xi=ci===0?1:0;
    if(!columns[xi]){ setStatus('Need an X and a Y column.'); return null; } const X=nv(columns[xi]),Y=nv(columns[ci]),px=[],py=[];
    for(let i=0;i<numRows;i++) if(!isNaN(X[i])&&!isNaN(Y[i])){ px.push(X[i]); py.push(Y[i]); }
    const p=pearson(px,py); if(!p||p.n<3||!p.sxx){ setStatus('Not enough numeric (x,y) pairs for regression.'); return null; }
    return {ci,xi,X,Y,px,py,p,n:p.n,m:p.sxy/p.sxx,b:p.my-p.sxy/p.sxx*p.mx}; }
  const sse=R=>R.px.reduce((t,x,i)=>t+(R.py[i]-(R.m*x+R.b))**2,0);
  function fTest(){ const ci=cc(); if(ci<0) return setStatus('Select the first column.'); const j=nxt(ci); if(!columns[j]) return setStatus('Need two columns.');
    const A=goodNums(columns[ci]),B=goodNums(columns[j]); if(A.length<2||B.length<2) return setStatus('Each column needs at least 2 numbers.');
    const v1=stdev(A)**2,v2=stdev(B)**2; if(!v1||!v2) return setStatus('A column has zero variance — F undefined.'); const F=v1/v2, pu=fDistPValue(F,A.length-1,B.length-1), p=Math.min(1,2*Math.min(pu,1-pu));
    report('F-test for Equal Variances',['Quantity','Value'],[['Var 1 ('+cname(columns[ci])+')',f4(v1)],['Var 2 ('+cname(columns[j])+')',f4(v2)],['F',f4(F)],['df',(A.length-1)+', '+(B.length-1)],['p (two-tailed)',pTxt(p)]],p<0.05?'Variances differ at α = 0.05.':'No significant difference in variances at α = 0.05.'); }
  function chiGOF(){ const ci=cc(); if(ci<0) return setStatus('Select a column of observed counts.'); const o=goodNums(columns[ci]); if(o.length<2||o.some(v=>v<0)) return setStatus('Need 2+ non-negative counts.');
    const tot=o.reduce((a,b)=>a+b,0); if(!tot) return setStatus('Counts sum to zero.'); const e=tot/o.length, chi=o.reduce((t,v)=>t+(v-e)**2/e,0), df=o.length-1, p=chiP(chi,df);
    report('Chi-square Goodness of Fit (equal expected)',['Quantity','Value'],[['Categories',o.length],['Expected each',f4(e)],['χ²',f4(chi)],['df',df],['p-value',pTxt(p)]],(e<5?'Warning: expected counts below 5 — result is approximate. ':'')+'Each cell of the column is one category count.'); }
  function chiInd(){ const cs=psGroupCols(2).map(i=>columns[i]); if(cs.length<2) return setStatus('Need at least 2 columns of counts.'); const rows=[];
    for(let i=0;i<numRows;i++){ const r=cs.map(c=>parseFloat(c.values[i])); if(r.every(v=>!isNaN(v)&&v>=0)) rows.push(r); } if(rows.length<2) return setStatus('Need at least 2 complete rows of counts.');
    const rt=rows.map(r=>r.reduce((a,b)=>a+b,0)), ct=cs.map((_,j)=>rows.reduce((t,r)=>t+r[j],0)), N=rt.reduce((a,b)=>a+b,0); if(!N||rt.some(v=>!v)||ct.some(v=>!v)) return setStatus('A row or column totals zero.');
    let chi=0,low=0; rows.forEach((r,i)=>r.forEach((v,j)=>{ const e=rt[i]*ct[j]/N; if(e<5) low++; chi+=(v-e)**2/e; })); const df=(rows.length-1)*(cs.length-1), p=chiP(chi,df);
    report('Chi-square Test of Independence',['Quantity','Value'],[['Table',rows.length+' rows × '+cs.length+' columns'],['N',f4(N)],['χ²',f4(chi)],['df',df],['p-value',pTxt(p)]],(low?low+' cell(s) have expected count < 5 — interpret with care. ':'')+(rows.some(r=>r.some(v=>v%1))?'<b>These are not whole-number counts, so this test does not apply to them.</b> ':'')+'Rows = categories, columns = groups.'); }
  function mannW(){ const ci=cc(); if(ci<0) return setStatus('Select the first column.'); const j=nxt(ci); if(!columns[j]) return setStatus('Need two columns.');
    const A=goodNums(columns[ci]),B=goodNums(columns[j]); if(A.length<2||B.length<2) return setStatus('Each column needs at least 2 numbers.'); const all=A.concat(B), rk=rkArr(all), n1=A.length,n2=B.length,N=n1+n2;
    const R1=rk.slice(0,n1).reduce((a,b)=>a+b,0), U1=R1-n1*(n1+1)/2, U2=n1*n2-U1, mu=n1*n2/2, cnt={}; all.forEach(v=>{ cnt[v]=(cnt[v]||0)+1; });
    const tie=Object.values(cnt).reduce((t,c)=>t+c**3-c,0), sg=Math.sqrt(n1*n2/12*((N+1)-tie/(N*(N-1)))); if(!sg) return setStatus('All values tied — test undefined.');
    const d=U1-mu, z=(d-0.5*Math.sign(d))/sg, ex=tie?null:psExact.mwu(U1,n1,n2), p=ex===null?zP2(z):ex;
    report('Mann–Whitney U Test',['Quantity','Value'],[['Group 1',cname(columns[ci])+' (n='+n1+')'],['Group 2',cname(columns[j])+' (n='+n2+')'],['U₁ / U₂',f4(U1)+' / '+f4(U2)],['z (continuity-corrected)',f4(z)],[ex===null?'p (two-tailed, normal approx.)':'p (two-tailed, exact)',pTxt(p)]],'Non-parametric alternative to the t-test.'); }
  function regDetails(){ const R=regData(); if(!R) return; const df=R.n-2, SSE=sse(R), s=Math.sqrt(SSE/df), se=s/Math.sqrt(R.p.sxx), r2=R.p.syy?1-SSE/R.p.syy:NaN, adj=1-(1-r2)*(R.n-1)/df;
    const t=se?R.m/se:Infinity, pv=se?tP(t,df):0, h=tCrit(df,0.05)*se;
    report('Regression Details',['Quantity','Value'],[['Model','y = '+f4(R.m)+'·x + '+f4(R.b)],['N',R.n],['Slope ± SE',f4(R.m)+' ± '+f4(se)],['Slope 95% CI',f4(R.m-h)+' to '+f4(R.m+h)],['Slope p-value',pTxt(pv)],['R²',f4(r2)],['Adjusted R²',f4(adj)],['RMSE',f4(Math.sqrt(SSE/R.n))],['Std. error of estimate',f4(s)]],'Y = '+cname(columns[R.ci])+', X = '+cname(columns[R.xi])); }
  function predictY(){ const R=regData(); if(!R) return; showPrompt('Predict Y from X','<label>X value<br><input class="num" style="width:100%" id="pPrX"></label>',()=>{
      const x=parseFloat(document.getElementById('pPrX').value); if(isNaN(x)) return setStatus('Enter a numeric X.'); const df=R.n-2, s=Math.sqrt(sse(R)/df), tc=tCrit(df,0.05), y=R.m*x+R.b, g=1/R.n+(x-R.p.mx)**2/R.p.sxx;
      const lo=__psMin([...R.px]),hi=__psMax([...R.px]);
      report('Prediction at x = '+f4(x),['Quantity','Value'],[['Predicted y',f4(y)],['95% CI of mean response',f4(y-tc*s*Math.sqrt(g))+' to '+f4(y+tc*s*Math.sqrt(g))],['95% prediction interval',f4(y-tc*s*Math.sqrt(1+g))+' to '+f4(y+tc*s*Math.sqrt(1+g))]],(x<lo||x>hi)?'Warning: x is outside the data range ('+f4(lo)+' to '+f4(hi)+') — extrapolation.':''); }); }
  function residCol(){ const R=regData(); if(!R) return; snapshotState(); const idx=columns.length, vals=[];
    for(let i=0;i<numRows;i++) vals.push((!isNaN(R.X[i])&&!isNaN(R.Y[i]))?String(+(R.Y[i]-(R.m*R.X[i]+R.b)).toPrecision(10)):'');
    columns.push({name:colLetter(idx%26)+(idx>=26?Math.floor(idx/26):''),longName:'Resid('+columns[R.ci].name+')',type:'Y',values:vals}); rowsChanged('Added residuals of the linear fit — new column '+columns[idx].name+'.'); }
  function roundCol(){ const ci=cc(); if(ci<0) return setStatus('Select a column first.'); const c=columns[ci];
    showPrompt('Round Values','<label>Decimal places (0–10)<br><input class="num" style="width:100%" id="pRdD" value="2"></label>',()=>{
      const d=parseInt(document.getElementById('pRdD').value); if(!(d>=0&&d<=10)) return setStatus('Enter 0 to 10.'); let n=0;
      const vals=c.values.map(v=>{ const x=parseFloat(v); if(isNaN(x)||String(v).trim()!==String(x)&&isNaN(Number(v))) return v; const r=String(+x.toFixed(d)); if(r!==String(v)) n++; return r; });
      if(!n) return setStatus('Nothing to round in column '+c.name+'.'); snapshotState(); c.values=vals; rowsChanged('Rounded '+n+' value(s) in column '+c.name+' to '+d+' decimals.'); }); }
  function cleanText(){ const ci=cc(); if(ci<0) return setStatus('Select a column first.'); const c=columns[ci]; let n=0;
    const vals=c.values.map(v=>{ let t=String(v).replace(/\u00a0/g,' ').trim(); if(/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) t=t.replace(/,/g,''); else if(/^-?\d+,\d+$/.test(t)) t=t.replace(',','.'); if(t!==String(v)) n++; return t; });
    if(!n) return setStatus('Column '+c.name+' is already clean.'); snapshotState(); c.values=vals; rowsChanged('Cleaned '+n+' cell(s) in column '+c.name+' (trimmed spaces, fixed 1,234 and 3,5 number formats).'); }
  function extSummary(){ const ci=cc(); if(ci<0) return setStatus('Select a column first.'); const a=goodNums(columns[ci]); if(a.length<2) return setStatus('Need at least 2 numbers.');
    const n=a.length,m=mean(a),sd=stdev(a),pos=a.every(v=>v>0), cnt={}; a.forEach(v=>{ cnt[v]=(cnt[v]||0)+1; }); const mc=__psMax([...Object.values(cnt)]), modes=Object.keys(cnt).filter(k=>cnt[k]===mc);
    report('Extended Summary — '+cname(columns[ci]),['Quantity','Value'],[['N',n],['Sum',f4(a.reduce((x,y)=>x+y,0))],['Mean',f4(m)],['Std. error',f4(sd/Math.sqrt(n))],['Variance',f4(sd*sd)],['CV %',m?f4(sd/Math.abs(m)*100):'—'],['Range',f4(__psMax([...a])-__psMin([...a]))],
      ['Geometric mean',pos?f4(Math.exp(a.reduce((t,v)=>t+Math.log(v),0)/n)):'— (needs all > 0)'],['Harmonic mean',pos?f4(n/a.reduce((t,v)=>t+1/v,0)):'— (needs all > 0)'],['Mode',mc>1?modes.slice(0,5).join(', ')+' (×'+mc+')':'none (all values unique)']]); }
  MENUS.Statistics.push('-',['F-test (equal variances)…',pick2('F-test for equal variances',fTest)],['Mann–Whitney U Test…',pick2('Mann–Whitney U test',mannW)],['Chi-square Goodness of Fit',chiGOF],['Chi-square Independence',chiInd],['Regression Details (SE, CI, p)',regDetails],['Predict Y from X…',predictY],['Extended Summary',extSummary]);
  MENUS.Column.push('-',['New Column: Regression Residuals',residCol]);

  /* ---- round 7: charts in dialogs (histogram+normal, Q-Q, residuals, scatter+fit), polynomial & model comparison, Kruskal-Wallis, effect size, bootstrap ---- */
  const Phi=z=>z>=0?1-0.5*zP2(z):0.5*zP2(-z);
  const invNorm=p=>{ let lo=-10,hi=10; for(let i=0;i<60;i++){ const m=(lo+hi)/2; if(Phi(m)<p) lo=m; else hi=m; } return (lo+hi)/2; };
  function dlgChart(title,note,cfg){
    showPrompt(title,'<div style="position:relative;width:min(560px,82vw);height:300px"><canvas id="pDlgCv"></canvas></div>'+(note?'<div class="small" style="margin-top:6px">'+note+'</div>':''),()=>{});
    setTimeout(()=>{ const cv=document.getElementById('pDlgCv'); if(!cv||!window.Chart) return;
      cfg.options=Object.assign({responsive:true,maintainAspectRatio:false,animation:false},cfg.options||{});
      cfg.options.plugins=Object.assign({annotationsPlugin:false},cfg.options.plugins||{});
      const old=Chart.getChart(cv); if(old) old.destroy(); new Chart(cv,cfg); },40); }
  const axT=t=>({title:{display:true,text:t}});
  function histNormal(){ const ci=cc(); if(ci<0) return setStatus('Select a column first.'); const a=goodNums(columns[ci]); if(a.length<5) return setStatus('Need at least 5 numbers.');
    const mn=__psMin([...a]),mx=__psMax([...a]); if(mn===mx) return setStatus('All values equal.'); const n=a.length,k=Math.max(4,Math.min(20,Math.ceil(Math.log2(n))+1)),w=(mx-mn)/k,m=mean(a),sd=stdev(a),cnt=new Array(k).fill(0);
    a.forEach(v=>{ cnt[Math.min(k-1,Math.floor((v-mn)/w))]++; });
    const lab=cnt.map((_,i)=>f4(mn+(i+.5)*w)), exp=cnt.map((_,i)=>n*(Phi((mn+(i+1)*w-m)/sd)-Phi((mn+i*w-m)/sd)));
    dlgChart('Histogram + Normal Curve — '+cname(columns[ci]),'N='+n+', mean '+f4(m)+', SD '+f4(sd)+'. Line = counts expected if the data were normal.',
      {data:{labels:lab,datasets:[{type:'bar',label:'Observed count',data:cnt,backgroundColor:'rgba(59,125,216,.6)',borderColor:'#3366cc',borderWidth:1,categoryPercentage:1,barPercentage:1},{type:'line',label:'Normal expected',data:exp,borderColor:'#d33',backgroundColor:'#d33',pointRadius:2,tension:.35}]},
       options:{scales:{x:axT('Bin center'),y:Object.assign({beginAtZero:true},axT('Count'))}}}); }
  function qqPlot(){ const ci=cc(); if(ci<0) return setStatus('Select a column first.'); const a=goodNums(columns[ci]).sort((x,y)=>x-y); if(a.length<5) return setStatus('Need at least 5 numbers.'); if(a.length>3000) return setStatus('Q–Q plot is limited to 3000 points.');
    const n=a.length,m=mean(a),sd=stdev(a); if(!sd) return setStatus('All values equal.'); const pts=a.map((v,i)=>({x:invNorm((i+.5)/n),y:v})), z0=pts[0].x,z1=pts[n-1].x;
    dlgChart('Normal Q–Q Plot — '+cname(columns[ci]),'Points close to the red line suggest normality; curved or S-shaped patterns suggest skew or heavy tails.',
      {type:'scatter',data:{datasets:[{label:'Data',data:pts,backgroundColor:'#3366cc',pointRadius:3},{label:'Normal reference',type:'line',data:[{x:z0,y:m+sd*z0},{x:z1,y:m+sd*z1}],borderColor:'#d33',pointRadius:0,borderWidth:2}]},
       options:{scales:{x:axT('Theoretical quantile (z)'),y:axT('Sample value')}}}); }
  function scatterFit(){ const R=regData(); if(!R) return; const lo=__psMin([...R.px]),hi=__psMax([...R.px]), r2=R.p.syy?R.p.r**2:NaN;
    dlgChart('Scatter + Linear Fit','y = '+f4(R.m)+'·x + '+f4(R.b)+',  R² = '+f4(r2)+',  N = '+R.n,
      {type:'scatter',data:{datasets:[{label:'Data',data:R.px.map((x,i)=>({x,y:R.py[i]})),backgroundColor:'#3366cc',pointRadius:4},{label:'Linear fit',type:'line',data:[{x:lo,y:R.m*lo+R.b},{x:hi,y:R.m*hi+R.b}],borderColor:'#d33',pointRadius:0,borderWidth:2}]},
       options:{scales:{x:axT(cname(columns[R.xi])),y:axT(cname(columns[R.ci]))}}}); }
  function residPlot(){ const R=regData(); if(!R) return; const pts=R.px.map((x,i)=>({x:R.m*x+R.b,y:R.py[i]-(R.m*x+R.b)})), fx=pts.map(p=>p.x), lo=__psMin([...fx]),hi=__psMax([...fx]);
    dlgChart('Residuals vs Fitted','Random scatter around zero supports a linear model; a curve or funnel shape suggests it does not fit well.',
      {type:'scatter',data:{datasets:[{label:'Residual',data:pts,backgroundColor:'#3366cc',pointRadius:4},{label:'Zero',type:'line',data:[{x:lo,y:0},{x:hi,y:0}],borderColor:'#d33',pointRadius:0,borderDash:[6,4]}]},
       options:{scales:{x:axT('Fitted value'),y:axT('Residual')}}}); }
  function polySolve(px,py,d,x0){ const m=d+1, N=Array.from({length:m},()=>new Array(m+1).fill(0));
    for(let i=0;i<px.length;i++){ const pw=[1]; for(let k=1;k<=2*d;k++) pw.push(pw[k-1]*(px[i]-x0)); for(let r=0;r<m;r++){ for(let c=0;c<m;c++) N[r][c]+=pw[r+c]; N[r][m]+=pw[r]*py[i]; } }
    for(let c=0;c<m;c++){ let p=c; for(let r=c+1;r<m;r++) if(Math.abs(N[r][c])>Math.abs(N[p][c])) p=r; if(Math.abs(N[p][c])<1e-12) return null; [N[c],N[p]]=[N[p],N[c]];
      for(let r=0;r<m;r++){ if(r===c) continue; const f=N[r][c]/N[c][c]; for(let k=c;k<=m;k++) N[r][k]-=f*N[c][k]; } }
    return N.map((row,i)=>row[m]/row[i]); }
  const polyEval=(c,x0,x)=>c.reduce((t,v,k)=>t+v*(x-x0)**k,0);
  const r2of=(py,yh)=>{ const my=mean(py), st=py.reduce((t,v)=>t+(v-my)**2,0), se=py.reduce((t,v,i)=>t+(v-yh[i])**2,0); return st?1-se/st:NaN; };
  function askDeg(title,cb){ showPrompt(title,'<label>Polynomial degree (2–6)<br><input class="num" style="width:100%" id="pPoD" value="2"></label>',()=>{ const d=parseInt(document.getElementById('pPoD').value); if(!(d>=2&&d<=6)) return setStatus('Degree must be 2 to 6.'); cb(d); }); }
  function polyReg(){ const R=regData(); if(!R) return; askDeg('Polynomial Regression',d=>{ if(R.n<d+2) return setStatus('Need at least '+(d+2)+' points for degree '+d+'.');
      const x0=R.p.mx, c=polySolve(R.px,R.py,d,x0); if(!c) return setStatus('Fit failed (singular) — try a lower degree.'); const yh=R.px.map(x=>polyEval(c,x0,x)), r2=r2of(R.py,yh), adj=1-(1-r2)*(R.n-1)/(R.n-d-1), rm=Math.sqrt(R.py.reduce((t,v,i)=>t+(v-yh[i])**2,0)/R.n);
      report('Polynomial Regression (degree '+d+')',['Quantity','Value'],c.map((v,k)=>['Coefficient of (x − x̄)^'+k,f4(v)]).concat([['x̄ (centering)',f4(x0)],['R²',f4(r2)],['Adjusted R²',f4(adj)],['RMSE',f4(rm)],['N',R.n]]),'Fitted in terms of (x − x̄) for numerical stability. High degrees can overfit — compare adjusted R².'); }); }
  function polyCol(){ const R=regData(); if(!R) return; askDeg('Polynomial Fit → New Column',d=>{ if(R.n<d+2) return setStatus('Need at least '+(d+2)+' points for degree '+d+'.');
      const x0=R.p.mx, c=polySolve(R.px,R.py,d,x0); if(!c) return setStatus('Fit failed (singular) — try a lower degree.'); snapshotState();
      const idx=columns.length, vals=R.X.map(x=>isNaN(x)?'':String(+polyEval(c,x0,x).toPrecision(10)));
      columns.push({name:colLetter(idx%26)+(idx>=26?Math.floor(idx/26):''),longName:'Poly'+d+'('+columns[R.ci].name+')',type:'Y',values:vals}); rowsChanged('Added degree-'+d+' polynomial fit — new column '+columns[idx].name+'.'); }); }
  function compareFits(){ const R=regData(); if(!R) return; const X=R.px,Y=R.py,n=R.n,res=[],lin=(xs,ys)=>{ const p=pearson(xs,ys); return (p&&p.sxx)?{m:p.sxy/p.sxx,b:p.my-p.sxy/p.sxx*p.mx}:null; };
    res.push(['Linear','y = '+f4(R.m)+'·x + '+f4(R.b),r2of(Y,X.map(x=>R.m*x+R.b))]);
    if(n>=4){ const c=polySolve(X,Y,2,R.p.mx); if(c) res.push(['Quadratic','y = '+f4(c[0])+' + '+f4(c[1])+'·(x−'+f4(R.p.mx)+') + '+f4(c[2])+'·(x−'+f4(R.p.mx)+')²',r2of(Y,X.map(x=>polyEval(c,R.p.mx,x)))]); }
    if(Y.every(v=>v>0)){ const f=lin(X,Y.map(Math.log)); if(f) res.push(['Exponential','y = '+f4(Math.exp(f.b))+'·e^('+f4(f.m)+'·x)',r2of(Y,X.map(x=>Math.exp(f.b+f.m*x)))]); }
    if(Y.every(v=>v>0)&&X.every(v=>v>0)){ const f=lin(X.map(Math.log),Y.map(Math.log)); if(f) res.push(['Power','y = '+f4(Math.exp(f.b))+'·x^'+f4(f.m),r2of(Y,X.map(x=>Math.exp(f.b)*x**f.m))]); }
    if(X.every(v=>v>0)){ const f=lin(X.map(Math.log),Y); if(f) res.push(['Logarithmic','y = '+f4(f.b)+' + '+f4(f.m)+'·ln(x)',r2of(Y,X.map(x=>f.b+f.m*Math.log(x)))]); }
    res.sort((a,b)=>(isNaN(b[2])?-9:b[2])-(isNaN(a[2])?-9:a[2]));
    report('Compare Fit Models',['Model','Equation','R²'],res.map(r=>[r[0],r[1].replace(/\+ -/g,'− '),f4(r[2])]),'Exponential/Power need Y > 0 (and X > 0 for Power/Log), so they are skipped otherwise. R² is measured on the original Y values; a model with more terms always scores at least as high, so do not pick on R² alone.'); }
  function kruskal(){ const ix=psGroupCols(2), g=ix.map(i=>goodNums(columns[i])); if(g.length<2) return setStatus('Need at least 2 columns with 2+ numbers.'); const all=[].concat(...g), N=all.length, rk=rkArr(all); let pos=0,sum=0;
    g.forEach(a=>{ const r=rk.slice(pos,pos+a.length).reduce((x,y)=>x+y,0); sum+=r*r/a.length; pos+=a.length; }); let H=12/(N*(N+1))*sum-3*(N+1); const cnt={}; all.forEach(v=>{ cnt[v]=(cnt[v]||0)+1; });
    const C=1-Object.values(cnt).reduce((t,c)=>t+c**3-c,0)/(N**3-N); if(!(C>0)) return setStatus('All values tied — test undefined.'); H/=C; const df=g.length-1,p=chiP(H,df);
    report('Kruskal–Wallis Test (each numeric column = one group)',['Quantity','Value'],[['Groups',g.length],['N',N],['H (tie-corrected)',f4(H)],['df',df],['p-value',pTxt(p)]],'Groups: '+ix.map(i=>cname(columns[i])).join(', ')+'.'+xNote(ix)+' Non-parametric alternative to one-way ANOVA.'); }
  function cohenD(){ const ci=cc(); if(ci<0) return setStatus('Select the first column.'); const j=nxt(ci); if(!columns[j]) return setStatus('Need two columns.'); const A=goodNums(columns[ci]),B=goodNums(columns[j]);
    if(A.length<2||B.length<2) return setStatus('Each column needs at least 2 numbers.'); const n1=A.length,n2=B.length,sp=Math.sqrt(((n1-1)*stdev(A)**2+(n2-1)*stdev(B)**2)/(n1+n2-2)); if(!sp) return setStatus('No variance — effect size undefined.');
    const d=(mean(A)-mean(B))/sp, g=d*(1-3/(4*(n1+n2)-9)), ad=Math.abs(d), lab=ad<0.2?'negligible':ad<0.5?'small':ad<0.8?'medium':'large';
    report('Effect Size — Cohen\'s d',['Quantity','Value'],[['Group 1',cname(columns[ci])+' (n='+n1+')'],['Group 2',cname(columns[j])+' (n='+n2+')'],['Pooled SD',f4(sp)],['Cohen\'s d',f4(d)],['Hedges\' g',f4(g)],['Size (Cohen\'s rule of thumb)',lab]]); }
  function bootstrap(){ const ci=cc(); if(ci<0) return setStatus('Select a column first.'); const a=goodNums(columns[ci]); if(a.length<3) return setStatus('Need at least 3 numbers.'); if(a.length>20000) return setStatus('Column too long for bootstrap (max 20000).');
    const B=2000,n=a.length,ms=[],md=[]; for(let b=0;b<B;b++){ const s=new Array(n); for(let i=0;i<n;i++) s[i]=a[Math.floor(Math.random()*n)]; ms.push(mean(s)); md.push(median(s)); } ms.sort((x,y)=>x-y); md.sort((x,y)=>x-y);
    const lo=Math.floor(0.025*B),hi=Math.ceil(0.975*B)-1;
    report('Bootstrap 95% CI — '+cname(columns[ci]),['Statistic','Estimate','Lower 95%','Upper 95%'],[['Mean',f4(mean(a)),f4(ms[lo]),f4(ms[hi])],['Median',f4(median(a)),f4(md[lo]),f4(md[hi])]],B+' resamples (percentile method). Results vary slightly each run.'); }
  MENUS.Plot.push('-',['Histogram + Normal Curve',histNormal],['Normal Q–Q Plot',qqPlot],['Scatter + Linear Fit',scatterFit],['Residuals vs Fitted',residPlot]);
  MENUS.Statistics.push('-',['Polynomial Regression…',polyReg],['Compare Fit Models',compareFits],['Kruskal–Wallis Test',kruskal],["Effect Size (Cohen's d)…",pick2("Effect size (Cohen's d)",cohenD)],['Bootstrap 95% CI…',bootstrap]);
  MENUS.Column.push('-',['New Column: Polynomial Fit…',polyCol]);

  /* ---- round 8: two-way ANOVA, logistic regression, Wilcoxon, Levene, Grubbs, correlation CI, rolling SD, lag, box plot ---- */
  function twoWay(){ const ix=psGroupCols(2), cs=ix.map(i=>columns[i]); if(cs.length<2) return setStatus('Need at least 2 numeric columns (factor B levels).'); const M=[];
    for(let i=0;i<numRows;i++){ const r=cs.map(c=>parseFloat(c.values[i])); if(r.every(v=>!isNaN(v))) M.push(r); } if(M.length<2) return setStatus('Need at least 2 complete rows (factor A levels).');
    const a=M.length,b=cs.length,N=a*b,gm=M.flat().reduce((x,y)=>x+y,0)/N, rm=M.map(r=>mean(r)), cm=cs.map((_,j)=>mean(M.map(r=>r[j])));
    const ssA=b*rm.reduce((t,v)=>t+(v-gm)**2,0), ssB=a*cm.reduce((t,v)=>t+(v-gm)**2,0), sst=M.flat().reduce((t,v)=>t+(v-gm)**2,0), sse=sst-ssA-ssB, dfA=a-1,dfB=b-1,dfE=dfA*dfB;
    if(!(sse>1e-12*Math.max(1,sst))) return setStatus('No residual variance — two-way ANOVA undefined.'); const mse=sse/dfE, FA=ssA/dfA/mse, FB=ssB/dfB/mse;
    report('Two-Way ANOVA (no replication)',['Source','SS','df','MS','F','p'],[['Rows (factor A)',f4(ssA),dfA,f4(ssA/dfA),f4(FA),pTxt(fDistPValue(FA,dfA,dfE))],['Columns (factor B)',f4(ssB),dfB,f4(ssB/dfB),f4(FB),pTxt(fDistPValue(FB,dfB,dfE))],['Error',f4(sse),dfE,f4(mse),'',''],['Total',f4(sst),N-1,'','','']],
      a+' complete rows × '+b+' numeric columns. Assumes one observation per cell and no interaction.'); }
  function logistic(){ const ci=cc(); if(ci<0) return setStatus('Select the Y column (0/1) first.'); let xi=columns.findIndex(c=>c.type==='X'); if(xi<0||xi===ci) xi=ci===0?1:0; if(!columns[xi]) return setStatus('Need an X and a Y column.');
    const X=nv(columns[xi]),Y=nv(columns[ci]),x=[],y=[]; for(let i=0;i<numRows;i++) if(!isNaN(X[i])&&!isNaN(Y[i])){ x.push(X[i]); y.push(Y[i]); }
    if(x.length<6) return setStatus('Need at least 6 complete pairs.'); if(y.some(v=>v!==0&&v!==1)) return setStatus('Logistic regression needs Y values of only 0 and 1.'); const n1=y.reduce((a,b)=>a+b,0); if(n1===0||n1===y.length) return setStatus('Y must contain both 0s and 1s.');
    const n=x.length,mx=mean(x),sx=stdev(x); if(!sx) return setStatus('X has no spread.'); const z=x.map(v=>(v-mx)/sx), sg=t=>1/(1+Math.exp(-t)); let b0=0,b1=0,ok=false,h00=0,h01=0,h11=0;
    for(let it=0;it<60;it++){ let g0=0,g1=0; h00=h01=h11=0; for(let i=0;i<n;i++){ const p=sg(b0+b1*z[i]), w=p*(1-p), r=y[i]-p; g0+=r; g1+=r*z[i]; h00+=w; h01+=w*z[i]; h11+=w*z[i]*z[i]; }
      const det=h00*h11-h01*h01; if(!(Math.abs(det)>1e-12)) return setStatus('Fit failed (singular) — data may be perfectly separated.'); const d0=(h11*g0-h01*g1)/det, d1=(-h01*g0+h00*g1)/det; b0+=d0; b1+=d1;
      if(Math.abs(b0)>25||Math.abs(b1)>25) return setStatus('Perfect separation detected — logistic regression cannot estimate finite coefficients.'); if(Math.abs(d0)<1e-9&&Math.abs(d1)<1e-9){ ok=true; break; } }
    if(!ok) return setStatus('Logistic fit did not converge.'); const det=h00*h11-h01*h01, v00=h11/det, v11=h00/det, v01=-h01/det, k=mx/sx;
    const B1=b1/sx, B0=b0-b1*k, se1=Math.sqrt(v11)/sx, se0=Math.sqrt(v00+k*k*v11-2*k*v01); let ll=0,acc=0; for(let i=0;i<n;i++){ const p=sg(b0+b1*z[i]); ll+=y[i]?Math.log(p):Math.log(1-p); if((p>=0.5)===(y[i]===1)) acc++; }
    const pb=n1/n, ll0=n1*Math.log(pb)+(n-n1)*Math.log(1-pb), z1=B1/se1, z0=B0/se0;
    report('Logistic Regression',['Quantity','Value'],[['Model','P(y=1) = 1 / (1 + e^−('+f4(B0)+' + '+f4(B1)+'·x))'],['Intercept ± SE',f4(B0)+' ± '+f4(se0)+'  (p '+pTxt(zP2(z0))+')'],['Slope ± SE',f4(B1)+' ± '+f4(se1)+'  (p '+pTxt(zP2(z1))+')'],['Odds ratio per +1 x',f4(Math.exp(B1))],['Odds ratio 95% CI',f4(Math.exp(B1-1.96*se1))+' to '+f4(Math.exp(B1+1.96*se1))],['McFadden pseudo-R²',f4(1-ll/ll0)],['Accuracy at 0.5 cutoff',f4(acc/n*100)+' %'],['N (y=1 / y=0)',n+' ('+n1+' / '+(n-n1)+')'],['x giving P = 0.5',f4(-B0/B1)]],'Y = '+cname(columns[ci])+', X = '+cname(columns[xi])+'. Wald p-values.'); }
  function wilcoxon(){ const ci=cc(); if(ci<0) return setStatus('Select the first column.'); const j=nxt(ci); if(!columns[j]) return setStatus('Need two columns.'); const x=nv(columns[ci]),y=nv(columns[j]),d=[];
    for(let i=0;i<numRows;i++) if(!isNaN(x[i])&&!isNaN(y[i])&&x[i]!==y[i]) d.push(x[i]-y[i]); const n=d.length; if(n<6) return setStatus('Need at least 6 non-zero paired differences.');
    const rk=rkArr(d.map(Math.abs)), Wp=d.reduce((t,v,i)=>t+(v>0?rk[i]:0),0), mu=n*(n+1)/4, cnt={}; d.forEach(v=>{ const k=Math.abs(v); cnt[k]=(cnt[k]||0)+1; });
    const tie=Object.values(cnt).reduce((t,c)=>t+c**3-c,0), sg=Math.sqrt(n*(n+1)*(2*n+1)/24-tie/48); if(!sg) return setStatus('Test undefined.'); const dd=Wp-mu, zz=(dd-0.5*Math.sign(dd))/sg, ex=tie?null:psExact.wsr(Wp,n);
    report('Wilcoxon Signed-Rank Test',['Quantity','Value'],[['Pair',cname(columns[ci])+' − '+cname(columns[j])],['Non-zero pairs',n],['W⁺ (sum of positive ranks)',f4(Wp)],['z (continuity-corrected)',f4(zz)],[ex===null?'p (two-tailed, normal approx.)':'p (two-tailed, exact)',pTxt(ex===null?zP2(zz):ex)]],'Non-parametric alternative to the paired t-test.'); }
  function levene(){ const g=psGroupCols(2).map(i=>({n:cname(columns[i]),a:goodNums(columns[i])})); if(g.length<2) return setStatus('Need at least 2 columns with 2+ numbers each.');
    const dv=g.map(q=>{ const md=median(q.a); return q.a.map(v=>Math.abs(v-md)); }), N=dv.reduce((t,a)=>t+a.length,0), k=g.length, gm=dv.flat().reduce((x,y)=>x+y,0)/N;
    const ssb=dv.reduce((t,a)=>t+a.length*(mean(a)-gm)**2,0), ssw=dv.reduce((t,a)=>t+a.reduce((x,v)=>x+(v-mean(a))**2,0),0); if(!ssw||N<=k) return setStatus('Test undefined (no spread in deviations).'); const F=(ssb/(k-1))/(ssw/(N-k)), p=fDistPValue(F,k-1,N-k);
    report('Brown–Forsythe / Levene Test (equal variances)',['Quantity','Value'],[['Groups',k],['N',N],['F',f4(F)],['df',(k-1)+', '+(N-k)],['p-value',pTxt(p)]].concat(g.map(q=>['SD of '+q.n,f4(stdev(q.a))])),p<0.05?'Variances differ at α = 0.05.':'No evidence that variances differ at α = 0.05.'); }
  function grubbs(){ const ci=cc(); if(ci<0) return setStatus('Select a column first.'); const c=columns[ci], a=goodNums(c); if(a.length<3) return setStatus('Need at least 3 numbers.'); const n=a.length,m=mean(a),sd=stdev(a); if(!sd) return setStatus('All values equal.');
    let mi=0; a.forEach((v,i)=>{ if(Math.abs(v-m)>Math.abs(a[mi]-m)) mi=i; }); const G=Math.abs(a[mi]-m)/sd, t=tCrit(n-2,0.05/n), Gc=(n-1)/Math.sqrt(n)*Math.sqrt(t*t/(n-2+t*t)), row=c.values.findIndex(v=>parseFloat(v)===a[mi])+1;
    report('Grubbs Test for One Outlier — '+cname(c),['Quantity','Value'],[['N',n],['Most extreme value',f4(a[mi])+' (row '+row+')'],['G',f4(G)],['Critical G (α = 0.05, two-sided)',f4(Gc)],['Conclusion',G>Gc?'Outlier detected':'No outlier detected']],'Assumes the rest of the data are approximately normal; tests one value at a time. Nothing was changed.'); }
  function corrCI(){ const R=regData(); if(!R) return; if(R.n<4) return setStatus('Need at least 4 pairs.'); const r=R.p.r; if(Math.abs(r)>=1) return setStatus('|r| = 1 — interval undefined.'); const z=Math.atanh(r), se=1/Math.sqrt(R.n-3);
    report('Correlation 95% CI (Fisher z)',['Quantity','Value'],[['X',cname(columns[R.xi])],['Y',cname(columns[R.ci])],['r',f4(r)],['N',R.n],['Lower 95%',f4(Math.tanh(z-1.96*se))],['Upper 95%',f4(Math.tanh(z+1.96*se))]]); }
  function rollSD(){ const ci=cc(); if(ci<0) return setStatus('Select a column first.'); showPrompt('Rolling Standard Deviation','<label>Window size (points)<br><input class="num" style="width:100%" id="pRsW" value="5"></label>',()=>{
      const w=parseInt(document.getElementById('pRsW').value); if(!(w>=2&&w<=numRows)) return setStatus('Window must be between 2 and '+numRows+'.');
      calcCol('RollSD'+w,n=>n.map((v,i)=>{ if(i<w-1) return ''; const win=n.slice(i-w+1,i+1); return win.some(isNaN)?'':stdev(win); }),w+'-point trailing standard deviation'); }); }
  function lagCol(){ const ci=cc(); if(ci<0) return setStatus('Select a column first.'); showPrompt('Lag (Shift Down)','<label>Shift by (rows)<br><input class="num" style="width:100%" id="pLgK" value="1"></label>',()=>{
      const k=parseInt(document.getElementById('pLgK').value); if(!(k>=1&&k<numRows)) return setStatus('Shift must be between 1 and '+(numRows-1)+'.'); calcCol('Lag'+k,n=>n.map((v,i)=>i>=k?n[i-k]:''),'Shifted down by '+k+' row(s)'); }); }
  function boxPlot(){ const g=columns.map(c=>({n:cname(c),a:goodNums(c).sort((x,y)=>x-y)})).filter(q=>q.a.length>=4); if(!g.length) return setStatus('Need at least one column with 4+ numbers.'); const st=g.map(q=>({q1:quant(q.a,.25),md:quant(q.a,.5),q3:quant(q.a,.75),mn:q.a[0],mx:q.a[q.a.length-1]}));
    dlgChart('Box Plot — all numeric columns','Box = Q1 to Q3, dark marker = median, thin line = min to max.',
      {data:{labels:g.map(q=>q.n),datasets:[{type:'line',label:'Median',data:st.map(v=>v.md),showLine:false,pointStyle:'line',pointRadius:14,pointBorderWidth:3,borderColor:'#111',order:0},
        {type:'bar',label:'Q1–Q3',data:st.map(v=>[v.q1,v.q3]),backgroundColor:'rgba(59,125,216,.55)',borderColor:'#3366cc',borderWidth:1,barPercentage:.5,categoryPercentage:.8,order:1,grouped:false},
        {type:'bar',label:'Min–Max',data:st.map(v=>[v.mn,v.mx]),backgroundColor:'#555',barPercentage:.03,categoryPercentage:.8,order:2,grouped:false}]},
       options:{scales:{y:axT('Value')}}}); }
  MENUS.Plot.push(['Box Plot (all columns)',boxPlot]);
  MENUS.Statistics.push('-',['Two-Way ANOVA (rows × columns)',twoWay],['Logistic Regression (0/1 Y)',logistic],['Wilcoxon Signed-Rank (two columns)…',pick2('Wilcoxon signed-rank test',wilcoxon,'Each row is one pair.')],['Levene / Brown–Forsythe Test',levene],['Grubbs Outlier Test',grubbs],['Correlation 95% CI (Fisher z)',corrCI]);
  MENUS.Column.push('-',['New Column: Rolling SD…',rollSD],['New Column: Lag…',lagCol]);

  /* ---- round 9: multiple regression, VIF, covariance, Anderson-Darling, sign test, Fisher exact, bins, row mean, selection stats, report history ---- */
  function matInv(M){ const n=M.length, A=M.map((r,i)=>r.concat(Array.from({length:n},(_,j)=>i===j?1:0))), sc=__psMax([...M.flat().map(Math.abs)])||1;
    for(let c=0;c<n;c++){ let p=c; for(let r=c+1;r<n;r++) if(Math.abs(A[r][c])>Math.abs(A[p][c])) p=r; if(Math.abs(A[p][c])<1e-11*sc) return null; [A[c],A[p]]=[A[p],A[c]]; const d=A[c][c]; for(let k=0;k<2*n;k++) A[c][k]/=d;
      for(let r=0;r<n;r++){ if(r===c) continue; const f=A[r][c]; if(f) for(let k=0;k<2*n;k++) A[r][k]-=f*A[c][k]; } }
    return A.map(r=>r.slice(n)); }
  function mlrFit(xs,yi){ const rows=[]; for(let i=0;i<numRows;i++){ const y=parseFloat(columns[yi].values[i]), x=xs.map(j=>parseFloat(columns[j].values[i])); if(!isNaN(y)&&x.every(v=>!isNaN(v))) rows.push([1].concat(x,[y])); }
    const k=xs.length,n=rows.length,df=n-k-1; if(df<1) return {err:'Need more complete rows than predictors + 1 (have '+n+' rows, '+k+' predictors).'}; const m=k+1, XtX=Array.from({length:m},()=>new Array(m).fill(0)), Xty=new Array(m).fill(0);
    rows.forEach(r=>{ for(let a=0;a<m;a++){ Xty[a]+=r[a]*r[m]; for(let b=0;b<m;b++) XtX[a][b]+=r[a]*r[b]; } }); const inv=matInv(XtX); if(!inv) return {err:'Predictors are perfectly collinear (or constant) — cannot fit.'};
    const beta=inv.map(row=>row.reduce((t,v,j)=>t+v*Xty[j],0)), my=mean(rows.map(r=>r[m])); let sse=0,sst=0; rows.forEach(r=>{ let yh=0; for(let a=0;a<m;a++) yh+=beta[a]*r[a]; sse+=(r[m]-yh)**2; sst+=(r[m]-my)**2; });
    const s2=sse/df, se=beta.map((_,j)=>Math.sqrt(Math.max(0,s2*inv[j][j]))), r2=sst?1-sse/sst:NaN; return {n,k,df,beta,se,r2,adj:1-(1-r2)*(n-1)/df,sse,sst,s2}; }
  const predCols=ci=>columns.map((c,j)=>j).filter(j=>j!==ci&&goodNums(columns[j]).length>=3);
  function mlr(){ const ci=cc(); if(ci<0) return setStatus('Select the Y column first.'); const xs=predCols(ci); if(!xs.length) return setStatus('Need other numeric columns to use as predictors.');
    const R=mlrFit(xs,ci); if(R.err) return setStatus(R.err); const F=R.r2/R.k/((1-R.r2)/R.df), pF=fDistPValue(F,R.k,R.df);
    const rows=R.beta.map((b,j)=>{ const t=R.se[j]?b/R.se[j]:Infinity; return [j?cname(columns[xs[j-1]]):'Intercept',f4(b),f4(R.se[j]),f4(t),pTxt(R.se[j]?tP(t,R.df):0)]; });
    rows.push(['R²',f4(R.r2),'','',''],['Adjusted R²',f4(R.adj),'','',''],['F ('+R.k+', '+R.df+')',f4(F),'','','p '+pTxt(pF)],['N (complete rows)',R.n,'','','']);
    report('Multiple Linear Regression — Y = '+cname(columns[ci]),['Term','Coefficient','Std. error','t','p'],rows,'Predictors: every other column with 3+ numbers. Rows with any blank are skipped.'); }
  function vif(){ const ci=cc(); const xs=predCols(ci<0?-1:ci); if(xs.length<2) return setStatus('Need at least 2 predictor columns (all numeric columns other than the selected Y).'); const rows=[];
    for(const j of xs){ const R=mlrFit(xs.filter(q=>q!==j),j); if(R.err) return setStatus('VIF: '+R.err); const v=1/(1-R.r2); rows.push([cname(columns[j]),f4(R.r2),isFinite(v)?f4(v):'∞',v>10?'high':v>5?'moderate':'ok']); }
    report('Multicollinearity — Variance Inflation Factors',['Predictor','R² on others','VIF','Flag'],rows,'VIF > 5 is often treated as a warning and > 10 as serious. Predictors = all numeric columns except the selected Y.'); }
  function covMatrix(){ const cs=columns.filter(c=>goodNums(c).length>=2); if(cs.length<2) return setStatus('Need at least 2 numeric columns.');
    const rows=cs.map(a=>[cname(a)].concat(cs.map(b=>{ const p=pearson(nv(a),nv(b)); return p&&p.n>=2?f4(p.sxy/(p.n-1)):'—'; }))); report('Covariance Matrix',[''].concat(cs.map(cname)),rows,'Sample covariance (n−1), using rows where both columns are numeric.'); }
  function andersonD(){ const ci=cc(); if(ci<0) return setStatus('Select a column first.'); const a=goodNums(columns[ci]).sort((x,y)=>x-y), n=a.length; if(n<8) return setStatus('Need at least 8 numbers.'); const m=mean(a),sd=stdev(a); if(!sd) return setStatus('All values equal.');
    const cl=v=>Math.min(1-1e-12,Math.max(1e-12,v)), F=a.map(v=>cl(Phi((v-m)/sd))); let S=0; for(let i=0;i<n;i++) S+=(2*i+1)*(Math.log(F[i])+Math.log(1-F[n-1-i])); const A2=-n-S/n, A=A2*(1+0.75/n+2.25/(n*n));
    const p=A>=0.6?Math.exp(1.2937-5.709*A+0.0186*A*A):A>=0.34?Math.exp(0.9177-4.279*A-1.38*A*A):A>=0.2?1-Math.exp(-8.318+42.796*A-59.938*A*A):1-Math.exp(-13.436+101.14*A-223.73*A*A);
    report('Normality — Anderson–Darling — '+cname(columns[ci]),['Quantity','Value'],[['N',n],['A²',f4(A2)],['A²* (small-sample adjusted)',f4(A)],['p-value (approx.)',pTxt(Math.min(1,Math.max(0,p)))]],p<0.05?'Evidence against normality at α = 0.05.':'No evidence against normality at α = 0.05.'); }
  const lnC=(n,k)=>gammln(n+1)-gammln(k+1)-gammln(n-k+1);
  function signTest(){ const ci=cc(); if(ci<0) return setStatus('Select a column first.'); const a=goodNums(columns[ci]); if(a.length<5) return setStatus('Need at least 5 numbers.');
    showPrompt('Sign Test','<label>Hypothesized median<br><input class="num" style="width:100%" id="pSgM" value="'+f4(median(a))+'"></label>',()=>{
      const h=parseFloat(document.getElementById('pSgM').value); if(isNaN(h)) return setStatus('Enter a number.'); const up=a.filter(v=>v>h).length, dn=a.filter(v=>v<h).length, n=up+dn; if(n<5) return setStatus('Too many ties with the hypothesized median (need 5+ non-tied values).');
      const mn=Math.min(up,dn); let p=0; for(let i=0;i<=mn;i++) p+=Math.exp(lnC(n,i)-n*Math.LN2); p=Math.min(1,2*p);
      report('Sign Test — '+cname(columns[ci]),['Quantity','Value'],[['Hypothesized median',f4(h)],['Above / below',up+' / '+dn],['Ties dropped',a.length-n],['p (exact, two-tailed)',pTxt(p)]],'Makes no assumption about the distribution shape.'); }); }
  function fisher(){ const cs=columns.filter(c=>goodNums(c).length>=2); if(cs.length<2||numRows<2) return setStatus('Put a 2×2 table of counts in the first two numeric columns, rows 1–2.');
    const t=[[parseFloat(cs[0].values[0]),parseFloat(cs[1].values[0])],[parseFloat(cs[0].values[1]),parseFloat(cs[1].values[1])]]; if(t.flat().some(v=>isNaN(v)||v<0||v!==Math.floor(v))) return setStatus('Fisher test needs whole, non-negative counts in rows 1–2 of the first two numeric columns.');
    const [a,b,c,d]=[t[0][0],t[0][1],t[1][0],t[1][1]], r1=a+b,r2=c+d,c1=a+c,N=r1+r2; if(!N) return setStatus('Table is empty.'); const pr=x=>Math.exp(lnC(r1,x)+lnC(r2,c1-x)-lnC(N,c1)); const lo=Math.max(0,c1-r2),hi=Math.min(r1,c1), p0=pr(a); let p=0; for(let x=lo;x<=hi;x++){ const q=pr(x); if(q<=p0*(1+1e-7)) p+=q; }
    const or=(b*c)?(a*d)/(b*c):Infinity; report("Fisher's Exact Test (2×2)",['Quantity','Value'],[['Table [a b / c d]',a+', '+b+' / '+c+', '+d],['Odds ratio (sample)',isFinite(or)?f4(or):'∞'],['p (exact, two-tailed)',pTxt(Math.min(1,p))]],'Uses rows 1–2 of the first two numeric columns.'); }
  function selStats(){ const A=selAnchor,F=selFocus||selAnchor; if(!A) return setStatus('Select some cells in the worksheet first.'); const c0=Math.min(A.ci,F.ci),c1=Math.max(A.ci,F.ci),r0=Math.min(A.ri,F.ri),r1=Math.max(A.ri,F.ri), v=[]; let cells=0;
    for(let c=c0;c<=c1;c++) for(let r=r0;r<=r1;r++){ cells++; const x=parseFloat(columns[c]&&columns[c].values[r]); if(!isNaN(x)) v.push(x); } if(!v.length) return setStatus('No numbers in the selected cells.');
    report('Statistics of Selected Cells',['Quantity','Value'],[['Cells selected',cells],['Numeric cells',v.length],['Sum',f4(v.reduce((x,y)=>x+y,0))],['Mean',f4(mean(v))],['SD',v.length>1?f4(stdev(v)):'—'],['Min',f4(__psMin([...v]))],['Max',f4(__psMax([...v]))]],'Range: '+colLetter(c0)+(r0+1)+' to '+colLetter(c1)+(r1+1)); }
  function binCol(){ const ci=cc(); if(ci<0) return setStatus('Select a column first.'); showPrompt('Bin Column','<label>Number of equal-width bins (2–50)<br><input class="num" style="width:100%" id="pBnK" value="5"></label>',()=>{
      const k=parseInt(document.getElementById('pBnK').value); if(!(k>=2&&k<=50)) return setStatus('Enter 2 to 50.');
      calcCol('Bin'+k,n=>{ const a=n.filter(v=>!isNaN(v)), mn=__psMin([...a]), mx=__psMax([...a]); if(mn===mx){ setStatus('All values equal.'); return null; } return n.map(v=>isNaN(v)?'':Math.min(k,Math.floor((v-mn)/((mx-mn)/k))+1)); },'Bin index 1–'+k+' (equal width)'); }); }
  function rowMean(){ const cs=psGroupCols(1).map(i=>columns[i]); if(cs.length<2) return setStatus('Need at least 2 numeric columns.'); snapshotState(); const idx=columns.length, vals=[];
    for(let i=0;i<numRows;i++){ const r=cs.map(c=>parseFloat(c.values[i])).filter(v=>!isNaN(v)); vals.push(r.length?String(+mean(r).toPrecision(10)):''); }
    columns.push({name:colLetter(idx%26)+(idx>=26?Math.floor(idx/26):''),longName:'RowMean',type:'Y',values:vals}); rowsChanged('Added row-wise mean across '+cs.length+' numeric columns — new column '+columns[idx].name+'.'); }
  function history(){ if(!reportLog.length) return setStatus('No results yet — run a Statistics command first.');
    showPrompt('Report History (this session)','<div style="display:flex;flex-direction:column;gap:4px;max-height:55vh;overflow:auto">'+reportLog.map((r,i)=>'<button type="button" class="btn" data-ri="'+i+'" style="text-align:left">'+(i+1)+'. '+String(r.title).replace(/</g,'&lt;')+'</button>').join('')+'</div>',()=>{});
    setTimeout(()=>{ document.querySelectorAll('#promptBody button[data-ri]').forEach(b=>{ b.onclick=()=>{ const r=reportLog[+b.dataset.ri]; replaying=true; try{ report(r.title,r.head,r.rows,r.note); } finally{ replaying=false; } }; }); },30); }
  MENUS.Statistics.push('-',['Multiple Linear Regression (selected Y)',mlr],['Multicollinearity (VIF)',vif],['Covariance Matrix',covMatrix],['Normality — Anderson–Darling',andersonD],['Sign Test…',signTest],["Fisher's Exact Test (2×2)",fisher],['Statistics of Selected Cells',selStats],['Report History…',history]);
  MENUS.Data.push(['Bin Column…',binCol]);
  MENUS.Column.push(['New Column: Row Mean (all numeric)',rowMean]);
  MENUS.Data.push('-',['Round Values…',roundCol],['Clean Text Numbers',cleanText]);
  /* ---- step 103: Data > Data Cleaning... (missing values, outliers, text tidy-up; with a preview before anything changes) ---- */
  const dcBlank=v=>String(v===undefined||v===null?'':v).trim()==='';
  const dcFmt=v=>String(+Number(v).toPrecision(10));
  const dcQ=(a,p)=>{ const t=a.slice().sort((x,y)=>x-y), i=(t.length-1)*p, lo=Math.floor(i), hi=Math.ceil(i); return t[lo]+(t[hi]-t[lo])*(i-lo); };
  function dcBounds(a,m,k){
    if(m==='z'){ const mu=mean(a), sd=stdev(a); return sd?[mu-k*sd,mu+k*sd]:null; }
    if(m==='iqr'){ const q1=dcQ(a,.25), q3=dcQ(a,.75), r=q3-q1; return r?[q1-k*r,q3+k*r]:null; }
    const md=median(a), mad=median(a.map(v=>Math.abs(v-md))); return mad?[md-k*mad/0.6745,md+k*mad/0.6745]:null;   /* modified z-score */
  }
  function dcPlan(o){
    const P={sets:[],del:new Set(),excl:new Set(),clearx:false,lines:[],changed:0};
    let last=-1; for(let r=0;r<numRows;r++){ if(columns.some(c=>!dcBlank(c.values[r]))) last=r; }
    if(last<0) { P.lines.push('The worksheet is empty.'); return P; }
    const cols=o.task==='text'?columns.map((_,i)=>i):(o.scope==='all'?columns.map((_,i)=>i).filter(i=>goodNums(columns[i]).length>=2):(cc()>=0?[cc()]:[]));
    if(!cols.length){ P.lines.push('Select a column first (or choose "all numeric columns").'); return P; }
    const set=(ci,ri,nv)=>{ if(String(columns[ci].values[ri]===undefined?'':columns[ci].values[ri])!==String(nv)) P.sets.push([ci,ri,nv]); };
    if(o.task==='missing'){
      let total=0;
      cols.forEach(ci=>{
        const c=columns[ci], num=c.values.map(v=>parseFloat(v)), isMiss=r=>dcBlank(c.values[r])||(o.txtMiss&&isNaN(num[r]));
        const miss=[]; for(let r=0;r<=last;r++) if(isMiss(r)) miss.push(r); if(!miss.length) return; total+=miss.length;
        if(o.action==='delrow'){ miss.forEach(r=>P.del.add(r)); return; }
        const good=[]; for(let r=0;r<=last;r++) if(!isMiss(r)&&!isNaN(num[r])) good.push(r);
        if(!good.length&&o.action!=='const') return;
        const vals=good.map(r=>num[r]);
        miss.forEach(r=>{
          let v=null;
          if(o.action==='mean') v=mean(vals); else if(o.action==='median') v=median(vals);
          else if(o.action==='prev'){ for(let k=r-1;k>=0;k--) if(good.includes(k)){ v=num[k]; break; } }
          else if(o.action==='next'){ for(let k=r+1;k<=last;k++) if(good.includes(k)){ v=num[k]; break; } }
          else if(o.action==='interp'){ let a=-1,b=-1; for(let k=r-1;k>=0;k--) if(good.includes(k)){ a=k; break; } for(let k=r+1;k<=last;k++) if(good.includes(k)){ b=k; break; } if(a>=0&&b>=0) v=num[a]+(num[b]-num[a])*(r-a)/(b-a); }
          else if(o.action==='const') v=o.constant;
          if(v!==null&&v!==''&&!(typeof v==='number'&&!isFinite(v))) set(ci,r,typeof v==='number'?dcFmt(v):String(v));
        });
      });
      P.lines.push('Missing cells found: '+total+' in '+cols.length+' column(s).');
      if(o.action==='delrow') P.lines.push('Rows that would be deleted: '+P.del.size+'.'); else P.lines.push('Cells that would be filled: '+P.sets.length+(P.sets.length<total?' (the rest have no neighbour or data to fill from)':'')+'.');
    } else if(o.task==='outliers'){
      if(o.action==='clearx'){ P.clearx=true; P.lines.push('Would clear '+((window._excludedRowIndices&&window._excludedRowIndices.size)||0)+' row exclusion(s) used by curve fits.'); return P; }
      const k=o.k, flagged=[];
      cols.forEach(ci=>{
        const c=columns[ci], a=[]; for(let r=0;r<=last;r++){ const v=parseFloat(c.values[r]); if(!isNaN(v)) a.push(v); }
        if(a.length<4) return; const b=dcBounds(a,o.method,k); if(!b) return;
        for(let r=0;r<=last;r++){ const v=parseFloat(c.values[r]); if(isNaN(v)||(v>=b[0]&&v<=b[1])) continue; flagged.push([ci,r,v,b]); }
      });
      if(!flagged.length){ P.lines.push('No outliers found with this method and threshold.'); return P; }
      P.lines.push('Outliers found: '+flagged.length+' cell(s) in '+new Set(flagged.map(f=>f[1])).size+' row(s).');
      P.lines.push('e.g. '+flagged.slice(0,4).map(f=>columns[f[0]].name+(f[1]+1)+' = '+dcFmt(f[2])).join(', ')+(flagged.length>4?', ...':''));
      if(o.action==='excl') flagged.forEach(f=>P.excl.add(f[1]));
      else if(o.action==='del') flagged.forEach(f=>P.del.add(f[1]));
      else if(o.action==='blank') flagged.forEach(f=>set(f[0],f[1],''));
      else if(o.action==='clip') flagged.forEach(f=>set(f[0],f[1],dcFmt(f[2]<f[3][0]?f[3][0]:f[3][1])));
    } else {
      cols.forEach(ci=>{ const c=columns[ci]; for(let r=0;r<=last;r++){ const v=c.values[r]; if(typeof v!=='string'||v==='') continue; let t=v;
        if(o.action==='trim') t=v.replace(/\s+/g,' ').trim(); else if(o.action==='upper') t=v.toUpperCase(); else if(o.action==='lower') t=v.toLowerCase();
        else if(o.action==='title') t=v.toLowerCase().replace(/(^|[\s\-(])([a-z\u00e0-\u024f])/g,(m,a,b)=>a+b.toUpperCase());
        else if(o.action==='comma'){ const u=v.trim(); if(/^-?\d+,\d+$/.test(u)) t=u.replace(',','.'); else if(/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(u)) t=u.replace(/,/g,''); }
        if(t!==v) set(ci,r,t); } });
      P.lines.push('Text cells that would change: '+P.sets.length+'.');
    }
    return P;
  }
  function dcRead(){
    const g=id=>document.getElementById(id), task=g('dcT').value;
    return {task, scope:g('dcS').value, action:g(task==='missing'?'dcAm':task==='outliers'?'dcAo':'dcAt').value, txtMiss:g('dcX').checked, constant:g('dcC').value,
      method:g('dcM').value, k:parseFloat(g('dcK').value)||3};
  }
  function dataClean(){
    if(!columns.length) return setStatus('No data.');
    const sel=(id,opts)=>'<select class="num" id="'+id+'" style="width:100%">'+opts.map(x=>'<option value="'+x[0]+'">'+x[1]+'</option>').join('')+'</select>';
    showPrompt('Data Cleaning',
      '<label>What to clean<br>'+sel('dcT',[['missing','Missing values'],['outliers','Outliers'],['text','Text tidy-up']])+'</label><br><br>'+
      '<label>Columns<br>'+sel('dcS',[['col','Selected column only'],['all','All numeric columns']])+'</label><br><br>'+
      '<div id="dcGm"><label>Fix missing cells by<br>'+sel('dcAm',[['delrow','Deleting those rows'],['mean','Filling with the column mean'],['median','Filling with the column median'],['prev','Copying the value above'],['next','Copying the value below'],['interp','Linear interpolation between neighbours'],['const','Filling with a fixed value']])+'</label><br>'+
        '<input class="num" id="dcC" placeholder="fixed value (for \u201cfixed value\u201d)" style="width:100%;margin-top:4px"><br>'+
        '<label><input type="checkbox" id="dcX" checked> also count non-numeric text in a number column as missing</label></div>'+
      '<div id="dcGo" style="display:none"><label>Detect with<br>'+sel('dcM',[['z','Z-score (mean \u00b1 k\u00b7SD)'],['iqr','IQR fences (k = 1.5 is standard)'],['mad','Modified Z / MAD (robust, k = 3.5 is standard)']])+'</label><br><br>'+
        '<label>Threshold k <input class="num" id="dcK" value="3" style="width:70px"></label><br><br>'+
        '<label>Then<br>'+sel('dcAo',[['excl','Exclude from curve fits (keeps the data)'],['clip','Clip to the limit'],['blank','Blank the cell'],['del','Delete the row'],['clearx','Clear existing fit exclusions']])+'</label></div>'+
      '<div id="dcGt" style="display:none"><label>Tidy text by<br>'+sel('dcAt',[['trim','Trimming spaces'],['comma','Fixing number text (1,5 \u2192 1.5, 1,234 \u2192 1234)'],['upper','UPPER CASE'],['lower','lower case'],['title','Title Case']])+'</label></div>'+
      '<div style="margin:10px 0"><button type="button" class="btn" id="dcPrev">Preview</button></div><div id="dcOut" class="small" style="white-space:pre-wrap">Nothing is changed until you press OK. Undo restores everything.</div>',
      ()=>{
        const o=dcRead(), P=dcPlan(o);
        if(!P.sets.length&&!P.del.size&&!P.excl.size&&!P.clearx) return setStatus((P.lines[0]||'Nothing to change.')+' Nothing changed.');
        snapshotState();
        if(P.clearx){ window._excludedRowIndices=new Set(); return setStatus('Cleared all fit exclusions.'); }
        if(P.excl.size){ window._excludedRowIndices=new Set([...(window._excludedRowIndices||[]),...P.excl]); return setStatus(P.excl.size+' row(s) excluded from curve fits (data kept). Use Data Cleaning \u203a Outliers \u203a Clear to undo.'); }
        P.sets.forEach(x=>{ columns[x[0]].values[x[1]]=x[2]; });
        if(P.del.size){ const keep=[]; for(let r=0;r<numRows;r++) if(!P.del.has(r)) keep.push(r); reorder(keep); window._excludedRowIndices=new Set(); }
        rowsChanged('Data cleaning: '+(P.del.size?P.del.size+' row(s) deleted':'')+(P.del.size&&P.sets.length?', ':'')+(P.sets.length?P.sets.length+' cell(s) changed':'')+'.');
      });
    setTimeout(()=>{
      const g=id=>document.getElementById(id), t=g('dcT'); if(!t) return;
      const upd=()=>{ g('dcGm').style.display=t.value==='missing'?'':'none'; g('dcGo').style.display=t.value==='outliers'?'':'none'; g('dcGt').style.display=t.value==='text'?'':'none'; g('dcS').disabled=t.value==='text'; g('dcOut').textContent='Nothing is changed until you press OK. Undo restores everything.'; };
      t.onchange=upd; g('dcM').onchange=()=>{ g('dcK').value=g('dcM').value==='iqr'?'1.5':g('dcM').value==='mad'?'3.5':'3'; };
      g('dcPrev').onclick=()=>{ const P=dcPlan(dcRead()); g('dcOut').textContent=P.lines.join('\n')||'Nothing to change.'; };
      upd();
    },40);
  }
  MENUS.Data.push('-',['Data Cleaning\u2026',dataClean]);

  const mb=document.getElementById('menubar'); if(!mb) return;
  window.MENUS=window._psMENUS=MENUS;
  let pop=null, popBtn=null;
  const closeLegacy=()=>document.querySelectorAll('.m-item.open').forEach(m=>m.classList.remove('open'));   /* the older dropdowns (Analysis, Graph Format...) */
  const close=()=>{ if(pop){ if(pop.isConnected) pop.remove(); pop=null; } if(popBtn){ popBtn.style.background=''; popBtn=null; } };
  const narrow=()=>innerWidth<=860;
  const popCache=new WeakMap();   /* step 6a perf: every menu panel is built once and reused (was: rebuilt with 2 listeners per item on each open) */
  function buildPop(items,big){
    const p=document.createElement('div'); p.className='psPop';
    p.style.cssText='position:fixed;z-index:99999;background:#fff;border:1px solid #888;box-shadow:2px 4px 10px rgba(0,0,0,.3);padding:2px 0;min-width:'+(big?200:170)+'px;max-width:'+(big?'94vw':'420px')+';overflow:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;font:'+(big?15:12)+'px Arial,sans-serif;color:#111';
    const pad='padding:'+(big?'11px 16px':'5px 14px')+';white-space:'+(big?'normal':'nowrap')+';'+(big?'min-height:22px;':'');
    const fr=document.createDocumentFragment();
    items.forEach(it=>{
      if(it==='-'){ const s=document.createElement('div'); s.className='psPS'; fr.appendChild(s); return; }
      const d=document.createElement('div'); d.className='psPI'; d.textContent=it[0]; d.style.cssText=pad;
      d._run=()=>{ close(); try{ it[1](); }catch(err){ setStatus('Error: '+err.message); } };
      fr.appendChild(d);
    });
    p.appendChild(fr);
    p.addEventListener('click',e=>{ const d=e.target.closest&&e.target.closest('.psPI'); if(!d||!d._run) return; e.stopPropagation(); d._run(); });
    return p;
  }
  window._psBuildMenuPop=(items)=>{ const big=narrow(); let c=popCache.get(items); if(!c||c.n!==items.length||c.big!==big){ c={p:buildPop(items,big),n:items.length,big}; popCache.set(items,c); } return c.p; };
  function show(anchor,items){
    close(); closeLegacy(); document.dispatchEvent(new Event('ps-close-menus'));   /* fix: only one menu panel may be open at a time */
    const big=narrow();
    pop=window._psBuildMenuPop(items);
    pop.style.left='0px'; document.body.appendChild(pop);
    const rawR=anchor.getBoundingClientRect();
    const r=(typeof window._psResolveMenuAnchorRect==='function')?window._psResolveMenuAnchorRect(anchor,rawR):rawR;
    const vh=window.innerHeight||800, vw=window.innerWidth||1280;
    const top=Math.max(4,Math.min(r.bottom,vh-100)), room=Math.max(160,vh-top-8);
    pop.style.maxHeight=Math.min(big?vh*0.72:vh*0.7,room)+'px';
    pop.style.left=Math.max(4,Math.min(r.left,vw-pop.offsetWidth-4))+'px'; pop.style.top=top+'px';
    if(anchor.classList&&anchor.classList.contains('m-stub')&&!anchor.classList.contains('ps-menu-ovf')){ popBtn=anchor; anchor.style.background='#dcecfa'; }   /* highlight the open menu tab */
  }
  [...mb.querySelectorAll('.m-stub')].forEach(b=>{
    const m=MENUS[b.textContent]; if(!m) return;
    b.onclick=e=>{ e.stopPropagation(); if(pop&&popBtn===b){ close(); return; } show(b,m); };   /* tapping the same tab again closes it */
  });
  /* tapping anywhere else (including the older menu tabs, which stop clicks) closes this panel */
  document.addEventListener('click',e=>{ if(pop&&!pop.contains(e.target)&&!(e.target.closest&&e.target.closest('.m-stub,#omSearch'))) close(); },true);
  document.addEventListener('click',close); document.addEventListener('keydown',e=>{ if(e.key==='Escape') close(); });
  mb.addEventListener('scroll',close,{passive:true}); window.addEventListener('resize',close);
  document.addEventListener('ps-close-menus',close);
  /* Search: matches every menu command; Enter runs the best match, typing lists matches */
  const q=document.getElementById('omSearch');
  if(q){
    const all=[]; Object.keys(MENUS).forEach(k=>MENUS[k].forEach(it=>{ if(it!=='-') all.push([k+' › '+it[0].replace(/\s{2}.*$/,'').replace('…',''),it[1]]); }));
    const find=t=>{ t=t.trim().toLowerCase(); if(!t) return []; return all.filter(a=>a[0].toLowerCase().includes(t)); };
    q.oninput=()=>{ const m=find(q.value); if(m.length) show(q,m.slice(0,12).map(a=>[a[0],a[1]])); else close(); };
    q.onkeydown=e=>{ if(e.key!=='Enter') return; const m=find(q.value); close();
      if(!m.length) return setStatus('Search "'+q.value+'": no matching command.');
      m[0][1](); setStatus('Search → '+m[0][0]); q.value=''; };
  }
})();
;
/* ===== Language button: translates the menu bar (EN/ES/FR/DE) ===== */
(function(){
  const K=['Edit','View','Data','Plot','Column','Restructure','Statistics','Format','Tools','Preferences','Connectivity','Window','Help','Search'];
  const L={EN:K,
    ES:['Editar','Ver','Datos','Gráfico','Columna','Reestructurar','Estadística','Formato','Herramientas','Preferencias','Conectividad','Ventana','Ayuda','Buscar'],
    FR:['Édition','Affichage','Données','Graphique','Colonne','Restructurer','Statistiques','Format','Outils','Préférences','Connectivité','Fenêtre','Aide','Rechercher'],
    DE:['Bearbeiten','Ansicht','Daten','Diagramm','Spalte','Umstrukturieren','Statistik','Format','Extras','Einstellungen','Konnektivität','Fenster','Hilfe','Suche']};
  const btns=[...document.querySelectorAll('#menubar .m-stub')], q=document.getElementById('omSearch'), lb=document.getElementById('langBtn');
  if(!lb) return;
  btns.forEach(b=>{ b.dataset.en=b.textContent; });
  lb.onclick=()=>{
    langIdx=(langIdx+1)%langCycle.length; const code=langCycle[langIdx]; lb.textContent=code;
    btns.forEach(b=>{ const i=K.indexOf(b.dataset.en); if(i>=0) b.textContent=L[code][i]; });
    if(q) q.placeholder=L[code][13];
    setStatus('Language: '+code+' — menu bar translated (commands inside menus stay in English).');
  };
})();
;
/* ===== Responsive #oIcons ribbon overflow fold (#psOiMoreBtn / #psOiMorePop) ===== */
(function(){
  if(window.__psOiOverflowInit) return;
  window.__psOiOverflowInit = true;
  let moreBtn = null, pop = null, folded = [];

  function closePop(){
    if(pop) pop.style.display = 'none';
    if(moreBtn){ moreBtn.classList.remove('on'); moreBtn.setAttribute('aria-expanded', 'false'); }
  }

  function renderPop(wrap){
    if(!pop){
      pop = document.createElement('div');
      pop.id = 'psOiMorePop';
      pop.setAttribute('role', 'menu');
      pop.style.display = 'none';
      document.body.appendChild(pop);
    }
    pop.innerHTML = '';
    const list = folded.slice().reverse();
    // Trim leading/trailing separators
    while(list.length && list[0].classList.contains('oi-sep')) list.shift();
    while(list.length && list[list.length - 1].classList.contains('oi-sep')) list.pop();
    list.forEach((el, idx) => {
      if(el.classList.contains('oi-sep')){
        if(idx > 0 && !list[idx - 1].classList.contains('oi-sep')){
          const hr = document.createElement('div');
          hr.className = 'ps-oi-pop-sep';
          pop.appendChild(hr);
        }
        return;
      }
      if(el.tagName === 'SELECT'){
        const row = document.createElement('label');
        row.className = 'ps-oi-pop-selrow';
        const lbl = document.createElement('span');
        lbl.textContent = el.title || el.getAttribute('aria-label') || 'Option';
        const sel = document.createElement('select');
        sel.className = 'oi-sel';
        Array.from(el.options).forEach(opt => {
          const o = document.createElement('option');
          o.value = opt.value; o.textContent = opt.textContent;
          if(opt.selected || opt.value === el.value) o.selected = true;
          sel.appendChild(o);
        });
        sel.value = el.value;
        sel.onchange = () => {
          el.value = sel.value;
          el.dispatchEvent(new Event('change', { bubbles: true }));
        };
        row.appendChild(lbl);
        row.appendChild(sel);
        pop.appendChild(row);
        return;
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ps-oi-pop-btn' + (el.classList.contains('on') ? ' on' : '');
      const svg = el.querySelector('svg');
      if(svg){
        const ic = svg.cloneNode(true);
        ic.setAttribute('width', '14');
        ic.setAttribute('height', '14');
        btn.appendChild(ic);
      }
      const txt = document.createElement('span');
      txt.textContent = el.title || el.getAttribute('aria-label') || el.textContent.trim() || 'Action';
      btn.appendChild(txt);
      btn.onclick = (e) => {
        e.stopPropagation();
        closePop();
        el.click();
        requestAnimationFrame(() => relayout());
      };
      pop.appendChild(btn);
    });
    const r = moreBtn.getBoundingClientRect();
    const vw = window.innerWidth || 1280, vh = window.innerHeight || 800;
    pop.style.display = 'flex';
    const pw = pop.offsetWidth || 220;
    const left = Math.max(6, Math.min(r.right - pw, vw - pw - 6));
    const top = Math.max(6, Math.min(r.bottom + 2, vh - Math.min(pop.offsetHeight || 260, vh * 0.65) - 6));
    pop.style.left = left + 'px';
    pop.style.top = top + 'px';
    pop.style.maxHeight = Math.max(140, vh - top - 12) + 'px';
    moreBtn.classList.add('on');
    moreBtn.setAttribute('aria-expanded', 'true');
  }

  function relayout(){
    const wrap = document.getElementById('oIcons');
    if(!wrap || !wrap.isConnected) return;
    const cw = wrap.clientWidth;
    if(cw < 80) return;

    if(!moreBtn || !moreBtn.parentElement){
      moreBtn = document.createElement('button');
      moreBtn.type = 'button';
      moreBtn.id = 'psOiMoreBtn';
      moreBtn.className = 'oi-b ps-oi-more-btn';
      moreBtn.title = 'More quick buttons';
      moreBtn.setAttribute('aria-label', 'More quick buttons');
      moreBtn.setAttribute('aria-expanded', 'false');
      moreBtn.textContent = '⋯';
      moreBtn.onclick = (e) => {
        e.stopPropagation();
        if(pop && pop.style.display !== 'none'){ closePop(); return; }
        renderPop(wrap);
      };
      wrap.appendChild(moreBtn);
    }

    closePop();
    folded = [];
    wrap.querySelectorAll('.ps-oi-ovf').forEach(el => el.classList.remove('ps-oi-ovf'));
    moreBtn.style.display = 'none';

    if(wrap.scrollWidth <= wrap.clientWidth + 1) return;

    moreBtn.style.display = 'inline-flex';
    const rows = Array.from(wrap.querySelectorAll('.oi-row'));
    const items = [];
    rows.forEach(row => {
      Array.from(row.children).forEach(ch => { if(ch !== moreBtn) items.push(ch); });
    });

    for(let i = items.length - 1; i >= 0; i--){
      if(wrap.scrollWidth <= wrap.clientWidth + 1) break;
      const el = items[i];
      el.classList.add('ps-oi-ovf');
      folded.push(el);
      const pr = el.parentElement;
      if(pr && pr.classList.contains('oi-row')){
        const hasVis = Array.from(pr.children).some(ch => !ch.classList.contains('ps-oi-ovf'));
        if(!hasVis) pr.classList.add('ps-oi-ovf');
      }
    }
    if(!folded.length){
      moreBtn.style.display = 'none';
    } else if(moreBtn.parentElement === wrap){
      wrap.appendChild(moreBtn);
    }
  }

  function setup(){
    const wrap = document.getElementById('oIcons');
    if(!wrap) return false;
    relayout();
    setTimeout(relayout, 80);
    setTimeout(relayout, 350);
    if(typeof ResizeObserver === 'function' && !wrap.__psOiRo){
      const ro = new ResizeObserver(() => requestAnimationFrame(relayout));
      ro.observe(wrap);
      wrap.__psOiRo = ro;
    }
    return true;
  }

  document.addEventListener('click', (e) => {
    if(pop && pop.style.display !== 'none' && !pop.contains(e.target) && e.target !== moreBtn){
      closePop();
    }
  }, true);
  document.addEventListener('keydown', (e) => { if(e.key === 'Escape') closePop(); });
  window.addEventListener('resize', () => requestAnimationFrame(relayout));
  window._psRelayoutOIcons = relayout;

  if(!setup()){
    document.addEventListener('DOMContentLoaded', setup);
    window.addEventListener('load', setup);
  }
})();
