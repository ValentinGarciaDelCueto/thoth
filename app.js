{
const $=i=>document.getElementById(i),cv=$('c'),g=cv.getContext('2d'),ed=$('ed');
const KMAX=4/3*500,KMIN=.02,NF=15,NP=20,MONO='VT323,ui-monospace,Menlo,Consolas,monospace',PAD=12;           // zoom máximo: 50.000 %
const NC=['#ffd84d','#ff9db0','#9ed8ff','#c8f08a'],PC=['#1c1c1c','#1648d6','#d3202a'],HC=['#ffe100','#7dff6b','#ff8ad8'];
const still=matchMedia('(prefers-reduced-motion:reduce)').matches;
let W=1,H=1,D=1,cam={x:0,y:0,k:1};
let doc=null,dcs=[],uniones=[],selU=null,desde=null,uptr=null,pages=[],pos=[],order=[],notes=[],strokes=[],view='mesa',spread=0,cur=0,book={x:0,y:0};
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
  const ok=await idb('states',s=>s.put({id:doc.id,name:mesaName(doc.custom,dcs),n:pages.length,custom:doc.custom||'',docs:dcs.map(({id,name,n})=>({id,name,n})),uniones,keys:1,uno:1,asc:1,ibis,ts:Date.now(),pos,order,notes,strokes:strokes.map(({path,...s})=>s),view,spread,cur,book,cam:{...cam}}),'readwrite');
  if(!ok&&!warned){warned=true;say('Este navegador no deja guardar. Las notas se pierden al cerrar.',9000)}
}
addEventListener('pagehide',saveNow);document.addEventListener('visibilitychange',()=>document.hidden&&saveNow());

/* ---------- deshacer ---------- */
const snap=()=>({notes:notes.map(n=>({...n})),strokes:[...strokes],pos:pos.map(p=>({...p})),order:[...order],book:{...book},uniones:uniones.map(u=>({...u}))});
const mark=()=>{undoS.push(snap());if(undoS.length>80)undoS.shift();redoS=[]};
function swap(a,b){if(!a.length)return;endEdit();b.push(snap());({notes,strokes,pos,order,book,uniones}=a.pop());closeU();select(null);changed()}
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
const GUIDE=`<h1>Bienvenido a tu mesa</h1><p>Esta es una guía de ejemplo. Tocá <b>Abrir PDF o Word</b>, o arrastrá el archivo hasta acá, y sus hojas aparecen repartidas sobre la mesa. <b>Tus archivos no salen de tu computadora.</b></p><h2>Moverse</h2><ul><li>Con <b>Mano</b> arrastrás las hojas, o la mesa si agarrás un lugar vacío.</li><li>La rueda del mouse sube y baja.</li><li><b>Ctrl + rueda</b>, o pellizcar en táctil, acerca y aleja justo donde apuntás.</li><li>Doble clic en una hoja la pone en pantalla completa.</li></ul><h2>Probá el zoom con esta palabra</h2><p>hola</p><p>Acercate todo lo que quieras: las letras se vuelven a dibujar en cada nivel.</p><hr><h1>Mesa y libro</h1><p>En <b>Mesa</b> cada hoja está suelta. Arrastrala adonde quieras y queda guardada ahí. Si estás muy cerca, usá <b>Mover hoja</b>. <b>Repartir</b> las vuelve a poner en orden.</p><p>Podés sumar varios documentos a la misma mesa: cada vez que abrís uno, se agrega al lado. Arrastrá su título para mover todas sus hojas juntas.</p><p>En <b>Libro</b> todas se juntan en un solo bloque y ves una por vez. El bloque también se arrastra. Pasalas con las flechas del teclado o los botones de abajo a la izquierda.</p><p>Al volver a la mesa, cada hoja regresa al lugar donde la habías dejado.</p><hr><h1>Anotar</h1><ul><li><b>Nota</b> pega un post-it donde hagas clic. Escribís directamente.</li><li><b>Vincular</b> une un texto con una notita. Tocá el texto y se abre su notita, en Mesa o en Libro.</li><li><b>Unir</b> tiende un hilo entre dos ideas, aunque sean de documentos distintos. Arrastrá de un texto o nota a otro, o tocá uno y después el otro.</li><li>Estirá cualquier borde de un post-it para cambiarle el tamaño.</li><li><b>Lápiz</b> escribe a mano sobre hojas, notas o la mesa.</li><li><b>Resaltar</b> marca texto.</li><li><b>Borrar</b> quita trazos.</li></ul><p>Lo que ponés sobre una hoja se mueve con ella. Todo queda guardado en este navegador.</p>`;

/* ---------- post-it de atajos: uno por archivo y por vista ---------- */
const KEYS=`ATAJOS

V  Mano
M  Mover hoja
N  Nota (post-it)
T  Vincular texto a una notita
U  Unir dos ideas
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
  escribí su notita
Unir
  tocá una idea y
  después la otra`,HELP=TOUCH?GEST:KEYS;
const K3=KEYS.replace('U  Unir dos ideas\n',''),K2=K3.replace('Espacio  Hoja siguiente\n',''),OLDK=[K3,GEST.replace('\nUnir\n  tocá una idea y\n  después la otra',''),K2,K2.replace('T  Vincular texto a una notita\n','')];
const isKeys=n=>n.id.startsWith('atajos-')&&(n.t===KEYS||n.t===GEST);
const MW=()=>pages.length?Math.max(...pages.map(p=>p.w)):595,MH=()=>pages.length?Math.max(...pages.map(p=>p.h)):842;
const dOf=i=>dcs.find(d=>i>=d.start&&i<d.start+d.n),inD=(d,i)=>!!d&&i>=d.start&&i<d.start+d.n;
const reindex=()=>{let k=0;for(const d of dcs){d.start=k;k+=d.n}};
const short=(t,n)=>t.length>n?t.slice(0,n-1)+'…':t;
const mesaName=(custom,ds)=>custom||(ds.length?ds[0].name+(ds.length>1?` + ${ds.length-1}`:''):'Mesa vacía');
const dExt=d=>{let a=1e9,b=1e9,c=-1e9,e=-1e9;for(let i=d.start;i<d.start+d.n;i++){const p=pos[i];a=Math.min(a,p.x);b=Math.min(b,p.y);c=Math.max(c,p.x+pages[i].w);e=Math.max(e,p.y+pages[i].h)}return[a,b,c,e]};
function labels(){if(view!=='mesa'||morph||dcs.length<2)return[];const E=extent(),z=Math.max(30,Math.min(150,(E[3]-E[1])*.045));return dcs.map(d=>{const[a,b,c]=dExt(d),t=short('+== '+d.name+' ==+',Math.max(14,Math.floor((c-a)/(z*.4))));return{d,t,z,x:a,y:b-z*1.55,w:t.length*z*.4,h:z*1.25}})}
function drawLabels(){for(const l of labels()){const S=cam.k*D;g.save();g.setTransform(S,0,0,S,X(l.x),Y(l.y));g.fillStyle='#1b100c';g.fillRect(0,0,l.w,l.h);g.fillStyle='#ffd84d';g.font=l.z+'px '+MONO;g.fillText(l.t,0,l.z*.9);g.restore()}}
const extent=()=>{if(!pages.length)return[-300,-421,300,421];let a=1e9,b=1e9,c=-1e9,d=-1e9;pos.forEach((p,i)=>{a=Math.min(a,p.x);b=Math.min(b,p.y);c=Math.max(c,p.x+pages[i].w);d=Math.max(d,p.y+pages[i].h)});return[a,b,c,d]};
function placeKeys(n){const[a,b,c,d]=extent(),w=MW(),h=MH(),m=n.p==='mesa';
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
const ibisAt=()=>{if(view==='mesa')return ibis;const w=MW(),h=MH(),s=h*.45/IH;return{s,x:-w/2-IW*s-50*s,y:-h*.32}};
function drawIbis(){const o=ibisAt();if(!o)return;const S=cam.k*D*o.s,x=X(o.x),y=Y(o.y);if(x>cv.width||y>cv.height||x+IW*S<0||y+IH*S<0)return;
  g.save();g.setTransform(S,0,0,S,x,y);g.fillStyle='#b58c74';g.font='22px '+MONO;IBIS.forEach((l,i)=>g.fillText(l,0,16+i*20));g.restore()}
function addKeys(){for(const p of['mesa','libro']){const n={id:'atajos-'+p,p,x:0,y:0,w:290,h:150,s:1,c:NC[2],t:HELP};placeKeys(n);notes.push(n)}}

/* ---------- texto de cada hoja: palabras con su lugar ---------- */
const wordsOf=i=>{const p=pages[i];return p.words||=p.text().catch(e=>{console.error(e);return[]}).then(w=>p.ws=w)};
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
async function textNote(d){const own=doc,ws=await wordsOf(d.tx);if(own!==doc)return;
  if(!ws.length)return void say('Esta hoja es una imagen: no tiene texto para seleccionar. Usá Nota.',7000);
  const w=range(ws,d);if(!w.length)return void say('Hacé clic justo sobre un texto.');
  const R=rects(w),P=pages[d.tx],z=d.z,n={id:uid(),p:d.tx,x:0,y:0,w:190,h:120,mh:120,s:z,c:NC[0],t:'',q:{p:d.tx,t:w.map(w=>w.t).join(' '),r:R}};
  fitNote(n);const e=R[R.length-1],bot=e[1]+e[3]+8*z;n.x=Math.max(4,Math.min(Math.max(R[0][0],d.vx),P.w-n.w*z-6));n.y=bot+n.h*z<P.h?bot:Math.max(4,R[0][1]-n.h*z-8*z);return n}
async function linkText(d){const n=await textNote(d);if(!n)return;say('');mark();notes.push(n);setTool(back);changed();edit(n)}
const grab=(q,s,w)=>({tx:q.i,s,o:q,x0:w.x-q.x,y0:w.y-q.y,x1:w.x-q.x,y1:w.y-q.y,vx:cam.x-q.x+10/cam.k,z:Math.min(1,1/cam.k)});

/* ---------- uniones: hilos entre ideas ---------- */
const byId=id=>notes.find(n=>n.id===id),nom=n=>n.t.trim().replace(/\s+/g,' ')||(n.q?'«'+n.q.t+'»':'(nota a mano)');
const anchor=(n,lay)=>{if(!n)return null;if(n.hid&&n.q){const o=at(n.q.p,lay),q=n.q.r[0];return o&&{x:o.x+q[0],y:o.y+q[1],w:q[2],h:q[3]}}const o=at(n.p,lay);return o&&{x:o.x+NX(n),y:o.y+NY(n),w:n.w*n.s,h:n.h*n.s}};
function border(r,tx,ty){const cx=r.x+r.w/2,cy=r.y+r.h/2,dx=tx-cx,dy=ty-cy,f=Math.min(1,Math.min(dx?r.w/2/Math.abs(dx):9,dy?r.h/2/Math.abs(dy):9));return[cx+dx*f,cy+dy*f]}
function geo(u,lay){const a=anchor(byId(u.a),lay),b=anchor(byId(u.b),lay);if(!a||!b)return null;const[x0,y0]=border(a,b.x+b.w/2,b.y+b.h/2),[x1,y1]=border(b,a.x+a.w/2,a.y+a.h/2);return{x0,y0,x1,y1}}
function thread(q,bold){const a=X(q.x0),b=Y(q.y0),c=X(q.x1),d=Y(q.y1);g.lineCap='round';for(const[k,w]of[['#1b100c88',bold?7:5],[bold?'#ff4b3e':'#d3202a',bold?4:2.6]]){g.strokeStyle=k;g.lineWidth=w*D;g.beginPath();g.moveTo(a,b);g.lineTo(c,d);g.stroke()}
  g.fillStyle='#d3202a';for(const[x,y]of[[a,b],[c,d]]){g.beginPath();g.arc(x,y,5*D,0,7);g.fill()}}
function drawU(lay){for(const u of uniones){const q=geo(u,lay);if(!q)continue;thread(q,u===selU);
    if(u.t&&Math.hypot(q.x1-q.x0,q.y1-q.y0)*cam.k>70){g.font=20*D+'px '+MONO;const t=short(u.t,34),w=g.measureText(t).width+14*D,x=X((q.x0+q.x1)/2),y=Y((q.y0+q.y1)/2);g.fillStyle='#1b100c';g.fillRect(x-w/2,y-13*D,w,26*D);g.fillStyle='#f6e7d2';g.fillText(t,x-w/2+7*D,y+6*D)}}
  const e=drag?.un||desde;if(e&&uptr){const r=e.note?anchor(byId(e.note),lay):at(e.tx,lay);if(r){const x=e.note?r.x+r.w/2:r.x+e.x0,y=e.note?r.y+r.h/2:r.y+e.y0;thread({x0:x,y0:y,x1:uptr.x,y1:uptr.y},true)}}}
function unionAt(w){const lay=layout(),R=(TOUCH?16:8)/cam.k;return uniones.findLast(u=>{const q=geo(u,lay);if(!q)return false;const dx=q.x1-q.x0,dy=q.y1-q.y0,t=Math.max(0,Math.min(1,((w.x-q.x0)*dx+(w.y-q.y0)*dy)/(dx*dx+dy*dy||1)));return Math.hypot(q.x0+t*dx-w.x,q.y0+t*dy-w.y)<R||u.t&&Math.abs((q.x0+q.x1)/2-w.x)*cam.k<60&&Math.abs((q.y0+q.y1)/2-w.y)*cam.k<14})}
async function join(a,b){desde=uptr=null;const own=doc,ids=[],nw=[];
  for(const e of[a,b]){if(e.note){ids.push(e.note);continue}const n=await textNote(e);if(!n||own!==doc)return draw();nw.push(n);ids.push(n.id)}
  if(ids[0]===ids[1]||!ids.every(i=>byId(i)||nw.some(n=>n.id===i)))return draw();
  const old=uniones.find(u=>ids.includes(u.a)&&ids.includes(u.b));if(old){setTool(back);return openU(old)}
  mark();notes.push(...nw);const u={id:uid(),a:ids[0],b:ids[1],t:''};uniones.push(u);say('');setTool(back);changed();openU(u)}
function openU(u){select(null);selU=u;$('ub').hidden=false;$('ut').value=u.t;openU.m=false;draw();if(!TOUCH)$('ut').focus({preventScroll:true})}
function closeU(){if(!selU)return;selU=null;$('ub').hidden=true;draw()}
function placeU(){if(!selU)return;const q=geo(selU,layout()),P=$('ub'),w=P.offsetWidth,h=P.offsetHeight,x=q?((q.x0+q.x1)/2-cam.x)*cam.k:W/2,y=q?((q.y0+q.y1)/2-cam.y)*cam.k:H/2;P.style.left=Math.max(8,Math.min(W-w-8,x-w/2))+'px';P.style.top=Math.max(TB()+6,Math.min(H-FB()-h-6,y+20))+'px'}
$('ut').addEventListener('input',()=>{if(!selU)return;if(!openU.m){openU.m=true;mark()}const u=uniones.find(u=>u.id===selU.id);u.t=$('ut').value;selU=u;changed()});
$('ut').addEventListener('keydown',e=>{if(e.key==='Enter'||e.key==='Escape'){closeU();cv.focus()}e.stopPropagation()});
$('ux').onclick=()=>{const u=selU;closeU();mark();uniones=uniones.filter(q=>q.id!==u.id);changed()};
$('uok').onclick=()=>closeU();
function showU(u){const a=byId(u.a),b=byId(u.b);endEdit();closeU();const m=view!=='mesa'&&[a,b].every(n=>n.p!=='libro');if(m){view='mesa';morph=flip=null}for(const n of[a,b])n.hid=false;ui();const p=[a,b].map(n=>anchor(n,layout())).filter(Boolean);if(!p.length)return;
  const x=Math.min(...p.map(r=>r.x)),y=Math.min(...p.map(r=>r.y)),X1=Math.max(...p.map(r=>r.x+r.w)),Y1=Math.max(...p.map(r=>r.y+r.h)),M=(X1-x+Y1-y)*.08+30;go(x-M,y-M,X1-x+2*M,Y1-y+2*M,false,2);$('notes').hidden=true;if(p.length===2)openU(u);save()}
const linkAt=(i,x,y)=>notes.findLast(n=>n.q&&n.q.p===i&&n.q.r.some(r=>x>=r[0]-1&&x<=r[0]+r[2]+1&&y>=r[1]-1&&y<=r[1]+r[3]+2));
function openLink(n,again){endEdit();const o=at(n.p),x=o&&(o.x+NX(n)-cam.x)*cam.k,y=o&&(o.y+NY(n)-cam.y)*cam.k,vis=o&&x>-20&&y>TB()-20&&x<W-40&&y<H-FB()-20;
  if(!n.hid&&vis&&again){n.hid=true;select(null);return changed()}
  n.hid=false;if(!vis||NF*n.s*cam.k<9)verNota(n);else select(n);changed()}
function links(i,l){const S=cam.k*D;for(const n of notes)if(n.q&&n.q.p===i)mark1(n.q.r,l,S,n.c)}
function mark1(R,l,S,c){g.save();g.setTransform(S,0,0,S,X(l.x),Y(l.y));g.globalCompositeOperation='multiply';for(const r of R){g.globalAlpha=.45;g.fillStyle=c;g.fillRect(...r);g.globalAlpha=1;g.fillStyle='#1648d6';g.fillRect(r[0],r[1]+r[3],r[2],Math.max(.7,r[3]*.06))}g.restore()}
function threads(lay){for(const n of notes)if(n.q&&!n.hid){const a=at(n.q.p,lay),b=at(n.p,lay);if(!a||!b)continue;const r=n.q.r[n.q.r.length-1],w=n.w*n.s,h=n.h*n.s,x0=a.x+r[0]+Math.min(r[2],12),y0=a.y+r[1]+r[3],nx=b.x+NX(n),ny=b.y+NY(n),x1=Math.max(nx,Math.min(nx+w,x0)),y1=Math.max(ny,Math.min(ny+h,y0));if(Math.hypot(x1-x0,y1-y0)<1)continue;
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
const parse=async d=>{if(d.id==='guia')return typeset(GUIDE);if(!/\.docx$/i.test(d.name))return pdfPages(d.buf);return typeset((await mammoth.convertToHtml({arrayBuffer:d.buf},{styleMap:["br[type='page'] => hr"]})).value)};
const blank=()=>({w:595,h:842,text:async()=>[],render(c){const k=c.getContext('2d');k.fillStyle='#fff';k.fillRect(0,0,c.width,c.height);k.fillStyle='#888';k.font=c.width*.05+'px Georgia,serif';k.textAlign='center';k.fillText('No se pudo leer esta hoja',c.width/2,c.height/2);return{promise:Promise.resolve(),cancel(){}}}});
let cola=Promise.resolve();
const openFiles=fs=>cola=cola.then(async()=>{for(const f of fs)await openFile(f)}).catch(console.error);
async function openFile(f){
  if(/\.thoth$/i.test(f.name)||await f.slice(0,MAGIC.length).text().catch(()=>'')===MAGIC)return importMesa(f);
  if(/\.doc$/i.test(f.name))return say('El formato .doc viejo no se puede leer. Guardalo como .docx o PDF.',8000);
  if(!/\.(pdf|docx)$/i.test(f.name))return say('Solo se abren archivos PDF, Word (.docx) o mesas (.thoth).');
  const id=f.name+'|'+f.size,own=doc,ya=dcs.find(d=>d.id===id);
  if(ya){say('Ese documento ya está en la mesa.');return goDoc(ya)}
  if(!doc||doc.id==='guia'){const st=(await idb('states',s=>s.getAll())||[]).filter(s=>s.id!=='guia'&&docsOf(s).some(d=>d.id===id)).sort((a,b)=>b.ts-a.ts)[0];if(st&&await openMesa(st.id))return}
  say('Abriendo '+f.name+'…',0);const buf=await f.arrayBuffer();let a;
  try{a=await parse({id,name:f.name,buf})}catch(e){console.error(e);return say(e.name==='PasswordException'?'Ese PDF tiene contraseña. Guardá una copia sin contraseña y abrila.':'No se pudo leer el archivo. Puede estar dañado.',9000)}
  if(own!==doc){a.pdf?.destroy();return say('')}
  const okF=await idb('files',s=>s.put({id,name:f.name,buf}),'readwrite');
  if(!doc||doc.id==='guia')await newMesa();
  addDoc(a,id,f.name);say('');
  try{if(!localStorage.getItem('mesa-aviso')){localStorage.setItem('mesa-aviso','1');say('Tus archivos no salen de tu computadora: quedan guardados en este navegador.',9000)}}catch{}
  navigator.storage?.persist?.().catch(()=>{});
  if(!okF)say('Se abrió, pero no se pudo guardar una copia: vas a tener que volver a cargarlo la próxima.',8000)
}
function addDoc(a,id,name){endEdit();closeU();select(null);
  const first=!pages.length,d={id,name,n:a.length,start:pages.length,task:a.pdf},x0=notes.reduce((m,n)=>n.p==='mesa'&&!isKeys(n)?Math.max(m,n.x+n.w*n.s):m,extent()[2]),y0=extent()[1];
  for(const p of a){order.push(pages.length);pages.push(p)}dcs.push(d);
  if(first)pos=gridPos();else pos.push(...cluster(d,1.25).ps.map(p=>({x:x0+200+p.x,y:y0+p.y})));
  undoS=[];redoS=[];flip=morph=null;if(first)setIbis();notes.filter(isKeys).forEach(placeKeys);cur=d.start;if(view==='libro')spread=cur;
  fitAll(first);ui();changed();saveNow();kick()}
async function leave(){await saveNow();stopJobs();for(const d of dcs)d.task?.destroy();endEdit();closeU();doc=null;dcs=[];pages=[];pos=[];order=[];notes=[];strokes=[];uniones=[];undoS=[];redoS=[];flip=morph=camA=live=desde=sel=null;book={x:0,y:0};spread=cur=0;view='mesa';ibis=null}
const remember=()=>{try{localStorage.setItem('mesa-ultimo',doc.id)}catch{}};
async function newMesa(){++loadN;await leave();doc={id:'m-'+uid(),custom:''};addKeys();setIbis();remember();$('docs').hidden=true;fitAll(true);ui();changed()}
const docsOf=s=>s.docs||[{id:s.id,name:s.id==='guia'?'Guía de ejemplo':s.name,n:s.n}];
async function openMesa(id){
  const my=++loadN;let st=await idb('states',s=>s.get(id)),list;
  if(st)list=docsOf(st);else if(id==='guia')list=[{id,name:'Guía de ejemplo'}];else{const f=await idb('files',s=>s.get(id));if(!f)return false;list=[{id,name:f.name}]}
  const all=[],ds=[];let bad=0;
  for(const d of list){say('Abriendo '+d.name+'…',0);let a;try{const f=d.id==='guia'?d:await idb('files',s=>s.get(d.id));a=await parse(f)}catch(e){console.error(e);bad++;a=[];if(!d.n)d.n=1}
    if(my!==loadN){a.pdf?.destroy();for(const q of ds)q.task?.destroy();return false}
    if(st&&d.id==='guia'&&a.length!==d.n)st=null;
    const n=st&&d.n||a.length||d.n;ds.push({id:d.id,name:d.name,n,task:a.pdf});for(let i=0;i<n;i++)all.push(a[i]||blank())}
  await leave();if(my!==loadN){for(const q of ds)q.task?.destroy();return false}
  doc={id,custom:st?.custom||''};dcs=ds;reindex();pages=all;
  const ok=st&&st.pos.length===all.length;
  pos=ok?st.pos:gridPos();order=ok?st.order:all.map((_,i)=>i);notes=ok?st.notes:[];strokes=ok?st.strokes:[];uniones=ok&&st.uniones||[];
  view=ok?st.view:'mesa';spread=ok?st.spread:0;book=ok&&st.book||{x:0,y:0};cur=ok?st.cur:0;
  const newKeys=!ok||!st.keys;if(ok&&!st.uno){spread=Math.min(cur,all.length-1);notes.filter(n=>n.id==='atajos-libro'&&n.p==='libro').forEach(placeKeys)}if(newKeys)addKeys();if(ok&&st.ibis)ibis=st.ibis;else setIbis();const nuevo=ok&&!st.asc;notes.forEach(n=>{if(n.id.startsWith('atajos-')&&(OLDK.includes(n.t)||isKeys(n)&&n.t!==HELP)){n.t=HELP;delete n.r;fitNote(n)}if(nuevo&&isKeys(n)&&(n.p==='mesa'&&n.x<extent()[0]||n.p==='libro'&&n.x<0))placeKeys(n)});
  if(!ok&&id==='guia'){notes.push({id:'g1',p:1,x:330,y:560,w:190,h:150,s:1,c:NC[0],t:'Esto es un post-it. Tocame para cambiarme el texto.'});
    const q=[];for(let i=0;i<=30;i++)q.push(62+i*3.2,410+Math.sin(i*1.1)*2);strokes=[{p:0,c:PC[2],w:2,a:1,q}]}
  settle();remember();if(ok&&!newKeys&&!nuevo)cam=st.cam;else fitAll(true);
  $('docs').hidden=true;say(bad?'No se pudo leer algún documento. Tus notas siguen ahí.':'',bad?8000:0);ui();changed();kick();return true;
}
async function gcFiles(ids){await saveNow();const st=await idb('states',s=>s.getAll())||[];for(const id of ids)if(!st.some(s=>docsOf(s).some(d=>d.id===id)))await idb('files',s=>s.delete(id),'readwrite')}
async function removeDoc(d){endEdit();closeU();select(null);stopJobs();desde=null;const map=i=>inD(d,i)?-1:i>=d.start+d.n?i-d.n:i;
  notes=notes.filter(n=>typeof n.p!=='number'||map(n.p)>=0).map(n=>{const m={...n};if(typeof m.p==='number')m.p=map(m.p);if(m.q){if(map(m.q.p)<0){setRuns(m,[{t:'«'+m.q.t+'»\n'},...runs(m)]);delete m.q;m.hid=false;fitNote(m)}else m.q={...m.q,p:map(m.q.p)}}return m});
  strokes=strokes.filter(s=>typeof s.p==='number'?map(s.p)>=0:s.p==='mesa'||s.p==='libro'||byId(s.p)).map(s=>typeof s.p==='number'?{...s,p:map(s.p)}:s);
  uniones=uniones.filter(u=>byId(u.a)&&byId(u.b));order=order.map(map).filter(i=>i>=0);pos=pos.filter((_,i)=>!inD(d,i));pages=pages.filter((_,i)=>!inD(d,i));
  dcs=dcs.filter(q=>q!==d);reindex();d.task?.destroy();cur=Math.max(0,Math.min(pages.length-1,Math.max(0,map(cur))));spread=cur;flip=morph=null;undoS=[];redoS=[];
  notes.filter(isKeys).forEach(placeKeys);setIbis();fitAll();ui();changed();kick();await gcFiles([d.id])}
/* ---------- compartir: la mesa entera en un archivo .thoth ---------- */
const MAGIC='THOTH1\n';
async function shareMesa(){
  if(!doc||doc.id==='guia'||!dcs.length)return say('Primero abrí un documento en una mesa tuya.');
  if(self.claude)return say('Para compartir, usá Thoth desde su enlace público: acá no se pueden descargar archivos.',8000);
  endEdit();say('Preparando la mesa…',0);await saveNow();const st=await idb('states',s=>s.get(doc.id)),bufs=[];
  if(!st)return say('Este navegador no deja guardar, así que no se puede compartir.',7000);
  for(const d of docsOf(st)){const f=await idb('files',s=>s.get(d.id));if(!f)return say('Falta el archivo de '+d.name+'. Quitalo de la mesa y volvé a cargarlo.',8000);bufs.push(f.buf)}
  const nm=mesaName(st.custom,docsOf(st)),head=new TextEncoder().encode(JSON.stringify({v:1,sizes:bufs.map(b=>b.byteLength),state:{...st,custom:nm}})),n=new DataView(new ArrayBuffer(4));n.setUint32(0,head.length);
  const fn=nm.replace(/\.(pdf|docx)/gi,'').replace(/[^\p{L}\p{N} _-]+/gu,' ').trim().slice(0,60)||'mesa',b=new Blob([MAGIC,n.buffer,head,...bufs],{type:'application/octet-stream'});
  const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=fn+'.thoth';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
  say('Listo: '+fn+'.thoth. Mandalo como quieras; la otra persona lo abre con Abrir en Thoth. Incluye tus documentos y notas.',12000)}
const num=(v,d=0,a=-1e7,b=1e7)=>Number.isFinite(v)?Math.max(a,Math.min(b,v)):d,txt=(v,n)=>typeof v==='string'?v.slice(0,n):'',col=(v,d)=>/^#[0-9a-f]{6}$/i.test(v)?v:d,arr=(v,n)=>Array.isArray(v)?v.slice(0,n).filter(q=>q&&typeof q==='object'):[];
function clean(s){                                      // el archivo viene de otra persona: solo pasa lo que tiene la forma esperada
  const docs=arr(s.docs,50).map(d=>({id:txt(d.id,300),name:txt(d.name,200)||'Documento',n:Math.round(num(d.n,1,1,5000))})),N=docs.reduce((a,d)=>a+d.n,0),pg=p=>Number.isInteger(p)&&p>=0&&p<N;
  const notes=arr(s.notes,5000).map(n=>{const o={id:txt(n.id,60)||uid(),p:pg(n.p)?n.p:n.p==='libro'?'libro':'mesa',x:num(n.x),y:num(n.y),w:num(n.w,190,60,5000),h:num(n.h,150,30,50000),s:num(n.s,1,1e-4,1000),c:col(n.c,NC[0]),t:txt(n.t,20000)};if(n.mh)o.mh=num(n.mh,150,30,5000);if(n.hid)o.hid=true;
    const R=arr(n.r,2000).map(q=>({t:txt(q.t,20000),...sty({b:q.b,i:q.i,u:q.u,z:Math.round(num(q.z,0,-1,4))})}));if(R.length)setRuns(o,R);
    if(n.q&&pg(n.q.p)&&Array.isArray(n.q.r)){const q=n.q.r.slice(0,500).filter(Array.isArray).map(r=>[0,1,2,3].map(i=>num(r[i])));if(q.length)o.q={p:n.q.p,t:txt(n.q.t,5000),r:q}}return o});
  const ids=new Set(notes.map(n=>n.id)),pos=arr(s.pos,1e5).map(p=>({x:num(p.x),y:num(p.y)})),ord=Array.isArray(s.order)&&s.order.length===N&&new Set(s.order).size===N&&s.order.every(pg)?s.order:Array.from({length:N},(_,i)=>i);
  return{custom:txt(s.custom,60),docs,n:N,notes,pos,order:ord,keys:1,uno:1,asc:1,ibis:s.ibis?{s:num(s.ibis.s,1,1e-3,1e3),x:num(s.ibis.x),y:num(s.ibis.y)}:null,
    strokes:arr(s.strokes,20000).map(k=>({p:pg(k.p)?k.p:ids.has(k.p)||k.p==='libro'?k.p:'mesa',c:col(k.c,PC[0]),w:num(k.w,2,.001,500),a:num(k.a,1,0,1),q:(Array.isArray(k.q)?k.q:[]).slice(0,40000).map(v=>num(v))})).filter(k=>k.q.length>1&&k.q.length%2===0),
    uniones:arr(s.uniones,5000).filter(u=>ids.has(u.a)&&ids.has(u.b)).map(u=>({id:txt(u.id,60)||uid(),a:u.a,b:u.b,t:txt(u.t,120)})),
    view:s.view==='libro'?'libro':'mesa',spread:pg(s.spread)?s.spread:0,cur:pg(s.cur)?s.cur:0,book:{x:num(s.book?.x),y:num(s.book?.y)},cam:{x:0,y:0,k:1}}}
async function importMesa(f){say('Abriendo la mesa…',0);let st,part=[];
  try{const buf=await f.arrayBuffer(),m=MAGIC.length,n=new DataView(buf).getUint32(m),j=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,m+4,n)));if(j.v!==1)throw Error('versión');st=clean(j.state);let p=m+4+n;for(const z of j.sizes){if(!Number.isInteger(z)||z<0||p+z>buf.byteLength)throw Error('incompleto');part.push(buf.slice(p,p+z));p+=z}if(!part.length||part.length!==st.docs.length||st.pos.length!==st.n)throw Error('no coincide')}
  catch(e){console.error(e);return say('Ese archivo de mesa está dañado o incompleto.',8000)}
  const eq=(a,b)=>{if(a.byteLength!==b.byteLength)return false;const x=new Uint8Array(a),y=new Uint8Array(b);for(let i=0;i<x.length;i++)if(x[i]!==y[i])return false;return true};
  for(let i=0;i<part.length;i++){const d=st.docs[i];let id=d.name+'|'+part[i].byteLength,k=1,old;while((old=await idb('files',s=>s.get(id)))&&!eq(old.buf,part[i]))id=d.name+'|'+part[i].byteLength+'|'+k++;d.id=id;if(!old&&!await idb('files',s=>s.put({id,name:d.name,buf:part[i]}),'readwrite'))return say('No hay lugar en este navegador para guardar esa mesa.',8000)}
  st.id='m-'+uid();st.ts=Date.now();if(!await idb('states',s=>s.put(st),'readwrite'))return say('No se pudo guardar la mesa en este navegador.',8000);
  if(await openMesa(st.id)){fitAll(true);say('Mesa abierta. Es una copia tuya: lo que cambies no se modifica en la de quien te la mandó.',10000)}}
function goDoc(d){if(view==='libro')return goPage(d.start);endEdit();select(null);cur=d.start;ui();const[a,b,c,e]=dExt(d);go(a-20,b-120,c-a+40,e-b+140)}
function cluster(d,asp){const ps=pages.slice(d.start,d.start+d.n),n=ps.length,mw=Math.max(...ps.map(p=>p.w)),mh=Math.max(...ps.map(p=>p.h)),G=36,c=Math.max(1,Math.min(n,Math.round(Math.sqrt(n*asp*(mh/mw))))),r=Math.ceil(n/c);
  return{w:c*(mw+G)-G,h:r*(mh+G)-G,ps:ps.map((p,i)=>({x:(i%c)*(mw+G)+(mw-p.w)/2,y:Math.floor(i/c)*(mh+G)}))}}
function gridPos(){if(!pages.length)return[];const one=dcs.length<2,cl=dcs.map(d=>cluster(d,one?W/H:1.25)),GX=200,GY=300,lim=Math.max(...cl.map(c=>c.w),Math.sqrt(cl.reduce((s,c)=>s+(c.w+GX)*(c.h+GY),0)*Math.max(1,W/H))*1.1);
  let x=0,y=0,rh=0,mx=0;const at=cl.map(c=>{if(x&&x+c.w>lim){x=0;y+=rh+GY;rh=0}const o={x,y};x+=c.w+GX;rh=Math.max(rh,c.h);mx=Math.max(mx,x-GX);return o});
  return cl.flatMap((c,i)=>c.ps.map(p=>({x:at[i].x+p.x-mx/2,y:at[i].y+p.y-(y+rh)/2})))}

/* ---------- ubicación de las hojas ---------- */
const bookAt=i=>({x:book.x-pages[i].w/2,y:book.y-pages[i].h/2}),has=i=>i>=0&&i<pages.length;
function layout(){                                    // de abajo hacia arriba: {i,x,y,sx}
  if(morph){const e=ease(morph.t),b=morph.to==='libro'?e:1-e;
    const dd=dOf(spread),o=pages.map((_,i)=>i).reverse().filter(i=>i!==spread&&inD(dd,i));o.push(spread);
    return[...order.filter(i=>!inD(dd,i)).map(i=>({i,...pos[i],sx:1})),...(b>.5?o:order.filter(i=>inD(dd,i))).map(i=>{const q=bookAt(i);return{i,x:pos[i].x+(q.x-pos[i].x)*b,y:pos[i].y+(q.y-pos[i].y)*b,sx:1}})]}
  if(view==='mesa')return order.map(i=>({i,...pos[i],sx:1}));
  const o=[],add=(i,sx=1)=>has(i)&&o.push({i,...bookAt(i),sx});
  if(flip){const{a,b}=flip,fw=b>a,e=ease(flip.t)*Math.PI/2;add(fw?b:a);add(fw?a:b,Math.max(1e-3,Math.min(.9999,fw?Math.cos(e):Math.sin(e))))}
  else add(spread);
  return o;
}
const ease=t=>t<.5?2*t*t:1-(2-2*t)**2/2;
const inPg=n=>view==='libro'&&typeof n.p==='number'&&pages[n.p];
const NX=n=>{const P=inPg(n);return P?Math.max(-n.w*n.s-12,Math.min(P.w+12,n.x)):n.x},NY=n=>{const P=inPg(n);return P?Math.max(-n.h*n.s*.5,Math.min(P.h-n.h*n.s*.5,n.y)):n.y};
const out=n=>{const P=typeof n.p==='number'&&pages[n.p],x=NX(n),y=NY(n);return!!P&&(x<0||y<0||x+n.w*n.s>P.w||y+n.h*n.s>P.h)};
/* un post-it vinculado es siempre de la hoja de su texto; en Libro, los demás son de la hoja a la vista */
function rehome(n,X,Y,i,o){n.p=i;n.x=X-o.x;n.y=Y-o.y}
function settle(){for(const n of notes){if(isKeys(n)||n.id.startsWith('atajos-'))continue;const i=n.q?n.q.p:n.p==='libro'?spread:null;if(i===null||n.p===i||!pages[i])continue;
  if(n.p==='libro')rehome(n,n.x,n.y,i,bookAt(i));else{const a=n.p==='mesa'?{x:0,y:0}:pos[n.p];rehome(n,a.x+n.x,a.y+n.y,i,pos[i])}}}
const at=(p,lay=layout())=>{if(typeof p==='string'){if(p==='mesa'||p==='libro')return p===view&&!morph?{x:0,y:0}:null;const n=notes.find(n=>n.id===p),o=n&&at(n.p,lay);return o&&{x:o.x+NX(n),y:o.y+NY(n)}}const l=lay.find(l=>l.i===p);return l&&l.sx===1?l:null};
const toW=(x,y)=>({x:cam.x+x/cam.k,y:cam.y+y/cam.k});
function hit(wx,wy){
  const lay=layout(),on=(p,o,top)=>{for(let j=notes.length-1;j>=0;j--){const n=notes[j];if(n.p===p&&!n.hid&&(top===undefined||out(n)===top)&&wx>=o.x+NX(n)&&wx<=o.x+NX(n)+n.w*n.s&&wy>=o.y+NY(n)&&wy<=o.y+NY(n)+n.h*n.s)return n}};
  let n=on(view,{x:0,y:0});if(n)return{note:n};
  for(let j=lay.length-1;j>=0;j--)if(lay[j].sx===1&&(n=on(lay[j].i,lay[j],true)))return{note:n};
  for(let j=lay.length-1;j>=0;j--){const l=lay[j],p=pages[l.i];if(l.sx!==1)continue;if(n=on(l.i,l,false))return{note:n};if(wx>=l.x&&wx<=l.x+p.w&&wy>=l.y&&wy<=l.y+p.h)return{page:l.i,o:l}}
  const lb=labels().find(l=>wx>=l.x&&wx<=l.x+l.w&&wy>=l.y&&wy<=l.y+l.h);return lb?{label:lb.d}:{};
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
  if(!pages.length){g.fillStyle='#f6e7d2';g.font=22*D+'px '+MONO;g.textAlign='center';g.fillText('Mesa vacía.',X(0),Y(0)-14*D);g.fillText('Abrí un PDF o Word.',X(0),Y(0)+14*D);g.textAlign='left'}
  inks(view,{x:0,y:0});
  drawLabels();
  const lay=layout();
  if(view==='libro'&&!morph)pile();
  for(const l of lay){const p=pages[l.i],x=X(l.x),y=Y(l.y),w=p.w*S*l.sx,h=p.h*S;
    if(x+w<0||y+h<0||x>cv.width||y>cv.height||w<.3)continue;
    const sh=Math.min(14*D,6*S);g.fillStyle='#0003';g.fillRect(x+sh*.5,y+sh,w,h);g.fillStyle='#fff';g.fillRect(x,y,w,h);
    if(p.base)g.drawImage(p.base,x,y,w,h);
    else if(h>40*D){g.fillStyle='#bbb';g.font=`${Math.min(h*.1,40*D)}px ${MONO}`;g.textAlign='center';g.fillText(l.i-dOf(l.i).start+1,x+w/2,y+h/2);g.textAlign='left'}
    const s=p.sharp;if(s&&(!p.base||S>=.35&&s.s>=Math.min(S,p.bs)*.999)){const r=S/s.s,X0=x+s.x*S*l.sx,Y0=y+s.y*S;
      if(Math.abs(r-1)<1e-6&&l.sx===1)g.drawImage(s.c,Math.round(X0),Math.round(Y0));else g.drawImage(s.c,X0,Y0,s.c.width*r*l.sx,s.c.height*r)}
    if(l.sx<1){g.fillStyle=`rgba(0,0,0,${.13*(1-l.sx)})`;g.fillRect(x,y,w,h)}
    else if(view==='libro'&&!morph){const q=Math.min(w*.03,24*S),G=g.createLinearGradient(x,0,x+q,0);G.addColorStop(0,'#0000001f');G.addColorStop(1,'#00000000');g.fillStyle=G;g.fillRect(x,y,q,h)}
    if(l.sx===1){links(l.i,l);if(drag?.tx===l.i&&drag.ws)mark1(rects(range(drag.ws,drag)),l,S,NC[0]);if(desde?.tx===l.i&&pages[l.i].ws)mark1(rects(range(pages[l.i].ws,desde)),l,S,NC[1]);inks(l.i,l);sticks(l.i,l,false)}}
  for(const l of lay)if(l.sx===1)sticks(l.i,l,true);
  if(!morph){sticks(view,{x:0,y:0});threads(lay);drawU(lay)}
  if(live){const o=at(live.p);if(o)ink(live,o)}
  overlay();placeU();
  const pc=cam.k*75;const z=(pc<10?pc.toFixed(1):Math.round(pc).toLocaleString('es-AR'))+'%',n=Math.max(0,Math.min(10,Math.round(Math.log(pc/5)/Math.log(1e4)*10)));if($('zt').textContent!==z){$('zt').textContent=z;$('z1').textContent='#'.repeat(n);$('z2').textContent='.'.repeat(10-n)};
}
function pile(){const S=cam.k*D,q=dOf(spread),c=q?q.start+q.n-1-spread:0;if(c<1)return;const p=pages[spread],e=Math.min(9,2+c*.35);
  for(let j=4;j>0;j--){const d=e*j/4;g.fillStyle=j%2?'#d8d2ca':'#f3efe9';g.fillRect(X(book.x-p.w/2+d*.3),Y(book.y-p.h/2+d*.6),(p.w+d*.7)*S,p.h*S)}}
function pathOf(s){if(s.path)return s.path;const p=new Path2D,q=s.q;p.moveTo(q[0],q[1]);if(q.length<3)p.lineTo(q[0]+.01,q[1]);
  for(let i=2;i<q.length-2;i+=2)p.quadraticCurveTo(q[i],q[i+1],(q[i]+q[i+2])/2,(q[i+1]+q[i+3])/2);if(q.length>3)p.lineTo(q[q.length-2],q[q.length-1]);return s.path=p}
function ink(s,o){const S=cam.k*D;g.save();g.setTransform(S,0,0,S,X(o.x),Y(o.y));g.strokeStyle=s.c;g.lineWidth=s.w;g.lineCap=g.lineJoin='round';if(s.a<1){g.globalCompositeOperation='multiply';g.globalAlpha=s.a}g.stroke(pathOf(s));g.restore()}
const inks=(p,o)=>{for(const s of strokes)if(s.p===p)ink(s,o)};
function wrap(t,w,f=NP+'px '+MONO){g.font=f;const o=[];for(const par of t.split('\n')){let l='';for(let q of par.split(/(?<= )/)){if(l&&g.measureText((l+q).trimEnd()).width>w){o.push(l);l=''}while(g.measureText(q.trimEnd()).width>w&&q.length>1){let k=q.length;while(k>1&&g.measureText(q.slice(0,k)).width>w)k--;o.push(q.slice(0,k));q=q.slice(k)}l+=q}o.push(l)}return o}
/* texto con formato: n.t es el texto plano; n.r, los tramos {t,b,i,u,z} si tiene estilo */
const SZ=z=>NP*1.25**(z||0),LH=1.0125,sty=o=>{const q={};if(o.b)q.b=1;if(o.i)q.i=1;if(o.u)q.u=1;if(o.z)q.z=o.z;return q},same=(a,b)=>!a.b===!b.b&&!a.i===!b.i&&!a.u===!b.u&&(a.z||0)===(b.z||0);
const runs=n=>n.r||[{t:n.t}],fnt=o=>`${o.i?'italic ':''}${o.b?'bold ':''}${SZ(o.z)}px ${MONO}`;
const norm=a=>{const o=[];for(const q of a){const t=q.t.replace(/\u200b/g,'');if(!t)continue;const l=o[o.length-1];if(l&&same(l,q))l.t+=t;else o.push({t,...sty(q)})}return o};
const setRuns=(n,a)=>{a=norm(a);n.t=a.map(q=>q.t).join('');if(a.some(q=>q.b||q.i||q.u||q.z))n.r=a;else delete n.r};
const memo=new WeakMap;
function flow(n){const W=n.w-2*PAD,c=memo.get(n);if(c&&c.W===W&&c.t===n.t&&c.r===n.r)return c;
  const L=[];let l={s:[],x:0,z:NP},word=[];const br=()=>{L.push(l);l={s:[],x:0,z:NP}},add=(t,o,w)=>{l.s.push({t,o,x:l.x,w});l.x+=w;l.z=Math.max(l.z,SZ(o.z))},wd=(t,o)=>{g.font=fnt(o);return g.measureText(t).width};
  const flush=()=>{if(!word.length)return;const w=word.reduce((s,q)=>s+q.w,0);if(l.x>0&&l.x+w>W)br();for(const q of word){if(w<=W){add(q.t,q.o,q.w);continue}for(const ch of q.t){const cw=wd(ch,q.o);if(l.x>0&&l.x+cw>W)br();const p=l.s[l.s.length-1];if(p&&p.o===q.o){p.t+=ch;p.w+=cw;l.x+=cw}else add(ch,q.o,cw)}}word=[]};
  for(const o of runs(n))for(const t of o.t.match(/\n| +|[^ \n]+/g)||[]){if(t==='\n'){flush();l.z=Math.max(l.z,l.s.length?0:SZ(o.z));br()}else if(t[0]===' '){flush();add(t,o,wd(t,o))}else word.push({t,o,w:wd(t,o)})}
  flush();br();let y=0;for(const q of L){q.y=y;q.h=q.z*LH;y+=q.h}const out={W,t:n.t,r:n.r,L,h:y};memo.set(n,out);return out}
const QF='16px '+MONO;
function quote(n){if(!n.q)return[];const l=wrap('«'+n.q.t+'»',n.w-2*PAD,QF);return l.length>2?[l[0],l[1].trimEnd().slice(0,-2)+'…»']:l}
const qh=n=>n.q?quote(n).length*14+6:0;
function sticks(p,o,top){for(const n of notes)if(n.p===p&&!n.hid&&(top===undefined||out(n)===top)){const S=cam.k*D*n.s,x=X(o.x+NX(n)),y=Y(o.y+NY(n));
  if(x>cv.width||y>cv.height||x+n.w*S<0||y+n.h*S<0)continue;
  g.save();g.setTransform(S,0,0,S,x,y);g.fillStyle='#0003';g.fillRect(2,4,n.w,n.h);g.fillStyle=n.c;g.fillRect(0,0,n.w,n.h);g.fillStyle='#1b100c99';g.font=NP+'px '+MONO;g.fillText('+'+'-'.repeat(Math.max(0,Math.floor(n.w/8)-2))+'+',0,PAD+1);
  if(n===sel){g.strokeStyle='#251712';g.lineWidth=2*D/S;g.strokeRect(0,0,n.w,n.h)}
  if(n.w*S>60*D){const q=Math.min(16*D/S,n.h*.3);g.fillStyle=n===sel?'#251712':'#25171288';g.beginPath();g.moveTo(n.w,n.h-q);g.lineTo(n.w,n.h);g.lineTo(n.w-q,n.h);g.fill()}
  if(n.q){const Q=quote(n);g.font=QF;g.fillStyle='#1648d6';Q.forEach((l,i)=>g.fillText(l,PAD,PAD+13+i*14))}
  if(n!==editing){const qy=qh(n);g.fillStyle='#251712';g.textBaseline='alphabetic';for(const l of flow(n).L)for(const q of l.s){const x=PAD+q.x,y=PAD+6+qy+l.y+l.h*.79,z=SZ(q.o.z);g.font=fnt(q.o);g.fillText(q.t,x,y);if(q.o.u)g.fillRect(x,y+z*.09,q.w,Math.max(1,z*.06))}}
  g.restore();inks(n.id,{x:o.x+NX(n),y:o.y+NY(n)})}}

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
      const bs=pages.length>400?.4:pages.length>150?.6:pages.length>60?.9:1.3;r={x:0,y:0,s:bs,w:Math.ceil(pages[i].w*bs),h:Math.ceil(pages[i].h*bs),base:true}}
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
  if(view==='libro'){const w=MW(),h=MH();[a,b,c,d]=[book.x-w/2-8,book.y-h/2,book.x+w/2+8,book.y+h/2]}else{[a,b,c,d]=extent();for(const l of labels())b=Math.min(b,l.y)}
  if(W>620){const o=ibisAt();if(o){a=Math.min(a,o.x);b=Math.min(b,o.y);d=Math.max(d,o.y+IH*o.s)}}
  if(view==='mesa')for(const n of notes)if(!n.hid&&out(n)){const o=pos[n.p];a=Math.min(a,o.x+n.x);b=Math.min(b,o.y+n.y);c=Math.max(c,o.x+n.x+n.w*n.s);d=Math.max(d,o.y+n.y+n.h*n.s)}
  if(W>620)for(const n of notes)if(n.p===view&&!n.hid){a=Math.min(a,n.x);b=Math.min(b,n.y);c=Math.max(c,n.x+n.w*n.s);d=Math.max(d,n.y+n.h*n.s)}
  go(a,b,c-a,d-b,now)}
function goPage(i){if(!has(i))return;endEdit();select(null);cur=i;
  if(view==='libro'){if(i!==spread){flip={a:spread,b:i,t:0};spread=i;if(pages[i].h*cam.k>H-TB()-FB()){camA=null;cam.y=book.y-pages[i].h/2-(TB()+12)/cam.k}last=performance.now();draw()}}
  else go(pos[i].x,pos[i].y,pages[i].w,pages[i].h);
  ui();save()}
const step=d=>{if(inD(dOf(cur),cur+d))goPage(cur+d)};
function setView(v){if(v===view||!doc)return;endEdit();select(null);flip=null;if(v==='libro')spread=cur;view=v;morph=pages.length?{to:v,t:0}:null;last=performance.now();fitAll();ui();save()}

/* ---------- notas ---------- */
function select(n){sel=n;overlay();draw()}
function fitNote(n){n.h=Math.max(n.mh||150,flow(n).h+PAD*2+6+qh(n))}
function edit(n){endEdit();const o=at(n.p);if(!o)return;const px=NF*n.s*cam.k;if(px<12||px>60)go(o.x+NX(n)-n.w*n.s*.5,o.y+NY(n)-n.h*n.s*.5,n.w*n.s*2,n.h*n.s*2,false,1.4/n.s);
  sel=editing=n;fill(runs(n));eU=[];edit.pre=snap();edit.t=JSON.stringify(runs(n));ed.hidden=false;document.body.classList.add('writing');reveal();overlay();ed.focus({preventScroll:true});setSel(n.t.length,n.t.length);draw()}
function reveal(){const n=editing,o=n&&at(n.p);if(!o||camA)return;const v=self.visualViewport,S=cam.k*n.s,x=(o.x+NX(n)-cam.x)*cam.k,y=(o.y+NY(n)-cam.y)*cam.k,w=n.w*S,h=n.h*S;
  const t=TB()+8,b=Math.min(H-FB(),v&&v.scale===1?v.offsetTop+v.height:H)-8,dx=x<8||w>W-16?x-8:x+w>W-8?x+w-W+8:0,dy=y+h>b?Math.min(y+h-b,y-t):y<t?y-t:0;
  if(dx||dy){cam={...cam,x:cam.x+dx/cam.k,y:cam.y+dy/cam.k};moved()}}
self.visualViewport?.addEventListener('resize',()=>setTimeout(reveal,60));
function endEdit(){if(!editing)return;const n=editing;editing=null;ed.hidden=true;document.body.classList.remove('writing');if(JSON.stringify(runs(n))!==edit.t){undoS.push(edit.pre);redoS=[]}changed()}
let eU=[];
const css=(e,o)=>{e.dataset.s=JSON.stringify(sty(o));e.style.cssText=`font-size:${1.25**(o.z||0)}em;font-weight:${o.b?700:400};font-style:${o.i?'italic':'normal'};text-decoration:${o.u?'underline':'none'}`;return e};
const span=q=>{const e=css(document.createElement('span'),q);e.textContent=q.t;return e};
function fill(a){a=a.filter(q=>q.t);ed.replaceChildren(...a.map(span));if(/\n$/.test(a.map(q=>q.t).join(''))){const b=document.createElement('br');b.dataset.x=1;ed.append(b)}}
function read(root=ed){const o=[],w=(n,st)=>{for(const c of n.childNodes){if(c.nodeType===3)o.push({t:c.data,...st});else if(c.nodeType===1){if(c.tagName==='BR'){if(!c.dataset.x)o.push({t:'\n',...st})}else{if(c.tagName==='DIV'&&o.length)o.push({t:'\n',...st});let q=st;try{if(c.dataset.s)q=JSON.parse(c.dataset.s)}catch{}w(c,q)}}}};w(root,{});return norm(o)}
const len=a=>a.reduce((s,q)=>s+q.t.length,0);
function getSel(){const q=getSelection();if(!q.rangeCount||!ed.contains(q.anchorNode)){const n=len(read());return[n,n]}const R=q.getRangeAt(0),f=(c,o)=>{const p=document.createRange();p.setStart(ed,0);p.setEnd(c,o);const x=p.cloneContents(),host=document.createElement('div');host.append(x);return len(read(host))};return[f(R.startContainer,R.startOffset),f(R.endContainer,R.endOffset)]}
function setSel(a,b){const w=document.createTreeWalker(ed,4),R=document.createRange();let n,k=0,sa=0,sb=0;R.selectNodeContents(ed);R.collapse(false);while(n=w.nextNode()){const e=k+n.data.length;if(!sa&&a<=e){R.setStart(n,a-k);sa=1}if(!sb&&b<=e){R.setEnd(n,b-k);sb=1;break}k=e}const q=getSelection();q.removeAllRanges();q.addRange(R)}
const split=(a,p)=>{const L=[],R=[];let k=0;for(const q of a){const n=q.t.length,c=Math.max(0,Math.min(n,p-k));if(c)L.push({...q,t:q.t.slice(0,c)});if(c<n)R.push({...q,t:q.t.slice(c)});k+=n}return[L,R]};
const stAt=()=>{const q=getSelection(),e=q.anchorNode&&(q.anchorNode.nodeType===3?q.anchorNode.parentElement:q.anchorNode);const m=e&&ed.contains(e)&&e.closest('[data-s]');try{if(m&&m!==ed)return JSON.parse(m.dataset.s)}catch{}const a=read(),l=split(a,getSel()[0])[0].pop();return l?sty(l):{}};
const sync=()=>{if(!editing)return;setRuns(editing,read());fitNote(editing);reveal();save();draw()};
const keep=()=>{eU.push({a:read(),s:getSel()});if(eU.length>100)eU.shift()};
function put(a,x,y){fill(a);setSel(x,y);sync()}
function type(t){keep();const st=stAt(),[a,b]=getSel(),m=read(),[l]=split(m,a),[,q]=split(m,b);put([...l,{t,...st},...q],a+t.length,a+t.length)}
function format(k){if(!editing)return;ed.focus({preventScroll:true});keep();const[a,b]=getSel(),m=read(),[l,x]=split(m,a),[mid,q]=split(x,b-a),ch=o=>k==='+'||k==='-'?{...o,z:Math.max(-1,Math.min(4,(o.z||0)+(k==='+'?1:-1)))}:null;
  if(k==='•'){const t=m.map(q=>q.t).join(''),st=[];let p=t.lastIndexOf('\n',a-1)+1;for(;;){st.push(p);const e=t.indexOf('\n',p);if(e<0||e>=b)break;p=e+1}const off=st.every(i=>t.startsWith('• ',i));let o=m,d=0,d0=0;for(const i of st){const[u,v]=split(o,i+d);o=off?[...u,...split(v,2)[1]]:[...u,{t:'• ',...sty(v[0]||{})},...v];const e=off?-2:2;if(i<=a)d0+=e;d+=e}return put(o,Math.max(0,a+d0),Math.max(0,b+d))}
  if(a===b){const st=stAt(),o=ch(st)||{...st,[k]:!st[k]},e=span({t:'\u200b',...o});ed.replaceChildren(...l.filter(q=>q.t).map(span),e,...q.filter(q=>q.t).map(span));const R=document.createRange(),S=getSelection();R.setStart(e.firstChild,1);R.collapse(true);S.removeAllRanges();S.addRange(R);return marks()}
  const on=mid.every(o=>o[k]);put([...l,...mid.map(o=>ch(o)||{...o,[k]:!on}),...q],a,b);marks()}
function marks(){if(!editing)return;const o=stAt();for(const k of['b','i','u'])$('f-'+k).setAttribute('aria-pressed',!!o[k])}
document.addEventListener('selectionchange',()=>editing&&marks());
ed.addEventListener('beforeinput',e=>{if(/insertParagraph|insertLineBreak/.test(e.inputType)){e.preventDefault();return type('\n')}if(/^(format|history)/.test(e.inputType))return e.preventDefault();if(!e.isComposing)keep()});
ed.addEventListener('input',sync);
ed.addEventListener('paste',e=>{e.preventDefault();const t=e.clipboardData.getData('text/plain').replace(/\r\n?/g,'\n');if(t)type(t)});
ed.addEventListener('drop',e=>e.preventDefault());
ed.addEventListener('keydown',e=>{const c=e.ctrlKey||e.metaKey,k=e.key.toLowerCase();if(k==='escape'){endEdit();cv.focus()}else if(k==='enter'&&!e.isComposing){e.preventDefault();type('\n')}else if(c&&'biu'.includes(k)&&k.length===1){e.preventDefault();format(k)}else if(c&&k==='z'){e.preventDefault();const q=eU.pop();if(q)put(q.a,...q.s)}e.stopPropagation()});
ed.addEventListener('blur',()=>setTimeout(()=>{if(document.activeElement!==ed)endEdit()},0));
ed.addEventListener('wheel',e=>wheel(e),{passive:false});
function overlay(){const P=$('pop'),n=sel,o=n&&notes.includes(n)&&at(n.p);P.hidden=!o||!!drag?.moved;if(!o)return;
  const S=cam.k*n.s,x=(o.x+NX(n)-cam.x)*cam.k,y=(o.y+NY(n)-cam.y)*cam.k;
  $('totx').hidden=$('hide').hidden=!n.q;if(!P.hidden){const w=P.offsetWidth;P.style.left=Math.max(8,Math.min(W-w-8,x))+'px';const bl=y+n.h*S+8,ph=P.offsetHeight;P.style.top=Math.max(TB()+6,Math.min(H-FB()-ph-6,n.q&&bl+ph<H-FB()-6?bl:y-ph-8))+'px';for(const b of P.querySelectorAll('.sw'))b.setAttribute('aria-pressed',b.dataset.c===n.c)}
  if(editing)Object.assign(ed.style,{left:x+PAD*S+'px',top:y+(PAD+6+qh(n))*S+'px',width:(n.w-2*PAD)*S+1+'px',height:(n.h-2*PAD-qh(n))*S+'px',fontSize:NP*S+'px'})}
function delNote(n){endEdit();mark();notes=notes.filter(m=>m!==n);strokes=strokes.filter(s=>s.p!==n.id);uniones=uniones.filter(u=>u.a!==n.id&&u.b!==n.id);select(null);changed()}
function listNotes(){const P=$('notes');P.replaceChildren();const h=document.createElement('h2');h.textContent='Notas';P.append(h);
  const w=n=>typeof n.p==='number'?(dcs.length>1?short(dOf(n.p).name,28)+', hoja ':'Hoja ')+(n.p-dOf(n.p).start+1):'Suelta en '+(n.p==='mesa'?'la mesa':'el libro');
  const mine=notes.filter(n=>!isKeys(n));if(!mine.length){const p=document.createElement('p');p.textContent='Todavía no hay notas. Elegí Nota abajo y hacé clic en una hoja.';P.append(p);return}
  const all=mine.sort((a,b)=>(typeof a.p==='number'?a.p:1e9)-(typeof b.p==='number'?b.p:1e9));
  for(const n of all){const r=document.createElement('div');r.className='row';const b=document.createElement('button');b.textContent=n.t.trim()||(n.q?'(sin escribir)':'(nota a mano o vacía)');const s=document.createElement('small');s.textContent=w(n)+(n.q?`: «${n.q.t.length>90?n.q.t.slice(0,90)+'…':n.q.t}»`:'');b.append(s);b.onclick=()=>jump(n);r.append(b);P.append(r)}
  const us=uniones.filter(u=>byId(u.a)&&byId(u.b));
  if(us.length){const t=document.createElement('h2');t.textContent='Uniones';t.style.marginTop='18px';P.append(t);for(const u of us){const r=document.createElement('div');r.className='row';const b=document.createElement('button');b.textContent=short(nom(byId(u.a)),60)+' <-> '+short(nom(byId(u.b)),60);if(u.t){const s=document.createElement('small');s.textContent=u.t;b.append(s)}b.onclick=()=>showU(u);r.append(b);P.append(r)}}
  const c=document.createElement('button');c.className='go';c.style.marginTop='12px';c.textContent='Copiar todas';c.onclick=async()=>{try{await navigator.clipboard.writeText(mesaName(doc.custom,dcs)+'\n\n'+all.map(n=>`[${w(n)}] ${n.q?`«${n.q.t}»\n`:''}${n.t}`).join('\n\n')+(us.length?'\n\nUNIONES\n\n'+us.map(u=>`${nom(byId(u.a))} [${w(byId(u.a))}]\n<-> ${u.t||'unida con'}\n${nom(byId(u.b))} [${w(byId(u.b))}]`).join('\n\n'):''));say('Notas copiadas.')}catch{say('El navegador no dejó copiar.')}};P.append(c)}
function verNota(n){const i=n.q.p;cur=i;if(view==='libro')spread=i;flip=morph=null;n.hid=false;ui();const o=at(i);if(!o)return;const R=n.q.r,P=pages[i],ax=o.x+Math.min(...R.map(r=>r[0])),ay=o.y+R[0][1],bx=o.x+Math.max(...R.map(r=>r[0]+r[2])),by=o.y+Math.max(...R.map(r=>r[1]+r[3]));
  let x=ax,y=ay,X1=bx,Y1=by;const nx=o.x+NX(n),ny=o.y+NY(n),nX=nx+n.w*n.s,nY=ny+n.h*n.s;if(Math.max(X1,nX)-Math.min(x,nx)<P.w*2.2&&Math.max(Y1,nY)-Math.min(y,ny)<P.h*1.3){x=Math.min(x,nx);y=Math.min(y,ny);X1=Math.max(X1,nX);Y1=Math.max(Y1,nY)}
  const M=40;go(x-M,y-M,X1-x+2*M,Y1-y+2*M+60,false,2);sel=n;draw();save()}
function toText(n){endEdit();verNota(n)}
function jump(n){endEdit();if(W<760)$('notes').hidden=true;if(n.q)return verNota(n);n.hid=false;if(n.p==='mesa'&&view==='libro')say('Ese post-it está suelto en la mesa, por eso pasaste a Mesa.');if(typeof n.p==='number'){cur=n.p;if(view==='libro')spread=n.p}else if(n.p!==view){view=n.p;}
  morph=flip=null;ui();const o=at(n.p);if(o){go(o.x+NX(n)-n.w*n.s*.6,o.y+NY(n)-n.h*n.s*.6,n.w*n.s*2.2,n.h*n.s*2.2);sel=n}if(W<760)$('notes').hidden=true;draw()}

/* ---------- puntero ---------- */
function edges(n,o,w){const x=(w.x-o.x-NX(n))*cam.k,y=(w.y-o.y-NY(n))*cam.k,pw=n.w*n.s*cam.k,ph=n.h*n.s*cam.k;if(pw<36||ph<28)return null;const z=Math.min(TOUCH?18:9,pw/6,ph/6),c=Math.min(TOUCH?30:20,pw/4,ph/4);
  if(pw-x<c&&ph-y<c)return{r:1,b:1};const e={l:x<z,r:pw-x<z,t:y<z,b:ph-y<z};if(e.l||e.r){if(y<c)e.t=1;if(ph-y<c)e.b=1}else if(e.t||e.b){if(x<c)e.l=1;if(pw-x<c)e.r=1}return e.l||e.r||e.t||e.b?e:null}
const eCur=e=>(e.l&&e.t||e.r&&e.b)?'nwse-resize':(e.r&&e.t||e.l&&e.b)?'nesw-resize':e.l||e.r?'ew-resize':'ns-resize';
const pts=new Map;let drag=null,tap={t:0,x:0,y:0};
const xy=e=>{const r=cv.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top}};
const pin=()=>{const[a,b]=[...pts.values()];return{x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)||1}};
const parentAt=(w,noNotes)=>{const h=hit(w.x,w.y);if(h.note&&!noNotes){const o=at(h.note.id);return{p:h.note.id,o}}if(h.page!==undefined)return{p:h.page,o:h.o};if(h.note)return{p:h.note.p,o:at(h.note.p)};return{p:view,o:{x:0,y:0}}};
const lay0=w=>layout().findLast(l=>l.sx===1&&w.x>=l.x&&w.x<=l.x+pages[l.i].w&&w.y>=l.y&&w.y<=l.y+pages[l.i].h);
function erase(w){const r=9/cam.k,lay=layout(),k=strokes.filter(s=>{const o=at(s.p,lay);if(!o)return true;const x=w.x-o.x,y=w.y-o.y,q=s.q,R=r+s.w/2;for(let i=0;i<q.length;i+=2){const ax=q[i],ay=q[i+1],bx=q[i+2]??ax,by=q[i+3]??ay,dx=bx-ax,dy=by-ay,t=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy||1)));if(Math.hypot(ax+t*dx-x,ay+t*dy-y)<R)return false}return true});
  if(k.length!==strokes.length){if(!drag.marked){mark();drag.marked=1}strokes=k;changed()}}
cv.addEventListener('pointerdown',e=>{
  if(!doc||morph||flip)return;e.preventDefault();const was=sel;endEdit();closeU();cv.focus({preventScroll:true});try{cv.setPointerCapture(e.pointerId)}catch{}
  const s=xy(e);pts.set(e.pointerId,s);camA=null;
  if(pts.size===2){live=null;if(drag?.undoMove)drag.undoMove();drag={pinch:pin()};return}
  if(pts.size>2)return;
  const w=toW(s.x,s.y),h=hit(w.x,w.y),pan=e.button===1||e.button===2;drag={s,w,cam:{...cam},pan:true,was};
  if(pan)return;
  if(tool==='lapiz'||tool==='resaltar'){const a=parentAt(w),m=tool==='resaltar';select(null);drag={draw:1};live={p:a.p,o:a.o,c:m?hi:pen,w:(m?16:2.4)/Math.max(.35,cam.k),a:m?.55:1,q:[w.x-a.o.x,w.y-a.o.y]};draw();return}
  if(tool==='borrar'){drag={er:1};erase(w);return}
  if(tool==='nota'){drag={put:w};return}
  if(tool==='vincular'){select(null);const q=lay0(w);if(!q){drag=null;return say('Hacé clic sobre el texto de una hoja.')}const d=drag=grab(q,s,w);wordsOf(q.i).then(z=>{d.ws=z;draw()});return}
  if(tool==='unir'){select(null);if(h.note&&!isKeys(h.note)){drag={un:{note:h.note.id},s};uptr=w;return}const q=lay0(w);if(q){wordsOf(q.i).then(draw);drag={un:grab(q,s,w),s};uptr=w}return}
  if(h.note){const n=h.note,o=at(n.p),z=edges(n,o,w);
    drag={note:n,was:n===sel,w,s,n0:{...n,x:NX(n),y:NY(n)},o,size:z,pre:snap()};notes.push(...notes.splice(notes.indexOf(n),1));select(n);return}
  select(null);const un=unionAt(w);if(un){drag.us=un;return}
  if(h.label){const L=h.label,p0=pos.slice(L.start,L.start+L.n);drag={lab:L,w,s,p0,pre:snap(),undoMove(){p0.forEach((p,i)=>pos[L.start+i]=p)}};return}
  if(h.page!==undefined&&(tool==='mover'||pages[h.page].h*cam.k<=H&&pages[h.page].w*cam.k<=W)){if(view==='libro'){const p0=book;drag={book:1,was,w,s,p0,pre:snap(),undoMove(){book=p0}};return}const i=h.page,p0={...pos[i]};drag={page:i,was,w,s,p0,pre:snap(),undoMove(){pos[i]=p0}};order.push(...order.splice(order.indexOf(i),1));cur=i;ui();draw()}
});
cv.addEventListener('pointermove',e=>{
  if(!pts.has(e.pointerId)){if(desde&&e.pointerType==='mouse'){const s=xy(e);uptr=toW(s.x,s.y);draw();return}if(e.pointerType==='mouse'&&doc&&(tool==='mano'||tool==='mover')&&!morph&&!flip){const s=xy(e),w=toW(s.x,s.y),h=hit(w.x,w.y);const eg=h.note&&edges(h.note,at(h.note.p),w);cv.style.cursor=eg?eCur(eg):h.label?'move':h.note||unionAt(w)||h.page!==undefined&&linkAt(h.page,w.x-h.o.x,w.y-h.o.y)?'pointer':tool==='mano'?'grab':'move'}return}const s=xy(e);pts.set(e.pointerId,s);if(!drag)return;
  if(drag.pinch){if(pts.size<2)return;const a=drag.pinch,b=pin();cam.x-=(b.x-a.x)/cam.k;cam.y-=(b.y-a.y)/cam.k;zoomAt(b.x,b.y,b.d/a.d);drag.pinch=b;return}
  if(live){for(const v of e.getCoalescedEvents?.().length?e.getCoalescedEvents():[e]){const c=xy(v),w=toW(c.x,c.y),q=live.q,x=w.x-live.o.x,y=w.y-live.o.y;if(Math.hypot(x-q[q.length-2],y-q[q.length-1])*cam.k>1.2)q.push(x,y)}live.path=null;draw();return}
  const w=toW(s.x,s.y);if(drag.er)return erase(w);if(drag.put)return;if(drag.un){uptr=w;if(Math.hypot(s.x-drag.s.x,s.y-drag.s.y)>8)drag.moved=1;draw();return}
  if(!drag.moved&&Math.hypot(s.x-drag.s.x,s.y-drag.s.y)<4)return;drag.moved=1;
  if(drag.tx!==undefined){drag.x1=w.x-drag.o.x;drag.y1=w.y-drag.o.y;draw();return}
  if(drag.note){const n=drag.note,a=drag.n0;if(drag.size){const E=drag.size,dx=(w.x-drag.w.x)/n.s,dy=(w.y-drag.w.y)/n.s;if(E.l||E.r)n.w=Math.max(90,a.w+(E.r?dx:-dx));if(E.t||E.b)n.mh=Math.max(50,a.h+(E.b?dy:-dy));fitNote(n);if(E.l)n.x=a.x+(a.w-n.w)*n.s;if(E.t)n.y=a.y+(a.h-n.h)*n.s}else{n.x=a.x+w.x-drag.w.x;n.y=a.y+w.y-drag.w.y}draw();return}
  if(drag.lab){drag.p0.forEach((p,i)=>pos[drag.lab.start+i]={x:p.x+w.x-drag.w.x,y:p.y+w.y-drag.w.y});draw();return}
  if(drag.book){book={x:drag.p0.x+w.x-drag.w.x,y:drag.p0.y+w.y-drag.w.y};draw();return}
  if(drag.page!==undefined){pos[drag.page]={x:drag.p0.x+w.x-drag.w.x,y:drag.p0.y+w.y-drag.w.y};draw();return}
  cam.x=drag.cam.x-(s.x-drag.s.x)/cam.k;cam.y=drag.cam.y-(s.y-drag.s.y)/cam.k;moved();
});
const commit=()=>{undoS.push(drag.pre);redoS=[]};
function up(e){
  if(!pts.delete(e.pointerId)||!drag)return;const d=drag,s=xy(e);
  if(d.pinch){if(!pts.size)drag=null;kick();return}
  if(live){const{o,path,...k}=live;live=null;if(e.type==='pointerup'){mark();strokes.push(k)}drag=null;return changed()}
  if(d.put&&e.type==='pointerup'){let a=parentAt(d.put,true);if(a.p==='libro'&&pages.length)a={p:spread,o:bookAt(spread)};const z=Math.min(1.1,1/cam.k),n={id:uid(),p:a.p,x:d.put.x-a.o.x,y:d.put.y-a.o.y,w:190,h:150,s:z,c:NC[0],t:''};drag=null;mark();notes.push(n);setTool(back);changed();return edit(n)}
  if(d.un){drag=null;if(e.type!=='pointerup'){uptr=null;return draw()}
    if(!d.moved){if(desde)return join(desde,d.un);desde=d.un;say('Ahora elegí la otra idea: un texto o una nota. Podés moverte hasta otro documento.',0);return draw()}
    const w=toW(s.x,s.y),h=hit(w.x,w.y),q=lay0(w),b=h.note&&!isKeys(h.note)?{note:h.note.id}:q?grab(q,s,w):null;desde=uptr=null;draw();return b?join(d.un,b):say('Soltá el hilo sobre un texto o una nota.')}
  if(d.us&&!d.moved){drag=null;return openU(d.us)}
  if(d.lab&&!d.moved){drag=null;return goDoc(d.lab)}
  if(d.tx!==undefined){drag=null;draw();if(e.type==='pointerup')linkText(d);return}
  if(d.note){if(d.moved){commit();const n=d.note;if(!d.size){const lay=layout(),X=d.o.x+n.x,Y=d.o.y+n.y,cx=X+n.w*n.s/2,cy=Y+n.h*n.s/2;let q=view,o={x:0,y:0};if(!isKeys(n)){const own=n.q?n.q.p:view==='libro'?spread:null,l=own!==null?lay.find(l=>l.i===own):lay.findLast(l=>cx>=l.x&&cx<=l.x+pages[l.i].w&&cy>=l.y&&cy<=l.y+pages[l.i].h);if(l){q=l.i;o=l}}rehome(n,X,Y,q,o)}}drag=null;changed();if(!d.moved)edit(d.note);return}
  if((d.book||d.lab||d.page!==undefined)&&d.moved){commit();drag=null;changed();saveNow();kick();return}
  drag=null;
  if(!d.moved&&!d.er){const h=hit(toW(s.x,s.y).x,toW(s.x,s.y).y),now=performance.now();
    if(h.page!==undefined){const q=toW(s.x,s.y),k=(tool==='mano'||tool==='mover')&&linkAt(h.page,q.x-h.o.x,q.y-h.o.y);if(k)return openLink(k,d.was===k);cur=h.page;ui();if(now-tap.t<380&&Math.hypot(s.x-tap.x,s.y-tap.y)<12){const l=h.o,p=pages[h.page];go(l.x,l.y,p.w,p.h);tap.t=0;return}}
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
const T=[['mano','Mano','v'],['mover','Mover','m'],['nota','Nota','n'],['vincular','Vincular','t'],['unir','Unir','u'],['lapiz','Lápiz','l'],['resaltar','Resaltar','r'],['borrar','Borrar','b']];
$('tools').innerHTML=T.map(t=>`<button id="t-${t[0]}" title="${t[1]} (${t[2].toUpperCase()})" aria-label="${t[1]}"><b>${t[2].toUpperCase()}</b><i style="font-style:normal">:</i>${t[1]}</button>`).join('')+'<button id="undo" title="Deshacer (Ctrl+Z)" aria-label="Deshacer" disabled>&lt;-</button><button id="redo" title="Rehacer (Ctrl+Y)" aria-label="Rehacer" disabled>-&gt;</button>';
const names={[NC[0]]:'Amarillo',[NC[1]]:'Rosa',[NC[2]]:'Celeste',[NC[3]]:'Verde',[PC[0]]:'Negro',[PC[1]]:'Azul',[PC[2]]:'Rojo',[HC[0]]:'Amarillo',[HC[1]]:'Verde',[HC[2]]:'Rosa'};
const sw=a=>a.map(c=>`<button class="sw" data-c="${c}" aria-label="${names[c]}"><i style="background:${c}"></i></button>`).join('');
let back='mano';
const phone=matchMedia('(max-width:620px)'),place=()=>$(phone.matches?'hist':'tools').append($('undo'),$('redo'));place();phone.addEventListener('change',place);
const menu=o=>{$('more').classList.toggle('open',o);$('mb').setAttribute('aria-expanded',o);if(o)shut()},shut=()=>{$('notes').hidden=$('docs').hidden=true};
$('mb').onclick=()=>menu(!$('more').classList.contains('open'));$('more').addEventListener('click',()=>menu(false));cv.addEventListener('pointerdown',()=>{menu(false);if(phone.matches)shut()});
$('msg').onclick=()=>say('');
function setTool(t){tool=t;if(desde)say('');desde=uptr=null;if(t==='mano'||t==='mover'){back=t;try{localStorage.setItem('mesa-herramienta',t)}catch{}}for(const q of T)$('t-'+q[0]).setAttribute('aria-pressed',q[0]===t);const C=$('cols'),a=t==='lapiz'?PC:t==='resaltar'?HC:null;C.hidden=!a;if(a){C.innerHTML=sw(a);for(const b of C.children){b.setAttribute('aria-pressed',b.dataset.c===(t==='lapiz'?pen:hi));b.onclick=()=>{t==='lapiz'?pen=b.dataset.c:hi=b.dataset.c;setTool(t)}}}
  cv.style.cursor={mano:'grab',mover:'move',nota:'copy',vincular:'text'}[t]||'crosshair';if(t==='vincular')say('Hacé clic en un renglón, o arrastrá para elegir el texto.',6000);if(t==='unir')say('Arrastrá el hilo de una idea a otra, o tocá una y después la otra.',6000);}
for(const t of T)$('t-'+t[0]).onclick=()=>{endEdit();select(null);setTool(t[0])};
const FM=[['b','<b>B</b>','Negrita (Ctrl+B)'],['i','<i>I</i>','Cursiva (Ctrl+I)'],['u','<u>U</u>','Subrayado (Ctrl+U)'],['-','a-','Achicar letra'],['+','A+','Agrandar letra'],['•','Lista','Lista con viñetas']];
$('pop').innerHTML=sw(NC)+'<span id="fmt">'+FM.map(f=>`<button data-f="${f[0]}" id="f-${f[0]}" title="${f[2]}" aria-label="${f[2]}">${f[1]}</button>`).join('')+'</span><button id="totx">Ir al texto</button><button id="hide">Ocultar</button><button id="del">Eliminar</button>';
$('pop').onpointerdown=e=>e.preventDefault();
$('pop').onclick=e=>{const b=e.target.closest('button');if(!b||!sel)return;if(b.dataset.f){if(!editing)edit(sel);return format(b.dataset.f)}if(b.id==='del')return delNote(sel);if(b.id==='hide'){const n=sel;endEdit();n.hid=true;select(null);return changed()}if(b.id==='totx')return toText(sel);const n=sel;endEdit();mark();n.c=b.dataset.c;changed();overlay()};
function ui(){const b=view==='libro';$('vm').setAttribute('aria-pressed',!b);$('vb').setAttribute('aria-pressed',b);$('grid').disabled=b;const d=dOf(cur);$('pg').value=String(d?cur-d.start+1:0).padStart(2,'0');$('of').textContent='/'+String(d?d.n:0).padStart(2,'0');$('prev').disabled=!inD(d,cur-1);$('next').disabled=!inD(d,cur+1);const nm=doc?b&&dcs.length>1&&d?d.name:mesaName(doc.custom,dcs):'';$('name').textContent=nm;$('name').title=nm}
$('undo').onclick=()=>swap(undoS,redoS);$('redo').onclick=()=>swap(redoS,undoS);
$('open').onclick=()=>$('file').click();$('file').onchange=e=>{const f=[...e.target.files];e.target.value='';openFiles(f)};
$('vm').onclick=()=>setView('mesa');$('vb').onclick=()=>setView('libro');
$('grid').onclick=()=>{endEdit();mark();pos=gridPos();setIbis();notes.filter(n=>n.id==='atajos-mesa'&&n.p==='mesa').forEach(placeKeys);changed();fitAll()};
$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);
$('pg').onchange=()=>{const n=parseInt($('pg').value);d=dOf(cur);n>0&&d?goPage(d.start+Math.min(d.n,n)-1):ui()};$('pg').onfocus=()=>$('pg').select();
$('zin').onclick=()=>zoomAt(W/2,H/2,1.5);$('zout').onclick=()=>zoomAt(W/2,H/2,1/1.5);$('zval').onclick=()=>doc&&fitAll();
$('nl').onclick=()=>{$('docs').hidden=true;$('notes').hidden=!$('notes').hidden;listNotes()};
const el=(t,x,c)=>{const e=document.createElement(t);if(x)e.textContent=x;if(c)e.className=c;return e};
const panel=(m,t)=>{$('notes').hidden=true;const P=$('docs');if(!P.hidden&&P.dataset.m===m){P.hidden=true;return null}P.dataset.m=m;P.replaceChildren(el('h2',t));P.hidden=false;return P};
const row=(P,t,sub,go,x,ask,del)=>{const r=el('div','','row'),b=el('button',t);b.append(el('small',sub));b.onclick=go;r.append(b);if(del){const q=el('button',x);q.onclick=()=>{if(q.textContent===x){q.textContent=ask;return}q.disabled=true;del(r)};r.append(q)}P.append(r)};
const goBtn=(t,f)=>{const b=el('button',t,'go');b.onclick=f;return b};
function docPanel(keep){if(keep)$('docs').hidden=true;const P=panel('docs','En esta mesa');if(!P||!doc)return;
  if(doc.id!=='guia'){const l=el('label','Nombre de la mesa'),i=el('input');i.id='mn';i.value=doc.custom;i.placeholder=mesaName('',dcs);i.maxLength=60;i.oninput=()=>{doc.custom=i.value.trim();ui();save()};l.append(i);P.append(l)}
  if(!dcs.length)P.append(el('p','Todavía no hay documentos.'));
  for(const d of dcs)row(P,d.name,`${d.n} hojas`,()=>{goDoc(d);if(phone.matches)shut()},'Quitar','¿Con sus notas?',doc.id==='guia'?null:async()=>{await removeDoc(d);docPanel(true)});
  P.append(goBtn('Sumar documento',()=>$('file').click()),goBtn('Compartir mesa',shareMesa))}
$('sh').onclick=()=>{shut();shareMesa()};
$('ol').onclick=()=>docPanel();
$('dl').onclick=async()=>{const P=panel('mesas','Mis mesas');if(!P)return;await saveNow();
  const keys=await idb('files',s=>s.getAllKeys())||[],st=(await idb('states',s=>s.getAll())||[]).sort((a,b)=>b.ts-a.ts);
  P.append(el('p','Tus archivos no salen de tu computadora. Quedan en este navegador, con sus notas.'),goBtn('Nueva mesa',()=>newMesa()));
  const wipe=async(s,ids,r)=>{if(doc?.id===s)await openMesa('guia');await idb('states',q=>q.delete(s),'readwrite');await gcFiles(ids);r.remove()};
  for(const s of st)if(s.id!=='guia'){const ds=docsOf(s);row(P,mesaName(s.custom,ds),`${ds.length} ${ds.length===1?'documento':'documentos'}, ${s.notes.filter(n=>!isKeys(n)).length} notas`,()=>openMesa(s.id),'Quitar','¿Seguro?',r=>wipe(s.id,ds.map(d=>d.id),r))}
  for(const id of keys)if(!st.some(s=>docsOf(s).some(d=>d.id===id)))row(P,id.split('|')[0],'',()=>openMesa(id),'Quitar','¿Seguro?',r=>wipe(id,[id],r));
  row(P,'Guía de ejemplo','',()=>openMesa('guia'))};
addEventListener('keydown',e=>{if(/INPUT|TEXTAREA/.test(e.target.tagName)||e.target.isContentEditable)return;const k=e.key.toLowerCase(),c=e.ctrlKey||e.metaKey;let ok=true;
  if(c&&k==='z')e.shiftKey?swap(redoS,undoS):swap(undoS,redoS);else if(c&&k==='y')swap(redoS,undoS);else if(c&&(k==='+'||k==='='))zoomAt(W/2,H/2,1.5);else if(c&&k==='-')zoomAt(W/2,H/2,1/1.5);else if(c&&k==='0')fitAll();
  else if(c||e.altKey)ok=false;else if(k===' '&&e.target.tagName==='BUTTON')ok=false;else if(k==='arrowright'||k==='pagedown'||k===' '&&!e.shiftKey)step(1);else if(k==='arrowleft'||k==='pageup'||k===' ')step(-1);
  else if(k==='arrowdown'||k==='arrowup'){cam.y+=(k==='arrowdown'?90:-90)/cam.k;camA=null;moved()}
  else if(k==='+')zoomAt(W/2,H/2,1.5);else if(k==='-')zoomAt(W/2,H/2,1/1.5);
  else if((k==='delete'||k==='backspace')&&sel)delNote(sel);else if(k==='escape'){select(null);closeU();setTool('mano');$('notes').hidden=$('docs').hidden=true}
  else{const t=T.find(t=>t[2]===k);t?$('t-'+t[0]).click():ok=false}
  if(ok)e.preventDefault()});
let dn=0;addEventListener('dragenter',e=>{e.preventDefault();dn++;$('drop').hidden=false});addEventListener('dragover',e=>e.preventDefault());addEventListener('dragleave',()=>{if(--dn<=0){dn=0;$('drop').hidden=true}});
addEventListener('drop',e=>{e.preventDefault();dn=0;$('drop').hidden=true;openFiles([...e.dataTransfer.files])});
const size=()=>{const w=cv.clientWidth,h=cv.clientHeight,d=devicePixelRatio||1;if(w&&h){if(W>1){cam.x+=(W-w)/2/cam.k;cam.y+=(H-h)/2/cam.k}W=w;H=h;D=d;cv.width=Math.round(w*d);cv.height=Math.round(h*d);paint();kick();reveal()}};
try{if(localStorage.getItem('mesa-herramienta')==='mover')back='mover'}catch{}
const bars=new ResizeObserver(()=>{const q=document.documentElement.style;q.setProperty('--t',TB()+'px');q.setProperty('--b',FB()+'px')});bars.observe($('top'));bars.observe($('foot'));
size();const ro=new ResizeObserver(size);ro.observe(cv);
setTool(back);
(async()=>{try{await Promise.race([document.fonts.load('20px VT323'),new Promise(r=>setTimeout(r,2500))])}catch{}document.fonts?.load('20px VT323').then(()=>{notes.forEach(fitNote);draw()},()=>{});let id='guia';try{id=localStorage.getItem('mesa-ultimo')||id}catch{}if(!await openMesa(id)&&id!=='guia')openMesa('guia')})();
}
