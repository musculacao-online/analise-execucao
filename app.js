(function(){
'use strict';
const C=window.MO_CONFIG||{};
const $=s=>document.querySelector(s);
const R=Math.round;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nf=(v,d)=>v.toFixed(d).replace('.',',');
const IDX={l:{s:11,e:13,w:15,h:23,k:25,a:27,he:29,f:31},r:{s:12,e:14,w:16,h:24,k:26,a:28,he:30,f:32}};
const EDGES=[[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28],[27,29],[29,31],[27,31],[28,30],[30,32],[28,32]];
const FPS=15,MAXT=60;
const video=$('#vid'),cv=$('#cv'),g=cv.getContext('2d');
let W=0,H=0,T=0,CM=0,frames=[],side='l',reps=[],pose=null,poseReady=null,last=null,file=null,exKey='agachamento',busy=false;
let leadId=null,leadDone=false,analysisDone=false,saved=false,summary=null;
const cache={};

/* ---------- geometria ---------- */
function pt(f,i){const p=f&&f[i];return p&&p.v>=.35?{x:p.x*W,y:p.y*H}:null}
function P(f,k){return pt(f,IDX[side][k])}
function d(a,b){return Math.hypot(a.x-b.x,a.y-b.y)}
function ang(a,b,c){if(!a||!b||!c)return NaN;let x=Math.abs(Math.atan2(a.y-b.y,a.x-b.x)-Math.atan2(c.y-b.y,c.x-b.x))*180/Math.PI;return x>180?360-x:x}
function fromVert(a,b){if(!a||!b)return NaN;return Math.atan2(Math.abs(b.x-a.x),Math.abs(b.y-a.y))*180/Math.PI}
const Y=p=>p?p.y:NaN;
const SER={
 joelho:f=>ang(P(f,'h'),P(f,'k'),P(f,'a')),
 quadril:f=>ang(P(f,'s'),P(f,'h'),P(f,'k')),
 cotovelo:f=>ang(P(f,'s'),P(f,'e'),P(f,'w')),
 tronco:f=>fromVert(P(f,'h'),P(f,'s')),
 braco:f=>fromVert(P(f,'s'),P(f,'e')),
 canela:f=>fromVert(P(f,'k'),P(f,'a')),
 linha:f=>ang(P(f,'s'),P(f,'h'),P(f,'a')),
 calc:f=>Y(P(f,'he')),
 yh:f=>Y(P(f,'h')),yw:f=>Y(P(f,'w')),ys:f=>Y(P(f,'s')),
 cotE:f=>ang(pt(f,11),pt(f,13),pt(f,15)),
 cotD:f=>ang(pt(f,12),pt(f,14),pt(f,16)),
 cotM:f=>{const a=SER.cotE(f),b=SER.cotD(f);return isNaN(a)?b:isNaN(b)?a:(a+b)/2},
 yboca:f=>{const a=pt(f,9),b=pt(f,10);return a&&b?(a.y+b.y)/2:Y(a||b)},
 ypun:f=>{const a=pt(f,15),b=pt(f,16);return a&&b?(a.y+b.y)/2:Y(a||b)},
 ycab:f=>Y(pt(f,0))
};
function interp(a){const o=a.slice(),n=o.length;let prev=-1;for(let j=0;j<n;j++){if(!isNaN(o[j])){if(prev<0){for(let k=0;k<j;k++)o[k]=o[j]}else{for(let k=prev+1;k<j;k++)o[k]=o[prev]+(o[j]-o[prev])*(k-prev)/(j-prev)}prev=j}}if(prev>=0)for(let k=prev+1;k<n;k++)o[k]=o[prev];return o}
function smooth(a){const w=1;return a.map((_,i)=>{let s=0,c=0;for(let j=i-w;j<=i+w;j++)if(j>=0&&j<a.length&&!isNaN(a[j])){s+=a[j];c++}return c?s/c:NaN})}
function S(k){return cache[k]||(cache[k]=smooth(interp(frames.map(f=>f?SER[k](f):NaN))))}
function pct(a,p){const b=a.filter(v=>!isNaN(v)).sort((x,y)=>x-y);return b.length?b[Math.min(b.length-1,Math.floor(p*b.length))]:NaN}
function mx(a,s,e){let m=-Infinity;for(let i=s;i<=e;i++)if(a[i]>m)m=a[i];return m}
function mn(a,s,e){let m=Infinity;for(let i=s;i<=e;i++)if(a[i]<m)m=a[i];return m}
const ok=(n,t)=>({n,t,p:0});
const bad=(p,n,t)=>({n,t,p});

/* ---------- exercícios e critérios ---------- */
const EX={
 agachamento:{nome:'Agachamento',j:'joelho',jp:['h','k','a'],start:'high',first:'ecc',trk:'yh',minEcc:1,dica:'Celular parado, na altura do quadril',
  check(r){const kn=S('joelho')[r.turn],tr=S('tronco')[r.turn],o=[];
   o.push(kn<=100?ok('Profundidade',`joelho a ${R(kn)}° no fundo`):bad(kn>112?25:10,'Agachamento raso',`joelho parou em ${R(kn)}°`));
   if(!isNaN(tr))o.push(tr<=45?ok('Tronco',`${R(tr)}° de inclinação`):bad(tr>55?20:10,'Tronco muito inclinado',`${R(tr)}° no fundo`));
   if(CM){const he=S('calc'),rise=(he[r.s]-mn(he,r.s,r.e))*CM;if(!isNaN(rise))o.push(rise<=3?ok('Calcanhar','apoiado'):bad(10,'Calcanhar descolando',`subiu ${nf(rise,1)} cm`))}
   return o}},
 pelvica:{nome:'Elevação pélvica',j:'quadril',jp:['s','h','k'],start:'low',first:'con',trk:'yh',minEcc:.8,dica:'Celular na altura do banco, de lado',
  check(r){const A=S('quadril'),o=[];let it=r.s;for(let i=r.s;i<=r.e;i++)if(A[i]>A[it])it=i;const top=A[it],sh=S('canela')[it];
   o.push(top>=165?ok('Extensão de quadril',`${R(top)}° no topo`):bad(top<155?25:10,'Extensão incompleta',`quadril parou em ${R(top)}°`));
   if(!isNaN(sh))o.push(sh<=15?ok('Canela','vertical no topo'):bad(10,'Canela inclinada',`${R(sh)}° da vertical no topo`));
   let c=0;for(let i=r.s;i<=r.e;i++)if(A[i]>=top-5)c++;const pz=c/FPS;
   o.push(pz>=.25?ok('Pausa no topo',`${nf(pz,1)} s`):bad(5,'Sem pausa no topo',`${nf(pz,1)} s perto da extensão`));
   return o}},
 stiff:{nome:'Stiff',j:'quadril',jp:['s','h','k'],start:'high',first:'ecc',trk:'yw',minEcc:1,dica:'Celular parado, na altura do quadril',
  check(r){const kmin=mn(S('joelho'),r.s,r.e),hq=S('quadril')[r.turn],o=[];
   if(isFinite(kmin))o.push(kmin>=145?ok('Joelhos',`semiflexionados (${R(kmin)}°)`):bad(kmin<130?20:10,'Joelho flexionando demais',`chegou a ${R(kmin)}°`));
   o.push(hq<=110?ok('Flexão de quadril',`${R(hq)}° no fundo`):bad(hq>130?20:10,'Pouca flexão de quadril',`quadril parou em ${R(hq)}°`));
   return o}},
 rosca:{nome:'Rosca direta',j:'cotovelo',jp:['s','e','w'],start:'high',first:'con',trk:'yw',minEcc:1,dica:'Celular parado, na altura do peito',
  check(r){const A=S('cotovelo'),t=A[r.turn],ex=Math.max(A[r.s],A[r.e]),br=mx(S('braco'),r.s,r.e),T2=S('tronco'),bal=mx(T2,r.s,r.e)-mn(T2,r.s,r.e),o=[];
   o.push(t<=60?ok('Contração',`${R(t)}° no topo`):bad(t>75?20:10,'Subida incompleta',`cotovelo parou em ${R(t)}°`));
   o.push(ex>=150?ok('Extensão',`${R(ex)}° embaixo`):bad(ex<135?20:10,'Não estende embaixo',`cotovelo em ${R(ex)}°`));
   if(isFinite(br))o.push(br<=25?ok('Cotovelo fixo',`${R(br)}°`):bad(br>40?20:10,'Cotovelo indo à frente',`braço a ${R(br)}° da vertical`));
   if(isFinite(bal))o.push(bal<=10?ok('Tronco estável',`${R(bal)}°`):bad(bal>20?20:10,'Balanço de tronco',`${R(bal)}° de balanço`));
   return o}},
 flexao:{nome:'Flexão',j:'cotovelo',jp:['s','e','w'],start:'high',first:'ecc',trk:'ys',minEcc:.8,dica:'Celular no chão, a uns 2 m, de lado',
  check(r){const A=S('cotovelo'),t=A[r.turn],ln=mn(S('linha'),r.s,r.e),ex=Math.max(A[r.s],A[r.e]),o=[];
   o.push(t<=90?ok('Profundidade',`${R(t)}° no fundo`):bad(t>110?25:15,'Descida curta',`cotovelo parou em ${R(t)}°`));
   if(isFinite(ln))o.push(ln>=160?ok('Alinhamento',`${R(ln)}°`):bad(ln<150?20:10,'Quadril fora da linha',`ombro, quadril e tornozelo a ${R(ln)}°`));
   o.push(ex>=155?ok('Extensão no topo',`${R(ex)}°`):bad(10,'Não estende no topo',`cotovelo em ${R(ex)}°`));
   return o}},
 barra:{nome:'Barra fixa',j:'cotM',jp:null,start:'high',first:'con',trk:'ycab',minEcc:1,dica:'Celular de frente ou de costas, com a barra no quadro',
  check(r){const A=S('cotM'),b=S('yboca')[r.turn],w=S('ypun')[r.turn],ex=Math.max(A[r.s],A[r.e]),as=Math.abs(S('cotE')[r.turn]-S('cotD')[r.turn]),o=[];
   if(!isNaN(b)&&!isNaN(w))o.push(b<w?ok('Queixo acima da barra','passou'):bad(25,'Queixo abaixo da barra','faltou subir'));
   o.push(ex>=150?ok('Extensão embaixo',`${R(ex)}°`):bad(ex<140?20:10,'Sem extensão completa',`cotovelo em ${R(ex)}°`));
   if(!isNaN(as))o.push(as<=15?ok('Simetria',`${R(as)}° de diferença`):bad(10,'Puxada assimétrica',`${R(as)}° de diferença entre os braços`));
   return o}}
};

/* ---------- textos de feedback (voz O Sábio) ---------- */
const FIX={
 'Agachamento raso':['A profundidade é o que faz o agachamento trabalhar a coxa e o glúteo inteiros. Repetição curta é estímulo pela metade.','Na próxima série, reduza cerca de 10% da carga e pare a série quando a profundidade começar a cair. Repetição curta não conta.'],
 'Tronco muito inclinado':['Quando o tronco deita, o quadril e a lombar assumem o trabalho que deveria ser da coxa.','Desça pensando em levar o quadril para baixo, não para trás. Se a inclinação aparece só no fim da série, é carga demais.'],
 'Calcanhar descolando':['Calcanhar subindo tira a base do movimento e joga a carga para a frente do joelho.','Mantenha o peso no meio do pé. Se o calcanhar sobe sempre, falta mobilidade de tornozelo, e isso precisa de um professor olhando.'],
 'Excêntrica rápida':['Descer rápido troca o músculo pelo rebote. A fase de descida é metade do estímulo da série.','Desça contando 2 segundos em todas as repetições.'],
 'Amplitude caindo na série':['A amplitude caiu ao longo da série. É o corpo encurtando o caminho quando a força acaba.','Mantenha a mesma amplitude da primeira à última repetição. Quando ela cai, a série acabou.'],
 'Extensão incompleta':['O glúteo trabalha mais justamente no final da extensão do quadril. Parar antes desperdiça a parte mais importante.','Suba até o quadril estender por completo e segure meio segundo no topo.'],
 'Canela inclinada':['Com a canela inclinada, o esforço migra do glúteo para a coxa ou para o posterior.','Ajuste a posição dos pés até a canela ficar na vertical no topo do movimento.'],
 'Sem pausa no topo':['Sem pausa, o topo vira só um ponto de passagem.','Segure meio segundo no topo, com o glúteo contraído.'],
 'Joelho flexionando demais':['Quando o joelho dobra demais, o stiff vira levantamento terra e o posterior de coxa trabalha menos.','Trave os joelhos levemente flexionados e leve o quadril para trás.'],
 'Pouca flexão de quadril':['Sem levar o quadril para trás, o posterior de coxa quase não alonga.','Leve o quadril mais para trás, com a coluna neutra, até sentir o posterior alongar.'],
 'Subida incompleta':['O bíceps faz o pico de força perto da contração completa. Parar antes deixa estímulo na mesa.','Suba até o fim, sem tirar o cotovelo do lugar.'],
 'Não estende embaixo':['Meia repetição é meio estímulo.','Estenda o cotovelo por completo embaixo em todas as repetições.'],
 'Cotovelo indo à frente':['Cotovelo avançando significa que o ombro está ajudando a subir a carga.','Mantenha o cotovelo colado ao lado do corpo.'],
 'Balanço de tronco':['Balançar o tronco é usar impulso no lugar do bíceps.','Tronco parado. Se precisa balançar, a carga está alta.'],
 'Descida curta':['Sem descer, o peitoral não alonga e a flexão vira um exercício de tríceps.','Desça até o cotovelo passar de 90°. Se não consegue, faça com o joelho apoiado.'],
 'Quadril fora da linha':['Quadril caindo ou subindo quebra a linha do corpo e sobrecarrega a lombar.','Contraia abdômen e glúteo para manter ombro, quadril e tornozelo alinhados.'],
 'Não estende no topo':['Parar antes do topo encurta a repetição.','Estenda os cotovelos por completo no topo.'],
 'Queixo abaixo da barra':['Sem passar o queixo, a parte final da puxada fica de fora.','Suba até o queixo passar a barra. Se não passa, use elástico ou o gravitron.'],
 'Sem extensão completa':['Meia barra é meio estímulo para as costas.','Desça até estender os cotovelos em todas as repetições.'],
 'Puxada assimétrica':['Um lado está puxando mais que o outro.','Puxe com os dois braços por igual. Uma assimetria grande merece um professor olhando.']
};

function feedback(){
 const ex=EX[exKey],n=reps.length;
 if(!n)return{h:'NÃO CONSEGUI CONTAR AS REPETIÇÕES',ps:['O corpo não ficou visível o bastante para medir os ângulos, ou o exercício escolhido não bate com o vídeo.','Filme de novo seguindo as dicas: de lado, corpo inteiro no quadro, celular parado.']};
 const cnt={},firstIdx={};
 reps.forEach((r,i)=>r.checks.forEach(c=>{if(c.p){cnt[c.n]=(cnt[c.n]||0)+c.p;if(!(c.n in firstIdx))firstIdx[c.n]=i}}));
 const errs=Object.keys(cnt).sort((a,b)=>cnt[b]-cnt[a]);
 const ps=[];
 const good=[];reps.forEach((r,i)=>{if(r.score>=85)good.push(i+1)});
 const vs=reps.map(r=>r.vel).filter(v=>isFinite(v));
 const loss=vs.length>=3&&vs[0]>0?(vs[0]-vs[vs.length-1])/vs[0]*100:NaN;
 if(!errs.length){
  ps.push(`As ${n} repetições saíram dentro dos critérios, sem queda de amplitude ao longo da série.`);
  if(isFinite(loss))ps.push(loss>=20?`Sua subida ficou ${R(loss)}% mais lenta da primeira para a última. A técnica segurou, mas a série terminou perto da falha.`:`A velocidade de subida caiu só ${R(Math.max(0,loss))}% ao longo da série. Ainda havia margem de carga.`);
  ps.push('Execução boa não é o fim. O que faz você evoluir a partir daqui é a progressão de carga e volume certa para o seu nível.');
  return{h:`SEU ${ex.nome.toUpperCase()} SE MANTEVE DO INÍCIO AO FIM`,ps};
 }
 const main=errs[0],repsMain=reps.map((r,i)=>r.checks.some(c=>c.n===main&&c.p)?i+1:0).filter(Boolean);
 if(good.length&&good.length<n)ps.push(good.length===1?`A repetição ${good[0]} foi bem feita.`:`As repetições ${lista(good)} foram bem feitas.`);
 else if(!good.length)ps.push('Nenhuma repetição saiu dentro de todos os critérios.');
 const det=reps.map(r=>r.checks.find(c=>c.n===main&&c.p)).filter(Boolean).map(c=>c.t);
 const fx=FIX[main]||['',''];
 ps.push(`O problema principal: ${main.toLowerCase()} em ${repsMain.length} de ${n} repetições (${det.slice(0,3).join('; ')}). ${fx[0]}`.trim());
 if(errs[1]&&FIX[errs[1]])ps.push(`Também apareceu ${errs[1].toLowerCase()}. ${FIX[errs[1]][0]}`);
 if(isFinite(loss)&&loss>=20)ps.push(`Sua subida ficou ${R(loss)}% mais lenta da primeira para a última repetição. A série terminou mais perto da falha do que parece no espelho.`);
 ps.push(fx[1]);
 const late=repsMain.every(i=>i>n/2);
 return{h:late?`${main.toUpperCase()} NO FINAL DA SÉRIE`:`${main.toUpperCase()} EM ${repsMain.length} DE ${n} REPETIÇÕES`,ps};
}
function lista(a){if(a.length===2)return a.join(' e ');const seq=a.every((v,i)=>!i||v===a[i-1]+1);return seq&&a.length>2?`${a[0]} a ${a[a.length-1]}`:a.slice(0,-1).join(', ')+' e '+a[a.length-1]}

/* ---------- detecção de repetições ---------- */
function findReps(A,start){
 const lo=pct(A,.05),hi=pct(A,.95);if(!(hi-lo>=20))return[];
 const st=v=>{const n=(v-lo)/(hi-lo);return start==='high'?n:1-n};
 const raw=[];let state=null,lastTop=0,prevEnd=0;
 for(let i=0;i<A.length;i++){const v=st(A[i]);
  if(state===null){if(v>.7){state='top';lastTop=i}continue}
  if(state==='top'){if(v>.7)lastTop=i;else if(v<.35)state='bot'}
  else if(v>.7){raw.push({s0:lastTop,e0:i,pe:prevEnd});prevEnd=i;state='top';lastTop=i}
 }
 return raw.map((r,k)=>{
  let turn=r.s0;for(let i=r.s0;i<=r.e0;i++)if(st(A[i])<st(A[turn]))turn=i;
  let sp=r.s0;for(let i=r.pe;i<=turn;i++)if(st(A[i])>st(A[sp]))sp=i;
  const lim=k+1<raw.length?raw[k+1].s0:A.length-1;
  let ep=r.e0;for(let i=turn;i<=lim;i++)if(st(A[i])>st(A[ep]))ep=i;
  const d1=Math.abs(A[sp]-A[turn]),d2=Math.abs(A[ep]-A[turn]);
  let s=sp;for(let i=turn;i>=sp;i--)if(Math.abs(A[i]-A[turn])>=.95*d1){s=i;break}
  let e=ep;for(let i=turn;i<=ep;i++)if(Math.abs(A[i]-A[turn])>=.95*d2){e=i;break}
  return{s,e,turn,rom:Math.max(d1,d2)};
 }).filter(r=>(r.e-r.s)/FPS>=.4);
}

function analyze(){
 for(const k in cache)delete cache[k];
 let sl=0,sr=0;for(const f of frames)if(f)for(const k of ['s','e','w','h','k','a']){sl+=f[IDX.l[k]].v;sr+=f[IDX.r[k]].v}
 side=sl>=sr?'l':'r';
 const ex=EX[exKey],L=[];
 for(const f of frames){if(!f)continue;const a=P(f,'a'),k=P(f,'k'),h=P(f,'h'),s=P(f,'s');if(a&&k&&h&&s)L.push(d(a,k)+d(k,h)+d(h,s))}
 const hc=+$('#alt').value||165;
 CM=L.length>5?hc*.779/pct(L,.5):0;
 reps=findReps(S(ex.j),ex.start);
 const maxRom=Math.max(0,...reps.map(r=>r.rom));
 const Yt=S(ex.trk);
 reps.forEach(r=>{
  const ph1=(r.turn-r.s)/FPS,ph2=(r.e-r.turn)/FPS;
  r.ecc=ex.first==='ecc'?ph1:ph2;r.con=ex.first==='ecc'?ph2:ph1;
  r.disp=CM?(mx(Yt,r.s,r.e)-mn(Yt,r.s,r.e))*CM:NaN;
  r.vel=CM&&r.con>0?r.disp/100/r.con:NaN;
  const c=ex.check(r);
  c.push(r.ecc>=ex.minEcc?ok('Excêntrica',`${nf(r.ecc,1)} s`):bad(10,'Excêntrica rápida',`${nf(r.ecc,1)} s de descida`));
  if(r.rom<.85*maxRom)c.push(bad(10,'Amplitude caindo na série',`${R(r.rom)}° contra ${R(maxRom)}°`));
  r.checks=c;r.score=Math.max(0,100-c.reduce((a,x)=>a+x.p,0));
 });
 const n=reps.length,vs=reps.map(r=>r.vel).filter(v=>isFinite(v));
 const fb=feedback();
 summary={n,
  nota:n?R(reps.reduce((a,r)=>a+r.score,0)/n):null,
  ecc:n?reps.reduce((a,r)=>a+r.ecc,0)/n:null,
  con:n?reps.reduce((a,r)=>a+r.con,0)/n:null,
  vel:vs.length?vs.reduce((a,b)=>a+b,0)/vs.length:null,
  loss:vs.length>=3&&vs[0]>0?(vs[0]-vs[vs.length-1])/vs[0]*100:null,
  erro:(()=>{const c={};reps.forEach(r=>r.checks.forEach(x=>{if(x.p)c[x.n]=(c[x.n]||0)+x.p}));const e=Object.keys(c).sort((a,b)=>c[b]-c[a]);return e[0]||null})(),
  fb};
}

/* ---------- desenho ---------- */
const colC=s=>s>=85?'#2ecc71':s>=65?'#f5b800':'#ff4d4f';
function draw(){
 if(!W||video.readyState<2)return;
 g.drawImage(video,0,0,W,H);
 const i=Math.min(frames.length-1,Math.round(video.currentTime*FPS)),f=frames[i];
 const lw=Math.max(2,W/320),fs=Math.max(15,R(H/26));
 if(f){
  g.lineCap='round';g.lineWidth=lw;g.strokeStyle='rgba(255,255,255,.8)';
  for(const[a,b]of EDGES){const p=pt(f,a),q=pt(f,b);if(p&&q){g.beginPath();g.moveTo(p.x,p.y);g.lineTo(q.x,q.y);g.stroke()}}
  for(const k of [0,11,12,13,14,15,16,23,24,25,26,27,28]){const p=pt(f,k);if(p){g.fillStyle='#fff';g.beginPath();g.arc(p.x,p.y,lw*1.3,0,7);g.fill()}}
  const ex=EX[exKey];
  const chains=ex.jp?[ex.jp.map(k=>P(f,k))]:[[pt(f,11),pt(f,13),pt(f,15)],[pt(f,12),pt(f,14),pt(f,16)]];
  chains.forEach((c,ci)=>{if(c.some(x=>!x))return;
   g.strokeStyle='#ff5a1f';g.lineWidth=lw*1.8;g.beginPath();g.moveTo(c[0].x,c[0].y);g.lineTo(c[1].x,c[1].y);g.lineTo(c[2].x,c[2].y);g.stroke();
   const b=c[1],a1=Math.atan2(c[0].y-b.y,c[0].x-b.x),a2=Math.atan2(c[2].y-b.y,c[2].x-b.x);let df=a2-a1;while(df>Math.PI)df-=2*Math.PI;while(df<-Math.PI)df+=2*Math.PI;
   g.lineWidth=lw;g.beginPath();g.arc(b.x,b.y,lw*9,a1,a1+df,df<0);g.stroke();
   g.fillStyle='#ff5a1f';g.beginPath();g.arc(b.x,b.y,lw*2.2,0,7);g.fill();
   const val=ex.jp?ang(c[0],c[1],c[2]):(ci?SER.cotD(f):SER.cotE(f));
   if(!isNaN(val)){g.font=`700 ${fs}px "Barlow Condensed",sans-serif`;const mid=a1+df/2,tx=b.x-Math.cos(mid)*lw*16-fs*.6,ty=b.y-Math.sin(mid)*lw*16+fs*.35;g.lineWidth=lw*1.6;g.strokeStyle='rgba(0,0,0,.75)';g.strokeText(R(val)+'°',tx,ty);g.fillStyle='#fff';g.fillText(R(val)+'°',tx,ty)}
  });
 }
 if(analysisDone){
  const done=reps.filter(r=>r.e<=i).length,ri=reps.findIndex(r=>i>=r.s&&i<=r.e),pad=fs*.6;
  g.fillStyle='rgba(0,0,0,.62)';g.fillRect(pad,pad,fs*6.2,fs*(ri>=0?3.3:2.3));
  g.fillStyle='#fff';g.font=`700 ${fs*.7}px Barlow,sans-serif`;g.fillText('REPETIÇÕES',pad*1.8,pad+fs*.95);
  g.font=`700 ${fs*1.25}px "Barlow Condensed",sans-serif`;g.fillText(String(ri>=0?ri+1:done),pad*1.8,pad+fs*2.05);
  if(ri>=0){const r=reps[ri];g.fillStyle=colC(r.score);g.font=`700 ${fs*.8}px Barlow,sans-serif`;g.fillText('nota '+r.score,pad*1.8,pad+fs*2.95);
   if(Math.abs(i-r.turn)<=FPS*.7){const fl=r.checks.filter(c=>c.p).slice(0,2);fl.forEach((c,k)=>{const y=H-pad-(fl.length-1-k)*fs*1.5;g.font=`600 ${fs*.85}px Barlow,sans-serif`;const w=g.measureText(c.n).width;g.fillStyle='rgba(229,52,58,.92)';g.fillRect(pad,y-fs*1.1,w+fs,fs*1.4);g.fillStyle='#fff';g.fillText(c.n,pad+fs*.5,y)})}}
 }
}

/* ---------- navegação ---------- */
function go(n){for(const k of [1,2,3,4])$('#s'+k).hidden=k!==n;
 if(n===3)$('#slot3').prepend(cv);if(n===4)$('#slot4').prepend(cv);
 window.scrollTo(0,0)}
document.querySelectorAll('[data-go]').forEach(b=>b.addEventListener('click',()=>go(+b.dataset.go)));
$('#go1').addEventListener('click',()=>{go(2);ensurePose().catch(()=>{})});

/* ---------- tela 2 ---------- */
function renderEx(){
 $('#exs').innerHTML=Object.entries(EX).map(([k,e])=>`<button type="button" class="chip" data-k="${k}" aria-pressed="${k===exKey}">${esc(e.nome)}</button>`).join('');
 $('#dica').textContent=EX[exKey].dica;
}
$('#exs').addEventListener('click',e=>{const b=e.target.closest('.chip');if(!b)return;exKey=b.dataset.k;renderEx()});
renderEx();
$('#file').addEventListener('change',e=>loadFile(e.target.files[0]));
function loadFile(f){
 $('#err2').textContent='';
 if(!f)return;
 if(f.type&&!f.type.startsWith('video')){$('#err2').textContent='Escolha um arquivo de vídeo.';return}
 file=f;$('#dropTxt').textContent=f.name;$('#drop').classList.add('on');$('#go2').disabled=true;
 video.src=URL.createObjectURL(f);video.load();
}
video.addEventListener('loadedmetadata',()=>{
 const s=Math.min(1,960/Math.max(video.videoWidth,video.videoHeight));
 W=cv.width=R(video.videoWidth*s);H=cv.height=R(video.videoHeight*s);
 const du=isFinite(video.duration)?video.duration:MAXT;T=Math.min(du,MAXT);
 $('#go2').disabled=false;
 if(du>MAXT)$('#err2').textContent='O vídeo tem mais de 60 s. Vou analisar só o primeiro minuto.';
});
video.addEventListener('error',()=>{$('#err2').textContent='Não consegui abrir esse vídeo. Tente outro arquivo.';$('#go2').disabled=true});
$('#go2').addEventListener('click',()=>{if(!file)return;go(3);run()});

/* ---------- processamento ---------- */
const prog=document.createElement('div');prog.className='prog';prog.innerHTML='<div style="display:flex;justify-content:space-between;gap:8px"><span id="pt">Preparando a análise</span><span id="pl" class="mut"></span></div><div class="bar"><i id="pb"></i></div>';
$('#slot3').append(prog);
function setProg(t,l,p){$('#pt').textContent=t;$('#pl').textContent=l||'';$('#pb').style.width=(p*100)+'%'}
function ensurePose(){
 if(poseReady)return poseReady;
 poseReady=(async()=>{
  if(typeof Pose==='undefined')throw new Error('modelo não carregou');
  pose=new Pose({locateFile:f=>'mp/'+f});
  pose.setOptions({modelComplexity:1,smoothLandmarks:true,enableSegmentation:false,minDetectionConfidence:.5,minTrackingConfidence:.5});
  pose.onResults(r=>{last=r.poseLandmarks?r.poseLandmarks.map(p=>({x:p.x,y:p.y,v:p.visibility==null?1:p.visibility})):null});
  await pose.initialize();
 })();
 poseReady.catch(()=>{poseReady=null});
 return poseReady;
}
function seek(t){return new Promise(res=>{let done=false;const fin=()=>{if(done)return;done=true;video.removeEventListener('seeked',fin);res()};video.addEventListener('seeked',fin);video.currentTime=t;setTimeout(fin,3000)})}
async function run(){
 if(busy)return;busy=true;analysisDone=false;saved=false;
 try{
  setProg('Carregando o analisador','',0);
  try{await video.play();video.pause()}catch(e){}
  await ensurePose();pose.reset();
  const n=Math.max(1,Math.floor(T*FPS));frames=[];reps=[];
  const t0=performance.now();
  for(let i=0;i<n;i++){
   await seek(i/FPS);last=null;await pose.send({image:video});frames.push(last);draw();
   const el=(performance.now()-t0)/1000,left=el/(i+1)*(n-i-1);
   setProg(`Analisando quadro ${i+1} de ${n}`,i>4?`faltam ~${Math.max(1,R(left))} s`:'',(i+1)/n);
  }
  analyze();analysisDone=true;
  setProg('Análise concluída','',1);
  await seek(0);draw();
  after();
 }catch(e){setProg('Não foi possível analisar neste aparelho. Tente pelo Chrome ou envie outro vídeo.','',0);console.error(e)}
 busy=false;
}

/* ---------- captura ---------- */
function digits(s){return String(s).replace(/\D/g,'')}
function uuid(){if(crypto.randomUUID)return crypto.randomUUID();return'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=crypto.getRandomValues(new Uint8Array(1))[0]&15;return(c==='x'?r:(r&3|8)).toString(16)})}
function origem(){const q=new URLSearchParams(location.search),o={};for(const k of ['utm_source','utm_medium','utm_campaign','utm_content','utm_term'])if(q.get(k))o[k]=q.get(k).slice(0,120);if(document.referrer)o.referrer=document.referrer.slice(0,200);return o}
async function sb(table,row){
 if(!C.supabaseUrl||!C.supabaseAnonKey)return;
 const r=await fetch(`${C.supabaseUrl}/rest/v1/${table}`,{method:'POST',headers:Object.assign({apikey:C.supabaseAnonKey,'Content-Type':'application/json',Prefer:'return=minimal'},C.supabaseAnonKey.startsWith('sb_')?{}:{Authorization:'Bearer '+C.supabaseAnonKey}),body:JSON.stringify(row)});
 if(!r.ok)throw new Error(table+' '+r.status);
}
$('#lead').addEventListener('submit',async e=>{
 e.preventDefault();
 const nome=$('#nome').value.trim(),zap=digits($('#zap').value);
 if(nome.length<2){$('#err3').textContent='Escreva seu nome.';$('#nome').focus();return}
 if(zap.length<10||zap.length>13){$('#err3').textContent='Confira o WhatsApp com DDD.';$('#zap').focus();return}
 $('#err3').textContent='';$('#go3').disabled=true;
 leadId=uuid();
 try{await sb('leads',{id:leadId,nome:nome.slice(0,80),whatsapp:zap,exercicio:EX[exKey].nome,altura_cm:+$('#alt').value||null,origem:origem()})}catch(err){console.error(err)}
 leadDone=true;$('#lead').hidden=true;
 after();
});
function after(){
 if(leadDone&&!analysisDone){$('#wait').hidden=false;$('#h3').textContent='RECEBIDO. FALTA POUCO.';$('#p3').textContent='Assim que o vídeo terminar de ser analisado, o resultado aparece aqui.'}
 if(!(leadDone&&analysisDone))return;
 if(!saved){saved=true;
  sb('analises',{lead_id:leadId,exercicio:EX[exKey].nome,repeticoes:summary.n,nota:summary.nota,
   descida_media_s:summary.ecc!=null?+summary.ecc.toFixed(2):null,subida_media_s:summary.con!=null?+summary.con.toFixed(2):null,
   velocidade_media:summary.vel!=null?+summary.vel.toFixed(3):null,queda_velocidade:summary.loss!=null?+summary.loss.toFixed(1):null,
   erro_principal:summary.erro,
   detalhes:{reps:reps.map(r=>({nota:r.score,descida:+r.ecc.toFixed(2),subida:+r.con.toFixed(2),erros:r.checks.filter(c=>c.p).map(c=>c.n+': '+c.t)})),feedback:summary.fb}
  }).catch(err=>console.error(err));
 }
 showResult();
}

/* ---------- resultado ---------- */
function showResult(){
 const ex=EX[exKey],s=summary,col=v=>colC(v);
 $('#r_ex').textContent=ex.nome;$('#r_n').textContent=s.n?`${s.n} repetiç${s.n>1?'ões':'ão'}`:'';
 $('#r_ok').hidden=!s.n;$('#r_figs').hidden=!s.n;$('#ctrls').hidden=!s.n;$('#exp').hidden=!s.n;
 if(s.n){
  $('#r_score').textContent=s.nota;$('#r_score').style.color=col(s.nota);
  const F=[[`${nf(s.ecc,1)} s`,'descida média'],[`${nf(s.con,1)} s`,'subida média'],[s.vel!=null?`${nf(s.vel,2)} m/s`:'sem dado','velocidade de subida'],[s.loss!=null?`${s.loss>0?'-':''}${R(Math.abs(s.loss))}%`:'sem dado','velocidade da 1ª à última',s.loss!=null&&s.loss>=20?'#ff4d4f':null]];
  $('#r_figs').innerHTML=F.map(([v,l,c])=>`<div class="fig"><b${c?` style="color:${c}"`:''}>${esc(v)}</b><span>${esc(l)}</span></div>`).join('');
  $('#r_reps').innerHTML='<h2 style="font-size:24px;margin-bottom:6px">Repetição por repetição</h2>'+reps.map((r,i)=>{const fl=r.checks.filter(c=>c.p);return `<div class="rep" data-i="${i}"><div class="l"><span class="n">Rep ${i+1}</span><div class="t"><i style="width:${r.score}%;background:${col(r.score)}"></i></div><span class="s" style="color:${col(r.score)}">${r.score}</span></div>${fl.length?`<span class="f">${esc(fl.map(c=>`${c.n}: ${c.t}`).join(' · '))}</span>`:''}</div>`}).join('');
 }else $('#r_reps').innerHTML='';
 $('#r_fb').innerHTML=`<h2>${esc(s.fb.h)}</h2>`+s.fb.ps.map(p=>`<p>${esc(p)}</p>`).join('');
 const msg=s.n?`Oi! Fiz a análise do ${ex.nome.toLowerCase()} no site e tirei nota ${s.nota}${s.erro?`. O ponto principal foi ${s.erro.toLowerCase()}`:''}. Quero ajustar meu treino.`:`Oi! Tentei a análise do ${ex.nome.toLowerCase()} no site e quero ajuda com meu treino.`;
 $('#zapBtn').href=`https://wa.me/${C.whatsapp||''}?text=${encodeURIComponent(msg)}`;
 go(4);video.currentTime=0;
}
$('#r_reps').addEventListener('click',e=>{const el=e.target.closest('.rep');if(!el)return;const r=reps[+el.dataset.i];video.pause();video.currentTime=r.s/FPS;$('#slot4').scrollIntoView({behavior:'smooth',block:'center'})});
function loop(){draw();if(!video.paused&&!video.ended)requestAnimationFrame(loop)}
video.addEventListener('play',()=>{if(!busy)requestAnimationFrame(loop);$('#play').textContent='Pausar'});
video.addEventListener('pause',()=>{$('#play').textContent='Reproduzir'});
video.addEventListener('seeked',()=>{if(!busy)draw()});
video.addEventListener('timeupdate',()=>{if(!busy&&video.currentTime>=T&&!video.paused)video.pause()});
$('#play').addEventListener('click',()=>{if(video.paused){video.playbackRate=1;if(video.currentTime>=T-.05)video.currentTime=0;video.play().catch(()=>{})}else video.pause()});
$('#slow').addEventListener('click',()=>{video.playbackRate=.35;if(video.currentTime>=T-.05)video.currentTime=0;video.play().catch(()=>{})});
$('#again').addEventListener('click',()=>{video.pause();file=null;$('#file').value='';$('#dropTxt').textContent='Escolher vídeo da galeria';$('#drop').classList.remove('on');$('#go2').disabled=true;analysisDone=false;go(2)});

/* ---------- vídeo com análise ---------- */
let recUrl=null;
$('#exp').addEventListener('click',async()=>{
 const b=$('#exp');
 if(recUrl){const a=document.createElement('a');a.href=recUrl;a.download=`analise-${exKey}.${recUrl.ext}`;a.click();return}
 const mime=['video/mp4;codecs=avc1','video/mp4','video/webm;codecs=vp9','video/webm'].find(m=>window.MediaRecorder&&MediaRecorder.isTypeSupported(m));
 if(!mime||!cv.captureStream){$('#r_msg').textContent='Este navegador não grava o vídeo da análise. Tente pelo Chrome.';return}
 b.disabled=true;b.textContent='Gerando o vídeo (toca uma vez)';
 try{
  const rec=new MediaRecorder(cv.captureStream(30),{mimeType:mime,videoBitsPerSecond:5e6}),ch=[];
  rec.ondataavailable=e=>{if(e.data.size)ch.push(e.data)};
  const stopped=new Promise(r=>rec.onstop=r);
  video.pause();await seek(0);draw();video.playbackRate=1;
  rec.start(200);await video.play();
  await new Promise(r=>{const h=()=>{if(video.ended||video.currentTime>=T-.05){video.removeEventListener('timeupdate',h);video.removeEventListener('ended',h);r()}};video.addEventListener('timeupdate',h);video.addEventListener('ended',h)});
  video.pause();await new Promise(r=>setTimeout(r,150));rec.stop();await stopped;
  const blob=new Blob(ch,{type:mime.split(';')[0]});
  recUrl=URL.createObjectURL(blob);recUrl=Object.assign(new String(recUrl),{ext:mime.includes('mp4')?'mp4':'webm'});
  b.disabled=false;b.textContent='Baixar o vídeo com a análise';
  const a=document.createElement('a');a.href=recUrl;a.download=`analise-${exKey}.${recUrl.ext}`;a.click();
 }catch(e){b.disabled=false;b.textContent='Baixar o vídeo com a análise';$('#r_msg').textContent='Não foi possível gerar o vídeo neste aparelho.'}
});

})();
