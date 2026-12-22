/* ---------- dashboard, achievements, Mayor, Mystery Properties, customization ---------- */
/* profile (this device only): avatar, dice skin, board theme, achievements ever unlocked */
const PROF=(()=>{let p={};try{p=JSON.parse(localStorage.eprof||'{}')}catch(e){}
  return Object.assign({av:Math.floor(Math.random()*AVATARS.length),dice:'classic',theme:'classic',unl:[]},p)})();
const saveProf=()=>{try{localStorage.eprof=JSON.stringify(PROF)}catch(e){}};
const unlocked=req=>!req||PROF.unl.includes(req);
function applyLook(){if(!unlocked((DICE[PROF.dice]||[])[1]))PROF.dice='classic';if(!unlocked((THEMES[PROF.theme]||[])[1]))PROF.theme='classic';
  document.body.dataset.dice=PROF.dice;document.body.dataset.theme=PROF.theme}
applyLook();
const RCOL=['#94a3b8','#3b82f6','#a855f7','#f59e0b'];
const achOf=id=>ACH.find(a=>a[0]===id);
const trOf=id=>TRAITS.find(t=>t[0]===id);

/* ----- dashboard + achievements ----- */
function dashHTML(m,i){const d=m.db&&m.db[i];if(!d)return'';const R=(k,v,c)=>`<div class="dr ${c||''}"><span>${k}</span><b>${v}</b></div>`;
  return`<div class="dash">${R('Cash',fmt(d.cash))}${R('Property value',fmt(d.pv))}${R('Buildings',fmt(d.bv))}${d.sav?R('Savings',fmt(d.sav)):''}${R('Mortgages owed','−'+fmt(d.liab),'neg')}${R('Net worth',fmt(d.nw),'big')}
   ${R('Rent earned',fmt(d.rc))}${R('Rent paid',fmt(d.rp))}${R('Total income',fmt(d.inc))}${R('Total expenses',fmt(d.exp))}
   ${R('Properties',d.own)}${R('Mortgaged',d.mgN)}${R('Bought',d.buy)}${R('Most expensive buy',fmt(d.hb))}${R('Highest rent paid',fmt(d.hr))}
   ${R('Trades',d.tr)}${R('Auctions won',d.aw)}${R('Times jailed',d.jail)}${R('Peak net worth',fmt(d.peak))}</div>`}
function achHTML(m,i){const got=(m.ach&&m.ach[i])||[];if(!m.cfg.ach)return'<p class="sub">Achievements are off in this game.</p>';
  return`<div class="achg">${ACH.map(a=>`<div class="achi ${got.includes(a[0])?'on':''}" title="${esc(a[3])}"><span>${a[1]}</span><b>${a[2]}</b><small>${esc(a[3])}${a[6]?' · +'+fmt(a[6]):''}</small></div>`).join('')}</div>`}
function drawStats(){const m=curM;if(!m||!m.db)return;const L=m.pl.map((p,i)=>i);
  const rows=[['Net worth','nw',1],['Cash','cash',1],['Property value','pv',1],['Rent earned','rc',1],['Rent paid','rp',1],['Income','inc',1],['Expenses','exp',1],['Highest rent paid','hr',1],['Most expensive buy','hb',1],['Peak net worth','peak',1],['Properties','own'],['Bought','buy'],['Trades','tr'],['Auctions won','aw'],['Times jailed','jail']];
  $('modal').innerHTML=`<div class="manage" style="width:min(820px,96vw)"><h2>📊 Live statistics</h2><div class="sub">Round ${m.round} · tap a player for their dashboard</div>
   <div class="stw"><table class="stt"><tr><th></th>${L.map(i=>`<th data-v="${i}" style="color:${COLORS[i]}">${AVATARS[m.pl[i][12]]||''}<br>${esc(m.pl[i][1])}</th>`).join('')}</tr>
   ${rows.map(r=>{const v=L.map(i=>m.db[i][r[1]]),best=Math.max(...v);return`<tr><td>${r[0]}</td>${v.map(x=>`<td class="${x===best&&x>0?'best':''}">${r[2]?fmt(x):x}</td>`).join('')}</tr>`}).join('')}
   <tr><td>Achievements</td>${L.map(i=>`<td>${(m.ach[i]||[]).map(a=>achOf(a)[1]).join('')||'—'}</td>`).join('')}</tr></table></div>
   <div class="cbtns" style="justify-content:flex-end;margin-top:12px"><button class="btn pri" data-a="done">Close</button></div></div>`;$('modal').classList.add('on');
  $('modal').querySelectorAll('th[data-v]').forEach(t=>t.onclick=()=>{closeModal();viewPlayer(+t.dataset.v)})}

/* ----- Mayor ----- */
const isMayor=(m,me)=>!!(m.my&&m.my.pi===me&&me>=0);
const hasPw=(m,k)=>!!(m.my&&m.my.on&&m.my.pw.includes(k));
let pickSel=[],pickConfirm=false;
function mayorButtons(m,B,me,mine){if(!m.cfg.mayor||!isMayor(m,me)||m.ph!=='run')return;const M=m.my,P=m.pl[me];
  if(!M.on){B('🏛️ Pick your 3 powers',()=>openPick(),1).classList.add('glow');return}
  if(M.pw.includes('pp')&&M.prot<0)B('🏰 Protect a property',()=>{modal='mayor';drawMayor()}).classList.add('glow');
  if(M.pw.includes('ef')&&M.u.ef!==m.round&&P[3]<EF_BELOW)B('🚑 Emergency Fund +'+fmt(EF_GIVE),()=>act({a:'mef'})).classList.add('glow');
  if(mine&&M.pw.includes('ft')&&RAIL.includes(P[2])&&(m.st==='end'||(m.st==='roll'&&m.rn>0)))B('✈️ Free travel',()=>{modal='travel';drawTravel()});
  if(mine&&m.cfg.mayx&&(m.st==='roll'||m.st==='end')&&!m.auc&&(!M.eo||M.u.fine!==m.round))B('📜 Mayor actions',()=>{modal='mayor';drawMayor()})}
function openPick(){pickSel=[];pickConfirm=false;modal='pick';drawPick()}
function drawPick(){const el=$('modal');
  el.innerHTML=pickConfirm?`<div class="manage" style="width:min(520px,94vw)"><h2>🏛️ Lock these powers?</h2><div class="sub">They stay yours for the whole term and cannot be changed.</div>
     <div class="pwg">${pickSel.map(k=>`<div class="pwc on"><span>${MPW[k][0]}</span><b>${MPW[k][1]}</b><small>${MPW[k][2]}</small></div>`).join('')}</div>
     <div class="cbtns" style="margin-top:14px"><button class="btn pri" id="pkok">Confirm</button><button class="btn" id="pkback">Back</button></div></div>`
    :`<div class="manage" style="width:min(820px,96vw)"><h2>🏛️ You are the Mayor! Pick 3 powers</h2><div class="sub">${pickSel.length}/3 chosen · tap a card to choose</div>
     <div class="pwg">${Object.keys(MPW).map(k=>`<button class="pwc ${pickSel.includes(k)?'on':''}" data-pw="${k}"><span>${MPW[k][0]}</span><b>${MPW[k][1]}</b><small>${MPW[k][2]}</small></button>`).join('')}</div>
     <div class="cbtns" style="margin-top:14px"><button class="btn pri" id="pknext" ${pickSel.length===3?'':'disabled'}>Next</button><button class="btn" data-a="done">Later</button></div></div>`;
  el.classList.add('on');
  el.querySelectorAll('[data-pw]').forEach(b=>b.onclick=()=>{const k=b.dataset.pw;if(pickSel.includes(k))pickSel=pickSel.filter(x=>x!==k);else if(pickSel.length<3)pickSel.push(k);drawPick()});
  if($('pknext'))$('pknext').onclick=()=>{pickConfirm=true;drawPick()};
  if($('pkback'))$('pkback').onclick=()=>{pickConfirm=false;drawPick()};
  if($('pkok'))$('pkok').onclick=()=>{act({a:'mpick',p:pickSel});closeModal()}}
function drawMayor(){const m=curM,el=$('modal'),me=meIdx(m),M=m.my,mine=me===m.ti;
  const left=M?Math.max(0,M.r1-m.round):0;
  const pol=m.pol.length?m.pol.map(p=>`<div class="polc">${POL[p.k][0]} <b>${POL[p.k][1]}</b>${p.s>=0?' · '+esc(T[p.s].name):''} <small>until round ${p.r1}</small></div>`).join(''):'<p class="sub">No city policy is active.</p>';
  let acts='';
  if(M&&isMayor(m,me)&&M.on){
    if(M.pw.includes('pp')&&M.prot<0){const L=T.filter(t=>t.group&&ownerOf(m,t.i)===me);acts+=`<div class="lbl">🏰 Protect one property (for the whole term)</div>${L.length?`<div class="aucc"><select class="inp" id="mprot">${L.map(t=>`<option value="${t.i}">${esc(t.name)}</option>`).join('')}</select><button class="btn pri" id="mprotgo">Protect</button></div>`:'<p class="sub">Buy a property first.</p>'}`}
    if(m.cfg.mayx&&mine&&(m.st==='roll'||m.st==='end')){
      if(M.u.fine!==m.round)acts+=`<div class="lbl">⚖️ Mayor's Fine: one player pays you ${fmt(FINE)} (once a round)</div><div class="aucc"><select class="inp" id="mfine">${m.pl.map((p,i)=>i!==me&&p[6]?`<option value="${i}">${esc(p[1])}</option>`:'').join('')}</select><button class="btn" id="mfinego">Fine</button></div>`;
      if(!M.eo)acts+=`<div class="lbl">📜 Executive Order (once a term)</div><div class="pwg">${Object.keys(POL).map(k=>`<button class="pwc" data-eo="${k}"><span>${POL[k][0]}</span><b>${POL[k][1]}</b><small>${POL[k][2]}</small></button>`).join('')}</div>
        <div class="aucc" id="eotile" style="display:none"><select class="inp" id="eos">${T.map(t=>`<option value="${t.i}">${esc(t.name)}</option>`).join('')}</select><button class="btn pri" id="eogo">Start Road Construction</button></div>`}}
  el.innerHTML=`<div class="manage mayorp" style="width:min(720px,96vw)"><h2>🏛️ City Hall</h2>
   ${M?`<div class="mhead"><span class="av big">${AVATARS[m.pl[M.pi][12]]||''}</span><div><b>Mayor ${esc(m.pl[M.pi][1])}</b><div class="sub">${left} round${left===1?'':'s'} left · term ends at round ${M.r1}</div></div></div>
     <div class="lbl">Powers ${M.on?'(active)':'(not picked yet)'}</div>${M.on?`<div class="pwg">${M.pw.map(k=>`<div class="pwc on"><span>${MPW[k][0]}</span><b>${MPW[k][1]}</b><small>${MPW[k][2]}${k==='pp'&&M.prot>=0?' · protecting '+esc(T[M.prot].name):''}${(k==='ld'||k==='ef')&&M.u[k]===m.round?' · used this round':''}</small></div>`).join('')}</div>`:'<p class="sub">The Mayor is choosing.</p>'}`
     :`<p class="sub">${m.round<=TERM?'The first Mayor is elected after round '+TERM+': the player with the lowest net worth.':'No Mayor right now.'}</p>`}
   <div class="lbl" style="margin-top:12px">City policies</div>${pol}${acts?'<div style="margin-top:12px">'+acts+'</div>':''}
   <div class="lbl" style="margin-top:12px">Past Mayors</div><div class="sub">${m.mh.length?m.mh.map(h=>esc(h.name)+' (round '+h.r+')').join(' · '):'none yet'}</div>
   <div class="cbtns" style="justify-content:flex-end;margin-top:12px">${M&&isMayor(m,me)&&!M.on?'<button class="btn pri" id="mpk">Pick powers</button>':''}<button class="btn" data-a="done">Close</button></div></div>`;
  el.classList.add('on');
  if($('mpk'))$('mpk').onclick=openPick;
  if($('mprotgo'))$('mprotgo').onclick=()=>{act({a:'mprot',s:+$('mprot').value});closeModal()};
  if($('mfinego'))$('mfinego').onclick=()=>{act({a:'mfine',t:+$('mfine').value});closeModal()};
  el.querySelectorAll('[data-eo]').forEach(b=>b.onclick=()=>{const k=b.dataset.eo;if(k==='rc'){$('eotile').style.display='';return}if(confirm(POL[k][1]+': '+POL[k][2]+'?')){act({a:'meo',k});closeModal()}});
  if($('eogo'))$('eogo').onclick=()=>{act({a:'meo',k:'rc',s:+$('eos').value});closeModal()}}
function drawTravel(){const m=curM,me=meIdx(m),P=m.pl[me],el=$('modal');
  el.innerHTML=`<div class="manage" style="width:min(520px,94vw)"><h2>✈️ Free Travel</h2><div class="sub">Pick a railroad. You land there as usual (buy or pay rent).</div>
   <div class="tgrid">${RAIL.filter(s=>s!==P[2]).map(s=>`<div class="gw" data-tv="${s}">${tcard(m,s)}</div>`).join('')}</div>
   <div class="cbtns" style="justify-content:flex-end;margin-top:12px"><button class="btn" data-a="done">Close</button></div></div>`;el.classList.add('on');
  el.querySelectorAll('[data-tv]').forEach(x=>x.onclick=()=>{act({a:'trav',s:+x.dataset.tv});closeModal()})}

/* ----- board: mystery badges, protected property, road works, city policies ----- */
function boardExtras(m){
  const mys={};(m.mys||[]).forEach(x=>mys[x[0]]=x[1]);
  T.forEach(t=>{if(!t.group)return;const el=$('t'+t.i);let b=el.querySelector('.myb');const k=mys[t.i];
    if(k!==undefined&&m.cfg.myst){if(!b){b=document.createElement('b');b.className='myb';el.appendChild(b)}
      if(k){const tr=trOf(k);b.textContent='✦';b.style.background=RCOL[tr[1]];b.title=RAR[tr[1]]+': '+tr[2]+' ('+tr[3]+')';b.classList.add('rv')}else{b.textContent='?';b.style.background='';b.title='Mystery Property: its secret is revealed when someone buys it';b.classList.remove('rv')}}
    else if(b)b.remove()});
  document.querySelectorAll('.t.prot,.t.road').forEach(x=>x.classList.remove('prot','road'));
  if(m.my&&m.my.on&&m.my.prot>=0&&m.my.pw.includes('pp'))$('t'+m.my.prot).classList.add('prot');
  m.pol.forEach(p=>{if(p.k==='rc'&&p.s>=0)$('t'+p.s).classList.add('road')});
  let pb=document.querySelector('#board .polbar');if(!pb){pb=document.createElement('div');pb.className='polbar';document.querySelector('#board .logo').after(pb)}
  pb.innerHTML=(m.my?`<span class="chip" data-mayor>🏛️ ${esc(m.pl[m.my.pi][1])} · ${Math.max(0,m.my.r1-m.round)}r</span>`:'')+m.pol.map(p=>`<span class="chip" data-mayor>${POL[p.k][0]} ${POL[p.k][1]}</span>`).join('')+(m.round?`<span class="chip rd">Round ${m.round}</span>`:'');
  pb.querySelectorAll('[data-mayor]').forEach(c=>c.onclick=()=>{if(!modal){modal='mayor';drawMayor()}})}

/* ----- event cards for the new systems ----- */
function evHTML2(m,e){const nm=i=>esc(m.pl[i][1]),pm=i=>(AVATARS[m.pl[i][12]]||mkOf(m,i))+' '+nm(i);
  switch(e.k){
  case'mayor':if(m.pl[e.p][0]===myId)setTimeout(()=>{if(!modal&&curM.my&&!curM.my.on)openPick()},2600);
    return[eventHTML('🏛️','New Mayor!',pm(e.p)+' has the lowest net worth<br>and runs the city for '+TERM+' rounds',null,'gold'),2600,'win'];
  case'mpick':return[eventHTML('🏛️','Mayor powers',pm(e.p)+' picked:<br>'+m.my.pw.map(k=>MPW[k][0]+' '+MPW[k][1]).join('<br>'),null,'gold'),2600,'buy'];
  case'policy':return[eventHTML(POL[e.c][0],POL[e.c][1],POL[e.c][2]+(e.c==='rc'?'<br>on '+esc(T[e.s].name):''),e.c==='gv'?GIVEAWAY:null,'gold'),2600,'buy'];
  case'polend':return null;
  case'fine':return[eventHTML('⚖️',"Mayor's Fine",pm(e.t)+' pays the Mayor',e.a,'bad'),1900,'lose'];
  case'mef':return[eventHTML('🚑','Emergency Fund',pm(e.p)+' gets city help',e.a,'good'),1700,'coin'];
  case'trav':return[eventHTML('✈️','Free Travel',pm(e.p)+' flies to '+esc(T[e.s].name),null,'gold'),1500,'buy'];
  case'immune':return[eventHTML('🛡️','Mayor immunity',pm(e.p)+' cannot be jailed',null,'good'),1700,'coin'];
  case'road':return[eventHTML('🚧','Road Construction',pm(e.p)+' gets paid for the road works',e.a,'good'),1600,'coin'];
  case'reveal':{const t=trOf(e.t);return[`<div class="card ev reveal r${t[1]}" style="--rc:${RCOL[t[1]]}"><div class="ei">✨</div><div class="rar">${RAR[t[1]].toUpperCase()}</div><h2>${t[2]}</h2><p>${esc(T[e.s].name)}<br>${t[3]}</p></div>`,2800,'win']}
  case'ach':{const a=achOf(e.a);if(m.pl[e.p][0]===myId)gotAch(e.a);return[eventHTML(a[1],'Achievement!',pm(e.p)+' unlocks<br><b>'+a[2]+'</b>',a[6]||null,'gold'),2200,'win']}
  case'bid':if(!RM)sfx('tick');return null;
  case'aucwon':case'build':return null}
  return null}
// an achievement unlocks cosmetics for this device
function gotAch(id){if(PROF.unl.includes(id))return;PROF.unl.push(id);saveProf();
  const L=[...Object.entries(DICE).filter(x=>x[1][1]===id).map(x=>x[1][0]+' dice'),...Object.entries(THEMES).filter(x=>x[1][1]===id).map(x=>x[1][0]+' board')];
  if(L.length)setTimeout(()=>toast('🎨 Unlocked: '+L.join(', ')),2400)}

/* ----- customization ----- */
function drawLook(){const el=$('modal');
  const opt=(o,cur,k)=>Object.entries(o).map(([id,v])=>{const ok=unlocked(v[1]),a=v[1]&&achOf(v[1]);return`<button class="lk ${cur===id?'on':''}" data-${k}="${id}" ${ok?'':'disabled'} title="${ok?'':'Unlock: '+esc(a[2])}"><i class="sw ${k}-${id}"></i>${v[0]}${ok?'':'<small>🔒 '+esc(a[2])+'</small>'}</button>`}).join('');
  el.innerHTML=`<div class="manage" style="width:min(620px,94vw)"><h2>🎨 Customize</h2><div class="sub">Looks only: nothing here changes the game. Saved on this device.</div>
   <div class="lbl">Avatar</div><div class="avg">${AVATARS.map((a,k)=>`<button class="avb ${PROF.av===k?'on':''}" data-av="${k}">${a}</button>`).join('')}</div>
   <div class="lbl" style="margin-top:12px">Dice</div><div class="lkg">${opt(DICE,PROF.dice,'dice')}</div>
   <div class="lbl" style="margin-top:12px">Board theme</div><div class="lkg">${opt(THEMES,PROF.theme,'theme')}</div>
   <div class="cbtns" style="justify-content:flex-end;margin-top:12px"><button class="btn pri" data-a="done">Done</button></div></div>`;el.classList.add('on','front');
  el.querySelectorAll('[data-av]').forEach(b=>b.onclick=()=>{PROF.av=+b.dataset.av;saveProf();if(curM&&curM.ph==='lobby')act({a:'av',k:PROF.av});drawLook();menuAv()});
  el.querySelectorAll('[data-dice]').forEach(b=>b.onclick=()=>{PROF.dice=b.dataset.dice;saveProf();applyLook();drawLook()});
  el.querySelectorAll('[data-theme]').forEach(b=>b.onclick=()=>{PROF.theme=b.dataset.theme;saveProf();applyLook();drawLook()})}
function menuAv(){const b=$('mav');if(b)b.textContent=AVATARS[PROF.av]}
menuAv();
$('mav').onclick=$('lookBtn').onclick=$('lookBtn2').onclick=()=>{if(modal)return;modal='look';drawLook()};
$('statsBtn').onclick=()=>{if(!curM||modal||!curM.db)return;modal='stats';drawStats()};
$('mayorBtn').onclick=()=>{if(!curM||modal)return;modal='mayor';drawMayor()};

/* ----- money tab in the game log: the full ledger from the server ----- */
const SRCN={rent:'Rent',tax:'Tax',buy:'Purchase',auction:'Auction',build:'Building',sell:'Building sold',mort:'Mortgage',unmort:'Unmortgage',go:'GO salary',card:'Card',jail:'Jail fee',trade:'Trade',fee:'Mortgage transfer fee',dep:'Savings deposit',wd:'Savings withdrawal',claim:'Savings + interest',bk:'Bankruptcy',pot:'Jackpot',ach:'Achievement reward',mayor:'Mayor',fine:"Mayor's Fine",policy:'City policy',myst:'Mystery income'};
async function drawLedger(){const m=curM;let L=[];try{L=await(await fetch(API+'/ledger?room='+room+'&tok='+encodeURIComponent(tok))).json()}catch(e){}
  if(modal!=='ledger')return;const who=i=>i===-1?'Bank':i===-2?'Jackpot':esc(m.pl[i][1]);
  $('modal').innerHTML=`<div class="manage logm"><h2>💵 Money log</h2><div class="sub">Every payment, newest first · <a href="#" id="tolog">game log</a></div><div class="loglist">${L.slice().reverse().map(x=>`<div><small>R${x.r}</small> <b>${SRCN[x.src]||x.src}</b> ${who(x.fr)} → ${who(x.to)} <b>${fmt(x.a)}</b>${x.m.length?` <small>(was ${fmt(x.b)}: ${x.m.map(k=>MPW[k]?MPW[k][1]:k==='rr'?'Rent Regulation':k==='th'?'Tax Holiday':trOf(k)?trOf(k)[2]:k).join(', ')})</small>`:''}</div>`).join('')||'<p class="sub">No payments yet.</p>'}</div>
   <div class="cbtns" style="justify-content:flex-end;margin-top:10px"><button class="btn pri" data-a="done">Close</button></div></div>`;$('modal').classList.add('on');
  $('tolog').onclick=e=>{e.preventDefault();modal='log';drawLog()}}

/* called after every snapshot */
function extraRender(m){
  $('mayorBtn').style.display=m.cfg&&m.cfg.mayor&&m.ph!=='lobby'?'':'none';
  $('statsBtn').style.display=m.db?'':'none';
  const me=meIdx(m);$('mayorBtn').classList.toggle('glow',isMayor(m,me)&&m.my&&!m.my.on);
  if(modal==='stats')drawStats();
  if(modal==='mayor'&&!document.activeElement.closest('#modal select'))drawMayor();
  if(modal==='pick'&&!(m.my&&isMayor(m,me)&&!m.my.on))closeModal();
  if(modal==='travel'&&m.st!=='end'&&m.st!=='roll')closeModal()}
