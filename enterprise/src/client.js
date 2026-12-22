/* ---------- client ---------- */
const API="/e-api";let rollCount=0;
const RM=matchMedia('(prefers-reduced-motion: reduce)').matches;
let es=null,myId='',room='',tok='',myName='',curM=null,modal=null,tc=null,boardBuilt=false,rnSeen=null,errSeq=null,decKey='',uiHold=0,decTimer=null;
const dpos=[],target=[],tAnim=[],shown=[],prevCash=[];
const GN={dblue:'deep blue',lblue:'light blue',station:'railroads',util:'utilities'};
const ownerOf=(m,i)=>m.o[i]==='x'?-1:+m.o[i],hsOf=(m,i)=>+m.h[i],mgOf=(m,i)=>+m.mg[i];
const meIdx=m=>m.pl.findIndex(p=>p[0]===myId);
const mkOf=(m,i)=>MARKERS[m.pl[i][7]];
const houseU=h=>h===5?'<u class="H"></u>':'<u></u>'.repeat(h);
// every action carries a rising number: the server ignores one it has already seen (double taps, retries)
let seq=Date.now();
const amOwner=()=>!!curM&&curM.own===myId;
function act(o){if(!room||!tok)return;o.q=++seq;fetch(API+'/act?room='+room+'&tok='+encodeURIComponent(tok),{method:'POST',body:JSON.stringify(o),keepalive:true}).catch(()=>{})}
function toast(t){const e=$('toast');e.textContent=t;e.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>e.classList.remove('on'),3200)}
function showScr(id){['menu','lobby'].forEach(k=>$(k).style.display=k===id?'grid':'none');$('game').style.display=id==='game'?'grid':'none'}
/* ----- connection: seat token in sessionStorage, reconnect with backoff ----- */
const cleanName=s=>s.replace(/[^\p{L}\p{N} ]/gu,'').replace(/\s+/g,' ').trim().slice(0,12);
const sessGet=()=>{try{return JSON.parse(sessionStorage.me||'null')}catch(e){return null}};
const sessSet=o=>{try{sessionStorage.me=JSON.stringify(o)}catch(e){}};
const sessClear=()=>{try{sessionStorage.removeItem('me');sessionStorage.removeItem('eg')}catch(e){}};
let retry=0,leaving=false;
function showRc(t,s){$('rct').textContent=t;$('rcs').textContent=s||'';$('rcov').classList.add('on')}
function hideRc(){$('rcov').classList.remove('on')}
function home(msg){leaving=true;if(es)es.close();es=null;sessClear();if(msg)alert(msg);location.href=location.pathname}
function leaveGame(){leaving=true;act({a:'bye'});sessClear();setTimeout(()=>location.href=location.pathname,200)}
function connect(host,code,resume){
  if(!resume){myName=cleanName($('nm').value)||'Player';localStorage.tname=myName;$('nm').value=myName;
    if(!host&&!/^[A-Za-z]{4}$/.test(code||'')){$('msg0').textContent='Enter the 4 letter room code';return}}
  if(es)es.close();
  const q=resume?'room='+resume.room+'&tok='+encodeURIComponent(resume.tok):(host?'create=1':'room='+encodeURIComponent(code.toUpperCase()))+'&name='+encodeURIComponent(myName)+'&av='+PROF.av;
  es=new EventSource(API+'/stream?'+q);
  es.onmessage=e=>{let m;try{m=JSON.parse(e.data)}catch(_){return}onMsg(m)};
  es.onerror=()=>{if(es)es.close();es=null;if(leaving)return;if(!sessGet()){$('msg0').textContent='Could not connect, try again';hideRc();return}reconnect()}}
function reconnect(){const s=sessGet();if(!s){home();return}
  showRc('Reconnecting…','Hold on, getting your seat back');
  const d=Math.min(8000,1000*2**retry++);clearTimeout(reconnect.t);reconnect.t=setTimeout(()=>connect(false,s.room,s),d)}
function onMsg(m){
  if(m.err){if(es)es.close();es=null;if(m.err==='Seat expired'){home('Your seat has expired: the game went on without you');return}hideRc();sessClear();$('msg0').textContent=m.err;return}
  if(m.hello){myId=m.hello.id;room=m.hello.room;tok=m.hello.tok;retry=0;hideRc();
    sessSet({room,tok,name:myName});$('hcode').textContent=room;return}
  if(m.ev==='kicked'){home('You were removed from the room');return}
  if(m.ph){if(m.g!=='tycoon'){es.close();es=null;room='';$('msg0').textContent='That code is not a Mayank Enterprise room';showScr('menu');return}mrender(m)}}

/* ----- lobby ----- */
const shareURL=()=>location.origin+location.pathname+'?room='+room;
function copyText(t){const done=()=>toast('Link copied');if(navigator.clipboard&&isSecureContext)navigator.clipboard.writeText(t).then(done,()=>fallback());else fallback();
  function fallback(){const a=document.createElement('textarea');a.value=t;document.body.appendChild(a);a.select();try{document.execCommand('copy');done()}catch(e){toast(t)}a.remove()}}
$('lcopy').onclick=()=>copyText(shareURL());
$('lsh').onclick=()=>{if(navigator.share)navigator.share({title:'Mayank Enterprise',text:'Join my Mayank Enterprise game! Room '+room,url:shareURL()}).catch(()=>{});else copyText(shareURL())};
if(!navigator.share)$('lsh').style.display='none';
document.querySelectorAll('.lrules [data-k]').forEach(el=>el.onchange=()=>{if(!amOwner())return;const k=el.dataset.k,v=el.type==='checkbox'?(el.checked?1:0):+el.value;act({a:'cfg',k,v})});
function drawLobby(m){
  $('lcode').textContent=room;const cf=m.cfg||{};
  document.querySelectorAll('.lrules [data-k]').forEach(el=>{const v=cf[el.dataset.k];if(v===undefined)return;if(el.type==='checkbox')el.checked=!!v;else el.value=String(v);el.disabled=!amOwner()});
  $('lrnote').textContent=amOwner()?'(you choose)':'(set by the room owner)';const own=m.pl.find(p=>p[0]===m.own)||m.pl[0];
  $('lrows').innerHTML=m.pl.map((p,i)=>`<div class="srow" style="--pc:${COLORS[i]}"><div class="snum">${i+1}</div><div class="lname"><span class="av">${AVATARS[p[12]]||''}</span> ${esc(p[1])}${p[0]===myId?' (you)':''}${p[0]===m.own?' 👑':''}${p[9]?' <small>(offline)</small>':''}</div>${amOwner()&&p[0]!==myId?`<button class="lkick" data-kick="${i}" aria-label="Remove ${esc(p[1])}">✕</button>`:''}${p[0]===myId?`<div class="mk">${MARKERS.map((mk,k)=>{const taken=m.pl.some((q,j)=>j!==i&&q[7]===k);return `<button class="mkb ${p[7]===k?'sel':''} ${taken?'tk':''}" data-m="${k}">${mk}</button>`}).join('')}</div>`:`<div class="disc" style="--pc:${COLORS[i]}">${MARKERS[p[7]]}</div>`}</div>`).join('');
  $('lstart').style.display=amOwner()?'':'none';$('lstart').disabled=m.pl.length<2;
  $('lwait').innerHTML=amOwner()?m.pl.length+'/6 players'+(m.pl.length<2?' · need at least 2':' · ready when you are'):'<span class="dot"></span> Waiting for <b>'+esc(own[1])+'</b> to start the game ('+m.pl.length+'/6)';
  $('lwait').classList.toggle('guest',!amOwner())}
$('lrows').onclick=e=>{const b=e.target.closest('.mkb');if(b)act({a:'mk',k:+b.dataset.m});const k=e.target.closest('.lkick');if(k&&amOwner())act({a:'kick',i:+k.dataset.kick})};
$('lstart').onclick=()=>{if(amOwner())act({a:'start'})};
$('create').onclick=()=>connect(true);$('join').onclick=()=>connect(false,$('jc').value);
$('jc').addEventListener('keydown',e=>{if(e.key==='Enter')$('join').click()});
$('nm').value=localStorage.tname||'';
{const qr=new URLSearchParams(location.search).get('room');if(qr)$('jc').value=qr.replace(/[^A-Za-z]/g,'').toUpperCase().slice(0,4)}
$('lleave').onclick=$('gleave').onclick=$('rcleave').onclick=()=>{if($('game').style.display!=='none'&&!confirm('Leave this game?'))return;leaveGame()};
async function loadRooms(){if($('menu').style.display==='none')return;
  try{const L=await(await fetch(API+'/rooms?g=tycoon')).json(),b=$('rooms');b.textContent='';
    if(!L.length){b.textContent='no open rooms yet, create one!';return}
    L.forEach(q=>{const k=document.createElement('button');k.className='btn';k.textContent=q.c+'   '+q.h+'   '+q.n+'/'+q.m;k.onclick=()=>connect(false,q.c);b.appendChild(k)})}catch(e){}}
setInterval(loadRooms,3000);loadRooms();

/* ----- board ----- */
function gridPos(i){if(i<=10)return[11-i,11];if(i<=20)return[1,11-(i-10)];if(i<=30)return[1+(i-20),1];return[11,1+(i-30)]}
const sideOf=i=>i%10===0?'corner':i<10?'bot':i<20?'lef':i<30?'top':'rig';
const U0=k=>k===1?0:k===11?10.55:1.55+(k-2),UW=k=>k===1||k===11?1.55:1;
// token k of n sharing tile pos: a small grid inside the tile (percent of board)
function tokPos(pos,k,n){const [c,r]=gridPos(pos),w=UW(c),h=UW(r),cols=n<2?1:n<5?2:3,rows=Math.ceil(n/cols),cw=w/cols,ch=h/rows,
  s=Math.min(cw,ch,.8)*.84,cx=U0(c)+cw*(k%cols+.5),cy=U0(r)+ch*(Math.floor(k/cols)+.5),P=v=>v/12.1*100;
  return{x:P(cx),y:P(cy),s:P(s)}}
const SN={'Mediterranean Avenue':'Medit. Ave.','Connecticut Avenue':'Conn. Ave.','St. Charles Place':'St. Charles','Electric Company':'Electric Co.','Pennsylvania Railroad':'Penn. RR',
  'St. James Place':'St. James','Tennessee Avenue':'Tenn. Ave.','Marvin Gardens':'Marvin Gdns','North Carolina Avenue':'N. Carolina','Pennsylvania Avenue':'Penn. Ave.','Community Chest':'Comm. Chest'};
const bn=t=>SN[t.name]||t.name.replace(' Avenue',' Ave.').replace(' Railroad',' RR');
const isMob=()=>matchMedia('(max-width:900px) and (orientation:portrait)').matches;
let mobMode=null;
function layout(){if(!boardBuilt)return;const mob=isMob();
  $('board').classList.toggle('sm',$('boardwrap').offsetWidth<560);
  if(mob!==mobMode){mobMode=mob;if(mob)$('mbar').appendChild($('actions'));else $('feed').before($('actions'))}}
addEventListener('resize',()=>{if(!boardBuilt||!curM)return;layout();renderPanels(curM);renderTokens()});
function buildBoard(){
  const bd=$('board');bd.innerHTML='';
  T.forEach(t=>{
    const [c,r]=gridPos(t.i),el=document.createElement('div'),sd=sideOf(t.i);
    el.className='t '+sd;el.id='t'+t.i;el.title=t.name;el.style.gridColumn=c;el.style.gridRow=r;
    if(t.group&&t.type==='prop')
      el.innerHTML=`<div class="band" style="background:${GCOL[t.group]}"></div><div class="tb"><div class="tn">${bn(t)}</div><div class="tp">${fmt(t.price)}</div></div><div class="own"></div>`;
    else if(t.group)
      el.innerHTML=`<div class="tb"><div class="ti">${t.ico}</div><div class="tn">${bn(t)}</div><div class="tp">${fmt(t.price)}</div></div><div class="own"></div>`;
    else el.innerHTML=`<div class="tb"><div class="ti">${t.ico}</div><div class="tn">${bn(t)}</div>${t.amt?`<div class="tp">${fmt(t.amt)}</div>`:''}</div>`;
    bd.appendChild(el)});
  const ce=document.createElement('div');ce.className='center';
  ce.innerHTML=`<div class="logo">MAYANK ENTERPRISE</div><div class="turn" id="turn"></div><div id="tmr" aria-live="off"></div>
   <div class="dice" id="dice">${[0,1].map(k=>`<div class="cube" id="cube${k}">${cubeFaces()}</div>`).join('')}</div>
   <div id="msg"></div><div id="actions"></div><div id="feed"></div>`;
  bd.appendChild(ce);setCube(0,1,true);setCube(1,1,true);boardBuilt=true;mobMode=null;layout()}
function renderBoard(m){
  T.forEach(t=>{const el=$('t'+t.i);if(!t.group)return;const o=ownerOf(m,t.i);
    el.style.setProperty('--oc',o>=0?COLORS[o]:'transparent');el.classList.toggle('owned',o>=0);
    let om=el.querySelector('.om');if(o>=0){if(!om){om=document.createElement('b');om.className='om';el.appendChild(om)}om.textContent=mkOf(m,o);om.title='Owned by '+m.pl[o][1]}else if(om)om.remove();
    if(t.type==='prop')el.querySelector('.band').innerHTML=houseU(hsOf(m,t.i));
    el.classList.toggle('mgd',!!mgOf(m,t.i))});
  document.querySelectorAll('.t.savt').forEach(x=>x.classList.remove('savt'));{const me=meIdx(m),d=me>=0&&m.pl[me][10];if(d&&!d[2])$('t'+d[1]).classList.add('savt')}
  const fp=$('t20');let pt=fp.querySelector('.pot');if(m.cfg&&m.cfg.jp){if(!pt){pt=document.createElement('div');pt.className='pot';fp.appendChild(pt)}pt.textContent='pot '+fmt(m.pot||0);pt.title='Free Parking jackpot'}else if(pt)pt.remove();
  $('boardwrap').style.setProperty('--ring',COLORS[m.ti]);boardExtras(m)}
function handHTML(m,i){const p=m.pl[i];
  return T.filter(t=>ownerOf(m,t.i)===i).map(t=>`<div class="mc" data-i="${t.i}" style="--g:${GCOL[t.group]};${mgOf(m,t.i)?'opacity:.4':''}"><i></i><b>${t.name}</b><s>${houseU(hsOf(m,t.i))}</s></div>`).join('')
    +Array.from({length:p[5]},()=>'<div class="mc jc"><i style="background:#92400e"></i><b>GET OUT OF JAIL</b><s></s></div>').join('')
    +(p[11]?p[11].split(','):[]).map(k=>`<div class="mc pwc" title="${PWN[k]}"><i></i><b>${PWN[k].toUpperCase()}</b><s></s></div>`).join('')}
function panelHTML(m,i){const p=m.pl[i],cur=m.ph==='run'&&i===m.ti,out=!p[6],cards=handHTML(m,i),afk=p[8]&&!out;
  const st=[out?'BANKRUPT':cur?'ON TURN':'',p[4]&&!out?'IN JAIL':'',afk?'AFK':'',p[9]&&!out?'OFFLINE':''].filter(Boolean).join(' · '),disc=`<div class="disc">${mkOf(m,i)}</div>`;
  return `<div class="pp ${cur?'act':''} ${out?'out':''}" id="pp${i}" style="--pc:${COLORS[i]}">
    <div class="ph">${cur&&m.tt?`<div class="ring">${disc}</div>`:disc}<div><div class="pn"><span class="av">${AVATARS[p[12]]||''}</span> ${esc(p[1])}${p[0]===myId?' (you)':''}${m.my&&m.my.pi===i?' <b class="mayb" title="Mayor">🏛️</b>':''}${m.ach&&m.ach[i].length?` <small class="achc" title="Achievements">🏆${m.ach[i].length}</small>`:''}</div><div class="cash" id="cash${i}">${fmt(shown[i]!==undefined?shown[i]:p[3])}</div>${out?'':`<div class="nw">worth ${fmt(m.db[i].nw)}${p[10]?` · 🏦 ${fmt(p[10][0])}${p[10][2]?' ✓':''}`:''}</div>`}</div>
    <div class="st">${st}</div>${afk&&amOwner()&&p[0]!==myId?`<button class="kick" data-k="${i}">remove</button>`:''}</div><div class="hand">${cards}</div></div>`}
function renderPanels(m){const L=isMob()?m.pl.length:Math.ceil(m.pl.length/2),ix=m.pl.map((_,i)=>i);
  $('colL').innerHTML=ix.slice(0,L).map(i=>panelHTML(m,i)).join('');$('colR').innerHTML=ix.slice(L).map(i=>panelHTML(m,i)).join('')}
// coins fly from payer to receiver (or to/from the bank in the board centre)
function ptOf(i){const e=i<0?document.querySelector('#board .center'):$('pp'+i);if(!e)return null;const r=e.getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+Math.min(r.height/2,40)}}
function coinFly(f,t,amt){if(RM)return;const a=ptOf(f),b=ptOf(t);if(!a||!b)return;const n=Math.min(7,2+Math.ceil(amt/150));
  for(let k=0;k<n;k++){const c=document.createElement('div');c.className='coin';c.style.left=a.x+'px';c.style.top=a.y+'px';document.body.appendChild(c);
    setTimeout(()=>{c.style.transform=`translate(${b.x-a.x}px,${b.y-a.y}px) scale(.7)`;c.style.opacity='.15'},40+k*80);setTimeout(()=>c.remove(),900+k*80)}}
function coinsFor(m,ds){const L=ds.filter(x=>x.d<0),W=ds.filter(x=>x.d>0),used=new Set();
  L.forEach(l=>{const w=W.find(x=>!used.has(x.i)&&x.d===-l.d);if(w){used.add(w.i);coinFly(l.i,w.i,w.d)}else coinFly(l.i,-1,-l.d)});
  W.forEach(w=>{if(!used.has(w.i))coinFly(-1,w.i,w.d)})}
function cashFx(m){const ds=[];m.pl.forEach((p,i)=>{if(prevCash[i]!==undefined&&p[3]!==prevCash[i])ds.push({i,d:p[3]-prevCash[i]})});
  if(ds.length)setTimeout(()=>coinsFor(m,ds),Math.max(0,uiHold-Date.now()));
  m.pl.forEach((p,i)=>{const c=p[3];
  if(prevCash[i]===undefined){prevCash[i]=c;shown[i]=c;return}
  if(c===prevCash[i])return;const d=c-prevCash[i];prevCash[i]=c;
  const el=$('pp'+i);if(el){const r=el.getBoundingClientRect(),f=document.createElement('div');f.className='fl '+(d>0?'up':'dn');f.textContent=(d>0?'+':'−')+fmt(Math.abs(d));f.style.left=(r.right-90)+'px';f.style.top=(r.top+12)+'px';document.body.appendChild(f);setTimeout(()=>f.remove(),1400)}
  const from=shown[i],t0=performance.now();
  (function st(t){const k=Math.min(1,(t-t0)/650);shown[i]=from+(c-from)*k;const e=$('cash'+i);if(e)e.textContent=fmt(shown[i]);if(k<1)requestAnimationFrame(st)})(t0)})}
function renderTokens(){const m=curM,layer=$('tokens'),groups={};
  m.pl.forEach((p,i)=>{if(p[6])(groups[dpos[i]]=groups[dpos[i]]||[]).push(i)});
  m.pl.forEach((p,i)=>{let el=$('tk'+i);
    if(!p[6]){if(el)el.remove();return}
    if(!el){el=document.createElement('div');el.id='tk'+i;el.className='token';el.style.setProperty('--pc',COLORS[i]);el.innerHTML=`<span>${mkOf(m,i)}</span>`;layer.appendChild(el)}
    const g=groups[dpos[i]],q=tokPos(dpos[i],g.indexOf(i),g.length);
    el.style.left=q.x+'%';el.style.top=q.y+'%';el.style.width=el.style.height=q.s+'%';el.style.setProperty('--ts','calc(var(--b) * '+(q.s/100).toFixed(4)+')');el.classList.toggle('on',m.ph==='run'&&i===m.ti)})}
async function animTok(i){if(tAnim[i])return;tAnim[i]=true;
  while(dpos[i]!==target[i]){const w=uiHold-Date.now();if(w>0)await sleep(w);
    const d=(target[i]-dpos[i]+40)%40;
    if(d>12||RM)dpos[i]=target[i];else{dpos[i]=(dpos[i]+1)%40;sfx('tick')}
    renderTokens();const e=$('tk'+i);if(e){e.classList.remove('hop');void e.offsetWidth;e.classList.add('hop')}
    await sleep(175)}
  tAnim[i]=false;const tl=$('t'+dpos[i]);if(tl&&!RM){tl.classList.remove('land');void tl.offsetWidth;tl.classList.add('land');setTimeout(()=>tl.classList.remove('land'),1300)}}
function syncTokens(m){m.pl.forEach((p,i)=>{target[i]=p[2];if(dpos[i]===undefined)dpos[i]=p[2]});renderTokens();m.pl.forEach((p,i)=>{if(dpos[i]!==target[i])animTok(i)})}

/* ----- event cards (non-blocking, queued) ----- */
const evq=[];let evBusy=false;
function evPush(html,auto,delay,snd){if(evq.length>4)evq.shift();evq.push([html,auto,delay,snd]);if(!evBusy)evRun()}
async function evRun(){evBusy=true;
  while(evq.length){const [h,auto,delay,snd]=evq.shift();if(delay)await sleep(delay);
    const el=$('ev');el.innerHTML='<div class="cardwrap">'+h+'</div>';const c=el.querySelector('.card');
    const bar=document.createElement('div');bar.className='tm';bar.style.animationDuration=auto+'ms';c.appendChild(bar);
    el.classList.add('on');sfx(snd||'card');await sleep(auto);el.classList.remove('on');await sleep(150)}
  evBusy=false}
function evHTML(m,e){const nm=i=>esc(m.pl[i][1]),pm=i=>mkOf(m,i)+' '+nm(i);
  switch(e.k){
  case'go':return[eventHTML('🏁','Passed GO',pm(e.p)+' collects salary',200,'good'),1500,'coin'];
  case'rent':return[eventHTML('💸','Rent due',pm(e.p)+' pays '+pm(e.o)+'<br>for '+esc(T[e.s].name),e.a,'bad'),2300,'lose'];
  case'tax':return[eventHTML('🧾',T[e.s].name,pm(e.p)+' must pay the taxman',e.a,'bad'),2000,'lose'];
  case'card':return[cardHTML({k:e.d==='h'?'chance':'fund',txt:e.t}),3400,'card'];
  case'jail':return[eventHTML('🚔','Jail!',pm(e.p)+' is behind bars',null,'bad'),1900,'jail'];
  case'free':return[eventHTML('🗝️','Free at last!',pm(e.p)+' is out of jail',null,'good'),1600,'coin'];
  case'sold':return[eventHTML('🏷️','SOLD!',esc(T[e.s].name)+' now belongs to<br>'+pm(e.p)+'<br>for '+fmt(e.a),null,'gold'),1800,'buy'];
  case'set':return[eventHTML('⭐','Colour set complete!',pm(e.p)+' can now build houses',null,'gold'),1900,'buy'];
  case'bk':return[eventHTML('💀','Bankrupt!',pm(e.p)+' is out of the game'+(e.to>=0?'<br>Assets go to '+pm(e.to):'<br>Assets return to the bank'),null,'bad'),3000,'jail'];
  case'pw':return[eventHTML('🛡️','Rent waived!',pm(e.p)+' uses a Rent Waiver',e.a,'good'),1900,'coin'];
  case'grab':return[eventHTML('🃏','Property Grab!',pm(e.p)+' takes<br>'+esc(T[e.s].name)+'<br>from '+pm(e.o),null,'gold'),2400,'buy'];
  case'sav':return[eventHTML('🏦','Savings matured',pm(e.p)+' claims savings with 25% interest',e.a,'good'),1900,'coin'];
  case'pot':return[eventHTML('🅿️','Jackpot!',pm(e.p)+' scoops the Free Parking pot',e.a,'good'),2000,'coin'];
  case'trade':return[eventHTML('🤝','Trade done',pm(e.f)+' and '+pm(e.t)+' made a deal',null,'gold'),1800,'coin']}
  return evHTML2(m,e)}

/* ----- centre panel ----- */
function trText(m,T2){const L=(c,p)=>[c?fmt(c):'',...p.map(s=>T[s].name)].filter(Boolean).join(', ')||'nothing';return esc(m.pl[T2.f][1])+' gives: '+L(T2.gc,T2.gp)+' | wants: '+L(T2.rc,T2.rp)}
function renderCenter(m){const me=meIdx(m),P=m.pl[m.ti],mine=me===m.ti,box=$('actions');box.innerHTML='';
  $('turn').innerHTML=`<div class="disc" style="--pc:${COLORS[m.ti]}">${mkOf(m,m.ti)}</div><span>${mine?'Your turn':esc(P[1])+"'s turn"}</span>`;
  let msg='';
  const B=(label,fn,pri,dis)=>{const b=document.createElement('button');b.className='btn'+(pri?' pri':'');b.textContent=label;b.onclick=fn;if(pri)b.dataset.p=1;b.disabled=!!dis;box.appendChild(b);return b};
  const st=m.st;
  if(st==='roll'){if(mine){B(P[4]?'Roll for doubles':'Roll dice',()=>act({a:'roll'}),1);if(P[4]){B('Pay $50',()=>act({a:'jpay'}),0,P[3]<50);if(P[5])B('Use free card',()=>act({a:'jcard'}))}msg=P[4]?'In jail':'Your move'}else msg=esc(P[1])+' is about to roll'}
  else if(st==='end'){if(mine){B('End turn',()=>act({a:'end'}),1).classList.add('glow');msg='Anything else?'}else msg=esc(P[1])+' is finishing the turn'}
  else if(st==='debt'){const d=m.debt;msg=esc(m.pl[d.pi][1])+' owes '+fmt(d.amt)+(d.to>=0?' to '+esc(m.pl[d.to][1]):' to the bank');
    if(me===d.pi){B('Declare bankruptcy',()=>act({a:'bk'}));msg+=' — mortgage or sell via Manage'}}
  else if(st==='waive'&&m.wv){const w=m.wv;msg=esc(m.pl[w.pi][1])+' owes '+fmt(w.amt)+' rent to '+esc(m.pl[w.to][1]);
    if(me===w.pi){B('🛡️ Use Rent Waiver (save '+fmt(w.amt)+')',()=>act({a:'wvuse'}),1).classList.add('glow');B('Pay '+fmt(w.amt),()=>act({a:'wvpay'}));msg+=' — you hold a Rent Waiver'}}
  else if(st==='lucky'&&m.dc){const c=m.dc;msg=esc(P[1])+' rolled '+c.a.join('+')+(c.b?' then '+c.b.join('+'):'')+' · 🎲 Lucky Dice';
    if(mine){if(!c.b){B('Keep '+c.a.join('+'),()=>act({a:'lkeep'}),1);B('🎲 Reroll',()=>act({a:'lre'})).classList.add('glow')}
      else{B('Use '+c.a.join('+')+' = '+(c.a[0]+c.a[1]),()=>act({a:'luse',i:0}),1);B('Use '+c.b.join('+')+' = '+(c.b[0]+c.b[1]),()=>act({a:'luse',i:1}),1)}}}
  else if(st==='buy')msg=esc(P[1])+' is deciding to buy';
  else if(st==='auction')msg='Auction in progress';
  if(m.tr){const T2=m.tr;msg=trText(m,T2)+'<span id="trleft"></span>';
    if(T2.t===me||T2.f===me)B('View offer',()=>{modal='offer';drawOffer()});
    if(T2.t===me){B('Accept',()=>act({a:'tacc'}),1);B('Decline',()=>act({a:'tdec'}))}else if(T2.f===me)B('Cancel offer',()=>act({a:'tcan'}))}
  if(mine&&(st==='roll'||st==='end')&&!m.tr&&!m.auc){const d=P[10];
    if(m.cfg&&m.cfg.sav){const b=B(d&&d[2]?'🏦 Claim '+fmt(Math.round(d[0]*1.25)):'🏦 Savings',()=>{modal='bank';drawBank()});if(d&&d[2])b.classList.add('glow')}
    if((P[11]||'').includes('pg'))B('🃏 Grab a property',()=>{modal='grab';drawGrab()})}
  mayorButtons(m,B,me,mine);
  if(me>=0&&m.pl[me][6]){B('Manage',()=>{modal='manage';mgDraw()});B('Trade',()=>openTrade(),0,m.tr||m.auc||m.pl.filter(p=>p[6]).length<2)}
  $('msg').innerHTML=msg;
  $('feed').innerHTML=m.log.slice(-5).map(l=>`<div>${esc(l)}</div>`).join('')}

/* ----- decision overlay: buy / auction / winner ----- */
function renderDecide(m){
  if(Date.now()<uiHold){clearTimeout(decTimer);decTimer=setTimeout(()=>renderDecide(curM),uiHold-Date.now()+30);return}
  const el=$('decide'),ban=$('dban'),me=meIdx(m),P=m.pl[m.ti];let key='';
  if(m.ph==='over')key='win';else if(m.st==='buy')key=(me===m.ti?'buy':'watch')+P[2]+'_'+m.ti;else if(m.st==='auction'&&m.auc)key='auc'+m.auc.s;
  if(key.startsWith('watch')){const t=T[P[2]];ban.innerHTML=`🏷️ <b>${esc(P[1])}</b> is deciding on <u data-d="${t.i}">${esc(t.name)}</u> — ${fmt(t.price)}`;ban.classList.add('on')}
  else ban.classList.remove('on');
  if(!key||key.startsWith('watch')){el.classList.remove('on','dock');el.innerHTML='';decKey='';return}
  if(key!==decKey){decKey=key;el.classList.toggle('dock',key[0]==='a');
    if(key==='win'){sfx('win');if(!RM)confetti();el.innerHTML=`<div class="stage"><div class="card ev gold endc"><div class="ei">🏆</div><h2>${esc(m.win)} wins!</h2>${endHTML(m)}</div><div class="cbtns" id="dbtns"></div></div>`}
    else if(key[0]==='b'){el.innerHTML=`<div class="stage"><div class="cardwrap">${deedHTML(T[P[2]],mkOf(m,m.ti)+' '+esc(P[1])+' — AVAILABLE')}</div><div id="dinfo" class="dinfo"></div><div class="cbtns" id="dbtns"></div></div>`;sfx('card')}
    else{const t=T[m.auc.s];el.innerHTML=`<div class="aucp" role="dialog" aria-label="Auction"><div class="aucd"><i style="background:${GCOL[t.group]}"></i><b>${esc(t.name)}</b><span>list price ${fmt(t.price)}</span></div>
      <div class="aucm"><div class="auch">🔨 AUCTION <span id="aucs" class="aucs2"></span></div><div id="dinfo" class="aucb"></div><div class="aucbar"><i id="aucbar"></i></div><div class="cbtns" id="dbtns"></div>
      <div class="aucc" id="aucc"><input id="aucv" type="number" inputmode="numeric" min="1" placeholder="your bid"><button class="btn" id="aucgo">Bid</button></div></div></div>`;
      $('aucgo').onclick=()=>{const v=parseInt($('aucv').value,10);if(v>0){act({a:'bid',v,b:curM.auc?curM.auc.bid:0});$('aucv').value=''}};
      $('aucv').onkeydown=e=>{if(e.key==='Enter'){e.stopPropagation();$('aucgo').click()}};sfx('card')}
    el.classList.add('on')}
  const bx=$('dbtns');bx.innerHTML='';const di=$('dinfo');
  const B=(label,fn,pri,dis)=>{const b=document.createElement('button');b.className='btn'+(pri?' pri':'');b.textContent=label;b.onclick=fn;if(pri)b.dataset.p=1;b.disabled=!!dis;bx.appendChild(b)};
  if(key==='win'){if(amOwner())B('Play again',()=>act({a:'reset'}),1);else{const d=document.createElement('div');d.className='dinfo';d.textContent='waiting for the room owner...';bx.appendChild(d)}B('Leave',()=>location.reload());return}
  if(key[0]==='b'){const t=T[P[2]];di.textContent=P[3]<t.price?'Not enough cash: mortgage or sell in Manage, or auction it':'';
    B('Buy for '+fmt(t.price),()=>act({a:'buy'}),1,P[3]<t.price);B(m.cfg&&m.cfg.auc===0?'Decline':'Auction',()=>act({a:'auc'}));B('Manage',()=>{modal='manage';mgDraw()});return}
  const A=m.auc,can=me>=0&&m.pl[me][6]&&!A.out.includes(me);
  di.innerHTML=A.lead>=0?`<span class="aucav">${AVATARS[m.pl[A.lead][12]]||mkOf(m,A.lead)}</span> <b>${fmt(A.bid)}</b> · ${esc(m.pl[A.lead][1])}${A.lead===me?' (you)':''}${m.my&&m.my.on&&m.my.pi===A.lead&&m.my.pw.includes('aa')?' <small>· Mayor pays '+fmt(A.bid-Math.min(AUC_CAP,Math.round(A.bid*AUC_OFF)))+'</small>':''}`:'No bids yet';
  if(A.bid!==aucSeen){aucSeen=A.bid;const p=document.querySelector('.aucp');if(p&&A.lead>=0&&!RM){p.classList.remove('flash');void p.offsetWidth;p.classList.add('flash')}}
  $('aucc').style.display=can?'':'none';
  if(can){[10,50,100].forEach((n,k)=>B('+'+n+' → '+fmt(A.bid+n),()=>act({a:'bid',v:A.bid+n,b:A.bid}),k===0,A.bid+n>m.pl[me][3]));B('Pass',()=>act({a:'pass'}));B('Manage',()=>{modal='manage';mgDraw()})}
  else{const d=document.createElement('div');d.className='aucs';d.textContent=me>=0&&m.pl[me][6]?'you passed':'watching';bx.appendChild(d)}}
$('dban').onclick=e=>{const d=e.target.closest('[data-d]');if(d&&!modal)viewDeed(+d.dataset.d)};
document.addEventListener('click',e=>{const k=e.target.closest('.kick');if(k&&amOwner()){e.stopPropagation();act({a:'kick',i:+k.dataset.k})}},true);

function endHTML(m){const E=m.end;if(!E)return'<p>Last enterprise standing</p>';const nm=i=>mkOf(m,i)+' '+esc(m.pl[i][1]);
  const props=m.pl.map((p,i)=>T.filter(t=>ownerOf(m,t.i)===i).length),best=a=>{const v=Math.max(...a);return v>0?a.indexOf(v):-1};
  const D=m.db,col=k=>D.map(d=>d[k]);
  const st=[['💰','Most rent collected',best(E.sr),x=>fmt(E.sr[x])],['🏘️','Most properties',best(props),x=>props[x]],['💸','Highest rent paid',best(col('hr')),x=>fmt(D[x].hr)],['🏷️','Priciest buy',best(col('hb')),x=>fmt(D[x].hb)],
    ['🔨','Most auctions won',best(col('aw')),x=>D[x].aw],['🤝','Most trades',best(col('tr')),x=>D[x].tr],['📈','Highest peak worth',best(col('peak')),x=>fmt(D[x].peak)],['🚔','Most time in jail',best(E.sj),x=>E.sj[x]+'×'],
    ['🏆','Most achievements',best(m.ach.map(a=>a.length)),x=>m.ach[x].map(a=>achOf(a)[1]).join('')]].filter(r=>r[2]>=0);
  return `<table class="rank">${E.rk.map((i,r)=>`<tr class="${m.pl[i][6]?'':'bk'}"><td>${['🥇','🥈','🥉'][r]||r+1}</td><td>${nm(i)}</td><td>${m.pl[i][6]?fmt(E.nw[i]):'bankrupt'}</td></tr>`).join('')}</table>
   <button class="btn" onclick="modal='stats';drawStats()" style="margin:8px auto 0;display:block">📊 Full statistics</button><div class="fun">${st.map(r=>`<div><span>${r[0]}</span><b>${r[1]}</b><i>${nm(r[2])} · ${r[3](r[2])}</i></div>`).join('')}</div>`}

/* ----- reactions ----- */
const RX=['😂','😮','😡','🔥','👏','😭'];let aucSeen=-1;let rxLast=0;
$('rxbar').innerHTML=RX.map((e,k)=>`<button data-e="${k}" aria-label="React ${e}">${e}</button>`).join('');
$('rxBtn').onclick=e=>{e.stopPropagation();const b=$('rxbar'),r=$('rxBtn').getBoundingClientRect();b.classList.toggle('on');b.style.top=Math.min(innerHeight-60,r.bottom+8)+'px';b.style.left=Math.max(8,Math.min(innerWidth-300,r.right-290))+'px'};
$('rxbar').onclick=e=>{const b=e.target.closest('[data-e]');if(!b)return;const now=Date.now();if(now-rxLast<1500){toast('Easy! one reaction per 1.5 s');return}rxLast=now;act({a:'rx',e:+b.dataset.e});$('rxbar').classList.remove('on')};
document.addEventListener('click',e=>{if(!e.target.closest('#rxbar'))$('rxbar').classList.remove('on')});
function bubble(i,k){const a=ptOf(i);if(!a)return;const b=document.createElement('div');b.className='bub';b.textContent=RX[k]||'';b.style.left=a.x+'px';b.style.top=a.y+'px';document.body.appendChild(b);setTimeout(()=>b.remove(),2200)}

/* ----- full game log ----- */
const LOG=[];let lnSeen=0;
function logSync(m){if(m.ln===undefined)return;if(m.ln<lnSeen)LOG.length=0;const start=m.ln-m.log.length;m.log.forEach((l,k)=>{if(start+k>=lnSeen)LOG.push(l)});lnSeen=m.ln;if(LOG.length>300)LOG.splice(0,LOG.length-300);if(modal==='log')drawLog()}
function paint(m,t){let h=esc(t);m.pl.map((p,i)=>[esc(p[1]),i]).sort((a,b)=>b[0].length-a[0].length).forEach(([n,i])=>{h=h.split(n).join(`\u0001${i}\u0002`)});
  return h.replace(/\u0001(\d)\u0002/g,(_,i)=>`<b style="color:${COLORS[i]}">${esc(m.pl[i][1])}</b>`)}
function drawLog(){const m=curM;$('modal').innerHTML=`<div class="manage logm"><h2>📜 Game log</h2><div class="sub">Everything that happened · <a href="#" id="toled">money log</a></div><div class="loglist">${LOG.slice().reverse().map(l=>`<div>${paint(m,l)}</div>`).join('')||'<p class="sub">Nothing yet.</p>'}</div><div class="cbtns" style="justify-content:flex-end;margin-top:10px"><button class="btn pri" data-a="done">Close</button></div></div>`;$('modal').classList.add('on');
  $('toled').onclick=e=>{e.preventDefault();modal='ledger';drawLedger()}}
$('logBtn').onclick=()=>{if(!curM||modal)return;modal='log';drawLog()};

/* ----- timers on screen and the "your turn" moment ----- */
let tEnd=0,tTot=0,trEnd=0,warned=0,wasMyTurn=false,ft=null;
function flashTitle(){if(ft)return;let k=0;ft=setInterval(()=>{document.title=(k++%2)?'🔔 Your turn!':'Mayank Enterprise'},900)}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&ft){clearInterval(ft);ft=null;document.title='Mayank Enterprise'}});
let glEnd=0;
let aucEnd=0;
function timerSync(m){const now=performance.now();glEnd=m.gl?now+m.gl:0;aucEnd=m.auc?now+m.auc.ms:0;$('rxBtn').style.display=m.cfg&&m.cfg.rx?'':'none';tTot=m.tt||0;const e=m.tl?now+m.tl:0;if(Math.abs(e-tEnd)>400)tEnd=e;trEnd=m.trl?now+m.trl:0;
  const me=meIdx(m),myTurn=m.ph==='run'&&me>=0&&m.ti===me&&m.st==='roll';
  if(myTurn&&!wasMyTurn){setTimeout(()=>sfx('turn'),Math.max(0,uiHold-Date.now()));try{navigator.vibrate&&navigator.vibrate(150)}catch(e){}if(document.hidden)flashTitle()}
  wasMyTurn=myTurn}
function myDecision(m){const me=meIdx(m);if(me<0)return false;if(m.st==='debt')return m.debt&&m.debt.pi===me;if(m.st==='auction')return m.auc&&!m.auc.out.includes(me);return m.ti===me}
setInterval(()=>{const m=curM;if(!m||m.ph!=='run')return;const now=performance.now(),left=tEnd?Math.max(0,tEnd-now):0;
  const ring=document.querySelector('.pp.act .ring');if(ring)ring.style.setProperty('--p',tTot&&tEnd?(left/tTot).toFixed(3):0);
  const tm=$('tmr');if(tm){tm.textContent=tEnd?'⏱ '+Math.ceil(left/1000)+'s':'';tm.classList.toggle('low',!!tEnd&&left<10000)}
  const al=aucEnd?Math.max(0,aucEnd-now):0,ab=$('aucbar');if(ab){ab.style.transform='scaleX('+Math.min(1,al/AUC_MS).toFixed(3)+')';ab.classList.toggle('low',al<AUC_EXT)}
  const as=$('aucs');if(as)as.textContent=aucEnd?Math.ceil(al/1000)+'s':'';
  const gt=$('gtime');if(gt){const s=glEnd?Math.ceil(Math.max(0,glEnd-now)/1000):0;gt.textContent=glEnd?'⌛ '+Math.floor(s/60)+':'+String(s%60).padStart(2,'0'):''}
  const tr=$('trleft');if(tr)tr.textContent=trEnd?' · expires in '+Math.ceil(Math.max(0,trEnd-now)/1000)+'s':'';
  if(tEnd&&left>0&&left<5000&&warned!==tEnd&&myDecision(m)){warned=tEnd;sfx('warn')}},250);

/* ----- modals: manage, deed, trade ----- */
function closeModal(){modal=null;tc=null;viewI=-1;const el=$('modal');el.classList.remove('on','front');el.innerHTML=''}
$('modal').onclick=e=>{
  if(e.target.id==='modal'||(e.target.dataset&&e.target.dataset.a==='done')){closeModal();return}
  if(modal==='plist'){const c=e.target.closest('.mc[data-i]');if(c)viewDeed(+c.dataset.i);return}
  const a=e.target.dataset&&e.target.dataset.a;if(!a||modal!=='manage')return;
  const i=+a.slice(1),k=a[0];if(k==='x'){closeModal();openTrade(i);return}if(k==='h'){act({a:'build',s:i,half:1});return}act({a:k==='b'?'build':k==='s'?'sell':k==='m'?'mort':'unmort',s:i})};
function viewPlayer(i){const m=curM,p=m.pl[i];if(!p)return;modal='plist';viewI=i;const el=$('modal'),sc=el.querySelector('.manage')?el.querySelector('.manage').scrollTop:0;
  el.innerHTML=`<div class="manage" style="width:min(560px,94vw)"><h2><span class="av">${AVATARS[p[12]]||''}</span> ${mkOf(m,i)} ${esc(p[1])}${m.my&&m.my.pi===i?' · 🏛️ Mayor':''}</h2><div class="sub">${p[4]?'in jail · ':''}${p[6]?'':'bankrupt · '}live dashboard</div>
   ${dashHTML(m,i)}<div class="lbl" style="margin-top:14px">Properties & cards</div><div class="hand">${handHTML(m,i)||'<p class="sub">No properties yet.</p>'}</div>
   <div class="lbl" style="margin-top:14px">Achievements</div>${achHTML(m,i)}
   <div class="cbtns" style="justify-content:flex-end;margin-top:14px"><button class="btn pri" data-a="done">Close</button></div></div>`;el.classList.add('on');el.querySelector('.manage').scrollTop=sc}
let viewI=-1;
['colL','colR'].forEach(c=>$(c).addEventListener('click',e=>{if(e.target.closest('.mc,.kick'))return;const pp=e.target.closest('.pp');if(pp&&!modal&&curM&&curM.ph!=='lobby')viewPlayer(+pp.id.slice(2))}));
$('board').addEventListener('click',e=>{const t=e.target.closest('.t');if(t&&!modal&&curM&&T[+t.id.slice(1)].group)viewDeed(+t.id.slice(1))});
function viewDeed(i){const m=curM,o=ownerOf(m,i);modal='deed';const el=$('modal');
  el.innerHTML=`<div class="stage"><div class="cardwrap">${deedHTML(T[i],o>=0?'OWNED BY '+esc(m.pl[o][1]).toUpperCase()+' '+mkOf(m,o)+(mgOf(m,i)?' (MORTGAGED)':''):'')}</div><div class="cbtns"><button class="btn pri" data-a="done">Close</button></div></div>`;el.classList.add('on')}
document.addEventListener('click',e=>{const c=e.target.closest('.mc[data-i]');if(c&&!modal&&curM)viewDeed(+c.dataset.i)});
function mgDraw(){const m=curM,me=meIdx(m);if(me<0||modal!=='manage')return;const el=$('modal');
  const mine=i=>ownerOf(m,i)===me,gs=[];T.forEach(t=>{if(t.group&&mine(t.i)&&!gs.includes(t.group))gs.push(t.group)});
  const cash=m.pl[me][3],hh=(m.pl[me][11]||'').includes('hh');
  const body=gs.length?gs.map(g=>{const idx=T.filter(t=>t.group===g).map(t=>t.i),full=idx.every(mine),isP=T[idx[0]].type==='prop',hv=idx.map(i=>hsOf(m,i));
    return `<div class="mg"><div class="mgh" style="background:${GCOL[g]};color:${LIGHT.includes(g)?'#111':'#fff'}">${GN[g]||g}${full&&isP?' · COMPLETE SET':''}</div><div class="mrow">`+
    idx.filter(mine).map(i=>{const t=T[i],h=hsOf(m,i),mg=mgOf(m,i),anyH=hv.some(x=>x>0);
      const cbBase=isP&&full&&!mg&&idx.every(k=>!mgOf(m,k))&&h<5&&h===Math.min(...hv),cb=cbBase&&cash>=t.hc,cs=isP&&h>0&&h===Math.max(...hv),cm=!mg&&!(isP&&anyH),cu=mg&&cash>=UNM(SQ[i]),cx=!m.tr&&!m.auc&&m.pl.filter(p=>p[6]).length>1;
      return `<div class="mi"><div class="dh ${LIGHT.includes(g)?'lt':''}" style="background:${GCOL[g]}"><h2>${t.name}</h2></div>${isP?`<div class="hh">${houseU(h)||'&nbsp;'}</div>`:'<div class="hh"></div>'}
      ${isP?(full?`<div class="ma"><button data-a="b${i}" ${cb?'':'disabled'}>＋ ${fmt(t.hc)}</button><button data-a="s${i}" ${cs?'':'disabled'}>− Sell</button>${hh?`<button data-a="h${i}" ${cb||(cbBase&&cash>=t.hc/2)?'':'disabled'} title="Half-price House card">½ ${fmt(t.hc/2)}</button>`:''}</div>`:'<div class="need">Own the full set to build</div>'):''}
      <div class="ma" style="margin-top:6px"><button data-a="x${i}" ${cx&&!anyH?'':'disabled'}>Sell to player</button></div><div class="ma" style="margin-top:6px">${mg?`<button data-a="u${i}" ${cu?'':'disabled'}>Unmortgage ${fmt(UNM(SQ[i]))}</button>`:`<button data-a="m${i}" ${cm?'':'disabled'}>Mortgage +${fmt(t.price/2)}</button>`}</div></div>`}).join('')+'</div></div>'}).join(''):'<p class="sub">You do not own any properties yet.</p>';
  el.innerHTML=`<div class="manage"><h2>${mkOf(m,me)} ${esc(m.pl[me][1])} — Properties</h2><div class="sub">Cash ${fmt(cash)} · build evenly on a complete set · selling returns half · mortgage pays half, unmortgage costs +10%</div>${body}<div class="cbtns" style="justify-content:flex-end"><button class="btn pri" data-a="done">Done</button></div></div>`;el.classList.add('on')}
// a property as a small card with everything that matters for a trade
function rentNow(m,i){const t=T[i],o=ownerOf(m,i);if(o<0)return'—';if(mgOf(m,i))return'none (mortgaged)';
  if(t.type==='prop'){const h=hsOf(m,i);if(h)return fmt(t.rent[h]);return fmt(T.filter(x=>x.group===t.group).every(x=>ownerOf(m,x.i)===o)?t.rent[0]*2:t.rent[0])}
  if(t.type==='station')return fmt(25*2**(T.filter(x=>x.type==='station'&&ownerOf(m,x.i)===o).length-1));
  return(T.filter(x=>x.type==='util'&&ownerOf(m,x.i)===o).length===2?'10':'4')+'× dice'}
function tcard(m,i,key,on){const t=T[i],o=ownerOf(m,i),g=T.filter(x=>x.group===t.group),have=g.filter(x=>ownerOf(m,x.i)===o).length,h=hsOf(m,i),mg=mgOf(m,i);
  const rows=[['Price',fmt(t.price)],['Rent now',rentNow(m,i)],t.type==='prop'?['Rents',t.rent.map(v=>v).join(' · ')]:null,t.type==='prop'?['Houses',h===5?'🏨 hotel':h?'🏠×'+h:'none']:null,
    ['Set',have+'/'+g.length+' owned'],['Mortgage',mg?'MORTGAGED (unmortgage '+fmt(UNM(SQ[i]))+')':fmt(t.price/2)]].filter(Boolean);
  const body=`<i style="background:${GCOL[t.group]};color:${LIGHT.includes(t.group)?'#111':'#fff'}">${t.ico?t.ico+' ':''}${esc(t.name)}</i><dl>${rows.map(r=>`<dt>${r[0]}</dt><dd>${r[1]}</dd>`).join('')}</dl>`;
  return key?`<label class="tcard ${on?'on':''} ${mg?'mg':''}"><input type="checkbox" data-k="${key}" data-s="${i}" ${on?'checked':''}>${body}</label>`
    :`<div class="tcard ${mg?'mg':''} ${key===null&&o>=0&&t.type==='prop'&&g.some(x=>hsOf(m,x.i)>0)?'lock':''}" title="${key===null?'Sell buildings in this set before trading it':''}">${body}</div>`}
function drawOffer(){const m=curM,T2=m.tr;if(!T2){closeModal();return}const me=meIdx(m),el=$('modal');
  const side=(who,c,L,lab)=>`<div class="lbl" style="margin-top:12px">${lab}</div><div class="tcash">${c?fmt(c):'no cash'}</div><div class="tgrid">${L.map(s=>tcard(m,s)).join('')||'<p class="sub">No properties.</p>'}</div>`;
  el.innerHTML=`<div class="manage" style="width:min(760px,96vw)"><h2>🤝 Trade offer</h2><div class="sub">${esc(m.pl[T2.f][1])} → ${esc(m.pl[T2.t][1])}</div>
   ${side(T2.f,T2.gc,T2.gp,esc(m.pl[T2.f][1])+' gives')}${side(T2.t,T2.rc,T2.rp,esc(m.pl[T2.t][1])+' gives')}
   <div class="cbtns" style="margin-top:14px">${T2.t===me?'<button class="btn pri" id="oacc">Accept</button><button class="btn" id="odec">Decline</button>':''}<button class="btn" data-a="done">Close</button></div></div>`;el.classList.add('on');
  if($('oacc')){$('oacc').onclick=()=>{act({a:'tacc'});closeModal()};$('odec').onclick=()=>{act({a:'tdec'});closeModal()}}}
function drawBank(){const m=curM,me=meIdx(m);if(me<0)return;const p=m.pl[me],d=p[10],el=$('modal'),at=d?T[d[1]].name:'';
  const body=!d?`<p class="sub">Put cash in savings. When you next pass or land on the tile you are on now (<b>${esc(T[p[2]].name)}</b>), claim it back with <b>25% interest</b>. One deposit at a time; you can withdraw early without interest.</p>
     <div class="aucc" style="margin-top:10px"><input id="depv" type="number" inputmode="numeric" min="1" max="${p[3]}" placeholder="amount, up to ${fmt(p[3])}"><button class="btn pri" id="depgo">Deposit</button></div>`
    :d[2]?`<p class="sub">Your ${fmt(d[0])} has grown. Claim it now and deposit again if you like.</p><div class="cbtns"><button class="btn pri glow" id="sclaim">Claim ${fmt(Math.round(d[0]*1.25))}</button></div>`
    :`<p class="sub"><b>${fmt(d[0])}</b> saved at <b>${esc(at)}</b>. Pass or land on it again to get <b>${fmt(Math.round(d[0]*1.25))}</b>.</p><div class="cbtns"><button class="btn" id="swd">Withdraw early (${fmt(d[0])}, no interest)</button></div>`;
  el.innerHTML=`<div class="manage" style="width:min(460px,94vw)"><h2>🏦 Savings account</h2>${body}<div class="cbtns" style="justify-content:flex-end;margin-top:12px"><button class="btn" data-a="done">Close</button></div></div>`;el.classList.add('on');
  if($('depgo'))$('depgo').onclick=()=>{const v=parseInt($('depv').value,10);if(v>0){act({a:'dep',v});closeModal()}};
  if($('sclaim'))$('sclaim').onclick=()=>{act({a:'claim'});closeModal()};
  if($('swd'))$('swd').onclick=()=>{act({a:'wd'});closeModal()}}
function drawGrab(){const m=curM,me=meIdx(m),el=$('modal');
  const L=T.filter(t=>t.group&&ownerOf(m,t.i)>=0&&ownerOf(m,t.i)!==me&&m.pl[ownerOf(m,t.i)][6]);
  const free=t=>t.type!=='prop'||T.filter(x=>x.group===t.group).every(x=>hsOf(m,x.i)===0);
  el.innerHTML=`<div class="manage" style="width:min(760px,96vw)"><h2>🃏 Property Grab</h2><div class="sub">Tap a property to take it. Sets with buildings can't be grabbed.</div>
   <div class="tgrid">${L.map(t=>`<div data-grab="${free(t)?t.i:''}" class="gw">${tcard(m,t.i,free(t)?undefined:null)}<small>owner: ${mkOf(m,ownerOf(m,t.i))} ${esc(m.pl[ownerOf(m,t.i)][1])}</small></div>`).join('')||'<p class="sub">Nobody else owns a property yet.</p>'}</div>
   <div class="cbtns" style="justify-content:flex-end;margin-top:12px"><button class="btn" data-a="done">Close</button></div></div>`;el.classList.add('on');
  el.querySelectorAll('[data-grab]').forEach(x=>{if(x.dataset.grab!=='')x.onclick=()=>{const t=T[+x.dataset.grab];if(confirm('Grab '+t.name+'?')){act({a:'grab',s:t.i});closeModal()}}})}
function openTrade(card){const m=curM,me=meIdx(m);const o=m.pl.findIndex((p,i)=>i!==me&&p[6]);if(o<0)return;tc={to:o,gp:Number.isInteger(card)?[card]:[],rp:[],gc:0,rc:0};modal='trade';drawTrade()}
function drawTrade(){const m=curM,me=meIdx(m),el=$('modal');
  const side=(who,key,ck,lab)=>{const L=T.filter(t=>t.group&&ownerOf(m,t.i)===who),ok=t=>t.type!=='prop'||T.filter(x=>x.group===t.group).every(x=>hsOf(m,x.i)===0);
    return `<div class="lbl" style="margin-top:12px">${lab}</div><input class="inp" type="number" min="0" placeholder="cash $" data-c="${ck}" value="${tc[ck]||''}">
    <div class="tgrid">${L.map(t=>tcard(m,t.i,ok(t)?key:null,tc[key].includes(t.i))).join('')||'<p class="sub">No properties.</p>'}</div>`};
  el.innerHTML=`<div class="manage" style="width:min(760px,96vw)"><h2>New trade offer</h2>
   <select class="inp" id="tsel">${m.pl.map((p,i)=>i!==me&&p[6]?`<option value="${i}" ${i===tc.to?'selected':''}>trade with ${esc(p[1])}</option>`:'').join('')}</select>
   ${side(me,'gp','gc','You give')}${side(tc.to,'rp','rc','You ask for (price $ + cards)')}
   <div class="cbtns" style="margin-top:14px"><button class="btn pri" id="tsend">Send offer</button><button class="btn" data-a="done">Cancel</button></div></div>`;el.classList.add('on');
  $('tsel').onchange=e=>{tc.to=+e.target.value;tc.rp=[];drawTrade()};
  el.querySelectorAll('input[data-c]').forEach(x=>x.oninput=()=>{tc[x.dataset.c]=Math.max(0,parseInt(x.value)||0)});
  el.querySelectorAll('input[data-k]').forEach(x=>x.onchange=()=>{const k=x.dataset.k,s=+x.dataset.s;tc[k]=x.checked?[...tc[k],s]:tc[k].filter(v=>v!==s);x.closest('.tcard').classList.toggle('on',x.checked)});
  $('tsend').onclick=()=>{act({a:'tr',to:tc.to,gc:tc.gc,rc:tc.rc,gp:tc.gp,rp:tc.rp});closeModal()}}

/* ----- main render ----- */
function resetClient(){$('decide').classList.remove('on');$('decide').innerHTML='';decKey='';$('tokens').innerHTML='';dpos.length=target.length=tAnim.length=shown.length=prevCash.length=0;rnSeen=null;evq.length=0;closeModal()}
function mrender(m){curM=m;
  if(m.ph==='lobby'){if(boardBuilt||decKey||dpos.length)resetClient();showScr('lobby');drawLobby(m);return}
  showScr('game');if(!boardBuilt)buildBoard();
  if(errSeq===null)errSeq=m.er?m.er[2]:0;
  if(m.er&&m.er[2]!==errSeq){errSeq=m.er[2];if(m.er[0]===myId)toast(m.er[1])}
  let delay=0;
  if(rnSeen===null){setCube(0,m.d[0],true);setCube(1,m.d[1],true)}
  else if(m.rn!==rnSeen){sfx('dice');setCube(0,m.d[0]);setCube(1,m.d[1]);delay=1250}
  rnSeen=m.rn;
  let mv=0;m.pl.forEach((p,i)=>{if(dpos[i]!==undefined&&dpos[i]!==p[2]){const d=(p[2]-dpos[i]+40)%40;if(d<=12)mv=Math.max(mv,d)}});
  delay+=mv*175;uiHold=Math.max(uiHold,Date.now()+delay);
  m.evs.forEach((e,k)=>{if(e.k==='rx'){bubble(e.p,e.e);return}const h=evHTML(m,e);if(h)evPush(h[0],h[1],k===0?delay:0,h[2])});logSync(m);
  timerSync(m);cashFx(m);renderPanels(m);renderBoard(m);syncTokens(m);renderCenter(m);renderDecide(m);
  if(modal==='manage')mgDraw();
  if(modal==='trade'&&(m.tr||m.auc||m.ph!=='run'))closeModal();
  if(modal==='offer'){if(m.tr)drawOffer();else closeModal()}
  if(modal==='grab'&&!(m.pl[meIdx(m)]||[])[11])closeModal();
  if(modal==='plist'&&viewI>=0&&m.pl[viewI])viewPlayer(viewI);
  extraRender(m)}
$('sndBtn').onclick=()=>{muted=!muted;$('sndBtn').textContent=muted?'🔇':'🔊'};
addEventListener('keydown',e=>{if(e.key!=='Enter'&&e.key!==' ')return;if(/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)||modal)return;
  const b=document.querySelector('#decide.on button[data-p]:not(:disabled)')||document.querySelector('#actions button[data-p]:not(:disabled)');if(b){e.preventDefault();b.click()}});

/* ----- a refreshed tab rejoins its seat ----- */
{const s=sessGet();if(s&&s.room&&s.tok){myName=s.name||'Player';showRc('Rejoining your game…','Room '+s.room);connect(false,s.room,s)}}
