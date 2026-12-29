{
const $=i=>document.getElementById(i),cv=$('c'),g=cv.getContext('2d'),ed=$('ed');
const KMAX=4/3*500,KMIN=.02,NF=15,NP=20,MONO='VT323,ui-monospace,Menlo,Consolas,monospace',PAD=12;           // zoom máximo: 50.000 %
const NC=['#ffd84d','#ff9db0','#9ed8ff','#c8f08a'],PC=['#1c1c1c','#1648d6','#d3202a'],HC=['#ffe100','#7dff6b','#ff8ad8'];
const still=matchMedia('(prefers-reduced-motion:reduce)').matches;
let W=1,H=1,D=1,cam={x:0,y:0,k:1};
let doc=null,pages=[],pos=[],order=[],notes=[],strokes=[],view='mesa',spread=0,cur=0,book={x:0,y:0};
let tool='mano',pen=PC[0],hi=HC[0],sel=null,editing=null,live=null;
let flip=null,morph=null,camA=null,undoS=[],redoS=[],raf=0,loadN=0;
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const say=(t,ms=4500)=>{const m=$('msg');m.textContent=t;m.hidden=!t;clearTimeout(say.t);if(t&&ms)say.t=setTimeout(()=>m.hidden=true,ms)};

/* ---------- guardado en este navegador ---------- */
const dbp=new Promise(r=>{try{const q=indexedDB.open('mesa-lectura',1);q.onupgradeneeded=()=>{q.result.createObjectStore('files',{keyPath:'id'});q.result.createObjectStore('states',{keyPath:'id'})};q.onsuccess=()=>r(q.result);q.onerror=()=>r(null)}catch{r(null)}});
const idb=async(st,fn,mode='readonly')=>{const d=await dbp;if(!d)return null;return new Promise(r=>{try{const t=d.transaction(st,mode),q=fn(t.objectStore(st));if(mode==='readonly'){q.onsuccess=()=>r(q.result);q.onerror=()=>r(null)}else{t.oncomplete=()=>r(true);t.onerror=t.onabort=()=>r(null)}}catch{r(null)}})};
let saveT=0,warned=false;
const save=()=>{clearTimeout(saveT);saveT=setTimeout(saveNow,400)};
async function saveNow(){
  clearTimeout(saveT);if(!doc)return;
  const ok=await idb('states',s=>s.put({id:doc.id,name:doc.name,n:pages.length,keys:1,uno:1,asc:1,ibis,ts:Date.now(),pos,order,notes,strokes:strokes.map(({path,...s})=>s),view,spread,cur,book,cam:{...cam}}),'readwrite');
  if(!ok&&!warned){warned=true;say('Este navegador no deja guardar. Las notas se pierden al cerrar.',9000)}
}
addEventListener('pagehide',saveNow);document.addEventListener('visibilitychange',()=>document.hidden&&saveNow());

/* ---------- deshacer ---------- */
const snap=()=>({notes:notes.map(n=>({...n})),strokes:[...strokes],pos:pos.map(p=>({...p})),order:[...order],book:{...book}});
const mark=()=>{undoS.push(snap());if(undoS.length>80)undoS.shift();redoS=[]};
function swap(a,b){if(!a.length)return;endEdit();b.push(snap());({notes,strokes,pos,order,book}=a.pop());select(null);changed()}
const changed=()=>{save();draw();$('undo').disabled=!undoS.length;$('redo').disabled=!redoS.length;if(!$('notes').hidden)listNotes()};

/* ---------- Word: compone hojas A4 vectoriales ---------- */
async function typeset(html){
  const PW=595,PH=842,M=62,CW=PW-2*M,out=[];let pg,y;
  const nu=()=>{pg=[];out.push(pg);y=M};nu();
  const font=(r,z)=>`${r.i?'italic ':''}${r.b?'bold ':''}${z}px Georgia,"Times New Roman",serif`;
  const runs=(n,f={},a=[])=>{for(const c of n.childNodes){if(c.nodeType===3)a.push({...f,t:c.data.replace(/\s+/g,' ')});else if(c.nodeType===1){const t=c.tagName;if(t==='BR')a.push({...f,t:'\n'});else if(/^(UL|OL|TABLE|IMG)$/.test(t));else runs(c,{b:f.b||/^(STRONG|B|TH)$/.test(t),i:f.i||/^(EM|I)$/.test(t),s:f.s||t==='SUP'},a)}}return a};
  const lines=(rs,w,z,first=0)=>{const L=[];let l=[],x=first;const br=()=>{L.push(l);l=[];x=0};
    for(const r of rs)for(let t of r.t.split(/(\n| )/)){if(!t)continue;if(t==='\n'){br();continue}
      const q=r.s?z*.68:z;g.font=font(r,q);
      if(t===' '){if(x>0)x+=g.measureText(' ').width;continue}
      let tw=g.measureText(t).width;if(x>0&&x+tw>w)br();
      while(tw>w&&t.length>1){let k=t.length;while(k>1&&g.measureText(t.slice(0,k)).width>w)k--;l.push({t:t.slice(0,k),x,f:g.font});br();t=t.slice(k);tw=g.measureText(t).width}
      l.push({t,x,f:g.font,up:r.s?z*.32:0});x+=tw}
    if(l.length)L.push(l);return L};
  const put=(L,x,lh)=>{for(const l of L){if(y+lh>PH-M)nu();for(const w of l)pg.push({...w,x:x+w.x,y:y+lh*.76-(w.up||0)});y+=lh}};
  const block=async(n,ind=0)=>{const t=n.tagName;
    if(t==='HR'){if(pg.length)nu();return}
    if(t==='UL'||t==='OL'){let k=1;for(const li of n.children){const L=lines(runs(li),CW-ind-20,11.5);if(y+17>PH-M)nu();g.font=font({},11.5);const m=t==='OL'?k+++'.':'•';pg.push({t:m,x:M+ind+15-g.measureText(m).width,y:y+17*.76,f:g.font});put(L,M+ind+20,17);y+=3;for(const c of li.children)if(/^(UL|OL)$/.test(c.tagName))await block(c,ind+20)}y+=6;return}
    if(t==='TABLE'){for(const r of n.rows){const cw=CW/r.cells.length,cs=[...r.cells].map(c=>lines(runs(c),cw-10,10)),h=Math.max(1,...cs.map(c=>c.length))*14+8;if(y+h>PH-M&&pg.length)nu();const y0=y;let bot=y;cs.forEach((c,j)=>{y=y0+4;const p=pg;pg.push({box:[M+j*cw,y0,cw,Math.min(h,PH-M-y0)]});for(const l of c){if(y+14>PH-M+4)break;for(const w of l)p.push({...w,x:M+j*cw+5+w.x,y:y+10.5});y+=14}bot=y0+h});y=bot}y+=10;return}
    const im=[...n.querySelectorAll('img')];if(t==='IMG')im.push(n);
    const h={H1:22,H2:17,H3:14}[t]||(/^H/.test(t)?12.5:0),z=h||11.5,rs=t==='IMG'?[]:runs(n);
    if(h)rs.forEach(r=>r.b=true);
    if(rs.some(r=>r.t.trim())){if(h){if(y>M)y+=h*.7;if(y+h*4>PH-M)nu()}put(lines(rs,CW-ind,z),M+ind,z*(h?1.25:1.5));y+=h?h*.4:8}
    for(const e of im){const o=new Image;o.src=e.src;try{await o.decode()}catch{continue}let w=Math.min(CW,o.width*.75),q=w*o.height/o.width;if(q>PH-2*M){w*=(PH-2*M)/q;q=PH-2*M}if(y+q>PH-M)nu();pg.push({im:o,x:M,y,w,h:q});y+=q+10}};
  const d=new DOMParser().parseFromString(html,'text/html');
  for(const e of d.body.children)await block(e);
  return out.map((it,i)=>({w:PW,h:PH,async text(){const o=[];for(const w of it)if(w.t){g.font=w.f;o.sp=true;addWords(o,w.t,w.x,w.y,g.measureText(w.t).width,+/([\d.]+)px/.exec(w.f)[1],w.f)}return o},render(c,s,x,y){const k=c.getContext('2d');k.fillStyle='#fff';k.fillRect(0,0,c.width,c.height);k.setTransform(s,0,0,s,-x*s,-y*s);k.fillStyle='#1b1b1b';k.strokeStyle='#999';k.lineWidth=.6;
    for(const o of it){if(o.box)k.strokeRect(...o.box);else if(o.im)k.drawImage(o.im,o.x,o.y,o.w,o.h);else{k.font=o.f;k.fillText(o.t,o.x,o.y)}}
    k.font='9px Georgia,serif';k.textAlign='center';k.fillText(i+1,PW/2,PH-30);return{promise:Promise.resolve(),cancel(){}}}}));
}
const GUIDE=`<h1>Bienvenido a tu mesa</h1><p>Esta es una guía de ejemplo. Tocá <b>Abrir PDF o Word</b>, o arrastrá el archivo hasta acá, y sus hojas aparecen repartidas sobre la mesa. <b>Tus archivos no salen de tu computadora.</b></p><h2>Moverse</h2><ul><li>Con <b>Mano</b> arrastrás las hojas, o la mesa si agarrás un lugar vacío.</li><li>La rueda del mouse sube y baja.</li><li><b>Ctrl + rueda</b>, o pellizcar en táctil, acerca y aleja justo donde apuntás.</li><li>Doble clic en una hoja la pone en pantalla completa.</li></ul><h2>Probá el zoom con esta palabra</h2><p>hola</p><p>Acercate todo lo que quieras: las letras se vuelven a dibujar en cada nivel.</p><hr><h1>Mesa y libro</h1><p>En <b>Mesa</b> cada hoja está suelta. Arrastrala adonde quieras y queda guardada ahí. Si estás muy cerca, usá <b>Mover hoja</b>. <b>Repartir</b> las vuelve a poner en orden.</p><p>En <b>Libro</b> todas se juntan en un solo bloque y ves una por vez. El bloque también se arrastra. Pasalas con las flechas del teclado o los botones de abajo a la izquierda.</p><p>Al volver a la mesa, cada hoja regresa al lugar donde la habías dejado.</p><hr><h1>Anotar</h1><ul><li><b>Nota</b> pega un post-it donde hagas clic. Escribís directamente.</li><li><b>Vincular</b> une un texto con una notita. Tocá el texto para mostrarla u ocultarla.</li><li><b>Lápiz</b> escribe a mano sobre hojas, notas o la mesa.</li><li><b>Resaltar</b> marca texto.</li><li><b>Borrar</b> quita trazos.</li></ul><p>Lo que ponés sobre una hoja se mueve con ella. Todo queda guardado en este navegador.</p>`;

/* ---------- post-it de atajos: uno por archivo y por vista ---------- */
const KEYS=`ATAJOS

V  Mano
M  Mover hoja
N  Nota (post-it)
T  Vincular texto a una notita
L  Lápiz
R  Resaltar
B  Borrar trazos

← →  Pasar de hoja
Espacio  Hoja siguiente
↑ ↓  Subir y bajar
Rueda  Subir y bajar
Shift + rueda  Ir a los lados
Ctrl + rueda  Zoom donde apuntás
+  −  Acercar y alejar
Ctrl + 0  Ver todo
Doble clic  Hoja completa

Ctrl + Z  Deshacer
Ctrl + Y  Rehacer
Esc  Terminar la nota
Esc y Supr  Eliminar la nota`;
const TOUCH=matchMedia('(hover:none) and (pointer:coarse)').matches;
document.documentElement.classList.toggle('h',!TOUCH);
const GEST=`GESTOS

Un dedo en una hoja
  la mueve
Un dedo en la mesa
  la recorre
Dos dedos
  zoom y mover
Doble toque
  hoja completa
< >  Pasar de hoja
Toque en el %
  ver todo

Vincular
  tocá un renglón y
  escribí su notita`,HELP=TOUCH?GEST:KEYS;
const K2=KEYS.replace('Espacio  Hoja siguiente\n',''),OLDK=[K2,K2.replace('T  Vincular texto a una notita\n','')];
const isKeys=n=>n.id.startsWith('atajos-')&&(n.t===KEYS||n.t===GEST);
const extent=()=>{let a=1e9,b=1e9,c=-1e9,d=-1e9;pos.forEach((p,i)=>{a=Math.min(a,p.x);b=Math.min(b,p.y);c=Math.max(c,p.x+pages[i].w);d=Math.max(d,p.y+pages[i].h)});return[a,b,c,d]};
function placeKeys(n){const[a,b,c,d]=extent(),w=Math.max(...pages.map(p=>p.w)),h=Math.max(...pages.map(p=>p.h)),m=n.p==='mesa';
  n.w=Math.max(n.w,290);fitNote(n);n.s=(m?d-b:h)*.72/n.h;n.x=(m?c:w/2)+40;n.y=m?b:-h/2}
const IBIS=String.raw`         ____
       .' o  '-.___
       |   .--.___ '-.
       \   \      '-. \
        \   \        \ |
         \   \        '|
     .----'   '.       '
   .'  ~  ~  ~  \
  /  ~  ~  ~  ~  |
 (  ~  ~  ~  ~  /
  '-._________.'
       |   |
       |   |
     __|_ _|__`.split('\n'),IW=202,IH=280;          // el ave de Thoth, grabada en la mesa
let ibis=null;
const setIbis=()=>{const[a,b,,d]=extent(),s=(d-b)*.45/IH;ibis={s,x:a-IW*s-50*s,y:b+(d-b)*.18}};
const ibisAt=()=>{if(view==='mesa')return ibis;const w=Math.max(...pages.map(p=>p.w)),h=Math.max(...pages.map(p=>p.h)),s=h*.45/IH;return{s,x:-w/2-IW*s-50*s,y:-h*.32}};
function drawIbis(){const o=ibisAt();if(!o)return;const S=cam.k*D*o.s,x=X(o.x),y=Y(o.y);if(x>cv.width||y>cv.height||x+IW*S<0||y+IH*S<0)return;
  g.save();g.setTransform(S,0,0,S,x,y);g.fillStyle='#b58c74';g.font='22px '+MONO;IBIS.forEach((l,i)=>g.fillText(l,0,16+i*20));g.restore()}
function addKeys(){for(const p of['mesa','libro']){const n={id:'atajos-'+p,p,x:0,y:0,w:290,h:150,s:1,c:NC[2],t:HELP};placeKeys(n);notes.push(n)}}

/* ---------- texto de cada hoja: palabras con su lugar ---------- */
const wordsOf=i=>{const p=pages[i];return p.words||=p.text().catch(e=>{console.error(e);return[]})};
function addWords(o,t,x,y,w,z,f){                      // reparte el ancho real entre las palabras
  g.font=f;const all=g.measureText(t).width||1,k=w/all;let at=0;
  for(const q of t.split(/(\s+)/)){if(q&&q.trim()){const X=x+g.measureText(t.slice(0,at)).width*k,W=g.measureText(q).width*k,l=o[o.length-1];
      if(at===0&&l&&Math.abs(l.b-y)<z*.3&&X-l.x-l.w<z*.12&&X>=l.x+l.w-z*.3&&!o.sp){l.t+=q;l.w=X+W-l.x}else o.push({t:q,x:X,y:y-z*.82,w:W,h:z*1.08,b:y})}at+=q.length}
  if(t)o.sp=/\s$/.test(t)}
const sameLine=(a,b)=>Math.abs(a.b-b.b)<Math.max(a.h,b.h)*.4;
function nearest(ws,x,y){let n=-1,d=1e9;ws.forEach((w,i)=>{const dx=Math.max(w.x-x,0,x-w.x-w.w),dy=Math.max(w.y-y,0,y-w.y-w.h),q=dx+dy*5;if(q<d){d=q;n=i}});return{n,d}}
function rects(ws){const o=[];let l;for(const w of ws){if(l&&sameLine(l,w)&&w.x>=l.x){l.w=Math.max(l.w,w.x+w.w-l.x);const y=Math.min(l.y,w.y);l.h=Math.max(l.y+l.h,w.y+w.h)-y;l.y=y}else o.push(l={x:w.x,y:w.y,w:w.w,h:w.h,b:w.b})}return o.map(q=>[q.x,q.y,q.w,q.h])}
function range(ws,d){const p=nearest(ws,d.x0,d.y0),q=nearest(ws,d.x1,d.y1);if(p.n<0)return[];let a=Math.min(p.n,q.n),b=Math.max(p.n,q.n);
  if(!d.moved){if(p.d>30)return[];while(a>0&&sameLine(ws[a-1],ws[a])&&ws[a].x-ws[a-1].x-ws[a-1].w<ws[a].h*3&&ws[a].x>ws[a-1].x)a--;while(b<ws.length-1&&sameLine(ws[b+1],ws[b])&&ws[b+1].x-ws[b].x-ws[b].w<ws[b].h*3&&ws[b+1].x>ws[b].x)b++}
  return ws.slice(a,b+1)}
async function linkText(d){const own=doc,ws=await wordsOf(d.tx);if(own!==doc)return;
  if(!ws.length)return say('Esta hoja es una imagen: no tiene texto para seleccionar. Usá Nota.',7000);
  const w=range(ws,d);if(!w.length)return say('Hacé clic justo sobre un texto.');
  const R=rects(w),P=pages[d.tx],z=Math.min(1,1/cam.k),n={id:uid(),p:d.tx,x:0,y:0,w:190,h:120,mh:120,s:z,c:NC[0],t:'',q:{p:d.tx,t:w.map(w=>w.t).join(' '),r:R}};
  fitNote(n);const e=R[R.length-1],bot=e[1]+e[3]+8*z;const vx=cam.x-d.o.x+10/cam.k;n.x=Math.max(4,Math.min(Math.max(R[0][0],vx),P.w-n.w*z-6));n.y=bot+n.h*z<P.h?bot:Math.max(4,R[0][1]-n.h*z-8*z);
  say('');mark();notes.push(n);setTool(back);changed();edit(n)}
const linkAt=(i,x,y)=>notes.findLast(n=>n.q&&n.q.p===i&&n.q.r.some(r=>x>=r[0]-1&&x<=r[0]+r[2]+1&&y>=r[1]-1&&y<=r[1]+r[3]+2));
function openLink(n){endEdit();const o=at(n.p),x=o&&(o.x+n.x-cam.x)*cam.k,y=o&&(o.y+n.y-cam.y)*cam.k,vis=o&&x>-20&&y>-20&&x<W-40&&y<H-90;
  if(!n.hid&&vis){n.hid=true;select(null);return changed()}
  n.hid=false;if(!vis||NF*n.s*cam.k<9)jump(n);else select(n);changed()}
function links(i,l){const S=cam.k*D;for(const n of notes)if(n.q&&n.q.p===i)mark1(n.q.r,l,S,n.c)}
function mark1(R,l,S,c){g.save();g.setTransform(S,0,0,S,X(l.x),Y(l.y));g.globalCompositeOperation='multiply';for(const r of R){g.globalAlpha=.45;g.fillStyle=c;g.fillRect(...r);g.globalAlpha=1;g.fillStyle='#1648d6';g.fillRect(r[0],r[1]+r[3],r[2],Math.max(.7,r[3]*.06))}g.restore()}
function threads(lay){for(const n of notes)if(n.q&&!n.hid){const a=at(n.q.p,lay),b=at(n.p,lay);if(!a||!b)continue;const r=n.q.r[n.q.r.length-1],w=n.w*n.s,h=n.h*n.s,x0=a.x+r[0]+Math.min(r[2],12),y0=a.y+r[1]+r[3],nx=b.x+n.x,ny=b.y+n.y,x1=Math.max(nx,Math.min(nx+w,x0)),y1=Math.max(ny,Math.min(ny+h,y0));if(Math.hypot(x1-x0,y1-y0)<1)continue;
  g.strokeStyle='#1648d6';g.lineWidth=1.6*D;g.beginPath();g.moveTo(X(x0),Y(y0));g.lineTo(X(x1),Y(y1));g.stroke();g.fillStyle='#1648d6';g.beginPath();g.arc(X(x1),Y(y1),3.5*D,0,7);g.fill()}}

/* ---------- abrir ---------- */
async function pdfPages(buf){
  const lib=new URL('lib/',document.baseURI).href,pdfjsLib=await import(lib+'pdf.min.js');
  pdfjsLib.GlobalWorkerOptions.workerSrc=lib+'pdf.worker.min.js';
  const task=pdfjsLib.getDocument({data:buf.slice(0),useWasm:false,wasmUrl:lib}),pdf=await task.promise,a=[];
  for(let i=1;i<=pdf.numPages;i++){const p=await pdf.getPage(i),v=p.getViewport({scale:1});
    a.push({w:v.width,h:v.height,async text(){const c=await p.getTextContent(),o=[];for(const t of c.items){if(t.str===undefined)continue;const m=pdfjsLib.Util.transform(v.transform,t.transform),z=Math.hypot(m[2],m[3]);if(Math.abs(m[1])>z*.1||!z)continue;if(!t.str.trim()){if(t.str||t.hasEOL)o.sp=true;continue}addWords(o,t.str,m[4],m[5],t.width,z,'20px '+(c.styles[t.fontName]?.fontFamily||'serif'));if(t.hasEOL)o.sp=true}return o},render(c,s,x,y){return p.render({canvasContext:c.getContext('2d'),viewport:p.getViewport({scale:s,offsetX:-x*s,offsetY:-y*s})})}});
    if(i%20===0)say(`Abriendo… ${i} de ${pdf.numPages} hojas`,0)}
  a.pdf=task;return a;
}
async function openFile(f){
  if(!f)return;
  if(/\.doc$/i.test(f.name))return say('El formato .doc viejo no se puede leer. Guardalo como .docx o PDF.',8000);
  if(!/\.(pdf|docx)$/i.test(f.name))return say('Solo se abren archivos PDF o Word (.docx).');
  const buf=await f.arrayBuffer(),id=f.name+'|'+f.size;
  if(await show({id,name:f.name,buf})){
    try{if(!localStorage.getItem('mesa-aviso')){localStorage.setItem('mesa-aviso','1');say('Tus archivos no salen de tu computadora: quedan guardados en este navegador.',9000)}}catch{}
    navigator.storage?.persist?.().catch(()=>{});
    if(!await idb('files',s=>s.put({id,name:f.name,buf}),'readwrite'))say('Se abrió, pero no se pudo guardar una copia: vas a tener que volver a cargarlo la próxima.',8000)}
}
async function show(d){
  const my=++loadN;endEdit();select(null);say('Abriendo '+d.name+'…',0);
  let a;try{
    a=d.id==='guia'?await typeset(GUIDE):/\.docx$/i.test(d.name)?await typeset((await mammoth.convertToHtml({arrayBuffer:d.buf},{styleMap:["br[type='page'] => hr"]})).value):await pdfPages(d.buf);
  }catch(e){console.error(e);if(my===loadN)say(e.name==='PasswordException'?'Ese PDF tiene contraseña. Guardá una copia sin contraseña y abrila.':'No se pudo leer el archivo. Puede estar dañado.',9000);return false}
  const st=await idb('states',s=>s.get(d.id));
  if(my!==loadN){a.pdf?.destroy();return false}
  await saveNow();stopJobs();pages.pdf?.destroy();
  doc={id:d.id,name:d.name};pages=a;undoS=[];redoS=[];flip=morph=camA=live=null;
  const ok=st&&st.n===a.length;
  pos=ok?st.pos:gridPos();order=ok?st.order:a.map((_,i)=>i);notes=ok?st.notes:[];strokes=ok?st.strokes:[];
  view=ok?st.view:'mesa';spread=ok?st.spread:0;book=ok&&st.book||{x:0,y:0};cur=ok?st.cur:0;
  const newKeys=!ok||!st.keys;if(ok&&!st.uno){spread=Math.min(cur,a.length-1);notes.filter(n=>n.id==='atajos-libro'&&n.p==='libro').forEach(placeKeys)}if(newKeys)addKeys();if(ok&&st.ibis)ibis=st.ibis;else setIbis();const nuevo=ok&&!st.asc;notes.forEach(n=>{if(n.id.startsWith('atajos-')&&(OLDK.includes(n.t)||isKeys(n)&&n.t!==HELP)){n.t=HELP;fitNote(n)}if(nuevo&&isKeys(n)&&(n.p==='mesa'&&n.x<extent()[0]||n.p==='libro'&&n.x<0))placeKeys(n)});
  if(!st&&d.id==='guia'){notes.push({id:'g1',p:1,x:330,y:560,w:190,h:150,s:1,c:NC[0],t:'Esto es un post-it. Tocame para cambiarme el texto.'});
    const q=[];for(let i=0;i<=30;i++)q.push(62+i*3.2,410+Math.sin(i*1.1)*2);strokes=[{p:0,c:PC[2],w:2,a:1,q}]}
  $('name').textContent=d.id==='guia'?'Guía de ejemplo':d.name;$('name').title=d.name;
  try{localStorage.setItem('mesa-ultimo',d.id)}catch{}
  if(ok&&!newKeys&&!nuevo)cam=st.cam;else fitAll(true);
  $('docs').hidden=true;say('');ui();changed();kick();return true;
}
function gridPos(){
  const n=pages.length,mw=Math.max(...pages.map(p=>p.w)),mh=Math.max(...pages.map(p=>p.h)),G=36;
  const c=Math.max(1,Math.min(n,Math.round(Math.sqrt(n*(W/H)*(mh/mw))))),r=Math.ceil(n/c);
  return pages.map((p,i)=>({x:(i%c-c/2)*(mw+G)+G/2+(mw-p.w)/2,y:(Math.floor(i/c)-r/2)*(mh+G)+G/2}));
}

/* ---------- ubicación de las hojas ---------- */
const bookAt=i=>({x:book.x-pages[i].w/2,y:book.y-pages[i].h/2}),has=i=>i>=0&&i<pages.length;
function layout(){                                    // de abajo hacia arriba: {i,x,y,sx}
  if(morph){const e=ease(morph.t),b=morph.to==='libro'?e:1-e;
    const o=pages.map((_,i)=>i).reverse().filter(i=>i!==spread);o.push(spread);
    return (b>.5?o:order).map(i=>{const q=bookAt(i);return{i,x:pos[i].x+(q.x-pos[i].x)*b,y:pos[i].y+(q.y-pos[i].y)*b,sx:1}})}
  if(view==='mesa')return order.map(i=>({i,...pos[i],sx:1}));
  const o=[],add=(i,sx=1)=>has(i)&&o.push({i,...bookAt(i),sx});
  if(flip){const{a,b}=flip,fw=b>a,e=ease(flip.t)*Math.PI/2;add(fw?b:a);add(fw?a:b,Math.max(1e-3,Math.min(.9999,fw?Math.cos(e):Math.sin(e))))}
  else add(spread);
  return o;
}
const ease=t=>t<.5?2*t*t:1-(2-2*t)**2/2;
const at=(p,lay=layout())=>{if(typeof p==='string'){if(p==='mesa'||p==='libro')return p===view&&!morph?{x:0,y:0}:null;const n=notes.find(n=>n.id===p),o=n&&at(n.p,lay);return o&&{x:o.x+n.x,y:o.y+n.y}}const l=lay.find(l=>l.i===p);return l&&l.sx===1?l:null};
const toW=(x,y)=>({x:cam.x+x/cam.k,y:cam.y+y/cam.k});
function hit(wx,wy){
  const lay=layout(),on=(p,o)=>{for(let j=notes.length-1;j>=0;j--){const n=notes[j];if(n.p===p&&!n.hid&&wx>=o.x+n.x&&wx<=o.x+n.x+n.w*n.s&&wy>=o.y+n.y&&wy<=o.y+n.y+n.h*n.s)return n}};
  let n=on(view,{x:0,y:0});if(n)return{note:n};
  for(let j=lay.length-1;j>=0;j--){const l=lay[j],p=pages[l.i];if(l.sx!==1)continue;if(n=on(l.i,l))return{note:n};if(wx>=l.x&&wx<=l.x+p.w&&wy>=l.y&&wy<=l.y+p.h)return{page:l.i,o:l}}
  return{};
}

/* ---------- dibujo ---------- */
const draw=()=>{raf||=requestAnimationFrame(frame)};
let last=0;
function frame(now){
  raf=0;const dt=Math.min(50,now-last||16);last=now;let more=false;
  if(camA){camA.t=still?1:Math.min(1,camA.t+dt/420);const e=ease(camA.t),{a,b}=camA,k=a.k*(b.k/a.k)**e,f=Math.abs(b.k-a.k)<1e-9*a.k?e:(1/a.k-1/k)/(1/a.k-1/b.k);
    cam={k,x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f};if(camA.t>=1){cam={...b};camA=null;kick();save();reveal()}else more=true}
  if(morph){morph.t=still?1:Math.min(1,morph.t+dt/600);if(morph.t>=1){morph=null;kick()}else more=true}
  if(flip){flip.t=still?1:Math.min(1,flip.t+dt/520);if(flip.t>=1){flip=null;kick()}else more=true}
  paint();if(more)draw();
}
const X=x=>(x-cam.x)*cam.k*D,Y=y=>(y-cam.y)*cam.k*D;
function paint(){
  g.imageSmoothingQuality='high';
  const S=cam.k*D;g.setTransform(1,0,0,1,0,0);g.fillStyle='#4a3128';g.fillRect(0,0,cv.width,cv.height);
  if(!doc)return;
  if(!morph)drawIbis();
  inks(view,{x:0,y:0});
  const lay=layout();
  if(view==='libro'&&!morph)pile();
  for(const l of lay){const p=pages[l.i],x=X(l.x),y=Y(l.y),w=p.w*S*l.sx,h=p.h*S;
    if(x+w<0||y+h<0||x>cv.width||y>cv.height||w<.3)continue;
    const sh=Math.min(14*D,6*S);g.fillStyle='#0003';g.fillRect(x+sh*.5,y+sh,w,h);g.fillStyle='#fff';g.fillRect(x,y,w,h);
    if(p.base)g.drawImage(p.base,x,y,w,h);
    else if(h>40*D){g.fillStyle='#bbb';g.font=`${Math.min(h*.1,40*D)}px ${MONO}`;g.textAlign='center';g.fillText(l.i+1,x+w/2,y+h/2);g.textAlign='left'}
    const s=p.sharp;if(s&&(!p.base||S>=.35&&s.s>=Math.min(S,p.bs)*.999)){const r=S/s.s,X0=x+s.x*S*l.sx,Y0=y+s.y*S;
      if(Math.abs(r-1)<1e-6&&l.sx===1)g.drawImage(s.c,Math.round(X0),Math.round(Y0));else g.drawImage(s.c,X0,Y0,s.c.width*r*l.sx,s.c.height*r)}
    if(l.sx<1){g.fillStyle=`rgba(0,0,0,${.13*(1-l.sx)})`;g.fillRect(x,y,w,h)}
    else if(view==='libro'&&!morph){const q=Math.min(w*.03,24*S),G=g.createLinearGradient(x,0,x+q,0);G.addColorStop(0,'#0000001f');G.addColorStop(1,'#00000000');g.fillStyle=G;g.fillRect(x,y,q,h)}
    if(l.sx===1){links(l.i,l);if(drag?.tx===l.i&&drag.ws)mark1(rects(range(drag.ws,drag)),l,S,NC[0]);inks(l.i,l);sticks(l.i,l)}}
  if(!morph){sticks(view,{x:0,y:0});threads(lay)}
  if(live){const o=at(live.p);if(o)ink(live,o)}
  overlay();
  const pc=cam.k*75;const z=(pc<10?pc.toFixed(1):Math.round(pc).toLocaleString('es-AR'))+'%',n=Math.max(0,Math.min(10,Math.round(Math.log(pc/5)/Math.log(1e4)*10)));if($('zt').textContent!==z){$('zt').textContent=z;$('z1').textContent='#'.repeat(n);$('z2').textContent='.'.repeat(10-n)};
}
function pile(){const S=cam.k*D,c=pages.length-1-spread;if(c<1)return;const p=pages[spread],e=Math.min(9,2+c*.35);
  for(let j=4;j>0;j--){const d=e*j/4;g.fillStyle=j%2?'#d8d2ca':'#f3efe9';g.fillRect(X(book.x-p.w/2+d*.3),Y(book.y-p.h/2+d*.6),(p.w+d*.7)*S,p.h*S)}}
function pathOf(s){if(s.path)return s.path;const p=new Path2D,q=s.q;p.moveTo(q[0],q[1]);if(q.length<3)p.lineTo(q[0]+.01,q[1]);
  for(let i=2;i<q.length-2;i+=2)p.quadraticCurveTo(q[i],q[i+1],(q[i]+q[i+2])/2,(q[i+1]+q[i+3])/2);if(q.length>3)p.lineTo(q[q.length-2],q[q.length-1]);return s.path=p}
function ink(s,o){const S=cam.k*D;g.save();g.setTransform(S,0,0,S,X(o.x),Y(o.y));g.strokeStyle=s.c;g.lineWidth=s.w;g.lineCap=g.lineJoin='round';if(s.a<1){g.globalCompositeOperation='multiply';g.globalAlpha=s.a}g.stroke(pathOf(s));g.restore()}
const inks=(p,o)=>{for(const s of strokes)if(s.p===p)ink(s,o)};
function wrap(t,w,f=NP+'px '+MONO){g.font=f;const o=[];for(const par of t.split('\n')){let l='';for(let q of par.split(/(?<= )/)){if(l&&g.measureText((l+q).trimEnd()).width>w){o.push(l);l=''}while(g.measureText(q.trimEnd()).width>w&&q.length>1){let k=q.length;while(k>1&&g.measureText(q.slice(0,k)).width>w)k--;o.push(q.slice(0,k));q=q.slice(k)}l+=q}o.push(l)}return o}
const QF='16px '+MONO;
function quote(n){if(!n.q)return[];const l=wrap('«'+n.q.t+'»',n.w-2*PAD,QF);return l.length>2?[l[0],l[1].trimEnd().slice(0,-2)+'…»']:l}
const qh=n=>n.q?quote(n).length*14+6:0;
function sticks(p,o){for(const n of notes)if(n.p===p&&!n.hid){const S=cam.k*D*n.s,x=X(o.x+n.x),y=Y(o.y+n.y);
  if(x>cv.width||y>cv.height||x+n.w*S<0||y+n.h*S<0)continue;
  g.save();g.setTransform(S,0,0,S,x,y);g.fillStyle='#0003';g.fillRect(2,4,n.w,n.h);g.fillStyle=n.c;g.fillRect(0,0,n.w,n.h);g.fillStyle='#1b100c99';g.font=NP+'px '+MONO;g.fillText('+'+'-'.repeat(Math.max(0,Math.floor(n.w/8)-2))+'+',0,PAD+1);
  if(n===sel){g.strokeStyle='#251712';g.lineWidth=2*D/S;g.strokeRect(0,0,n.w,n.h);const q=14*D/S;g.fillStyle='#251712';g.beginPath();g.moveTo(n.w,n.h-q);g.lineTo(n.w,n.h);g.lineTo(n.w-q,n.h);g.fill()}
  if(n.q){const Q=quote(n);g.font=QF;g.fillStyle='#1648d6';Q.forEach((l,i)=>g.fillText(l,PAD,PAD+13+i*14))}
  if(n!==editing){const qy=qh(n);g.fillStyle='#251712';const ls=wrap(n.t,n.w-2*PAD);g.textBaseline='alphabetic';ls.forEach((l,i)=>g.fillText(l,PAD,PAD+6+qy+NF*1.35*(i+.76)))}
  g.restore();inks(n.id,{x:o.x+n.x,y:o.y+n.y})}}

/* ---------- nitidez: vuelve a dibujar solo lo visible, a la resolución exacta ---------- */
let job=null,kt=0,busy=false;
const kick=(ms=90)=>{clearTimeout(kt);kt=setTimeout(pump,ms)};
const stopJobs=()=>{try{job?.task?.cancel()}catch{}job=null};
const mk=(w,h)=>{const c=document.createElement('canvas');c.width=Math.max(1,w);c.height=Math.max(1,h);return c};
function need(l){                                     // región que falta dibujar
  const p=pages[l.i],S=cam.k*D,vw=W/cam.k,vh=H/cam.k,x0=Math.max(0,cam.x-l.x),y0=Math.max(0,cam.y-l.y),x1=Math.min(p.w,cam.x+vw-l.x),y1=Math.min(p.h,cam.y+vh-l.y);
  if(x1<=x0||y1<=y0)return null;
  if(p.base&&S<=p.bs&&S<.35)return null;
  const s=p.sharp,e=.5/S;if(s&&Math.abs(s.s/S-1)<1e-6&&s.x<=x0+e&&s.y<=y0+e&&s.x+s.c.width/S>=x1-2*e&&s.y+s.c.height/S>=y1-2*e)return null;
  const m=.2,X0=Math.max(0,x0-vw*m),Y0=Math.max(0,y0-vh*m),X1=Math.min(p.w,x1+vw*m),Y1=Math.min(p.h,y1+vh*m);
  const fx=Math.floor(X0*S)/S,fy=Math.floor(Y0*S)/S;
  return{x:fx,y:fy,s:S,w:Math.ceil((X1-fx)*S),h:Math.ceil((Y1-fy)*S)};
}
async function pump(){
  if(busy||!doc)return;if(camA||flip||morph)return;busy=true;const own=pages;
  try{for(;;){
    if(own!==pages||camA||flip||morph||drag?.pinch)break;
    const lay=layout(),mx=cam.x+W/2/cam.k,my=cam.y+H/2/cam.k;
    const near=lay.map(l=>({l,d:Math.hypot(l.x+pages[l.i].w/2-mx,l.y+pages[l.i].h/2-my)})).sort((a,b)=>a.d-b.d).map(o=>o.l);
    if(view==='libro')for(const j of[spread+1,spread-1])if(has(j))near.push({i:j,...bookAt(j),sx:1});
    let i=-1,r=null;
    for(const l of near){r=need(l);if(r){i=l.i;break}}
    const seen=new Set(near.slice(0,view==='libro'?2:60).map(l=>l.i));
    pages.forEach((p,j)=>{if(p.sharp&&!seen.has(j)&&Math.abs(j-cur)>4)p.sharp=null});
    if(i<0){const l=near.find(l=>!pages[l.i].base);i=l?l.i:pages.findIndex(p=>!p.base);if(i<0)break;
      const bs=pages.length>150?.6:pages.length>60?.9:1.3;r={x:0,y:0,s:bs,w:Math.ceil(pages[i].w*bs),h:Math.ceil(pages[i].h*bs),base:true}}
    const p=own[i],c=mk(r.w,r.h);
    try{const task=p.render(c,r.s,r.x,r.y);job={task,i,r};await task.promise;
      if(r.base){p.base=c;p.bs=r.s}else p.sharp={c,x:r.x,y:r.y,s:r.s};draw()}
    catch(e){if(e?.name!=='RenderingCancelledException'){console.error(e);if(r.base){p.base=c;p.bs=r.s}else p.sharp={c:mk(1,1),x:r.x,y:r.y,s:r.s,bad:1};if(r.base===undefined)break}}
    job=null;await new Promise(r=>setTimeout(r));
  }}finally{busy=false;if(own!==pages)kick()}
}
const moved=()=>{if(job&&!job.r.base&&Math.abs(job.r.s/(cam.k*D)-1)>1e-6)stopJobs();draw();kick();save()};

/* ---------- cámara ---------- */
function zoomAt(x,y,f){camA=null;const w=toW(x,y),k=Math.min(KMAX,Math.max(KMIN,cam.k*f));cam={k,x:w.x-x/k,y:w.y-y/k};moved()}
const TB=()=>$('top').offsetHeight,FB=()=>$('foot').offsetHeight;
function go(x,y,w,h,now,maxK=KMAX){const t=TB()+14,b=FB()+14,s=16,k=Math.min(maxK,(W-2*s)/w,Math.max(80,H-t-b)/h),c={k,x:x+w/2-W/2/k,y:y+h/2-(t+(H-t-b)/2)/k};
  if(now){camA=null;cam=c;draw();kick()}else{camA={t:0,a:{...cam},b:c};last=performance.now();draw()}}
function fitAll(now){let a,b,c,d;
  if(view==='libro'){const w=Math.max(...pages.map(p=>p.w)),h=Math.max(...pages.map(p=>p.h));[a,b,c,d]=[book.x-w/2-8,book.y-h/2,book.x+w/2+8,book.y+h/2]}else[a,b,c,d]=extent();
  if(W>620){const o=ibisAt();if(o){a=Math.min(a,o.x);b=Math.min(b,o.y);d=Math.max(d,o.y+IH*o.s)}}
  if(W>620)for(const n of notes)if(n.p===view&&!n.hid){a=Math.min(a,n.x);b=Math.min(b,n.y);c=Math.max(c,n.x+n.w*n.s);d=Math.max(d,n.y+n.h*n.s)}
  go(a,b,c-a,d-b,now)}
function goPage(i){if(!has(i))return;endEdit();select(null);cur=i;
  if(view==='libro'){if(i!==spread){flip={a:spread,b:i,t:0};spread=i;if(pages[i].h*cam.k>H-TB()-FB()){camA=null;cam.y=book.y-pages[i].h/2-(TB()+12)/cam.k}last=performance.now();draw()}}
  else go(pos[i].x,pos[i].y,pages[i].w,pages[i].h);
  ui();save()}
const step=d=>goPage(cur+d);
function setView(v){if(v===view||!doc)return;endEdit();select(null);flip=null;if(v==='libro')spread=cur;view=v;morph={to:v,t:0};last=performance.now();fitAll();ui();save()}

/* ---------- notas ---------- */
function select(n){sel=n;overlay();draw()}
function fitNote(n){n.h=Math.max(n.mh||150,wrap(n.t,n.w-2*PAD).length*NF*1.35+PAD*2+6+qh(n))}
function edit(n){endEdit();const o=at(n.p);if(!o)return;const px=NF*n.s*cam.k;if(px<12||px>60)go(o.x+n.x-n.w*n.s*.5,o.y+n.y-n.h*n.s*.5,n.w*n.s*2,n.h*n.s*2,false,1.4/n.s);
  sel=editing=n;ed.value=n.t;edit.pre=snap();edit.t=n.t;ed.hidden=false;document.body.classList.add('writing');reveal();overlay();ed.focus({preventScroll:true});ed.setSelectionRange(n.t.length,n.t.length);draw()}
function reveal(){const n=editing,o=n&&at(n.p);if(!o||camA)return;const v=self.visualViewport,S=cam.k*n.s,x=(o.x+n.x-cam.x)*cam.k,y=(o.y+n.y-cam.y)*cam.k,w=n.w*S,h=n.h*S;
  const t=TB()+8,b=Math.min(H-FB(),v&&v.scale===1?v.offsetTop+v.height:H)-8,dx=x<8||w>W-16?x-8:x+w>W-8?x+w-W+8:0,dy=y+h>b?Math.min(y+h-b,y-t):y<t?y-t:0;
  if(dx||dy){cam={...cam,x:cam.x+dx/cam.k,y:cam.y+dy/cam.k};moved()}}
self.visualViewport?.addEventListener('resize',()=>setTimeout(reveal,60));
function endEdit(){if(!editing)return;const n=editing;editing=null;ed.hidden=true;document.body.classList.remove('writing');if(n.t!==edit.t){undoS.push(edit.pre);redoS=[]}changed()}
ed.addEventListener('input',()=>{if(!editing)return;editing.t=ed.value;fitNote(editing);reveal();save();draw()});
ed.addEventListener('keydown',e=>{if(e.key==='Escape'){endEdit();cv.focus()}e.stopPropagation()});
ed.addEventListener('blur',()=>setTimeout(()=>{if(document.activeElement!==ed)endEdit()},0));
ed.addEventListener('wheel',e=>wheel(e),{passive:false});
function overlay(){const P=$('pop'),n=sel,o=n&&notes.includes(n)&&at(n.p);P.hidden=!o||!!drag?.moved;if(!o)return;
  const S=cam.k*n.s,x=(o.x+n.x-cam.x)*cam.k,y=(o.y+n.y-cam.y)*cam.k;
  $('totx').hidden=$('hide').hidden=!n.q;if(!P.hidden){const w=P.offsetWidth;P.style.left=Math.max(8,Math.min(W-w-8,x))+'px';const bl=y+n.h*S+8,ph=P.offsetHeight;P.style.top=Math.max(TB()+6,Math.min(H-FB()-ph-6,n.q&&bl+ph<H-FB()-6?bl:y-ph-8))+'px';for(const b of P.querySelectorAll('.sw'))b.setAttribute('aria-pressed',b.dataset.c===n.c)}
  if(editing)Object.assign(ed.style,{left:x+PAD*S+'px',top:y+(PAD+6+qh(n))*S+'px',width:(n.w-2*PAD)*S+1+'px',height:(n.h-2*PAD-qh(n))*S+'px',fontSize:NP*S+'px'})}
function delNote(n){endEdit();mark();notes=notes.filter(m=>m!==n);strokes=strokes.filter(s=>s.p!==n.id);select(null);changed()}
function listNotes(){const P=$('notes');P.replaceChildren();const h=document.createElement('h2');h.textContent='Notas';P.append(h);
  const w=n=>typeof n.p==='number'?'Hoja '+(n.p+1):'Suelta en '+(n.p==='mesa'?'la mesa':'el libro');
  const mine=notes.filter(n=>!isKeys(n));if(!mine.length){const p=document.createElement('p');p.textContent='Todavía no hay notas. Elegí Nota abajo y hacé clic en una hoja.';P.append(p);return}
  const all=mine.sort((a,b)=>(typeof a.p==='number'?a.p:1e9)-(typeof b.p==='number'?b.p:1e9));
  for(const n of all){const r=document.createElement('div');r.className='row';const b=document.createElement('button');b.textContent=n.t.trim()||(n.q?'(sin escribir)':'(nota a mano o vacía)');const s=document.createElement('small');s.textContent=w(n)+(n.q?`: «${n.q.t.length>90?n.q.t.slice(0,90)+'…':n.q.t}»`:'');b.append(s);b.onclick=()=>jump(n);r.append(b);P.append(r)}
  const c=document.createElement('button');c.className='go';c.style.marginTop='12px';c.textContent='Copiar todas';c.onclick=async()=>{try{await navigator.clipboard.writeText(doc.name+'\n\n'+all.map(n=>`[${w(n)}] ${n.q?`«${n.q.t}»\n`:''}${n.t}`).join('\n\n'));say('Notas copiadas.')}catch{say('El navegador no dejó copiar.')}};P.append(c)}
function toText(n){endEdit();const i=n.q.p;cur=i;if(view==='libro')spread=i;flip=null;ui();const o=at(i),r=n.q.r[0];select(null);go(o.x,o.y+r[1]-90,pages[i].w,220);draw()}
function jump(n){endEdit();n.hid=false;if(typeof n.p==='number'){cur=n.p;if(view==='libro')spread=n.p}else if(n.p!==view){view=n.p;}
  morph=flip=null;ui();const o=at(n.p);if(o){go(o.x+n.x-n.w*n.s*.6,o.y+n.y-n.h*n.s*.6,n.w*n.s*2.2,n.h*n.s*2.2);sel=n}if(W<760)$('notes').hidden=true;draw()}

/* ---------- puntero ---------- */
const pts=new Map;let drag=null,tap={t:0,x:0,y:0};
const xy=e=>{const r=cv.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top}};
const pin=()=>{const[a,b]=[...pts.values()];return{x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)||1}};
const parentAt=(w,noNotes)=>{const h=hit(w.x,w.y);if(h.note&&!noNotes){const o=at(h.note.id);return{p:h.note.id,o}}if(h.page!==undefined)return{p:h.page,o:h.o};if(h.note)return{p:h.note.p,o:at(h.note.p)};return{p:view,o:{x:0,y:0}}};
const lay0=w=>layout().findLast(l=>l.sx===1&&w.x>=l.x&&w.x<=l.x+pages[l.i].w&&w.y>=l.y&&w.y<=l.y+pages[l.i].h);
function erase(w){const r=9/cam.k,lay=layout(),k=strokes.filter(s=>{const o=at(s.p,lay);if(!o)return true;const x=w.x-o.x,y=w.y-o.y,q=s.q,R=r+s.w/2;for(let i=0;i<q.length;i+=2){const ax=q[i],ay=q[i+1],bx=q[i+2]??ax,by=q[i+3]??ay,dx=bx-ax,dy=by-ay,t=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy||1)));if(Math.hypot(ax+t*dx-x,ay+t*dy-y)<R)return false}return true});
  if(k.length!==strokes.length){if(!drag.marked){mark();drag.marked=1}strokes=k;changed()}}
cv.addEventListener('pointerdown',e=>{
  if(!doc||morph||flip)return;e.preventDefault();endEdit();cv.focus({preventScroll:true});try{cv.setPointerCapture(e.pointerId)}catch{}
  const s=xy(e);pts.set(e.pointerId,s);camA=null;
  if(pts.size===2){live=null;if(drag?.undoMove)drag.undoMove();drag={pinch:pin()};return}
  if(pts.size>2)return;
  const w=toW(s.x,s.y),h=hit(w.x,w.y),pan=e.button===1||e.button===2;drag={s,w,cam:{...cam},pan:true};
  if(pan)return;
  if(tool==='lapiz'||tool==='resaltar'){const a=parentAt(w),m=tool==='resaltar';select(null);drag={draw:1};live={p:a.p,o:a.o,c:m?hi:pen,w:(m?16:2.4)/Math.max(.35,cam.k),a:m?.55:1,q:[w.x-a.o.x,w.y-a.o.y]};draw();return}
  if(tool==='borrar'){drag={er:1};erase(w);return}
  if(tool==='nota'){drag={put:w};return}
  if(tool==='vincular'){select(null);const q=lay0(w);if(!q){drag=null;return say('Hacé clic sobre el texto de una hoja.')}const d=drag={tx:q.i,s,o:q,x0:w.x-q.x,y0:w.y-q.y,x1:w.x-q.x,y1:w.y-q.y};wordsOf(q.i).then(z=>{d.ws=z;draw()});return}
  if(h.note){const n=h.note,o=at(n.p),z=n===sel&&(o.x+n.x+n.w*n.s-w.x)*cam.k<20&&(o.y+n.y+n.h*n.s-w.y)*cam.k<20;
    drag={note:n,was:n===sel,w,s,n0:{...n},o,size:z,pre:snap()};notes.push(...notes.splice(notes.indexOf(n),1));select(n);return}
  select(null);
  if(h.page!==undefined&&(tool==='mover'||pages[h.page].h*cam.k<=H&&pages[h.page].w*cam.k<=W)){if(view==='libro'){const p0=book;drag={book:1,w,s,p0,pre:snap(),undoMove(){book=p0}};return}const i=h.page,p0={...pos[i]};drag={page:i,w,s,p0,pre:snap(),undoMove(){pos[i]=p0}};order.push(...order.splice(order.indexOf(i),1));cur=i;ui();draw()}
});
cv.addEventListener('pointermove',e=>{
  if(!pts.has(e.pointerId)){if(e.pointerType==='mouse'&&doc&&(tool==='mano'||tool==='mover')&&!morph&&!flip){const s=xy(e),w=toW(s.x,s.y),h=hit(w.x,w.y);cv.style.cursor=h.note||h.page!==undefined&&linkAt(h.page,w.x-h.o.x,w.y-h.o.y)?'pointer':tool==='mano'?'grab':'move'}return}const s=xy(e);pts.set(e.pointerId,s);if(!drag)return;
  if(drag.pinch){if(pts.size<2)return;const a=drag.pinch,b=pin();cam.x-=(b.x-a.x)/cam.k;cam.y-=(b.y-a.y)/cam.k;zoomAt(b.x,b.y,b.d/a.d);drag.pinch=b;return}
  if(live){for(const v of e.getCoalescedEvents?.().length?e.getCoalescedEvents():[e]){const c=xy(v),w=toW(c.x,c.y),q=live.q,x=w.x-live.o.x,y=w.y-live.o.y;if(Math.hypot(x-q[q.length-2],y-q[q.length-1])*cam.k>1.2)q.push(x,y)}live.path=null;draw();return}
  const w=toW(s.x,s.y);if(drag.er)return erase(w);if(drag.put)return;
  if(!drag.moved&&Math.hypot(s.x-drag.s.x,s.y-drag.s.y)<4)return;drag.moved=1;
  if(drag.tx!==undefined){drag.x1=w.x-drag.o.x;drag.y1=w.y-drag.o.y;draw();return}
  if(drag.note){const n=drag.note,a=drag.n0;if(drag.size){n.w=Math.max(90,a.w+(w.x-drag.w.x)/n.s);n.mh=Math.max(60,a.h+(w.y-drag.w.y)/n.s);fitNote(n)}else{n.x=a.x+w.x-drag.w.x;n.y=a.y+w.y-drag.w.y}draw();return}
  if(drag.book){book={x:drag.p0.x+w.x-drag.w.x,y:drag.p0.y+w.y-drag.w.y};draw();return}
  if(drag.page!==undefined){pos[drag.page]={x:drag.p0.x+w.x-drag.w.x,y:drag.p0.y+w.y-drag.w.y};draw();return}
  cam.x=drag.cam.x-(s.x-drag.s.x)/cam.k;cam.y=drag.cam.y-(s.y-drag.s.y)/cam.k;moved();
});
const commit=()=>{undoS.push(drag.pre);redoS=[]};
function up(e){
  if(!pts.delete(e.pointerId)||!drag)return;const d=drag,s=xy(e);
  if(d.pinch){if(!pts.size)drag=null;kick();return}
  if(live){const{o,path,...k}=live;live=null;if(e.type==='pointerup'){mark();strokes.push(k)}drag=null;return changed()}
  if(d.put&&e.type==='pointerup'){const a=parentAt(d.put,true),z=Math.min(1.1,1/cam.k),n={id:uid(),p:a.p,x:d.put.x-a.o.x,y:d.put.y-a.o.y,w:190,h:150,s:z,c:NC[0],t:''};drag=null;mark();notes.push(n);setTool(back);changed();return edit(n)}
  if(d.tx!==undefined){drag=null;draw();if(e.type==='pointerup')linkText(d);return}
  if(d.note){if(d.moved){commit();const n=d.note;if(!d.size){const lay=layout(),X=d.o.x+n.x,Y=d.o.y+n.y,cx=X+n.w*n.s/2,cy=Y+n.h*n.s/2;let q=view,o={x:0,y:0};for(const l of lay)if(cx>=l.x&&cx<=l.x+pages[l.i].w&&cy>=l.y&&cy<=l.y+pages[l.i].h){q=l.i;o=l}n.p=q;n.x=X-o.x;n.y=Y-o.y}}drag=null;changed();if(!d.moved)edit(d.note);return}
  if((d.book||d.page!==undefined)&&d.moved){commit();drag=null;changed();saveNow();kick();return}
  drag=null;
  if(!d.moved&&!d.er){const h=hit(toW(s.x,s.y).x,toW(s.x,s.y).y),now=performance.now();
    if(h.page!==undefined){const q=toW(s.x,s.y),k=(tool==='mano'||tool==='mover')&&linkAt(h.page,q.x-h.o.x,q.y-h.o.y);if(k)return openLink(k);cur=h.page;ui();if(now-tap.t<380&&Math.hypot(s.x-tap.x,s.y-tap.y)<12){const l=h.o,p=pages[h.page];go(l.x,l.y,p.w,p.h);tap.t=0;return}}
    tap={t:now,...s}}
  overlay();
}
cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);cv.addEventListener('contextmenu',e=>e.preventDefault());
function wheel(e){e.preventDefault();if(!doc||morph)return;const s=xy(e),u=e.deltaMode===1?32:e.deltaMode===2?H:1;
  if(e.ctrlKey||e.metaKey){zoomAt(s.x,s.y,Math.exp(-Math.max(-120,Math.min(120,e.deltaY*u))*(Math.abs(e.deltaY)<40?.01:.0022)));return}
  camA=null;let x=e.deltaX*u,y=e.deltaY*u;if(e.shiftKey&&!x){x=y;y=0}cam.x+=x/cam.k;cam.y+=y/cam.k;moved()}
cv.addEventListener('wheel',wheel,{passive:false});
document.addEventListener('wheel',e=>e.ctrlKey&&e.preventDefault(),{passive:false});

/* ---------- controles ---------- */
$('r1').textContent='+=====+'+'=====+'.repeat(80);$('r2').textContent='+-----+'+'-----+'.repeat(80);
const T=[['mano','Mano','v'],['mover','Mover','m'],['nota','Nota','n'],['vincular','Vincular','t'],['lapiz','Lápiz','l'],['resaltar','Resaltar','r'],['borrar','Borrar','b']];
$('tools').innerHTML=T.map(t=>`<button id="t-${t[0]}" title="${t[1]} (${t[2].toUpperCase()})" aria-label="${t[1]}"><b>${t[2].toUpperCase()}</b><i style="font-style:normal">:</i>${t[1]}</button>`).join('')+'<button id="undo" title="Deshacer (Ctrl+Z)" aria-label="Deshacer" disabled>&lt;-</button><button id="redo" title="Rehacer (Ctrl+Y)" aria-label="Rehacer" disabled>-&gt;</button>';
const names={[NC[0]]:'Amarillo',[NC[1]]:'Rosa',[NC[2]]:'Celeste',[NC[3]]:'Verde',[PC[0]]:'Negro',[PC[1]]:'Azul',[PC[2]]:'Rojo',[HC[0]]:'Amarillo',[HC[1]]:'Verde',[HC[2]]:'Rosa'};
const sw=a=>a.map(c=>`<button class="sw" data-c="${c}" aria-label="${names[c]}"><i style="background:${c}"></i></button>`).join('');
let back='mano';
const phone=matchMedia('(max-width:620px)'),place=()=>$(phone.matches?'hist':'tools').append($('undo'),$('redo'));place();phone.addEventListener('change',place);
const menu=o=>{$('more').classList.toggle('open',o);$('mb').setAttribute('aria-expanded',o);if(o)shut()},shut=()=>{$('notes').hidden=$('docs').hidden=true};
$('mb').onclick=()=>menu(!$('more').classList.contains('open'));$('more').addEventListener('click',()=>menu(false));cv.addEventListener('pointerdown',()=>{menu(false);if(phone.matches)shut()});
$('msg').onclick=()=>say('');
function setTool(t){tool=t;if(t==='mano'||t==='mover'){back=t;try{localStorage.setItem('mesa-herramienta',t)}catch{}}for(const q of T)$('t-'+q[0]).setAttribute('aria-pressed',q[0]===t);const C=$('cols'),a=t==='lapiz'?PC:t==='resaltar'?HC:null;C.hidden=!a;if(a){C.innerHTML=sw(a);for(const b of C.children){b.setAttribute('aria-pressed',b.dataset.c===(t==='lapiz'?pen:hi));b.onclick=()=>{t==='lapiz'?pen=b.dataset.c:hi=b.dataset.c;setTool(t)}}}
  cv.style.cursor={mano:'grab',mover:'move',nota:'copy',vincular:'text'}[t]||'crosshair';if(t==='vincular')say('Hacé clic en un renglón, o arrastrá para elegir el texto.',6000);}
for(const t of T)$('t-'+t[0]).onclick=()=>{endEdit();select(null);setTool(t[0])};
$('pop').innerHTML=sw(NC)+'<button id="totx">Ir al texto</button><button id="hide">Ocultar</button><button id="del">Eliminar</button>';
$('pop').onpointerdown=e=>e.preventDefault();
$('pop').onclick=e=>{const b=e.target.closest('button');if(!b||!sel)return;if(b.id==='del')return delNote(sel);if(b.id==='hide'){const n=sel;endEdit();n.hid=true;select(null);return changed()}if(b.id==='totx')return toText(sel);const n=sel;endEdit();mark();n.c=b.dataset.c;changed();overlay()};
function ui(){const b=view==='libro';$('vm').setAttribute('aria-pressed',!b);$('vb').setAttribute('aria-pressed',b);$('grid').disabled=b;$('pg').value=String(cur+1).padStart(2,'0');$('of').textContent='/'+String(pages.length).padStart(2,'0');$('prev').disabled=cur<=0;$('next').disabled=cur>=pages.length-1}
$('undo').onclick=()=>swap(undoS,redoS);$('redo').onclick=()=>swap(redoS,undoS);
$('open').onclick=()=>$('file').click();$('file').onchange=e=>{const f=e.target.files[0];e.target.value='';openFile(f)};
$('vm').onclick=()=>setView('mesa');$('vb').onclick=()=>setView('libro');
$('grid').onclick=()=>{endEdit();mark();pos=gridPos();setIbis();notes.filter(n=>n.id==='atajos-mesa'&&n.p==='mesa').forEach(placeKeys);changed();fitAll()};
$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);
$('pg').onchange=()=>{const n=parseInt($('pg').value);n>0?goPage(Math.min(pages.length,n)-1):ui()};$('pg').onfocus=()=>$('pg').select();
$('zin').onclick=()=>zoomAt(W/2,H/2,1.5);$('zout').onclick=()=>zoomAt(W/2,H/2,1/1.5);$('zval').onclick=()=>doc&&fitAll();
$('nl').onclick=()=>{$('docs').hidden=true;$('notes').hidden=!$('notes').hidden;listNotes()};
$('dl').onclick=async()=>{$('notes').hidden=true;const P=$('docs');if(!P.hidden)return P.hidden=true;await saveNow();
  const keys=await idb('files',s=>s.getAllKeys())||[],st=await idb('states',s=>s.getAll())||[];
  P.replaceChildren();const h=document.createElement('h2');h.textContent='Mis documentos';const p=document.createElement('p');p.textContent='Tus archivos no salen de tu computadora. Quedan en este navegador, con sus notas.';P.append(h,p);
  for(const id of [...keys,'guia'].sort((a,b)=>(st.find(s=>s.id===b)?.ts||0)-(st.find(s=>s.id===a)?.ts||0))){const s=st.find(s=>s.id===id),r=document.createElement('div');r.className='row';const b=document.createElement('button');b.textContent=id==='guia'?'Guía de ejemplo':id.split('|')[0];const m=document.createElement('small');m.textContent=s?`${s.n} hojas, ${s.notes.filter(n=>!isKeys(n)).length} notas`:'';b.append(m);b.onclick=()=>openId(id);r.append(b);
    if(id!=='guia'){const x=document.createElement('button');x.textContent='Quitar';x.onclick=async()=>{if(x.textContent==='Quitar'){x.textContent='¿Seguro?';return}if(doc?.id===id){await openId('guia')}await idb('files',s=>s.delete(id),'readwrite');await idb('states',s=>s.delete(id),'readwrite');r.remove()};r.append(x)}P.append(r)}
  P.hidden=false};
async function openId(id){if(id==='guia')return show({id,name:'Guía de ejemplo'});const f=await idb('files',s=>s.get(id));return f?show(f):false}
addEventListener('keydown',e=>{if(/INPUT|TEXTAREA/.test(e.target.tagName))return;const k=e.key.toLowerCase(),c=e.ctrlKey||e.metaKey;let ok=true;
  if(c&&k==='z')e.shiftKey?swap(redoS,undoS):swap(undoS,redoS);else if(c&&k==='y')swap(redoS,undoS);else if(c&&(k==='+'||k==='='))zoomAt(W/2,H/2,1.5);else if(c&&k==='-')zoomAt(W/2,H/2,1/1.5);else if(c&&k==='0')fitAll();
  else if(c||e.altKey)ok=false;else if(k===' '&&e.target.tagName==='BUTTON')ok=false;else if(k==='arrowright'||k==='pagedown'||k===' '&&!e.shiftKey)step(1);else if(k==='arrowleft'||k==='pageup'||k===' ')step(-1);
  else if(k==='arrowdown'||k==='arrowup'){cam.y+=(k==='arrowdown'?90:-90)/cam.k;camA=null;moved()}
  else if(k==='+')zoomAt(W/2,H/2,1.5);else if(k==='-')zoomAt(W/2,H/2,1/1.5);
  else if((k==='delete'||k==='backspace')&&sel)delNote(sel);else if(k==='escape'){select(null);setTool('mano');$('notes').hidden=$('docs').hidden=true}
  else{const t=T.find(t=>t[2]===k);t?$('t-'+t[0]).click():ok=false}
  if(ok)e.preventDefault()});
let dn=0;addEventListener('dragenter',e=>{e.preventDefault();dn++;$('drop').hidden=false});addEventListener('dragover',e=>e.preventDefault());addEventListener('dragleave',()=>{if(--dn<=0){dn=0;$('drop').hidden=true}});
addEventListener('drop',e=>{e.preventDefault();dn=0;$('drop').hidden=true;openFile(e.dataTransfer.files[0])});
const size=()=>{const w=cv.clientWidth,h=cv.clientHeight,d=devicePixelRatio||1;if(w&&h){if(W>1){cam.x+=(W-w)/2/cam.k;cam.y+=(H-h)/2/cam.k}W=w;H=h;D=d;cv.width=Math.round(w*d);cv.height=Math.round(h*d);paint();kick();reveal()}};
try{if(localStorage.getItem('mesa-herramienta')==='mover')back='mover'}catch{}
const bars=new ResizeObserver(()=>{const q=document.documentElement.style;q.setProperty('--t',TB()+'px');q.setProperty('--b',FB()+'px')});bars.observe($('top'));bars.observe($('foot'));
size();const ro=new ResizeObserver(size);ro.observe(cv);
setTool(back);
(async()=>{try{await Promise.race([document.fonts.load('20px VT323'),new Promise(r=>setTimeout(r,2500))])}catch{}document.fonts?.load('20px VT323').then(()=>{notes.forEach(fitNote);draw()},()=>{});let id='guia';try{id=localStorage.getItem('mesa-ultimo')||id}catch{}if(!await openId(id)&&id!=='guia')openId('guia')})();
}
