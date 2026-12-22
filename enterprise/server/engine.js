/* ---------- engine: runs on the server, one game state G per room ----------
   The server sets G before every call and provides OUT(snapshot) and KICK(playerId).
   Node 12 compatible (no ?. or ??). */

/* ===== state ===== */
function mNew(id,name,pl,av){let mk=0;while(pl.some(p=>p.mk===mk))mk++;
  return{id,name,mk,av:Number.isInteger(av)&&av>=0&&av<AVATARS.length?av:Math.floor(Math.random()*AVATARS.length),pos:0,cash:1500,jail:0,goj:0,alive:true,dbl:0,lq:0}}
function mStats(){return{buy:0,hb:0,rc:0,rcN:0,rp:0,hr:0,inc:0,exp:0,tr:0,aw:0,jail:0,esc:0,peak:0,spend:0,cb:0}}
function mInit(id,name,av){G={g:'tycoon',v:2,own:id,ph:'lobby',pl:[],o:Array(40).fill(-1),h:Array(40).fill(0),mg:Array(40).fill(0),ti:0,st:'roll',d:[1,1],rn:0,round:0,rd:false,msg:'',log:[],ln:0,evs:[],auc:null,tr:null,debt:null,wv:null,dc:null,er:null,win:'',dk:null,
  cfg:Object.assign({},CFG0),dl:0,dt:0,sig:'',pot:0,endAt:0,bo:[],lg:[],lgn:0,lk:{},my:null,mh:[],pol:[],mys:{},seed:0,maxRent:0};mAdd(id,name,av)}
// saved games from an older version get the new fields with safe defaults
function mMigrate(){const d={v:2,round:0,lg:[],lgn:0,lk:{},my:null,mh:[],pol:[],mys:{},seed:0,maxRent:0,dc:null,bo:[],pot:0};
  for(const k in d)if(G[k]===undefined)G[k]=d[k];G.cfg=Object.assign({},CFG0,G.cfg||{});
  G.pl.forEach(p=>{if(!p.st)p.st=mStats();if(!p.ach)p.ach=[];if(!p.pw)p.pw=[];if(p.lq===undefined)p.lq=0;if(p.av===undefined)p.av=0});G.v=2}
function mAdd(id,name,av){if(G.ph==='lobby'&&G.pl.length<6&&!G.pl.some(p=>p.id===id)){G.pl.push(mNew(id,name,G.pl,av));mLog(name+' joined')}}
function mLog(t){G.msg=t;G.log.push(t);G.ln++;if(G.log.length>200)G.log.shift()}
function mErr(id,t){G.er=[id,t,(G.er?G.er[2]:0)+1]}
function shuf(n){const a=[...Array(n).keys()];for(let i=n-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));const x=a[i];a[i]=a[j];a[j]=x}return a}
function owned(i){let n=0;for(let s=0;s<40;s++)if(G.o[s]===i)n++;return n}

/* ===== event bus: features subscribe instead of changing the rules code ===== */
const BUS=[];
function mEv(o){G.evs.push(o);BUS.forEach(f=>{try{f(o)}catch(e){}})}
BUS.push(function stats(o){const P=i=>G.pl[i]&&G.pl[i].st;
  if(o.k==='sold'){const s=P(o.p);s.buy++;s.hb=Math.max(s.hb,o.a)}
  else if(o.k==='jail')P(o.p).jail++;
  else if(o.k==='free'&&o.dbl)P(o.p).esc++;
  else if(o.k==='trade'){P(o.f).tr++;P(o.t).tr++}
  else if(o.k==='aucwon')P(o.p).aw++});

/* ===== net worth (single source of truth) =====
   cash + savings + every owned property at full price + buildings at cost
   - liabilities: a mortgaged property owes its mortgage value (half the price) */
function mDash(i){const p=G.pl[i];let pv=0,bv=0,liab=0,own=0,mgN=0;
  for(let s=0;s<40;s++)if(G.o[s]===i){own++;pv+=SQ[s][3];bv+=G.h[s]*(SQ[s][5]||0);if(G.mg[s]){mgN++;liab+=SQ[s][3]/2}}
  const sav=p.dep?p.dep.a:0;return{cash:p.cash,sav,pv,bv,liab,nw:p.cash+sav+pv+bv-liab,own,mgN}}
function mNW(i){return mDash(i).nw}
function mRank(){const al=G.pl.map((p,i)=>i).filter(i=>G.pl[i].alive).sort((a,b)=>mNW(b)-mNW(a));return al.concat(G.bo.slice().reverse())}

/* ===== Mayor helpers ===== */
function mHas(pi,k){const M=G.my;return!!(G.cfg.mayor&&M&&M.on&&M.pi===pi&&M.pw.indexOf(k)>=0)}
function mPol(k){for(const p of G.pol)if(p.k===k)return p;return null}
function mTrait(s){const m=G.mys[s];if(!G.cfg.myst||!m||!m.rv||G.o[s]<0||G.mg[s])return null;const t=TRAITS.find(x=>x[0]===m.t);return t?{id:t[0],n:t[2],e:t[4]}:null}
function mShelter(pi){for(const s in G.mys)if(G.o[s]===pi){const t=mTrait(+s);if(t&&t.e.shelter)return t}return null}

/* ===== money pipeline =====
   base -> property trait -> Mayor power -> city policy -> rounded, never negative -> ledger.
   fr/to: player index, -1 the bank (unlimited), -2 the Free Parking pot.
   x.raw: amount already final.  x.mode: 'debt' (unpaid -> debt state), 'min' (pay what you have),
   otherwise the caller has checked the cash.  x.key: idempotency key, a key is paid once. */
const MODN={rn:'Rent Negotiator -25%',td:'Mayor Tax Discount -50%',cd:'Construction Discount -50%',aa:'Auction Advantage -20%',rr:'Rent Regulation -20%',th:'Tax Holiday',shelter:'Tax Shelter'};
TRAITS.forEach(t=>{MODN[t[0]]=t[2]+' '+t[3]});
function mMods(src,base,fr,to,x){let a=base;const m=[];
  if(src==='rent'&&x.s!==undefined){const t=mTrait(x.s);if(t&&t.e.rm){a*=t.e.rm;m.push(t.id)}}
  if(src==='tax'&&fr>=0&&mShelter(fr)){a=0;m.push('shelter')}
  if(src==='rent'&&mHas(fr,'rn')){a*=.75;m.push('rn')}
  if(src==='tax'&&mHas(fr,'td')){a*=.5;m.push('td')}
  if(src==='build'&&mHas(fr,'cd')){a*=.5;m.push('cd')}
  if(src==='auction'&&mHas(fr,'aa')){a-=Math.min(AUC_CAP,a*AUC_OFF);m.push('aa')}
  if(src==='rent'&&mPol('rr')){a*=.8;m.push('rr')}
  if(src==='tax'&&mPol('th')){a=0;m.push('th')}
  return[Math.max(0,Math.round(a)),m]}
function mQuote(src,base,fr,to,x){return mMods(src,base,fr,to,x||{})[0]}
const FIN={dep:1,wd:1,mort:1,unmort:1};  // own money or loans: not income or expense
function mTx(fr,to,base,src,x){x=x||{};
  if(x.key){if(G.lk[x.key])return true;G.lk[x.key]=1}
  const q=x.raw?[Math.max(0,Math.round(base)),[]]:mMods(src,base,fr,to,x);let a=q[0];const mods=q[1];
  if(fr>=0&&G.pl[fr].cash<a){
    if(x.mode==='min')a=G.pl[fr].cash;
    else if(x.mode==='debt'){G.debt={pi:fr,to,amt:a,src,s:x.s};G.st='debt';mModLog(mods,base,a);
      mLog(G.pl[fr].name+' owes $'+a+(to>=0?' to '+G.pl[to].name:'')+': raise cash or go bankrupt');return false}
    else{if(x.key)delete G.lk[x.key];return false}}
  if(fr===-2)a=Math.min(a,G.pot);
  if(fr>=0)G.pl[fr].cash-=a;else if(fr===-2)G.pot-=a;
  if(to>=0)G.pl[to].cash+=a;else if(to===-2)G.pot+=a;
  G.lg.push({n:++G.lgn,r:G.round,src,fr,to,b:Math.round(base),a,m:mods});if(G.lg.length>1000)G.lg.shift();
  if(!FIN[src]){if(to>=0)G.pl[to].st.inc+=x.ia!==undefined?x.ia:a;if(fr>=0)G.pl[fr].st.exp+=a}
  if(src==='rent'&&fr>=0&&to>=0){const P=G.pl[fr].st,O=G.pl[to].st;P.rp+=a;P.hr=Math.max(P.hr,a);O.rc+=a;O.rcN++;
    if(a>=500&&a>G.maxRent)P.spend=1;G.maxRent=Math.max(G.maxRent,a)}
  mModLog(mods,base,a);return true}
function mModLog(mods,base,a){if(mods.length&&a!==Math.round(base))mLog('   '+mods.map(k=>MODN[k]).join(', ')+': $'+Math.round(base)+' → $'+a)}
const bankOrPot=()=>G.cfg.jp?-2:-1;

/* ===== achievements (data in ACH, checked after every change) ===== */
function mAchChk(){if(!G.cfg.ach||G.ph!=='run')return;
  G.pl.forEach((p,i)=>{if(!p.alive)return;const d=mDash(i),s=p.st;s.peak=Math.max(s.peak,d.nw);
    if(G.round>=3&&!p.lowR&&d.nw<G.cfg.cash*.25)p.lowR=G.round;
    if(p.lowR&&G.round-p.lowR>=5&&d.nw>=G.cfg.cash*1.5)s.cb=1;
    const val={own:d.own,nw:d.nw,sets:Object.keys(MG).filter(g=>MG[g].every(k=>G.o[k]===i)).length};
    ACH.forEach(a=>{if(p.ach.indexOf(a[0])>=0)return;const v=val[a[4]]!==undefined?val[a[4]]:s[a[4]];if(v<a[5])return;
      p.ach.push(a[0]);mLog('🏆 '+p.name+' unlocks '+a[2]);mEv({k:'ach',p:i,a:a[0]});
      if(a[6])mTx(-1,i,a[6],'ach',{raw:1,key:'ach:'+a[0]+':'+p.id})})})}

/* ===== lobby ===== */
function mSetCfg(k,v){if(G.ph!=='lobby'&&k!=='rx')return;if(CFGV[k]&&CFGV[k].indexOf(v)>=0)G.cfg[k]=v}
function mStart(){if(G.ph!=='lobby'||G.pl.length<2)return;G.ph='run';G.dk={h:shuf(CH.length),c:shuf(CCH.length)};G.ti=0;G.st='roll';G.rd=false;G.log=[];G.sig='';G.pot=0;G.bo=[];G.round=1;
  G.lg=[];G.lgn=0;G.lk={};G.my=null;G.mh=[];G.pol=[];G.mys={};G.maxRent=0;G.dc=null;G.wv=null;
  G.endAt=G.cfg.tl?Date.now()+G.cfg.tl*60000:0;
  G.pl.forEach(p=>{p.to=0;p.afk=false;p.cash=G.cfg.cash;p.sr=0;p.sj=0;p.pw=[];p.dep=null;p.st=mStats();p.ach=[];p.lowR=0;p.tvr=-1});
  if(G.cfg.myst)mMystInit();
  mLog('Game started');mLog('Round 1');mLog(G.pl[0].name+"'s turn")}
function mReset(){if(G.ph!=='over')return;const keep=G.pl.filter(p=>!p.gone);G.pl=[];keep.forEach(p=>{const n=mNew(p.id,p.name,G.pl,p.av);n.mk=p.mk;G.pl.push(n)});
  G.o.fill(-1);G.h.fill(0);G.mg.fill(0);G.ph='lobby';G.auc=G.tr=G.debt=G.wv=G.dc=null;G.win='';G.log=[];G.evs=[];G.my=null;G.pol=[];G.mys={}}
function mOff(id,v){const p=G.pl.find(q=>q.id===id);if(p&&!!p.off!==v){p.off=v;mLog(p.name+(v?' lost connection':' is back'))}}
// a player leaves for good: out of the lobby, or bankrupt to the bank mid-game; the room owner role moves on
function mDrop(id){const i=G.pl.findIndex(p=>p.id===id);if(i<0)return;
  if(G.ph==='lobby')G.pl.splice(i,1);
  else{G.pl[i].gone=true;
    if(G.ph==='run'&&G.pl[i].alive){mLog(G.pl[i].name+' left the game');if(G.auc)mAucOut(i);mBust(i,-1);if(G.auc)mAucChk()}}
  if(G.own===id){const n=G.pl.find(p=>!p.gone&&p.id!==id);G.own=n?n.id:'';if(n)mLog(n.name+' now runs the room')}}

/* ===== rounds: a round ends when every player still in the game has had a turn ===== */
function mNext(){const prev=G.ti;G.pl[G.ti].dbl=0;G.rd=false;G.auc=null;G.dc=null;let n=G.pl.length;
  do{G.ti=(G.ti+1)%G.pl.length}while(!G.pl[G.ti].alive&&--n>0);
  if(G.ti<=prev)mRound();
  if(G.ph!=='run')return;G.st='roll';const p=G.pl[G.ti];mLog(p.name+"'s turn"+(p.jail?' (in jail)':''))}
function mRound(){G.round++;mLog('Round '+G.round);
  G.pol=G.pol.filter(p=>{if(p.r1>G.round)return true;mLog(POL[p.k][1]+' has ended');mEv({k:'polend',c:p.k});return false});
  if(G.cfg.mayor&&((!G.my&&G.round===TERM+1)||(G.my&&G.round>=G.my.r1)))mElect();
  if(G.my&&mHas(G.my.pi,'sal')){mTx(-1,G.my.pi,SALARY,'mayor',{raw:1});mLog("Mayor's salary: "+G.pl[G.my.pi].name+' +$'+SALARY)}
  for(const s in G.mys){const t=mTrait(+s);if(t&&t.e.inc&&G.pl[G.o[s]].alive){mTx(-1,G.o[s],t.e.inc,'myst',{raw:1});mLog(t.n+' pays '+G.pl[G.o[s]].name+' $'+t.e.inc)}}}

/* ===== Mayor: the poorest player, every TERM rounds ===== */
function mCands(skip){return G.pl.map((p,i)=>i).filter(i=>G.pl[i].alive&&skip.indexOf(i)<0)
  .sort((a,b)=>mNW(a)-mNW(b)||G.pl[a].cash-G.pl[b].cash||a-b)}
function mElect(){const al=G.pl.filter(p=>p.alive).length;if(al<2){G.my=null;return}
  const prev=G.my?G.my.pi:-1,c=mCands(MAYOR_AGAIN||prev<0?[]:[prev]);if(!c.length)return;
  mMayor(c[0],G.round+TERM,'elected')}
function mMayor(pi,r1,how){G.my={pi,r1,pw:[],on:0,prot:-1,eo:0,u:{}};G.mh.push({pi,name:G.pl[pi].name,r:G.round});
  mLog('🏛️ '+G.pl[pi].name+' is '+how+' Mayor until round '+r1);mEv({k:'mayor',p:pi})}
function mMayorGone(i){if(!G.my||G.my.pi!==i)return;const c=mCands([i]),r1=G.my.r1;G.my=null;
  if(c.length&&G.pl.filter(p=>p.alive).length>=2)mMayor(c[0],r1,'the new');}

/* ===== Mystery Properties: traits drawn from a stored seed, secret until the property is bought ===== */
function rng(seed){let a=seed>>>0;return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function mMystInit(){G.seed=Math.floor(Math.random()*4294967296);const R=rng(G.seed),streets=SQ.map((q,i)=>i).filter(i=>SQ[i][2]==='p');G.mys={};
  for(let k=0;k<MYST_N&&streets.length;k++){const s=streets.splice(Math.floor(R()*streets.length),1)[0];
    let w=R()*RAR_W.reduce((u,x)=>u+x,0),r=0;while(w>=RAR_W[r]){w-=RAR_W[r];r++}
    const opts=TRAITS.filter(t=>t[1]===r);G.mys[s]={t:opts[Math.floor(R()*opts.length)][0],rv:0}}}
function mReveal(s){const m=G.mys[s];if(!G.cfg.myst||!m||m.rv)return;m.rv=1;const t=TRAITS.find(x=>x[0]===m.t);
  mLog('✨ Mystery revealed: '+SQ[s][1]+' is '+RAR[t[1]]+' "'+t[2]+'" ('+t[3]+')');mEv({k:'reveal',s,t:m.t})}

/* ===== moves, landing, cards ===== */
function mGive(s,to){G.o[s]=to;if(G.mg[s])mTx(to,-1,Math.round(SQ[s][3]*.05),'fee',{raw:1,mode:'min'})}
function mBust(i,to){const p=G.pl[i];G.tr=null;G.wv=null;
  if(p.dep){mTx(-1,i,p.dep.a,'wd',{raw:1});p.dep=null}if(p.pw&&p.pw.length){G.dk.c.push.apply(G.dk.c,p.pw);p.pw=[]}
  mTx(i,to>=0?to:-1,p.cash,'bk',{raw:1});if(to>=0)G.pl[to].goj+=p.goj;
  for(let s=0;s<40;s++)if(G.o[s]===i){G.h[s]=0;if(to>=0)mGive(s,to);else{G.o[s]=-1;G.mg[s]=0}}
  p.goj=0;p.alive=false;G.debt=null;G.bo.push(i);
  mLog(to>=0?p.name+' is bankrupt! assets go to '+G.pl[to].name:p.name+' is out of the game');mEv({k:'bk',p:i,to});
  mMayorGone(i);
  const al=G.pl.filter(q=>q.alive);
  if(al.length<2){G.ph='over';G.st='over';G.auc=null;G.win=al[0]?al[0].name:'';return}
  if(G.ti===i)mNext()}
function mAfter(){if(G.ph!=='run')return;const p=G.pl[G.ti];if(!p.alive){mNext();return}G.st=(G.rd&&!p.jail)?'roll':'end'}
function mDebtChk(){if(G.ph!=='run'||G.st!=='debt'||!G.debt)return;const d=G.debt,p=G.pl[d.pi];
  if(p.cash>=d.amt){G.debt=null;mTx(d.pi,d.to,d.amt,d.src,{raw:1,s:d.s});mLog(p.name+' paid $'+d.amt);mAfter()}}
function mRent(s,opt){opt=opt||{};const q=SQ[s],ow=G.o[s];
  if(q[2]==='p'){if(G.h[s]>0)return q[6][G.h[s]];return MG[q[4]].every(k=>G.o[k]===ow)?q[6][0]*2:q[6][0]}
  if(q[2]==='r'){const n=RAIL.filter(k=>G.o[k]===ow).length;return 25*(1<<(n-1))*(opt.rm||1)}
  const n=UTIL.filter(k=>G.o[k]===ow).length;return(G.d[0]+G.d[1])*(opt.ud||(n===2?10:4))}
function mRentPay(pi,ow,amt,s,raw){const p=G.pl[pi],a=raw?amt:mQuote('rent',amt,pi,ow,{s});
  mLog(p.name+' pays $'+a+' rent to '+G.pl[ow].name+' ('+SQ[s][0]+')');mEv({k:'rent',p:pi,o:ow,s,a});G.pl[ow].sr=(G.pl[ow].sr||0)+a;
  if(raw)mTx(pi,ow,a,'rent',{raw:1,mode:'debt',s});else mTx(pi,ow,amt,'rent',{mode:'debt',s})}
function mUsePw(p,k){const j=p.pw.findIndex(c=>CCH[c][2]===k);if(j<0)return false;G.dk.c.push(p.pw.splice(j,1)[0]);return true}
// returns false when Jail Immunity stops it
function mJail(pi){const p=G.pl[pi];
  if(mHas(pi,'ji')){mLog('🛡️ Mayor immunity: '+p.name+' stays out of jail');mEv({k:'immune',p:pi});return false}
  p.pos=10;p.jail=1;p.sj=(p.sj||0)+1;p.dbl=0;G.rd=false;mLog(p.name+' goes to jail');mEv({k:'jail',p:pi});return true}
function mSavMove(p,s){const d=p.dep;if(!d||d.ok)return;const mv=(s-p.pos+40)%40,need=((d.at-p.pos+40)%40)||40;
  if(mv>0&&mv>=need){d.ok=1;mLog(p.name+"'s savings matured: claim $"+Math.round(d.a*(1+SAV_RATE)))}}
function mGo(pi,s,opt){const p=G.pl[pi];mSavMove(p,s);if(s<p.pos){mTx(-1,pi,200,'go',{raw:1});mLog(p.name+' passes GO: +$200');mEv({k:'go',p:pi})}p.pos=s;mLand(pi,opt)}
function mLand(pi,opt){const p=G.pl[pi],s=p.pos,q=SQ[s],t=q[2];
  const rc=mPol('rc');if(rc&&rc.s===s){mTx(-1,pi,ROAD_PAY,'policy',{raw:1});mLog('🚧 Road Construction pays '+p.name+' $'+ROAD_PAY);mEv({k:'road',p:pi,a:ROAD_PAY})}
  if(t==='p'||t==='r'||t==='u'){const ow=G.o[s];
    if(ow<0){G.st='buy';mLog(p.name+' landed on '+q[1]+' ($'+q[3]+')');return}
    if(ow!==pi&&!G.mg[s]){const base=mRent(s,opt),r=mQuote('rent',base,pi,ow,{s});
      if(r>0&&p.pw.some(c=>CCH[c][2]==='rw')){G.st='waive';G.wv={pi,to:ow,amt:r,s};mLog(p.name+' owes $'+r+' rent to '+G.pl[ow].name+': use the Rent Waiver?');return}
      mRentPay(pi,ow,base,s)}
    else mLog(p.name+' landed on '+q[1])}
  else if(t==='t'){const a=mQuote('tax',q[3],pi,-1);mLog(p.name+(a?' pays '+q[0]+': $'+a:' pays no '+q[0]));if(a)mEv({k:'tax',p:pi,s,a});mTx(pi,bankOrPot(),q[3],'tax',{mode:'debt',s})}
  else if(t==='x'){mLog(p.name+' is sent to jail');mJail(pi)}
  else if(t==='c'||t==='h')mCard(pi,t);
  else if(t==='f'&&G.cfg.jp&&G.pot>0){const a=G.pot;mTx(-2,pi,a,'pot',{raw:1});mLog(p.name+' wins the Free Parking jackpot: $'+a);mEv({k:'pot',p:pi,a})}
  else if(t==='g'&&G.cfg.dgo){mTx(-1,pi,200,'go',{raw:1});mLog(p.name+' landed exactly on GO: +$200 more');mEv({k:'go',p:pi})}
  else mLog(p.name+' landed on '+q[1]);
  if(G.st==='move')mAfter()}
function mCard(pi,t){const p=G.pl[pi],dk=G.dk[t],i=dk.shift(),c=(t==='h'?CH:CCH)[i],k=c[1];
  if(k!=='goj'&&k!=='pw')dk.push(i);
  mLog((t==='h'?'Chance: ':'Community Chest: ')+c[0]);mEv({k:'card',p:pi,d:t,t:c[0]});
  if(k==='to')mGo(pi,c[2]);
  else if(k==='cash'){if(c[2]>0)mTx(-1,pi,c[2],'card',{raw:1});else mTx(pi,bankOrPot(),-c[2],'card',{raw:1,mode:'debt'})}
  else if(k==='goj')p.goj++;
  else if(k==='pw')p.pw.push(i);
  else if(k==='back'){p.pos=(p.pos+40-c[2])%40;mLand(pi)}
  else if(k==='jail')mJail(pi);
  else if(k==='rr'){let s=RAIL.find(x=>x>p.pos);if(s===undefined)s=5;mGo(pi,s,{rm:2})}
  else if(k==='ut'){let s=UTIL.find(x=>x>p.pos);if(s===undefined)s=12;mGo(pi,s,{ud:10})}
  else if(k==='rep'){let n=0;for(let s=0;s<40;s++)if(G.o[s]===pi){const h=G.h[s];n+=h===5?c[3]:h*c[2]}mTx(pi,bankOrPot(),n,'card',{raw:1,mode:'debt'})}
  else if(k==='each'){const o=G.pl.map((q,j)=>j).filter(j=>G.pl[j].alive&&j!==pi);
    if(c[2]>0)o.forEach(j=>mTx(j,pi,c[2],'card',{raw:1,mode:'min'}));
    else{const n=-c[2];if(p.cash>=n*o.length)o.forEach(j=>mTx(pi,j,n,'card',{raw:1}));else mTx(pi,-1,n*o.length,'card',{raw:1,mode:'debt'})}}}
function dice(){return[1+Math.floor(Math.random()*6),1+Math.floor(Math.random()*6)]}
function mRoll(pi){const d=dice();G.rn++;G.d=d;
  if(mHas(pi,'ld')&&G.my.u.ld!==G.round){G.dc={a:d,b:null};G.st='lucky';mLog(G.pl[pi].name+' rolled '+d[0]+'+'+d[1]+': keep it or use Lucky Dice?');return}
  mMove(pi,d)}
function mMove(pi,d){const p=G.pl[pi],a=d[0],b=d[1],dbl=a===b;G.d=d;G.dc=null;G.st='move';
  if(p.jail){
    if(dbl){p.jail=0;G.rd=false;mLog(p.name+' rolled doubles: out of jail');mEv({k:'free',p:pi,dbl:1})}
    else if(p.jail>=3&&p.cash>=50){p.jail=0;G.rd=false;mTx(pi,-1,50,'jail',{raw:1});mLog(p.name+' pays $50 and leaves jail');mEv({k:'free',p:pi})}
    else{p.jail=Math.min(3,p.jail+1);G.rd=false;mLog(p.name+' stays in jail ('+a+'+'+b+')');mAfter();return}
  }else{G.rd=dbl;p.dbl=dbl?p.dbl+1:0;
    if(p.dbl>=3){mLog(p.name+' rolled doubles 3 times');if(mJail(pi)){mAfter();return}G.rd=false;p.dbl=0}}
  mGo(pi,(p.pos+a+b)%40)}
function mSold(pi,s,a){G.o[s]=pi;mEv({k:'sold',p:pi,s,a});const q=SQ[s];mReveal(s);if(q[2]==='p'&&MG[q[4]].every(k=>G.o[k]===pi))mEv({k:'set',p:pi,g:q[4]})}

/* ===== auctions: server clock, bids checked against the bid the player saw ===== */
function mDecline(pi){const p=G.pl[pi];if(G.cfg.auc)mAucStart(p.pos);else{mLog(p.name+' declines '+SQ[p.pos][1]);mAfter()}}
function mAucStart(s){G.auc={s,bid:0,lead:-1,out:[],end:Date.now()+AUC_MS};G.st='auction';mLog('Auction: '+SQ[s][1])}
function mAucOut(i){const A=G.auc;if(!A)return;if(A.out.indexOf(i)<0)A.out.push(i);if(A.lead===i){A.lead=-1;A.bid=0}}
function mAucChk(){const A=G.auc;if(!A)return;const act=G.pl.map((p,i)=>i).filter(i=>G.pl[i].alive&&A.out.indexOf(i)<0);
  if((A.lead>=0&&act.length<=1)||(A.lead<0&&act.length===0))mAucEnd()}
function mAucEnd(){const A=G.auc;if(!A)return;G.auc=null;
  const pay0=A.lead>=0?mQuote('auction',A.bid,A.lead,-1):0;
  if(A.lead>=0&&G.pl[A.lead].cash<pay0){mLog(G.pl[A.lead].name+' can no longer pay: '+SQ[A.s][1]+' stays unsold');A.lead=-1}
  if(A.lead>=0){const w=G.pl[A.lead],pay=pay0;
    mTx(A.lead,-1,A.bid,'auction');mSold(A.lead,A.s,pay);mEv({k:'aucwon',p:A.lead,s:A.s,a:pay});
    mLog(w.name+' wins '+SQ[A.s][1]+' for $'+pay+(pay<A.bid?' (bid $'+A.bid+')':''))}
  else mLog('No bids: '+SQ[A.s][1]+' stays unsold');
  mAfter()}
function mBid(pi,v,seen){const A=G.auc,p=G.pl[pi],now=Date.now();if(!A||A.out.indexOf(pi)>=0||now>=A.end)return'The auction is over';
  if(seen!==undefined&&seen!==A.bid)return'Someone bid first: the bid is now $'+A.bid;
  if(!Number.isInteger(v)||v<=A.bid||v>p.cash)return'Bid must be higher and within your cash';
  A.bid=v;A.lead=pi;if(A.end-now<AUC_EXT)A.end=now+AUC_EXT;mEv({k:'bid',p:pi,a:v});return''}

/* ===== trades ===== */
function mTrChk(T2){const f=G.pl[T2.f],t=G.pl[T2.t];if(!f.alive||!t.alive)return'Player gone';
  if(T2.gc>f.cash)return f.name+' lacks the cash';if(T2.rc>t.cash)return t.name+' lacks the cash';
  if(!T2.gc&&!T2.rc&&!T2.gp.length&&!T2.rp.length)return'Empty offer';
  const ok=(L,w)=>L.every(s=>G.o[s]===w&&(SQ[s][2]!=='p'||MG[SQ[s][4]].every(k=>G.h[k]===0)));
  return ok(T2.gp,T2.f)&&ok(T2.rp,T2.t)?'':'Invalid properties (sell buildings first)'}
function mTrDo(T2){if(T2.gc)mTx(T2.f,T2.t,T2.gc,'trade',{raw:1});if(T2.rc)mTx(T2.t,T2.f,T2.rc,'trade',{raw:1});
  T2.gp.forEach(s=>mGive(s,T2.t));T2.rp.forEach(s=>mGive(s,T2.f));mLog('Trade done: '+G.pl[T2.f].name+' & '+G.pl[T2.t].name);mEv({k:'trade',f:T2.f,t:T2.t});
  [T2.f,T2.t].forEach(w=>{Object.keys(MG).forEach(g=>{if(MG[g].every(k=>G.o[k]===w)&&MG[g].some(k=>T2.gp.concat(T2.rp).indexOf(k)>=0))mEv({k:'set',p:w,g})})})}

/* ===== player messages ===== */
const ownerOnly={cfg:1,start:1,reset:1,kick:1};
function mMsg(id,o){if(!o||typeof o.a!=='string')return;const pi=G.pl.findIndex(p=>p.id===id);if(pi<0)return;const p=G.pl[pi];
  if(Number.isInteger(o.q)){if(o.q<=p.lq)return;p.lq=o.q}   // same action sent twice: ignored
  if(ownerOnly[o.a]&&id!==G.own)return mErr(id,'Only the room owner can do that');
  if(o.a==='kick'){const v=G.pl[o.i];if(!v||v.id===id)return;if(G.ph==='run'&&!(v.afk&&v.alive))return;mLog(v.name+' was removed'+(G.ph==='run'?' (AFK)':''));KICK(v.id);mDrop(v.id);return}
  if(G.ph==='lobby'){
    if(o.a==='mk'&&Number.isInteger(o.k)&&o.k>=0&&o.k<MARKERS.length&&!G.pl.some((q,j)=>j!==pi&&q.mk===o.k))p.mk=o.k;
    else if(o.a==='av'&&Number.isInteger(o.k)&&o.k>=0&&o.k<AVATARS.length)p.av=o.k;
    else if(o.a==='cfg')mSetCfg(o.k,o.v);
    else if(o.a==='start')mStart();
    return}
  if(o.a==='reset')return mReset();
  if(o.a==='cfg'&&o.k==='rx')return mSetCfg(o.k,o.v);
  if(G.ph!=='run'||!p.alive)return;
  if(o.a!=='rx'){p.to=0;p.afk=false}
  mAct(pi,o);mDebtChk()}
function mAct(pi,o){const p=G.pl[pi],a=o.a,s=o.s,me=pi===G.ti,err=t=>mErr(p.id,t),q=SQ[s],M=G.my,isM=!!(M&&M.pi===pi);
  if(['build','unmort','tr','grab','dep','claim','trav','meo','mfine'].indexOf(a)>=0&&(G.auc||G.st==='debt'||G.st==='waive'||G.st==='lucky'))return err('Not possible right now');
  switch(a){
  case'roll':if(me&&G.st==='roll')mRoll(pi);break;
  case'lkeep':if(me&&G.st==='lucky'&&G.dc)mMove(pi,G.dc.b||G.dc.a);break;
  case'lre':if(me&&G.st==='lucky'&&G.dc&&!G.dc.b){M.u.ld=G.round;G.dc.b=dice();G.d=G.dc.b;mLog(p.name+' uses Lucky Dice: '+G.dc.b[0]+'+'+G.dc.b[1])}break;
  case'luse':if(me&&G.st==='lucky'&&G.dc&&G.dc.b)mMove(pi,o.i?G.dc.b:G.dc.a);break;
  case'jpay':if(me&&G.st==='roll'&&p.jail&&p.cash>=50){mTx(pi,-1,50,'jail',{raw:1});p.jail=0;mLog(p.name+' pays $50 to leave jail');mEv({k:'free',p:pi})}break;
  case'jcard':if(me&&G.st==='roll'&&p.jail&&p.goj>0){p.goj--;G.dk.h.push(CH.findIndex(c=>c[1]==='goj'));p.jail=0;mLog(p.name+' uses a Get Out of Jail Free card');mEv({k:'free',p:pi})}break;
  case'buy':{if(!me||G.st!=='buy')break;const b=SQ[p.pos];if(p.cash<b[3]){err('Not enough cash');break}
    mTx(pi,-1,b[3],'buy');mLog(p.name+' buys '+b[1]+' for $'+b[3]);mSold(pi,p.pos,b[3]);mAfter();break}
  case'auc':if(me&&G.st==='buy')mDecline(pi);break;
  case'rx':{const now=Date.now();if(!G.cfg.rx||!Number.isInteger(o.e)||o.e<0||o.e>5||now-(p.rxt||0)<1500)break;p.rxt=now;mEv({k:'rx',p:pi,e:o.e});break}
  case'bid':{const e=mBid(pi,o.v,o.b);if(e)err(e);else mAucChk();break}
  case'pass':if(G.auc&&G.auc.out.indexOf(pi)<0){mAucOut(pi);mAucChk()}break;
  case'end':if(me&&G.st==='end')mNext();break;
  case'wvuse':case'wvpay':{const w=G.wv;if(G.st!=='waive'||!w||w.pi!==pi)break;G.wv=null;G.st='move';
    if(a==='wvuse'&&mUsePw(p,'rw')){mLog(p.name+' uses a Rent Waiver and skips $'+w.amt);mEv({k:'pw',p:pi,c:'rw',a:w.amt})}else mRentPay(pi,w.to,w.amt,w.s,1);
    if(G.st==='move')mAfter();break}
  case'grab':{if(!me||['roll','end'].indexOf(G.st)<0||!q||['p','r','u'].indexOf(q[2])<0)break;const ow=G.o[s];
    if(ow<0||ow===pi||!G.pl[ow].alive){err('Pick a property another player owns');break}
    if(q[2]==='p'&&MG[q[4]].some(k=>G.h[k]>0)){err('That colour set has buildings: they must be sold first');break}
    if(M&&M.on&&M.prot===s&&ow===M.pi&&mHas(M.pi,'pp')){err('The Mayor protects this property');break}
    if(!mUsePw(p,'pg')){err('You have no Property Grab card');break}
    mGive(s,pi);mLog(p.name+' grabs '+q[1]+' from '+G.pl[ow].name+'!');mEv({k:'grab',p:pi,o:ow,s});
    if(q[2]==='p'&&MG[q[4]].every(k=>G.o[k]===pi))mEv({k:'set',p:pi,g:q[4]});break}
  case'dep':{if(!G.cfg.sav||!me||['roll','end'].indexOf(G.st)<0)break;const v=o.v;if(p.dep){err('You already have savings: claim or withdraw first');break}
    if(!Number.isInteger(v)||v<1||v>p.cash){err('Deposit must be between $1 and your cash');break}
    mTx(pi,-1,v,'dep',{raw:1});p.dep={a:v,at:p.pos,ok:0};mLog(p.name+' deposits $'+v+' in savings');break}
  case'claim':{const d=p.dep;if(!me||!d||!d.ok)break;const x=Math.round(d.a*(1+SAV_RATE));p.dep=null;mTx(-1,pi,x,'claim',{raw:1,ia:x-d.a});mLog(p.name+' claims savings: $'+x);mEv({k:'sav',p:pi,a:x});break}
  case'wd':{const d=p.dep;if(!d)break;p.dep=null;mTx(-1,pi,d.a,'wd',{raw:1});mLog(p.name+' withdraws savings early: $'+d.a+' (no interest)');break}
  case'bk':if(G.st==='debt'&&G.debt&&G.debt.pi===pi)mBust(pi,G.debt.to);break;
  case'build':{if(!q||q[2]!=='p'||G.o[s]!==pi)break;const g=MG[q[4]];
    if(!g.every(k=>G.o[k]===pi&&!G.mg[k])){err('Need the full colour set, none mortgaged');break}
    if(G.h[s]>=5){err('Already a hotel');break}
    if(G.h[s]>Math.min.apply(null,g.map(k=>G.h[k]))){err('Build evenly across the set');break}
    const half=o.half&&p.pw.some(c=>CCH[c][2]==='hh'),base=half?q[5]/2:q[5],cost=mQuote('build',base,pi,-1);
    if(o.half&&!half){err('You have no Half-price House card');break}
    if(p.cash<cost){err('Not enough cash');break}
    const hs=G.h.filter(x=>x>0&&x<5).reduce((u,x)=>u+x,0),ht=G.h.filter(x=>x===5).length;
    if(G.h[s]<4&&hs>=32){err('No houses left in the bank');break}
    if(G.h[s]===4&&ht>=12){err('No hotels left in the bank');break}
    if(half)mUsePw(p,'hh');mTx(pi,-1,base,'build');G.h[s]++;mLog(p.name+' builds on '+q[1]+' ($'+cost+')');mEv({k:'build',p:pi,s});break}
  case'sell':{if(!q||q[2]!=='p'||G.o[s]!==pi||G.h[s]<1)break;const g=MG[q[4]];
    if(G.h[s]<Math.max.apply(null,g.map(k=>G.h[k]))){err('Sell evenly across the set');break}
    const hs=G.h.filter(x=>x>0&&x<5).reduce((u,x)=>u+x,0);
    if(G.h[s]===5&&hs>28){err('Not enough houses in the bank to downgrade');break}
    G.h[s]--;mTx(-1,pi,q[5]/2,'sell',{raw:1});mLog(p.name+' sells a building on '+q[1]);break}
  case'mort':{if(!q||['p','r','u'].indexOf(q[2])<0||G.o[s]!==pi||G.mg[s])break;
    if(q[2]==='p'&&MG[q[4]].some(k=>G.h[k]>0)){err('Sell all buildings in this colour first');break}
    G.mg[s]=1;mTx(-1,pi,q[3]/2,'mort',{raw:1});mLog(p.name+' mortgages '+q[1]);break}
  case'unmort':{if(!q||['p','r','u'].indexOf(q[2])<0||G.o[s]!==pi||!G.mg[s])break;
    if(p.cash<UNM(q)){err('Need $'+UNM(q)+' to unmortgage');break}
    mTx(pi,-1,UNM(q),'unmort',{raw:1});G.mg[s]=0;mLog(p.name+' unmortgages '+q[1]);break}
  case'tr':{if(G.tr)break;const t=o.to;if(!Number.isInteger(t)||t===pi||!G.pl[t]||!G.pl[t].alive)break;
    const ci=x=>Number.isInteger(x)&&x>0?x:0,ai=x=>Array.isArray(x)?x.filter(n=>Number.isInteger(n)&&n>=0&&n<40).slice(0,28):[];
    const T2={f:pi,t,gc:ci(o.gc),rc:ci(o.rc),gp:ai(o.gp),rp:ai(o.rp)},e=mTrChk(T2);
    if(e){err(e);break}T2.dl=G.cfg.timer?Date.now()+G.cfg.timer*1000:0;G.tr=T2;mLog(p.name+' offers a trade to '+G.pl[t].name);break}
  case'tacc':{const T2=G.tr;if(!T2||T2.t!==pi)break;const e=mTrChk(T2);G.tr=null;if(e){err(e);break}mTrDo(T2);break}
  case'tdec':if(G.tr&&G.tr.t===pi){mLog(p.name+' declined the trade');G.tr=null}break;
  case'tcan':if(G.tr&&G.tr.f===pi)G.tr=null;break;
  /* Mayor */
  case'mpick':{if(!isM||M.on||!G.cfg.mayor)break;const L=o.p;
    if(!Array.isArray(L)||L.length!==3||new Set(L).size!==3||!L.every(k=>MPW[k])){err('Pick exactly 3 different powers');break}
    M.pw=L.slice();M.on=1;mLog('🏛️ Mayor '+p.name+' picks: '+L.map(k=>MPW[k][1]).join(', '));mEv({k:'mpick',p:pi});break}
  case'mprot':{if(!mHas(pi,'pp')||M.prot>=0)break;if(!q||G.o[s]!==pi){err('Pick one of your properties');break}
    M.prot=s;mLog('🏰 Mayor '+p.name+' protects '+q[1]);break}
  case'mef':{if(!mHas(pi,'ef'))break;if(M.u.ef===G.round){err('Already used this round');break}if(p.cash>=EF_BELOW){err('Only when you have under $'+EF_BELOW);break}
    M.u.ef=G.round;mTx(-1,pi,EF_GIVE,'mayor',{raw:1});mLog('🚑 Emergency Fund: '+p.name+' +$'+EF_GIVE);mEv({k:'mef',p:pi,a:EF_GIVE});break}
  case'trav':{if(!mHas(pi,'ft')||!me||!(G.st==='end'||(G.st==='roll'&&G.rd)))break;
    if(RAIL.indexOf(p.pos)<0||RAIL.indexOf(s)<0||s===p.pos){err('Travel goes from a railroad to another railroad');break}
    if(p.tvr===G.rn){err('Already travelled this turn');break}
    p.tvr=G.rn;p.pos=s;mLog('✈️ '+p.name+' travels free to '+q[1]);mEv({k:'trav',p:pi,s});const st0=G.st;G.st='move';mLand(pi);if(G.st==='move')G.st=st0;break}
  case'mfine':{if(!G.cfg.mayx||!isM||!M.on||!me||['roll','end'].indexOf(G.st)<0)break;const t=o.t;
    if(M.u.fine===G.round){err('One fine per round');break}
    if(!Number.isInteger(t)||t===pi||!G.pl[t]||!G.pl[t].alive){err('Pick another player');break}
    M.u.fine=G.round;const before=G.pl[t].cash;mTx(t,pi,FINE,'fine',{raw:1,mode:'min'});
    mLog("⚖️ Mayor's Fine: "+G.pl[t].name+' pays $'+(before-G.pl[t].cash)+' to '+p.name);mEv({k:'fine',p:pi,t,a:before-G.pl[t].cash});break}
  case'meo':{if(!G.cfg.mayx||!isM||!M.on||!me||['roll','end'].indexOf(G.st)<0)break;const k=o.k;
    if(M.eo){err('Executive Order already used this term');break}if(!POL[k]){err('Unknown policy');break}
    if(k==='rc'&&!(Number.isInteger(s)&&s>=0&&s<40)){err('Pick a tile');break}
    if(k!=='gv'&&mPol(k)){err('That policy is already active');break}
    M.eo=1;mLog('📜 Executive Order by '+p.name+': '+POL[k][1]+(k==='rc'?' on '+SQ[s][1]:''));
    if(k==='gv')G.pl.forEach((x,j)=>{if(x.alive)mTx(-1,j,GIVEAWAY,'policy',{raw:1})});
    else G.pol.push({k,r1:G.round+POL[k][3],s:k==='rc'?s:-1,by:pi});
    mEv({k:'policy',p:pi,c:k,s});break}
  }}

/* ===== turn clock ===== */
function mSig(){return G.ph!=='run'?'':[G.st,G.ti,G.rn,G.debt?G.debt.pi+':'+G.debt.amt:'',G.dc&&G.dc.b?'b':''].join('|')}
function mDeadline(){const T0=G.cfg.timer*1000;if(G.ph!=='run'||!T0){G.dl=0;G.dt=0;G.sig='';return}
  const s=mSig();if(s===G.sig)return;G.sig=s;
  const d=G.st==='debt'?3*T0:(G.st==='auction'||G.st==='move')?0:T0;G.dt=d;G.dl=d?Date.now()+d:0}
function mTimeout(){const st=G.st,p=G.pl[G.ti];
  const w=st==='debt'&&G.debt?G.pl[G.debt.pi]:p;w.to=(w.to||0)+1;if(w.to>=3&&!w.afk){w.afk=true;mLog(w.name+' is AFK')}
  if(st==='roll'){mLog(p.name+' ran out of time: auto-roll');mRoll(G.ti)}
  else if(st==='lucky'&&G.dc){mLog(p.name+' ran out of time');mMove(G.ti,G.dc.b||G.dc.a)}
  else if(st==='buy'){mLog(p.name+' ran out of time'+(G.cfg.auc?': property goes to auction':''));mDecline(G.ti)}
  else if(st==='end'){mLog(p.name+' ran out of time');mNext()}
  else if(st==='waive'&&G.wv){const v=G.wv;G.wv=null;G.st='move';mLog(p.name+' ran out of time: pays the rent');mRentPay(v.pi,v.to,v.amt,v.s,1);if(G.st==='move')mAfter()}
  else if(st==='debt'&&G.debt){mLog(w.name+' ran out of time to pay');mBust(G.debt.pi,G.debt.to)}}
// returns true when something changed
function mTick(){if(!G||G.ph!=='run')return false;const now=Date.now();let ch=false;
  if(G.endAt&&now>=G.endAt){const r=mRank(),w=G.pl[r[0]];G.ph='over';G.st='over';G.auc=null;G.tr=null;G.debt=null;G.win=w.name;mLog("Time's up! "+w.name+' is the richest');return true}
  if(G.tr&&G.tr.dl&&now>=G.tr.dl){mLog('Trade offer expired');G.tr=null;ch=true}
  if(G.auc&&now>=G.auc.end){mLog('Auction time is up');mAucEnd();mDebtChk();ch=true}
  if(G.dl&&now>=G.dl){G.dl=0;G.sig='';try{mTimeout()}catch(e){}mDebtChk();ch=true}
  return ch}

/* ===== snapshot sent to every player (no hidden data: unrevealed traits, seed, ledger keys stay here) ===== */
function mBuild(){const now=Date.now(),run=G.ph!=='lobby';
  return{g:'tycoon',own:G.own,ph:G.ph,
    pl:G.pl.map(p=>[p.id,p.name,p.pos,p.cash,p.jail,p.goj,p.alive?1:0,p.mk,p.afk?1:0,p.off?1:0,p.dep?[p.dep.a,p.dep.at,p.dep.ok]:0,(p.pw||[]).map(c=>CCH[c][2]).join(','),p.av]),
    o:G.o.map(v=>v<0?'x':v).join(''),h:G.h.join(''),mg:G.mg.join(''),ti:G.ti,st:G.st,d:G.d,dc:G.dc,rn:G.rn,round:G.round,msg:G.msg,log:G.log.slice(-8),ln:G.ln,pot:G.pot,
    gl:G.endAt?Math.max(0,G.endAt-now):0,evs:G.evs,auc:G.auc?Object.assign({},G.auc,{ms:Math.max(0,G.auc.end-now),end:undefined}):null,tr:G.tr,debt:G.debt,wv:G.wv,er:G.er,win:G.win,cfg:G.cfg,
    tl:G.dl?Math.max(0,G.dl-now):0,tt:G.dt,trl:G.tr&&G.tr.dl?Math.max(0,G.tr.dl-now):0,
    db:run?G.pl.map((p,i)=>Object.assign(mDash(i),p.st)):null,ach:run?G.pl.map(p=>p.ach||[]):null,
    my:G.my?{pi:G.my.pi,r1:G.my.r1,pw:G.my.pw,on:G.my.on,prot:G.my.prot,eo:G.my.eo,u:G.my.u}:null,mh:G.mh,pol:G.pol,
    mys:Object.keys(G.mys).map(s=>[+s,G.mys[s].rv?G.mys[s].t:'']),
    end:G.ph==='over'?{rk:mRank(),nw:G.pl.map((p,i)=>mNW(i)),sr:G.pl.map(p=>p.sr||0),sj:G.pl.map(p=>p.sj||0)}:null}}
function mPush(){mAchChk();mDeadline();const m=mBuild();G.evs=[];OUT(m)}
