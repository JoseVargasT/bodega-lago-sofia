/* Generador de Excel (.xlsx) con tablas comparativas y gráficos nativos de Excel.
   Uso: window.crearExcelReporte(datos) -> Promise<Blob>. Requiere JSZip. */
(function(){
const X=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'');
const COL=i=>{let s='';i++;while(i>0){const m=(i-1)%26;s=String.fromCharCode(65+m)+s;i=Math.floor((i-1)/26)}return s};
const REF=(sh,c1,r1,c2,r2)=>`'${sh.replace(/'/g,"''")}'!$${COL(c1)}$${r1}`+(c2!=null?`:$${COL(c2)}$${r2}`:'');
const PAL=['0E5A66','2EC4B6','F2994A','1E88E5','43A047','8E24AA','E8664A','FBC02D','5D4037','90A4AE'];

/* estilos: 0 normal,1 titulo,2 encabezado,3 negrita,4 porcentaje,5 fecha,6 nota,7 numero,8 kpi valor,9 kpi etiqueta,10 % positivo,11 % negativo,12 subtitulo seccion */
const STYLES=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="3"><numFmt numFmtId="164" formatCode="+0.0%;-0.0%;0.0%"/><numFmt numFmtId="165" formatCode="dd-mm-yyyy hh:mm"/><numFmt numFmtId="166" formatCode="#,##0"/></numFmts>
<fonts count="7"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="18"/><color rgb="FF0E5A66"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><i/><sz val="9"/><color rgb="FF6B7F83"/><name val="Calibri"/></font><font><b/><sz val="20"/><color rgb="FF0E5A66"/><name val="Calibri"/></font><font><b/><sz val="13"/><color rgb="FF0E5A66"/><name val="Calibri"/></font></fonts>
<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0E5A66"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE6F3F3"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FFC9DCDC"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="13">
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" applyBorder="1"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" applyFont="1"/>
<xf numFmtId="0" fontId="3" fillId="2" borderId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="1" fillId="0" borderId="1" applyFont="1" applyBorder="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="1" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="165" fontId="0" fillId="0" borderId="1" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left"/></xf>
<xf numFmtId="0" fontId="4" fillId="0" borderId="0" applyFont="1"/>
<xf numFmtId="166" fontId="0" fillId="0" borderId="1" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="166" fontId="5" fillId="3" borderId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="3" borderId="0" applyFill="1" applyAlignment="1"><alignment horizontal="center" wrapText="1"/></xf>
<xf numFmtId="164" fontId="1" fillId="0" borderId="1" applyNumberFormat="1" applyFont="1" applyBorder="1"/>
<xf numFmtId="164" fontId="1" fillId="0" borderId="1" applyNumberFormat="1" applyFont="1" applyBorder="1"/>
<xf numFmtId="0" fontId="6" fillId="0" borderId="0" applyFont="1"/>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

class Hoja{
  constructor(nombre){this.nombre=nombre.slice(0,31);this.rows=new Map();this.cols=[];this.merges=[];this.charts=[];this.freeze=0;this.filter=null;this.grid=true}
  set(r,c,v,s=0){if(!this.rows.has(r))this.rows.set(r,new Map());this.rows.get(r).set(c,{v,s});return this}
  fila(r,c,vals,s){vals.forEach((v,i)=>this.set(r,c+i,v,Array.isArray(s)?s[i]:s));return this}
  ancho(...w){this.cols=w;return this}
  xml(drawId){
    const rows=[...this.rows.keys()].sort((a,b)=>a-b).map(r=>{
      const cells=[...this.rows.get(r).entries()].sort((a,b)=>a[0]-b[0]).map(([c,{v,s}])=>{
        const ref=COL(c)+r;
        if(v==null||v==='')return `<c r="${ref}" s="${s}"/>`;
        if(typeof v==='number'&&isFinite(v))return `<c r="${ref}" s="${s}"><v>${v}</v></c>`;
        return `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${X(v)}</t></is></c>`;
      }).join('');
      return `<row r="${r}">${cells}</row>`}).join('');
    const pane=this.freeze?`<pane ySplit="${this.freeze}" topLeftCell="A${this.freeze+1}" activePane="bottomLeft" state="frozen"/>`:'';
    const cols=this.cols.length?`<cols>${this.cols.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('')}</cols>`:'';
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0"${this.grid?'':' showGridLines="0"'}>${pane}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>${cols}<sheetData>${rows}</sheetData>${this.filter?`<autoFilter ref="${this.filter}"/>`:''}${this.merges.length?`<mergeCells count="${this.merges.length}">${this.merges.map(m=>`<mergeCell ref="${m}"/>`).join('')}</mergeCells>`:''}<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/>${drawId?`<drawing r:id="${drawId}"/>`:''}</worksheet>`;
  }
}

/* ---- gráficos ---- */
const strCache=a=>`<c:strCache><c:ptCount val="${a.length}"/>${a.map((v,i)=>`<c:pt idx="${i}"><c:v>${X(v)}</c:v></c:pt>`).join('')}</c:strCache>`;
const numCache=a=>`<c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="${a.length}"/>${a.map((v,i)=>`<c:pt idx="${i}"><c:v>${+v||0}</c:v></c:pt>`).join('')}</c:numCache>`;
const fill=c=>`<c:spPr><a:solidFill><a:srgbClr val="${c}"/></a:solidFill></c:spPr>`;
const lbls=(val,pct)=>`<c:dLbls><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr><c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="900"/></a:pPr><a:endParaRPr lang="es-CL"/></a:p></c:txPr><c:showLegendKey val="0"/><c:showVal val="${val?1:0}"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="${pct?1:0}"/><c:showBubbleSize val="0"/></c:dLbls>`;
const titulo=t=>`<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1300" b="1"><a:solidFill><a:srgbClr val="0E5A66"/></a:solidFill></a:defRPr></a:pPr><a:r><a:rPr lang="es-CL" sz="1300" b="1"><a:solidFill><a:srgbClr val="0E5A66"/></a:solidFill></a:rPr><a:t>${X(t)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/>`;
const ejes=(horiz)=>`<c:catAx><c:axId val="111"/><c:scaling><c:orientation val="${horiz?'maxMin':'minMax'}"/></c:scaling><c:delete val="0"/><c:axPos val="${horiz?'l':'b'}"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="900"/></a:pPr><a:endParaRPr lang="es-CL"/></a:p></c:txPr><c:crossAx val="222"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx><c:valAx><c:axId val="222"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="${horiz?'t':'l'}"/><c:majorGridlines><c:spPr><a:ln w="6350"><a:solidFill><a:srgbClr val="E3ECEC"/></a:solidFill></a:ln></c:spPr></c:majorGridlines><c:numFmt formatCode="#,##0" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="900"/></a:pPr><a:endParaRPr lang="es-CL"/></a:p></c:txPr><c:crossAx val="111"/><c:crosses val="${horiz?'max':'autoZero'}"/><c:crossBetween val="between"/></c:valAx>`;
const envolver=(t,plot,leyenda)=>`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><c:roundedCorners val="0"/><c:chart>${titulo(t)}<c:plotArea><c:layout/>${plot}</c:plotArea>${leyenda?'<c:legend><c:legendPos val="b"/><c:overlay val="0"/></c:legend>':''}<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart><c:spPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:ln><a:solidFill><a:srgbClr val="D5E3E3"/></a:solidFill></a:ln></c:spPr></c:chartSpace>`;
/* g = {tipo:'col'|'bar'|'stack'|'line'|'dona', titulo, cat:{ref,vals}, series:[{nombre,nombreRef,ref,vals}], desde:[col,fila], hasta:[col,fila]} */
function chartXml(g){
  const ser=(s,i,extra='')=>`<c:ser><c:idx val="${i}"/><c:order val="${i}"/><c:tx><c:strRef><c:f>${s.nombreRef}</c:f>${strCache([s.nombre])}</c:strRef></c:tx>${extra}<c:cat><c:strRef><c:f>${g.cat.ref}</c:f>${strCache(g.cat.vals)}</c:strRef></c:cat><c:val><c:numRef><c:f>${s.ref}</c:f>${numCache(s.vals)}</c:numRef></c:val>`;
  const multi=g.series.length>1;
  if(g.tipo==='dona'){
    const s=g.series[0];
    const dpts=g.cat.vals.map((_,i)=>`<c:dPt><c:idx val="${i}"/><c:bubble3D val="0"/>${fill(PAL[i%PAL.length])}</c:dPt>`).join('');
    return envolver(g.titulo,`<c:doughnutChart><c:varyColors val="1"/>${ser(s,0,dpts+lbls(false,true))}</c:ser><c:firstSliceAng val="0"/><c:holeSize val="55"/></c:doughnutChart>`,true);
  }
  if(g.tipo==='line'){
    const sers=g.series.map((s,i)=>ser(s,i,`<c:spPr><a:ln w="28575" cap="rnd"><a:solidFill><a:srgbClr val="${PAL[i%PAL.length]}"/></a:solidFill></a:ln></c:spPr><c:marker><c:symbol val="circle"/><c:size val="6"/>${fill(PAL[i%PAL.length])}</c:marker>${lbls(!multi,false)}`)+'<c:smooth val="0"/></c:ser>').join('');
    return envolver(g.titulo,`<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${sers}<c:marker val="1"/><c:axId val="111"/><c:axId val="222"/></c:lineChart>${ejes(false)}`,multi);
  }
  const horiz=g.tipo==='bar',stack=g.tipo==='stack';
  const sers=g.series.map((s,i)=>ser(s,i,fill(s.color||PAL[i%PAL.length])+'<c:invertIfNegative val="0"/>'+lbls(!stack,false))+'</c:ser>').join('');
  return envolver(g.titulo,`<c:barChart><c:barDir val="${horiz?'bar':'col'}"/><c:grouping val="${stack?'stacked':'clustered'}"/><c:varyColors val="0"/>${sers}<c:gapWidth val="${stack?60:80}"/>${stack?'<c:overlap val="100"/>':''}<c:axId val="111"/><c:axId val="222"/></c:barChart>${ejes(horiz)}`,multi);
}
const anchor=(g,i)=>`<xdr:twoCellAnchor editAs="oneCell"><xdr:from><xdr:col>${g.desde[0]}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${g.desde[1]}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>${g.hasta[0]}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${g.hasta[1]}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${i+2}" name="Grafico ${i+1}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="rId${i+1}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>`;

async function empaquetar(hojas){
  const z=new JSZip();let nChart=0,nDraw=0;const ct=[];
  hojas.forEach((h,si)=>{
    let drawId=null;
    if(h.charts.length){
      nDraw++;drawId='rId1';
      const rels=[];
      h.charts.forEach((g,i)=>{nChart++;z.file(`xl/charts/chart${nChart}.xml`,chartXml(g));ct.push(`<Override PartName="/xl/charts/chart${nChart}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>`);rels.push(`<Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/chart${nChart}.xml"/>`)});
      z.file(`xl/drawings/drawing${nDraw}.xml`,`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${h.charts.map(anchor).join('')}</xdr:wsDr>`);
      z.file(`xl/drawings/_rels/drawing${nDraw}.xml.rels`,`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.join('')}</Relationships>`);
      z.file(`xl/worksheets/_rels/sheet${si+1}.xml.rels`,`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing${nDraw}.xml"/></Relationships>`);
      ct.push(`<Override PartName="/xl/drawings/drawing${nDraw}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`);
    }
    z.file(`xl/worksheets/sheet${si+1}.xml`,h.xml(drawId));
    ct.push(`<Override PartName="/xl/worksheets/sheet${si+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`);
  });
  z.file('[Content_Types].xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${ct.join('')}</Types>`);
  z.file('_rels/.rels',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  z.file('xl/workbook.xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>${hojas.map((h,i)=>`<sheet name="${X(h.nombre)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets>${hojas.some(h=>h.filter)?`<definedNames>${hojas.map((h,i)=>h.filter?`<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${X(h.nombre.replace(/'/g,"''"))}'!${h.filter.split(':').map(p=>p.replace(/^([A-Z]+)(\d+)$/,'$$$1$$$2')).join(':')}</definedName>`:'').join('')}</definedNames>`:''}<calcPr calcId="191029"/></workbook>`);
  z.file('xl/_rels/workbook.xml.rels',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${hojas.map((h,i)=>`<Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rId${hojas.length+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
  z.file('xl/styles.xml',STYLES);
  return z.generateAsync({type:'blob',compression:'DEFLATE'});
}

/* ---- contenido del reporte ----
 d = {periodo:{desde,hasta,anteriorDesde,anteriorHasta}, filtros:'texto', actual:[lineas], anterior:[lineas], meses:[{clave,etiqueta,lineas}],
      compras:[...], quiebres:[{c,n,stock,min}], generado:'texto'}
 linea = {fechaSerial, fechaTxt, ret, area, c, n, grupo, d, q, origen, entrego} */
function sumar(lineas,k){const m=new Map();for(const l of lineas)m.set(l[k],(m.get(l[k])||0)+l.q);return m}
const varPct=(a,b)=>b?(a-b)/b:(a?'Nuevo':0);

window.crearExcelReporte=async function(d){
  const R=new Hoja('Resumen ejecutivo');R.grid=false;R.ancho(42,15,15,13,3,...Array(20).fill(7.5));
  R.set(1,0,'Bodega Lago Sofía SpA · Reporte de retiros de materiales',1);
  R.set(2,0,`Período: ${d.periodo.desde} al ${d.periodo.hasta}  ·  Comparado con: ${d.periodo.anteriorDesde} al ${d.periodo.anteriorHasta}${d.filtros?'  ·  '+d.filtros:''}`,6);
  R.set(3,0,`Generado ${d.generado}. Las cantidades están en la unidad de cada artículo (unidades, cajas, litros, kg).`,6);
  // KPIs
  const A=d.actual,P=d.anterior;
  const ret=l=>new Set(l.map(x=>x.fechaTxt+'|'+x.ret)).size;
  const kpis=[['Retiros entregados',ret(A),ret(P)],['Cantidad entregada',A.reduce((a,l)=>a+l.q,0),P.reduce((a,l)=>a+l.q,0)],['Personas que retiraron',new Set(A.map(l=>l.ret)).size,new Set(P.map(l=>l.ret)).size],['Artículos distintos',new Set(A.map(l=>l.n)).size,new Set(P.map(l=>l.n)).size],['Entregas vía compra',A.filter(l=>l.origen==='Compra').reduce((a,l)=>a+l.q,0),P.filter(l=>l.origen==='Compra').reduce((a,l)=>a+l.q,0)]];
  let r=5;R.set(r,0,'Indicadores clave',12);r++;
  R.fila(r,0,['Indicador','Período actual','Período anterior','Variación'],2);r++;
  for(const[k,a,b]of kpis){const v=varPct(a,b);R.fila(r,0,[k,a,b,v],[3,7,7,typeof v==='string'||v>=0?10:11]);r++}
  // comparativo por área
  r++;R.set(r,0,'Comparativo por área',12);r++;
  const hA=r;R.fila(r,0,['Área','Período actual','Período anterior','Variación'],2);r++;
  const sa=sumar(A,'area'),sp=sumar(P,'area');const areas=[...new Set([...sa.keys(),...sp.keys()])].sort((x,y)=>(sa.get(y)||0)-(sa.get(x)||0));
  const a0=r;for(const ar of areas){const a=sa.get(ar)||0,b=sp.get(ar)||0;R.fila(r,0,[ar,a,b,varPct(a,b)],[0,7,7,4]);r++}
  if(!areas.length){R.set(r,0,'Sin retiros en el período',6);r++}
  const a1=r-1;
  if(areas.length)R.charts.push({tipo:'col',titulo:'Cantidad retirada por área: actual vs anterior',cat:{ref:REF(R.nombre,0,a0,0,a1),vals:areas},series:[{nombre:'Período actual',nombreRef:REF(R.nombre,1,hA),ref:REF(R.nombre,1,a0,1,a1),vals:areas.map(x=>sa.get(x)||0),color:'0E5A66'},{nombre:'Período anterior',nombreRef:REF(R.nombre,2,hA),ref:REF(R.nombre,2,a0,2,a1),vals:areas.map(x=>sp.get(x)||0),color:'9FC9CC'}],desde:[5,4],hasta:[15,25]});
  // comparativo por categoría
  r++;R.set(r,0,'Comparativo por categoría',12);r++;
  const hG=r;R.fila(r,0,['Categoría','Período actual','Período anterior','Variación'],2);r++;
  const ga=sumar(A,'grupo'),gp=sumar(P,'grupo');const grs=[...new Set([...ga.keys(),...gp.keys()])].sort((x,y)=>(ga.get(y)||0)-(ga.get(x)||0));
  const g0=r;for(const g of grs){const a=ga.get(g)||0,b=gp.get(g)||0;R.fila(r,0,[g,a,b,varPct(a,b)],[0,7,7,4]);r++}
  if(!grs.length){R.set(r,0,'Sin retiros en el período',6);r++}
  const g1=r-1;
  const grsAct=grs.filter(g=>ga.get(g));
  if(grsAct.length)R.charts.push({tipo:'dona',titulo:'Distribución por categoría (período actual)',cat:{ref:REF(R.nombre,0,g0,0,g1),vals:grs},series:[{nombre:'Período actual',nombreRef:REF(R.nombre,1,hG),ref:REF(R.nombre,1,g0,1,g1),vals:grs.map(x=>ga.get(x)||0)}],desde:[16,4],hasta:[25,25]});
  // evolución mensual
  r++;R.set(r,0,'Evolución mensual (últimos 6 meses)',12);r++;
  const hM=r;R.fila(r,0,['Mes','Cantidad entregada','Retiros','Personas'],2);r++;
  const m0=r;for(const m of d.meses){R.fila(r,0,[m.etiqueta,m.lineas.reduce((a,l)=>a+l.q,0),ret(m.lineas),new Set(m.lineas.map(l=>l.ret)).size],[0,7,7,7]);r++}
  const m1=r-1;
  R.charts.push({tipo:'line',titulo:'Evolución mensual de cantidad entregada',cat:{ref:REF(R.nombre,0,m0,0,m1),vals:d.meses.map(m=>m.etiqueta)},series:[{nombre:'Cantidad entregada',nombreRef:REF(R.nombre,1,hM),ref:REF(R.nombre,1,m0,1,m1),vals:d.meses.map(m=>m.lineas.reduce((a,l)=>a+l.q,0))}],desde:[5,26],hasta:[15,47]});
  // top artículos
  r++;R.set(r,0,'Top 10 artículos más retirados',12);r++;
  const hT=r;R.fila(r,0,['Artículo','Período actual','Período anterior','Variación'],2);r++;
  const ia=sumar(A,'n'),ip=sumar(P,'n');const top=[...ia.entries()].sort((x,y)=>y[1]-x[1]).slice(0,10);
  const t0=r;for(const[n,a]of top){const b=ip.get(n)||0;R.fila(r,0,[n,a,b,varPct(a,b)],[0,7,7,4]);r++}
  if(!top.length){R.set(r,0,'Sin retiros en el período',6);r++}
  const t1=r-1;
  if(top.length)R.charts.push({tipo:'bar',titulo:'Top 10 artículos: actual vs anterior',cat:{ref:REF(R.nombre,0,t0,0,t1),vals:top.map(x=>x[0])},series:[{nombre:'Período actual',nombreRef:REF(R.nombre,1,hT),ref:REF(R.nombre,1,t0,1,t1),vals:top.map(x=>x[1]),color:'0E5A66'},{nombre:'Período anterior',nombreRef:REF(R.nombre,2,hT),ref:REF(R.nombre,2,t0,2,t1),vals:top.map(x=>ip.get(x[0])||0),color:'F2994A'}],desde:[16,26],hasta:[25,47]});
  // compras
  r++;R.set(r,0,'Solicitudes de compra del período',12);r++;
  R.fila(r,0,['Estado','Solicitudes','',''],2);r++;
  const EST={por_comprar:'Por comprar',en_compra:'En compra',ingresada:'Ingresada, por entregar',entregada:'Entregada',en_stock:'Reposición ingresada a stock',rechazada:'Rechazada'};
  const cc={};for(const c of d.compras)cc[c.estado]=(cc[c.estado]||0)+1;
  for(const k of Object.keys(EST)){R.fila(r,0,[EST[k],cc[k]||0],[0,7]);r++}
  const dias=d.compras.filter(c=>c.diasIngreso!=null).map(c=>c.diasIngreso);
  R.fila(r,0,['Días promedio desde solicitud a ingreso',dias.length?Math.round(dias.reduce((a,b)=>a+b,0)/dias.length*10)/10:'—'],[3,3]);r++;
  R.fila(r,0,['Artículos hoy en quiebre o bajo mínimo',d.quiebres.length],[3,7]);r++;

  // Por persona
  const PP=new Hoja('Por persona');PP.ancho(30,26,12,16,16,14);PP.freeze=3;
  PP.set(1,0,'Retiros por persona',1);PP.set(2,0,`Período ${d.periodo.desde} al ${d.periodo.hasta}`,6);
  PP.fila(3,0,['Persona','Área','Retiros','Cantidad actual','Cantidad anterior','Variación'],2);
  const per=new Map();for(const l of A){const o=per.get(l.ret)||{area:new Set(),q:0,ret:new Set()};o.area.add(l.area);o.q+=l.q;o.ret.add(l.fechaTxt);per.set(l.ret,o)}
  const pAnt=sumar(P,'ret');const perL=[...per.entries()].sort((x,y)=>y[1].q-x[1].q);
  let pr=4;for(const[n,o]of perL){const b=pAnt.get(n)||0;PP.fila(pr,0,[n,[...o.area].join(', '),o.ret.size,o.q,b,varPct(o.q,b)],[0,0,7,7,7,4]);pr++}
  if(perL.length){const k=Math.min(perL.length,12);PP.charts.push({tipo:'bar',titulo:'Cantidad retirada por persona',cat:{ref:REF(PP.nombre,0,4,0,3+k),vals:perL.slice(0,k).map(x=>x[0])},series:[{nombre:'Cantidad actual',nombreRef:REF(PP.nombre,3,3),ref:REF(PP.nombre,3,4,3,3+k),vals:perL.slice(0,k).map(x=>x[1].q),color:'0E5A66'}],desde:[7,2],hasta:[16,24]})}
  else PP.set(4,0,'Sin retiros en el período',6);

  // Mensual por área (comparativo)
  const MA=new Hoja('Mensual por área');const areasM=[...new Set(d.meses.flatMap(m=>m.lineas.map(l=>l.area)))].sort();
  MA.ancho(14,...areasM.map(()=>16),12);MA.set(1,0,'Cantidad entregada por mes y área',1);MA.set(2,0,'Últimos 6 meses hasta el fin del período consultado',6);
  MA.fila(3,0,['Mes',...areasM,'Total'],2);
  d.meses.forEach((m,i)=>{const s=sumar(m.lineas,'area');MA.fila(4+i,0,[m.etiqueta,...areasM.map(a=>s.get(a)||0),m.lineas.reduce((a,l)=>a+l.q,0)],[3,...areasM.map(()=>7),3])});
  if(areasM.length){const e=3+d.meses.length;MA.charts.push({tipo:'stack',titulo:'Cantidad entregada por mes y área',cat:{ref:REF(MA.nombre,0,4,0,e),vals:d.meses.map(m=>m.etiqueta)},series:areasM.map((a,i)=>({nombre:a,nombreRef:REF(MA.nombre,i+1,3),ref:REF(MA.nombre,i+1,4,i+1,e),vals:d.meses.map(m=>sumar(m.lineas,'area').get(a)||0)})),desde:[0,e+1],hasta:[Math.max(9,areasM.length+2),e+24]})}

  // Detalle
  const DT=new Hoja('Detalle');DT.ancho(17,24,22,11,40,22,18,10,12,22);DT.freeze=1;
  DT.fila(1,0,['Fecha','Quién retiró','Área','Código','Artículo','Categoría','Destino','Cantidad','Origen','Entregó'],2);
  A.forEach((l,i)=>DT.fila(i+2,0,[l.fechaSerial,l.ret,l.area,l.c||'',l.n,l.grupo,l.d||'',l.q,l.origen,l.entrego||''],[5,0,0,0,0,0,0,7,0,0]));
  DT.filter=`A1:J${Math.max(2,A.length+1)}`;

  // Compras
  const CP=new Hoja('Compras');CP.ancho(17,22,22,40,10,22,12,17,12,17);CP.freeze=1;
  CP.fila(1,0,['Fecha solicitud','Solicitante','Área','Material','Cantidad','Estado','OC','Fecha ingreso','Días a ingreso','Fecha entrega'],2);
  let cr=2;for(const c of d.compras)for(const it of c.items){CP.fila(cr,0,[c.fechaSerial,c.retira,c.area,it.n,it.q,EST[c.estado]||c.estado,c.oc||'',c.ingresoSerial??'',c.diasIngreso??'',c.entregaSerial??''],[5,0,0,0,7,0,0,5,7,5]);cr++}
  CP.filter=`A1:J${Math.max(2,cr-1)}`;

  // Quiebres
  const QB=new Hoja('Quiebres de stock');QB.ancho(12,46,12,12,18);QB.freeze=1;
  QB.fila(1,0,['Código','Artículo','Stock','Mínimo','Situación'],2);
  d.quiebres.forEach((q,i)=>QB.fila(i+2,0,[q.c,q.n,q.stock,q.min,q.stock<=0?'Sin stock':'Bajo mínimo'],[0,0,7,7,0]));

  return empaquetar([R,PP,MA,DT,CP,QB]);
};

window.crearExcelMovimientos=async function(d){
  const R=new Hoja('Resumen movimientos');R.grid=false;R.ancho(40,14,14,14,14,3,...Array(20).fill(7.5));
  R.set(1,0,'Bodega Lago Sofía SpA · Análisis de movimientos de inventario',1);
  R.set(2,0,`Período: ${d.periodo.desde} al ${d.periodo.hasta}. Movimientos = salidas entregadas + ingresos de compras.`,6);
  R.set(3,0,`Generado ${d.generado}.`,6);
  let r=5;R.set(r,0,'Resumen',12);r++;R.fila(r,0,['Indicador','Valor'],2);r++;
  const S=d.resumen;for(const[k,v]of[['Artículos con stock',S.conStock],['Con movimiento en el período',S.conMov],['Sin movimiento en el período',S.sinMov],['Movimientos registrados',S.movs],['Cantidad entregada (salidas)',S.salidas],['Cantidad ingresada (compras)',S.ingresos]]){R.fila(r,0,[k,v],[3,7]);r++}
  r++;R.set(r,0,'Movimiento por categoría',12);r++;const hC=r;R.fila(r,0,['Categoría','Movimientos','Cant. salida','Art. con stock','Sin movimiento'],2);r++;
  const c0=r;for(const g of d.porCategoria){R.fila(r,0,[g.grupo,g.veces,g.cant,g.conStock,g.sinMov],[0,7,7,7,7]);r++}const c1=r-1;
  if(d.porCategoria.length)R.charts.push({tipo:'col',titulo:'Movimientos y artículos sin movimiento por categoría',cat:{ref:REF(R.nombre,0,c0,0,c1),vals:d.porCategoria.map(g=>g.grupo)},series:[{nombre:'Movimientos',nombreRef:REF(R.nombre,1,hC),ref:REF(R.nombre,1,c0,1,c1),vals:d.porCategoria.map(g=>g.veces),color:'0E5A66'},{nombre:'Sin movimiento',nombreRef:REF(R.nombre,4,hC),ref:REF(R.nombre,4,c0,4,c1),vals:d.porCategoria.map(g=>g.sinMov),color:'F2994A'}],desde:[6,4],hasta:[18,26]});
  r++;R.set(r,0,'Distribución de artículos con stock',12);r++;const hD=r;R.fila(r,0,['Situación','Artículos'],2);r++;
  R.fila(r,0,['Con movimiento',S.conMov],[0,7]);R.fila(r+1,0,['Sin movimiento',S.sinMov],[0,7]);
  R.charts.push({tipo:'dona',titulo:'Artículos con stock: con y sin movimiento',cat:{ref:REF(R.nombre,0,r,0,r+1),vals:['Con movimiento','Sin movimiento']},series:[{nombre:'Artículos',nombreRef:REF(R.nombre,1,hD),ref:REF(R.nombre,1,r,1,r+1),vals:[S.conMov,S.sinMov]}],desde:[6,27],hasta:[18,48]});

  const M=new Hoja('Mayor movimiento');M.ancho(12,44,24,12,12,12,12,14);M.freeze=3;
  M.set(1,0,'Artículos con mayor movimiento (top 20)',1);M.set(2,0,`Período ${d.periodo.desde} al ${d.periodo.hasta}`,6);
  M.fila(3,0,['Código','Artículo','Categoría','Movimientos','Cant. salida','Ingresos','Stock actual','Último retiro'],2);
  d.mas.forEach((o,i)=>M.fila(4+i,0,[o.c,o.n,o.grupo,o.veces,o.cant,o.ing,o.stock,o.ult],[0,0,0,7,7,7,7,0]));
  if(d.mas.length){const k=Math.min(15,d.mas.length);M.charts.push({tipo:'bar',titulo:'Artículos con más movimientos',cat:{ref:REF(M.nombre,1,4,1,3+k),vals:d.mas.slice(0,k).map(o=>o.n)},series:[{nombre:'Movimientos',nombreRef:REF(M.nombre,3,3),ref:REF(M.nombre,3,4,3,3+k),vals:d.mas.slice(0,k).map(o=>o.veces),color:'0E5A66'}],desde:[9,2],hasta:[19,28]})}
  else M.set(4,0,'Sin movimientos en el período',6);

  const N=new Hoja('Menor movimiento');N.ancho(12,44,24,12,12,14,14);N.freeze=3;
  N.set(1,0,'Artículos con stock y menor movimiento (30)',1);N.set(2,0,'Candidatos a revisar: stock detenido u obsoleto',6);
  N.fila(3,0,['Código','Artículo','Categoría','Movimientos','Stock actual','Último retiro','Días sin retiro'],2);
  d.menos.forEach((o,i)=>N.fila(4+i,0,[o.c,o.n,o.grupo,o.veces,o.stock,o.ult,o.dias??'—'],[0,0,0,7,7,0,7]));
  if(d.menos.length){const k=Math.min(15,d.menos.length);N.charts.push({tipo:'bar',titulo:'Stock detenido en artículos de menor movimiento',cat:{ref:REF(N.nombre,1,4,1,3+k),vals:d.menos.slice(0,k).map(o=>o.n)},series:[{nombre:'Stock actual',nombreRef:REF(N.nombre,4,3),ref:REF(N.nombre,4,4,4,3+k),vals:d.menos.slice(0,k).map(o=>o.stock),color:'F2994A'}],desde:[8,2],hasta:[18,28]})}

  const T=new Hoja('Stock y rotación');T.ancho(12,44,24,12,12,12,12,14);T.freeze=1;
  T.fila(1,0,['Código','Artículo','Categoría','Stock actual','Stock crítico','Movimientos','Cant. salida','Último retiro'],2);
  d.stock.forEach((o,i)=>T.fila(i+2,0,[o.c,o.n,o.grupo,o.stock,o.min,o.veces,o.cant,o.ult],[0,0,0,7,7,7,7,0]));
  T.filter=`A1:H${Math.max(2,d.stock.length+1)}`;
  return empaquetar([R,M,N,T]);
};
})();
