/* ---------- client ---------- */
const API="/a-api";let rollCount=0;
let es=null,isHost=false,myId='',room='',myName='',G=null,curM=null,modal=null,tc=null,boardBuilt=false,rnSeen=null,errSeq=null,decKey='',uiHold=0,decTimer=null;
const dpos=[],target=[],tAnim=[],shown=[],prevCash=[];
const GN={dblue:'deep blue',lblue:'light blue',station:'railroads',util:'utilities'};
const ownerOf=(m,i)=>m.o[i]==='x'?-1:+m.o[i],hsOf=(m,i)=>+m.h[i],mgOf=(m,i)=>+m.mg[i];
const meIdx=m=>m.pl.findIndex(p=>p[0]===myId);
const mkOf=(m,i)=>MARKERS[m.pl[i][7]];
const houseU=h=>h===5?'<u class="H"></u>':'<u></u>'.repeat(h);
function send(o){if(!room)return;fetch(API+'/up?room='+room+'&id='+myId,{method:'POST',body:JSON.stringify(o),keepalive:true}).catch(()=>{})}
function act(o){if(isHost)mMsg(myId,o);else send(o)}
function toast(t){const e=$('toast');e.textContent=t;e.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>e.classList.remove('on'),3200)}
function showScr(id){['menu','lobby'].forEach(k=>$(k).style.display=k===id?'grid':'none');$('game').style.display=id==='game'?'grid':'none'}
function connect(host,code){
  myName=$('nm').value.replace(/[^A-Za-z0-9]/g,'').slice(0,8)||'Player';localStorage.tname=myName;$('nm').value=myName;
  if(!host&&!/^[A-Za-z]{4}$/.test(code)){$('msg0').textContent='Enter the 4 letter room code';return}
  if(es)es.close();
  es=new EventSource(API+'/room/stream?'+(host?'host=1&g=tycoon':'room='+encodeURIComponent(code))+'&name='+encodeURIComponent(myName));
  es.onmessage=e=>{let m;try{m=JSON.parse(e.data)}catch(_){return}onMsg(m)};
  es.onerror=()=>{es.close();toast('Connection lost');setTimeout(()=>location.reload(),2000)}}
function onMsg(m){
  if(m.err){es.close();es=null;$('msg0').textContent=m.err;return}
  if(m.hello){myId=m.hello.id;room=m.hello.room;isHost=m.hello.host;$('hcode').textContent=room;if(isHost)mInit();return}
  if(m.ev==='closed'){es.close();alert('Host left the room');location.reload();return}
  if(isHost){if(m.ev==='join')mAdd(m.id,m.name);else if(m.ev==='leave')mDrop(m.id);else if(m.from&&m.msg)mMsg(m.from,m.msg);return}
  if(m.ph){if(m.g!=='tycoon'){es.close();es=null;room='';$('msg0').textContent='That code is not a Mayank Enterprise room';showScr('menu');return}mrender(m)}}

/* ----- lobby ----- */
function drawLobby(m){
  $('lcode').textContent=room;
  $('lrows').innerHTML=m.pl.map((p,i)=>`<div class="srow" style="--pc:${COLORS[i]}"><div class="snum">${i+1}</div><div class="lname">${esc(p[1])}${p[0]===myId?' (you)':''}</div>${p[0]===myId?`<div class="mk">${MARKERS.map((mk,k)=>{const taken=m.pl.some((q,j)=>j!==i&&q[7]===k);return `<button class="mkb ${p[7]===k?'sel':''} ${taken?'tk':''}" data-m="${k}">${mk}</button>`}).join('')}</div>`:`<div class="disc" style="--pc:${COLORS[i]}">${MARKERS[p[7]]}</div>`}</div>`).join('');
  const lt=$('ltimer');lt.value=String(m.cfg?m.cfg.timer:0);lt.disabled=!isHost;
  $('lstart').style.display=isHost?'':'none';$('lstart').disabled=m.pl.length<2;
  $('lwait').textContent=isHost?m.pl.length+'/6 players (need 2+)':'waiting for host to start ('+m.pl.length+'/6)'}
$('lrows').onclick=e=>{const b=e.target.closest('.mkb');if(b)act({a:'mk',k:+b.dataset.m})};
$('lstart').onclick=()=>{if(isHost)mStart()};
$('ltimer').onchange=e=>{if(isHost)mSetCfg('timer',+e.target.value)};
$('create').onclick=()=>connect(true);$('join').onclick=()=>connect(false,$('jc').value);
$('jc').addEventListener('keydown',e=>{if(e.key==='Enter')$('join').click()});
$('nm').value=localStorage.tname||'';
$('lleave').onclick=$('gleave').onclick=()=>location.reload();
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
  s=Math.min(cw,ch,.62)*.86,cx=U0(c)+cw*(k%cols+.5),cy=U0(r)+ch*(Math.floor(k/cols)+.5),P=v=>v/12.1*100;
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
    el.querySelector('.own').style.setProperty('--oc',o>=0?COLORS[o]:'transparent');
    if(t.type==='prop')el.querySelector('.band').innerHTML=houseU(hsOf(m,t.i));
    el.classList.toggle('mgd',!!mgOf(m,t.i))});
  $('boardwrap').style.setProperty('--ring',COLORS[m.ti])}
function handHTML(m,i){const p=m.pl[i];
  return T.filter(t=>ownerOf(m,t.i)===i).map(t=>`<div class="mc" data-i="${t.i}" style="--g:${GCOL[t.group]};${mgOf(m,t.i)?'opacity:.4':''}"><i></i><b>${t.name}</b><s>${houseU(hsOf(m,t.i))}</s></div>`).join('')
    +Array.from({length:p[5]},()=>'<div class="mc jc"><i style="background:#92400e"></i><b>GET OUT OF JAIL</b><s></s></div>').join('')}
function panelHTML(m,i){const p=m.pl[i],cur=m.ph==='run'&&i===m.ti,out=!p[6],cards=handHTML(m,i),afk=p[8]&&!out;
  const st=[out?'BANKRUPT':cur?'ON TURN':'',p[4]&&!out?'IN JAIL':'',afk?'AFK':''].filter(Boolean).join(' · '),disc=`<div class="disc">${mkOf(m,i)}</div>`;
  return `<div class="pp ${cur?'act':''} ${out?'out':''}" id="pp${i}" style="--pc:${COLORS[i]}">
    <div class="ph">${cur&&m.tt?`<div class="ring">${disc}</div>`:disc}<div><div class="pn">${esc(p[1])}${p[0]===myId?' (you)':''}</div><div class="cash" id="cash${i}">${fmt(shown[i]!==undefined?shown[i]:p[3])}</div></div>
    <div class="st">${st}</div>${afk&&isHost&&p[0]!==myId?`<button class="kick" data-k="${i}">remove</button>`:''}</div><div class="hand">${cards}</div></div>`}
function renderPanels(m){const L=isMob()?m.pl.length:Math.ceil(m.pl.length/2),ix=m.pl.map((_,i)=>i);
  $('colL').innerHTML=ix.slice(0,L).map(i=>panelHTML(m,i)).join('');$('colR').innerHTML=ix.slice(L).map(i=>panelHTML(m,i)).join('')}
function cashFx(m){m.pl.forEach((p,i)=>{const c=p[3];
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
    if(d>12)dpos[i]=target[i];else{dpos[i]=(dpos[i]+1)%40;sfx('tick')}
    renderTokens();const e=$('tk'+i);if(e){e.classList.remove('hop');void e.offsetWidth;e.classList.add('hop')}
    await sleep(175)}
  tAnim[i]=false}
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
  case'trade':return[eventHTML('🤝','Trade done',pm(e.f)+' and '+pm(e.t)+' made a deal',null,'gold'),1800,'coin']}
  return null}

/* ----- centre panel ----- */
function trText(m,T2){const L=(c,p)=>[c?fmt(c):'',...p.map(s=>T[s].name)].filter(Boolean).join(', ')||'nothing';return esc(m.pl[T2.f][1])+' gives: '+L(T2.gc,T2.gp)+' | wants: '+L(T2.rc,T2.rp)}
function renderCenter(m){const me=meIdx(m),P=m.pl[m.ti],mine=me===m.ti,box=$('actions');box.innerHTML='';
  $('turn').innerHTML=`<div class="disc" style="--pc:${COLORS[m.ti]}">${mkOf(m,m.ti)}</div><span>${mine?'Your turn':esc(P[1])+"'s turn"}</span>`;
  let msg='';
  const B=(label,fn,pri,dis)=>{const b=document.createElement('button');b.className='btn'+(pri?' pri':'');b.textContent=label;b.onclick=fn;if(pri)b.dataset.p=1;b.disabled=!!dis;box.appendChild(b)};
  const st=m.st;
  if(st==='roll'){if(mine){B(P[4]?'Roll for doubles':'Roll dice',()=>act({a:'roll'}),1);if(P[4]){B('Pay $50',()=>act({a:'jpay'}),0,P[3]<50);if(P[5])B('Use free card',()=>act({a:'jcard'}))}msg=P[4]?'In jail':'Your move'}else msg=esc(P[1])+' is about to roll'}
  else if(st==='end'){if(mine){B('End turn',()=>act({a:'end'}),1);msg='Anything else?'}else msg=esc(P[1])+' is finishing the turn'}
  else if(st==='debt'){const d=m.debt;msg=esc(m.pl[d.pi][1])+' owes '+fmt(d.amt)+(d.to>=0?' to '+esc(m.pl[d.to][1]):' to the bank');
    if(me===d.pi){B('Declare bankruptcy',()=>act({a:'bk'}));msg+=' — mortgage or sell via Manage'}}
  else if(st==='buy')msg=esc(P[1])+' is deciding to buy';
  else if(st==='auction')msg='Auction in progress';
  if(m.tr){const T2=m.tr;msg=trText(m,T2)+'<span id="trleft"></span>';
    if(T2.t===me){B('Accept',()=>act({a:'tacc'}),1);B('Decline',()=>act({a:'tdec'}))}else if(T2.f===me)B('Cancel offer',()=>act({a:'tcan'}))}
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
    if(key==='win'){sfx('win');confetti();el.innerHTML=`<div class="stage"><div class="card ev gold" style="min-height:420px"><div class="ei">🏆</div><h2>${esc(m.win)} wins!</h2><p>Last enterprise standing</p></div><div class="cbtns" id="dbtns"></div></div>`}
    else if(key[0]==='b'){el.innerHTML=`<div class="stage"><div class="cardwrap">${deedHTML(T[P[2]],mkOf(m,m.ti)+' '+esc(P[1])+' — AVAILABLE')}</div><div id="dinfo" class="dinfo"></div><div class="cbtns" id="dbtns"></div></div>`;sfx('card')}
    else{const t=T[m.auc.s];el.innerHTML=`<div class="aucp" role="dialog" aria-label="Auction"><div class="aucd"><i style="background:${GCOL[t.group]}"></i><b>${esc(t.name)}</b><span>list price ${fmt(t.price)}</span></div>
      <div class="aucm"><div class="auch">🔨 AUCTION</div><div id="dinfo" class="aucb"></div><div class="aucbar"><i id="aucbar"></i></div><div class="cbtns" id="dbtns"></div>
      <div class="aucc" id="aucc"><input id="aucv" type="number" inputmode="numeric" min="1" placeholder="your bid"><button class="btn" id="aucgo">Bid</button></div></div></div>`;
      $('aucgo').onclick=()=>{const v=parseInt($('aucv').value,10);if(v>0){act({a:'bid',v});$('aucv').value=''}};
      $('aucv').onkeydown=e=>{if(e.key==='Enter'){e.stopPropagation();$('aucgo').click()}};sfx('card')}
    el.classList.add('on')}
  const bx=$('dbtns');bx.innerHTML='';const di=$('dinfo');
  const B=(label,fn,pri,dis)=>{const b=document.createElement('button');b.className='btn'+(pri?' pri':'');b.textContent=label;b.onclick=fn;if(pri)b.dataset.p=1;b.disabled=!!dis;bx.appendChild(b)};
  if(key==='win'){if(isHost)B('Play again',mReset,1);else{const d=document.createElement('div');d.className='dinfo';d.textContent='waiting for host...';bx.appendChild(d)}B('Leave',()=>location.reload());return}
  if(key[0]==='b'){const t=T[P[2]];di.textContent=P[3]<t.price?'Not enough cash: mortgage or sell in Manage, or auction it':'';
    B('Buy for '+fmt(t.price),()=>act({a:'buy'}),1,P[3]<t.price);B('Auction',()=>act({a:'auc'}));B('Manage',()=>{modal='manage';mgDraw()});return}
  const A=m.auc,can=me>=0&&m.pl[me][6]&&!A.out.includes(me);
  di.innerHTML=A.lead>=0?`Current bid <b>${fmt(A.bid)}</b> · ${mkOf(m,A.lead)} ${esc(m.pl[A.lead][1])}${A.lead===me?' (you)':''}`:'No bids yet';
  $('aucc').style.display=can?'':'none';
  if(can){[10,50,100].forEach((n,k)=>B('+'+n+' → '+fmt(A.bid+n),()=>act({a:'bid',v:A.bid+n}),k===0,A.bid+n>m.pl[me][3]));B('Pass',()=>act({a:'pass'}))}
  else{const d=document.createElement('div');d.className='aucs';d.textContent=me>=0&&m.pl[me][6]?'you passed':'watching';bx.appendChild(d)}}
$('dban').onclick=e=>{const d=e.target.closest('[data-d]');if(d&&!modal)viewDeed(+d.dataset.d)};
document.addEventListener('click',e=>{const k=e.target.closest('.kick');if(k&&isHost){e.stopPropagation();mMsg(myId,{a:'kick',i:+k.dataset.k})}},true);

/* ----- timers on screen and the "your turn" moment ----- */
let tEnd=0,tTot=0,trEnd=0,warned=0,wasMyTurn=false,ft=null;
function flashTitle(){if(ft)return;let k=0;ft=setInterval(()=>{document.title=(k++%2)?'🔔 Your turn!':'Mayank Enterprise'},900)}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&ft){clearInterval(ft);ft=null;document.title='Mayank Enterprise'}});
function timerSync(m){const now=performance.now();tTot=m.tt||0;const e=m.tl?now+m.tl:0;if(Math.abs(e-tEnd)>400)tEnd=e;trEnd=m.trl?now+m.trl:0;
  const me=meIdx(m),myTurn=m.ph==='run'&&me>=0&&m.ti===me&&m.st==='roll';
  if(myTurn&&!wasMyTurn){setTimeout(()=>sfx('turn'),Math.max(0,uiHold-Date.now()));try{navigator.vibrate&&navigator.vibrate(150)}catch(e){}if(document.hidden)flashTitle()}
  wasMyTurn=myTurn}
function myDecision(m){const me=meIdx(m);if(me<0)return false;if(m.st==='debt')return m.debt&&m.debt.pi===me;if(m.st==='auction')return m.auc&&!m.auc.out.includes(me);return m.ti===me}
setInterval(()=>{const m=curM;if(!m||m.ph!=='run')return;const now=performance.now(),left=tEnd?Math.max(0,tEnd-now):0;
  const ring=document.querySelector('.pp.act .ring');if(ring)ring.style.setProperty('--p',tTot&&tEnd?(left/tTot).toFixed(3):0);
  const tm=$('tmr');if(tm){tm.textContent=tEnd?'⏱ '+Math.ceil(left/1000)+'s':'';tm.classList.toggle('low',!!tEnd&&left<10000)}
  const ab=$('aucbar');if(ab)ab.style.transform='scaleX('+(tEnd&&tTot?left/tTot:1).toFixed(3)+')';
  const tr=$('trleft');if(tr)tr.textContent=trEnd?' · expires in '+Math.ceil(Math.max(0,trEnd-now)/1000)+'s':'';
  if(tEnd&&left>0&&left<5000&&warned!==tEnd&&myDecision(m)){warned=tEnd;sfx('warn')}},250);

/* ----- modals: manage, deed, trade ----- */
function closeModal(){modal=null;tc=null;const el=$('modal');el.classList.remove('on');el.innerHTML=''}
$('modal').onclick=e=>{
  if(e.target.id==='modal'||(e.target.dataset&&e.target.dataset.a==='done')){closeModal();return}
  if(modal==='plist'){const c=e.target.closest('.mc[data-i]');if(c)viewDeed(+c.dataset.i);return}
  const a=e.target.dataset&&e.target.dataset.a;if(!a||modal!=='manage')return;
  const i=+a.slice(1),k=a[0];if(k==='x'){closeModal();openTrade(i);return}act({a:k==='b'?'build':k==='s'?'sell':k==='m'?'mort':'unmort',s:i})};
function viewPlayer(i){const m=curM,p=m.pl[i];if(!p)return;modal='plist';const el=$('modal');
  el.innerHTML=`<div class="manage" style="width:min(440px,94vw)"><h2>${mkOf(m,i)} ${esc(p[1])}</h2><div class="sub">Cash ${fmt(p[3])}${p[4]?' · in jail':''}${p[6]?'':' · bankrupt'}</div><div class="hand">${handHTML(m,i)||'<p class="sub">No properties yet.</p>'}</div><div class="cbtns" style="justify-content:flex-end;margin-top:14px"><button class="btn pri" data-a="done">Close</button></div></div>`;el.classList.add('on')}
$('colL').addEventListener('click',e=>{const pp=e.target.closest('.pp');if(pp&&isMob()&&!modal&&curM)viewPlayer(+pp.id.slice(2))});
$('board').addEventListener('click',e=>{const t=e.target.closest('.t');if(t&&!modal&&curM&&T[+t.id.slice(1)].group)viewDeed(+t.id.slice(1))});
function viewDeed(i){const m=curM,o=ownerOf(m,i);modal='deed';const el=$('modal');
  el.innerHTML=`<div class="stage"><div class="cardwrap">${deedHTML(T[i],o>=0?'OWNED BY '+esc(m.pl[o][1]).toUpperCase()+' '+mkOf(m,o)+(mgOf(m,i)?' (MORTGAGED)':''):'')}</div><div class="cbtns"><button class="btn pri" data-a="done">Close</button></div></div>`;el.classList.add('on')}
document.addEventListener('click',e=>{const c=e.target.closest('.mc[data-i]');if(c&&!modal&&curM)viewDeed(+c.dataset.i)});
function mgDraw(){const m=curM,me=meIdx(m);if(me<0||modal!=='manage')return;const el=$('modal');
  const mine=i=>ownerOf(m,i)===me,gs=[];T.forEach(t=>{if(t.group&&mine(t.i)&&!gs.includes(t.group))gs.push(t.group)});
  const cash=m.pl[me][3];
  const body=gs.length?gs.map(g=>{const idx=T.filter(t=>t.group===g).map(t=>t.i),full=idx.every(mine),isP=T[idx[0]].type==='prop',hv=idx.map(i=>hsOf(m,i));
    return `<div class="mg"><div class="mgh" style="background:${GCOL[g]};color:${LIGHT.includes(g)?'#111':'#fff'}">${GN[g]||g}${full&&isP?' · COMPLETE SET':''}</div><div class="mrow">`+
    idx.filter(mine).map(i=>{const t=T[i],h=hsOf(m,i),mg=mgOf(m,i),anyH=hv.some(x=>x>0);
      const cb=isP&&full&&!mg&&idx.every(k=>!mgOf(m,k))&&h<5&&cash>=t.hc&&h===Math.min(...hv),cs=isP&&h>0&&h===Math.max(...hv),cm=!mg&&!(isP&&anyH),cu=mg&&cash>=UNM(SQ[i]),cx=!m.tr&&!m.auc&&m.pl.filter(p=>p[6]).length>1;
      return `<div class="mi"><div class="dh ${LIGHT.includes(g)?'lt':''}" style="background:${GCOL[g]}"><h2>${t.name}</h2></div>${isP?`<div class="hh">${houseU(h)||'&nbsp;'}</div>`:'<div class="hh"></div>'}
      ${isP?(full?`<div class="ma"><button data-a="b${i}" ${cb?'':'disabled'}>＋ ${fmt(t.hc)}</button><button data-a="s${i}" ${cs?'':'disabled'}>− Sell</button></div>`:'<div class="need">Own the full set to build</div>'):''}
      <div class="ma" style="margin-top:6px"><button data-a="x${i}" ${cx&&!anyH?'':'disabled'}>Sell to player</button></div><div class="ma" style="margin-top:6px">${mg?`<button data-a="u${i}" ${cu?'':'disabled'}>Unmortgage ${fmt(UNM(SQ[i]))}</button>`:`<button data-a="m${i}" ${cm?'':'disabled'}>Mortgage +${fmt(t.price/2)}</button>`}</div></div>`}).join('')+'</div></div>'}).join(''):'<p class="sub">You do not own any properties yet.</p>';
  el.innerHTML=`<div class="manage"><h2>${mkOf(m,me)} ${esc(m.pl[me][1])} — Properties</h2><div class="sub">Cash ${fmt(cash)} · build evenly on a complete set · selling returns half · mortgage pays half, unmortgage costs +10%</div>${body}<div class="cbtns" style="justify-content:flex-end"><button class="btn pri" data-a="done">Done</button></div></div>`;el.classList.add('on')}
function openTrade(card){const m=curM,me=meIdx(m);const o=m.pl.findIndex((p,i)=>i!==me&&p[6]);if(o<0)return;tc={to:o,gp:Number.isInteger(card)?[card]:[],rp:[],gc:0,rc:0};modal='trade';drawTrade()}
function drawTrade(){const m=curM,me=meIdx(m),el=$('modal');
  const side=(who,key,ck,lab)=>`<div class="lbl" style="margin-top:12px">${lab}</div><input class="inp" type="number" min="0" placeholder="cash $" data-c="${ck}" value="${tc[ck]||''}">`+
    T.filter(t=>t.group&&ownerOf(m,t.i)===who&&(t.type!=='prop'||T.filter(x=>x.group===t.group).every(x=>hsOf(m,x.i)===0))).map(t=>`<label class="trl"><input type="checkbox" data-k="${key}" data-s="${t.i}" ${tc[key].includes(t.i)?'checked':''}> ${t.name}${mgOf(m,t.i)?' (mortgaged)':''}</label>`).join('');
  el.innerHTML=`<div class="manage" style="width:min(460px,94vw)"><h2>New trade offer</h2>
   <select class="inp" id="tsel">${m.pl.map((p,i)=>i!==me&&p[6]?`<option value="${i}" ${i===tc.to?'selected':''}>trade with ${esc(p[1])}</option>`:'').join('')}</select>
   ${side(me,'gp','gc','You give')}${side(tc.to,'rp','rc','You ask for (price $ + cards)')}
   <div class="cbtns" style="margin-top:14px"><button class="btn pri" id="tsend">Send offer</button><button class="btn" data-a="done">Cancel</button></div></div>`;el.classList.add('on');
  $('tsel').onchange=e=>{tc.to=+e.target.value;tc.rp=[];drawTrade()};
  el.querySelectorAll('input[data-c]').forEach(x=>x.oninput=()=>{tc[x.dataset.c]=Math.max(0,parseInt(x.value)||0)});
  el.querySelectorAll('input[data-k]').forEach(x=>x.onchange=()=>{const k=x.dataset.k,s=+x.dataset.s;tc[k]=x.checked?[...tc[k],s]:tc[k].filter(v=>v!==s)});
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
  m.evs.forEach((e,k)=>{const h=evHTML(m,e);if(h)evPush(h[0],h[1],k===0?delay:0,h[2])});
  timerSync(m);cashFx(m);renderPanels(m);renderBoard(m);syncTokens(m);renderCenter(m);renderDecide(m);
  if(modal==='manage')mgDraw();
  if(modal==='trade'&&(m.tr||m.auc||m.ph!=='run'))closeModal()}
$('sndBtn').onclick=()=>{muted=!muted;$('sndBtn').textContent=muted?'🔇':'🔊'};
addEventListener('keydown',e=>{if(e.key!=='Enter'&&e.key!==' ')return;if(/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)||modal)return;
  const b=document.querySelector('#decide.on button[data-p]:not(:disabled)')||document.querySelector('#actions button[data-p]:not(:disabled)');if(b){e.preventDefault();b.click()}});
