/* ---------- engine (host-authoritative) ---------- */
const TY={prop:'p',station:'r',util:'u',go:'g',fund:'c',chance:'h',tax:'t',jail:'j',park:'f',gotojail:'x'};
const SQ=T.map(t=>[t.name,t.name,TY[t.type],t.type==='tax'?t.amt:t.price,t.group,t.hc,t.rent]);
const MG={};SQ.forEach((q,i)=>{if(q[2]==='p')(MG[q[4]]=MG[q[4]]||[]).push(i)});
const CH=[['Advance to GO. Collect $200','to',0],['Advance to Illinois Avenue','to',24],['Advance to St. Charles Place','to',11],['Advance to the nearest Utility. If owned, pay 10x the dice','ut'],['Advance to the nearest Railroad. If owned, pay double rent','rr'],['Advance to the nearest Railroad. If owned, pay double rent','rr'],['Bank pays you dividend of $50','cash',50],['Get Out of Jail Free','goj'],['Go back 3 spaces','back',3],['Go to Jail. Do not pass GO','jail'],['Make general repairs on all your property: $25 per house, $100 per hotel','rep',25,100],['Pay poor tax of $15','cash',-15],['Take a trip to Reading Railroad','to',5],['Take a walk on the Boardwalk','to',39],['You have been elected Chairman of the Board. Pay each player $50','each',-50],['Your building loan matures. Collect $150','cash',150]];
const CCH=[['Advance to GO. Collect $200','to',0],['Bank error in your favor. Collect $200','cash',200],["Doctor's fee. Pay $50",'cash',-50],['From sale of stock you get $50','cash',50],['Get Out of Jail Free','goj'],['Go to Jail. Do not pass GO','jail'],['Holiday fund matures. Receive $100','cash',100],['Income tax refund. Collect $20','cash',20],['It is your birthday. Collect $10 from every player','each',10],['Life insurance matures. Collect $100','cash',100],['Pay hospital fees of $100','cash',-100],['Pay school fees of $50','cash',-50],['Receive $25 consultancy fee','cash',25],['You are assessed for street repairs: $40 per house, $115 per hotel','rep',40,115],['You have won second prize in a beauty contest. Collect $10','cash',10],['You inherit $100','cash',100],
  ['RENT WAIVER: keep this card. Skip one rent payment when you choose','pw','rw'],['RENT WAIVER: keep this card. Skip one rent payment when you choose','pw','rw'],
  ['HALF-PRICE HOUSE: keep this card. Build one house for half the price','pw','hh'],['HALF-PRICE HOUSE: keep this card. Build one house for half the price','pw','hh'],
  ['PROPERTY GRAB: keep this card. On your turn, take any one property from another player','pw','pg']];
const PWN={rw:'Rent Waiver',hh:'Half-price House',pg:'Property Grab'};
const SAV_RATE=.25;
const UNM=q=>Math.ceil(q[3]*11/20);
function shuf(n){const a=[...Array(n).keys()];for(let i=n-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function mNew(id,name,pl){let mk=0;while(pl.some(p=>p.mk===mk))mk++;return{id,name,mk,pos:0,cash:1500,jail:0,goj:0,alive:true,dbl:0}}
function mInit(){G={g:'tycoon',ph:'lobby',pl:[],o:Array(40).fill(-1),h:Array(40).fill(0),mg:Array(40).fill(0),ti:0,st:'roll',d:[1,1],rn:0,rd:false,msg:'',log:[],evs:[],auc:null,tr:null,debt:null,er:null,win:'',dk:null,cfg:{timer:0,cash:1500,auc:1,jp:0,dgo:0,tl:0,rx:1,priv:1,sav:1},dl:0,dt:0,sig:'',pot:0,endAt:0,ln:0,bo:[]};mAdd(myId,myName);if(!mInit.t)mInit.t=setInterval(mTick,500)}
const TIMERS=[0,30,45,60,90],AUC_MS=20000;
const CFGV={timer:TIMERS,cash:[1000,1500,2000],auc:[0,1],jp:[0,1],dgo:[0,1],tl:[0,30,60,90],rx:[0,1],priv:[0,1],sav:[0,1]};
function mSetCfg(k,v){if(!isHost||(G.ph!=='lobby'&&k!=='rx'))return;if(CFGV[k]&&CFGV[k].includes(v))G.cfg[k]=v;mPush()}
// net worth: cash + property price (half if mortgaged) + buildings at cost
function mNW(i){const p=G.pl[i];let n=p.cash+(p.dep?p.dep.a:0);for(let s=0;s<40;s++)if(G.o[s]===i){n+=G.mg[s]?SQ[s][3]/2:SQ[s][3];if(G.h[s])n+=G.h[s]*SQ[s][5]}return n}
function mRank(){const al=G.pl.map((p,i)=>i).filter(i=>G.pl[i].alive).sort((a,b)=>mNW(b)-mNW(a));return al.concat(G.bo.slice().reverse())}
function mTimeUp(){const r=mRank(),w=G.pl[r[0]];G.ph='over';G.st='over';G.auc=null;G.tr=null;G.debt=null;G.win=w.name;mLog("Time's up! "+w.name+' is the richest')}
function mAdd(id,name){if(G.ph==='lobby'&&G.pl.length<6&&!G.pl.some(p=>p.id===id))G.pl.push(mNew(id,name,G.pl));mPush()}
function mLog(t){G.msg=t;G.log.push(t);G.ln++;if(G.log.length>200)G.log.shift()}
function mEv(o){G.evs.push(o)}
function mErr(id,t){G.er=[id,t,(G.er?G.er[2]:0)+1]}
function mStart(){if(G.ph!=='lobby'||G.pl.length<2)return;G.ph='run';G.dk={h:shuf(CH.length),c:shuf(CCH.length)};G.ti=0;G.st='roll';G.rd=false;G.log=[];G.sig='';G.pot=0;G.bo=[];G.endAt=G.cfg.tl?Date.now()+G.cfg.tl*60000:0;G.pl.forEach(p=>{p.to=0;p.afk=false;p.cash=G.cfg.cash;p.sr=0;p.sj=0;p.pw=[];p.dep=null});G.wv=null;mLog('Game started');mPush()}
function mReset(){if(!isHost||G.ph!=='over')return;const keep=G.pl.filter(p=>!p.gone);G.pl=[];keep.forEach(p=>{const n=mNew(p.id,p.name,G.pl);n.mk=p.mk;G.pl.push(n)});G.o.fill(-1);G.h.fill(0);G.mg.fill(0);G.ph='lobby';G.auc=G.tr=G.debt=null;G.win='';G.log=[];G.evs=[];mPush()}
function mOff(id,v){const p=G&&G.pl.find(q=>q.id===id);if(p){p.off=v;if(v)mLog(p.name+' lost connection');else mLog(p.name+' is back');mPush()}}
function mKick(i){const p=G.pl[i];if(!p||p.id===myId)return;send({_kick:p.id});mDrop(p.id)}
function mDrop(id){const i=G.pl.findIndex(p=>p.id===id);if(i<0)return;
  if(G.ph==='lobby'){G.pl.splice(i,1);mPush();return}
  G.pl[i].gone=true;
  if(G.ph==='run'&&G.pl[i].alive){mLog(G.pl[i].name+' left the game');
    if(G.auc)mAucOut(i);
    mBust(i,-1);
    if(G.auc)mAucChk()}
  mPush()}
function mGive(s,to){G.o[s]=to;if(G.mg[s]){const c=G.pl[to];c.cash=Math.max(0,c.cash-Math.round(SQ[s][3]*.05))}}
function mBust(i,to){const p=G.pl[i];G.tr=null;G.wv=null;
  if(p.dep){p.cash+=p.dep.a;p.dep=null}if(p.pw&&p.pw.length){G.dk.c.push(...p.pw);p.pw=[]}
  if(to>=0){const c=G.pl[to];c.cash+=p.cash;c.goj+=p.goj}
  for(let s=0;s<40;s++)if(G.o[s]===i){G.h[s]=0;if(to>=0)mGive(s,to);else{G.o[s]=-1;G.mg[s]=0}}
  p.cash=0;p.goj=0;p.alive=false;G.debt=null;G.bo.push(i);
  mLog(to>=0?p.name+' is bankrupt! assets go to '+G.pl[to].name:p.name+' is out of the game');mEv({k:'bk',p:i,to});
  const al=G.pl.filter(q=>q.alive);
  if(al.length<2){G.ph='over';G.st='over';G.auc=null;G.win=al[0]?al[0].name:'';return}
  if(G.ti===i)mNext()}
function mNext(){G.pl[G.ti].dbl=0;G.rd=false;G.auc=null;let n=G.pl.length;do{G.ti=(G.ti+1)%G.pl.length}while(!G.pl[G.ti].alive&&--n>0);G.st='roll';const p=G.pl[G.ti];mLog(p.name+"'s turn"+(p.jail?' (in jail)':''))}
function mAfter(){if(G.ph!=='run')return;const p=G.pl[G.ti];if(!p.alive){mNext();return}G.st=(G.rd&&!p.jail)?'roll':'end'}
// pot: a tax or card fee that goes to the Free Parking jackpot when that house rule is on
function mPay(pi,to,amt,pot){const p=G.pl[pi];if(amt<=0)return true;pot=!!(pot&&to<0&&G.cfg.jp);
  if(p.cash>=amt){p.cash-=amt;if(to>=0)G.pl[to].cash+=amt;if(pot)G.pot+=amt;return true}
  G.debt={pi,to,amt,pot};G.st='debt';mLog(p.name+' owes $'+amt+(to>=0?' to '+G.pl[to].name:'')+': raise cash or go bankrupt');return false}
function mDebtChk(){if(G.ph!=='run'||G.st!=='debt'||!G.debt)return;const d=G.debt,p=G.pl[d.pi];
  if(p.cash>=d.amt){p.cash-=d.amt;if(d.to>=0)G.pl[d.to].cash+=d.amt;if(d.pot)G.pot+=d.amt;G.debt=null;mLog(p.name+' paid $'+d.amt);mAfter()}}
function mRent(s,opt){opt=opt||{};const q=SQ[s],ow=G.o[s];
  if(q[2]==='p'){if(G.h[s]>0)return q[6][G.h[s]];return MG[q[4]].every(k=>G.o[k]===ow)?q[6][0]*2:q[6][0]}
  if(q[2]==='r'){const n=[5,15,25,35].filter(k=>G.o[k]===ow).length;return 25*(1<<(n-1))*(opt.rm||1)}
  const n=[12,28].filter(k=>G.o[k]===ow).length;return(G.d[0]+G.d[1])*(opt.ud||(n===2?10:4))}
function mRentPay(pi,ow,r,s){const p=G.pl[pi];mLog(p.name+' pays $'+r+' rent to '+G.pl[ow].name+' ('+SQ[s][0]+')');mEv({k:'rent',p:pi,o:ow,s,a:r});G.pl[ow].sr=(G.pl[ow].sr||0)+r;mPay(pi,ow,r)}
function mUsePw(p,k){const j=p.pw.findIndex(c=>CCH[c][2]===k);if(j<0)return false;G.dk.c.push(p.pw.splice(j,1)[0]);return true}
function mJail(pi){const p=G.pl[pi];p.pos=10;p.jail=1;p.sj=(p.sj||0)+1;p.dbl=0;G.rd=false;mLog(p.name+' goes to jail');mEv({k:'jail',p:pi})}
function mSavMove(p,s){const d=p.dep;if(!d||d.ok)return;const mv=(s-p.pos+40)%40,need=((d.at-p.pos+40)%40)||40;
  if(mv>0&&mv>=need){d.ok=1;mLog(p.name+"'s savings matured: claim $"+Math.round(d.a*(1+SAV_RATE)))}}
function mGo(pi,s,opt){const p=G.pl[pi];mSavMove(p,s);if(s<p.pos){p.cash+=200;mLog(p.name+' passes GO: +$200');mEv({k:'go',p:pi})}p.pos=s;mLand(pi,opt)}
function mLand(pi,opt){const p=G.pl[pi],s=p.pos,q=SQ[s],t=q[2];
  if(t==='p'||t==='r'||t==='u'){const ow=G.o[s];
    if(ow<0){G.st='buy';mLog(p.name+' landed on '+q[1]+' ($'+q[3]+')');return}
    if(ow!==pi&&!G.mg[s]){const r=mRent(s,opt);
      if(r>0&&(p.pw||[]).some(c=>CCH[c][2]==='rw')){G.st='waive';G.wv={pi,to:ow,amt:r,s};mLog(p.name+' owes $'+r+' rent to '+G.pl[ow].name+': use the Rent Waiver?');return}
      mRentPay(pi,ow,r,s)}
    else mLog(p.name+' landed on '+q[1])}
  else if(t==='t'){mLog(p.name+' pays '+q[0]);mEv({k:'tax',p:pi,s,a:q[3]});mPay(pi,-1,q[3],1)}
  else if(t==='x'){mLog(p.name+' is sent to jail');mJail(pi)}
  else if(t==='c'||t==='h')mCard(pi,t);
  else if(t==='f'&&G.cfg.jp&&G.pot>0){const a=G.pot;G.pot=0;p.cash+=a;mLog(p.name+' wins the Free Parking jackpot: $'+a);mEv({k:'pot',p:pi,a})}
  else if(t==='g'&&G.cfg.dgo){p.cash+=200;mLog(p.name+' landed exactly on GO: +$200 more');mEv({k:'go',p:pi})}
  else mLog(p.name+' landed on '+q[1]);
  if(G.st==='move')mAfter()}
function mCard(pi,t){const p=G.pl[pi],dk=G.dk[t],i=dk.shift(),c=(t==='h'?CH:CCH)[i],k=c[1];
  if(k!=='goj'&&k!=='pw')dk.push(i);
  mLog((t==='h'?'Chance: ':'Community Chest: ')+c[0]);mEv({k:'card',p:pi,d:t,t:c[0]});
  if(k==='to')mGo(pi,c[2]);
  else if(k==='cash'){if(c[2]>0)p.cash+=c[2];else mPay(pi,-1,-c[2],1)}
  else if(k==='goj')p.goj++;
  else if(k==='pw'){(p.pw=p.pw||[]).push(i)}
  else if(k==='back'){p.pos=(p.pos+40-c[2])%40;mLand(pi)}
  else if(k==='jail')mJail(pi);
  else if(k==='rr'){let s=[5,15,25,35].find(x=>x>p.pos);if(s===undefined)s=5;mGo(pi,s,{rm:2})}
  else if(k==='ut'){let s=[12,28].find(x=>x>p.pos);if(s===undefined)s=12;mGo(pi,s,{ud:10})}
  else if(k==='rep'){let n=0;for(let s=0;s<40;s++)if(G.o[s]===pi){const h=G.h[s];n+=h===5?c[3]:h*c[2]}mPay(pi,-1,n,1)}
  else if(k==='each'){const o=G.pl.filter((q,j)=>q.alive&&j!==pi);
    if(c[2]>0)o.forEach(q=>{const x=Math.min(q.cash,c[2]);q.cash-=x;p.cash+=x});
    else{const n=-c[2];if(mPay(pi,-1,n*o.length))o.forEach(q=>{q.cash+=n})}}}
function mRoll(pi){const p=G.pl[pi],a=1+Math.floor(Math.random()*6),b=1+Math.floor(Math.random()*6),dbl=a===b;G.d=[a,b];G.rn++;G.st='move';
  if(p.jail){
    if(dbl){p.jail=0;G.rd=false;mLog(p.name+' rolled doubles: out of jail');mEv({k:'free',p:pi})}
    else if(p.jail>=3&&p.cash>=50){p.jail=0;G.rd=false;p.cash-=50;mLog(p.name+' pays $50 and leaves jail');mEv({k:'free',p:pi})}
    else{p.jail=Math.min(3,p.jail+1);G.rd=false;mLog(p.name+' stays in jail ('+a+'+'+b+')');mAfter();return}
  }else{G.rd=dbl;p.dbl=dbl?p.dbl+1:0;if(p.dbl>=3){mLog(p.name+' rolled doubles 3 times: jail');mJail(pi);mAfter();return}}
  mGo(pi,(p.pos+a+b)%40)}
function mSold(pi,s,a){G.o[s]=pi;mEv({k:'sold',p:pi,s,a});const q=SQ[s];if(q[2]==='p'&&MG[q[4]].every(k=>G.o[k]===pi))mEv({k:'set',p:pi,g:q[4]})}
function mDecline(pi){const p=G.pl[pi];if(G.cfg.auc)mAucStart(p.pos);else{mLog(p.name+' declines '+SQ[p.pos][1]);mAfter()}}
function mAucStart(s){G.auc={s,bid:0,lead:-1,out:[]};G.st='auction';mLog('Auction: '+SQ[s][1])}
function mAucOut(i){const A=G.auc;if(!A)return;if(!A.out.includes(i))A.out.push(i);if(A.lead===i){A.lead=-1;A.bid=0}}
function mAucChk(){const A=G.auc;if(!A)return;const act=G.pl.map((p,i)=>i).filter(i=>G.pl[i].alive&&!A.out.includes(i));
  if((A.lead>=0&&act.length<=1)||(A.lead<0&&act.length===0)){
    if(A.lead>=0){const w=G.pl[A.lead];w.cash-=A.bid;mSold(A.lead,A.s,A.bid);mLog(w.name+' wins '+SQ[A.s][1]+' for $'+A.bid)}
    else mLog('No bids: '+SQ[A.s][1]+' stays unsold');
    G.auc=null;mAfter()}}
function mTrChk(T2){const f=G.pl[T2.f],t=G.pl[T2.t];if(!f.alive||!t.alive)return'Player gone';
  if(T2.gc>f.cash)return f.name+' lacks the cash';if(T2.rc>t.cash)return t.name+' lacks the cash';
  if(!T2.gc&&!T2.rc&&!T2.gp.length&&!T2.rp.length)return'Empty offer';
  const ok=(L,w)=>L.every(s=>G.o[s]===w&&(SQ[s][2]!=='p'||MG[SQ[s][4]].every(k=>G.h[k]===0)));
  return ok(T2.gp,T2.f)&&ok(T2.rp,T2.t)?'':'Invalid properties (sell buildings first)'}
function mTrDo(T2){const f=G.pl[T2.f],t=G.pl[T2.t];f.cash+=T2.rc-T2.gc;t.cash+=T2.gc-T2.rc;
  T2.gp.forEach(s=>mGive(s,T2.t));T2.rp.forEach(s=>mGive(s,T2.f));mLog('Trade done: '+f.name+' & '+t.name);mEv({k:'trade',f:T2.f,t:T2.t})}
function mMsg(id,o){if(!o||typeof o.a!=='string')return;const pi=G.pl.findIndex(p=>p.id===id);if(pi<0)return;
  if(G.ph==='lobby'){if(o.a==='mk'&&Number.isInteger(o.k)&&o.k>=0&&o.k<MARKERS.length&&!G.pl.some((p,j)=>j!==pi&&p.mk===o.k)){G.pl[pi].mk=o.k;mPush()}return}
  if(G.ph!=='run')return;
  if(o.a==='kick'&&id===myId){const v=G.pl[o.i];if(v&&v.afk&&v.alive&&v.id!==myId){mLog(v.name+' was removed (AFK)');send({_kick:v.id});mDrop(v.id)}return}
  if(!G.pl[pi].alive)return;
  if(o.a!=='rx'){G.pl[pi].to=0;G.pl[pi].afk=false}
  try{mAct(pi,o)}catch(e){}
  mDebtChk();mPush()}
function mAct(pi,o){const p=G.pl[pi],a=o.a,s=o.s,me=pi===G.ti,err=t=>mErr(p.id,t),q=SQ[s];
  if(['build','unmort','tr','grab','dep','claim'].includes(a)&&(G.auc||G.st==='debt'||G.st==='waive'))return err('Not possible right now');
  switch(a){
  case'roll':if(me&&G.st==='roll')mRoll(pi);break;
  case'jpay':if(me&&G.st==='roll'&&p.jail&&p.cash>=50){p.cash-=50;p.jail=0;mLog(p.name+' pays $50 to leave jail');mEv({k:'free',p:pi})}break;
  case'jcard':if(me&&G.st==='roll'&&p.jail&&p.goj>0){p.goj--;G.dk.h.push(CH.findIndex(c=>c[1]==='goj'));p.jail=0;mLog(p.name+' uses a Get Out of Jail Free card');mEv({k:'free',p:pi})}break;
  case'buy':{if(!me||G.st!=='buy')break;const b=SQ[p.pos];if(p.cash<b[3]){err('Not enough cash');break}
    p.cash-=b[3];mSold(pi,p.pos,b[3]);mLog(p.name+' buys '+b[1]+' for $'+b[3]);mAfter();break}
  case'auc':if(me&&G.st==='buy')mDecline(pi);break;
  case'rx':{const now=Date.now();if(!G.cfg.rx||!Number.isInteger(o.e)||o.e<0||o.e>5||now-(p.rxt||0)<1500)break;p.rxt=now;mEv({k:'rx',p:pi,e:o.e});break}
  case'bid':{const A=G.auc;if(!A||A.out.includes(pi))break;const v=o.v;if(!Number.isInteger(v)||v<=A.bid||v>p.cash){err('Bid must be higher and within your cash');break}A.bid=v;A.lead=pi;mAucChk();break}
  case'pass':if(G.auc&&!G.auc.out.includes(pi)){mAucOut(pi);mAucChk()}break;
  case'end':if(me&&G.st==='end')mNext();break;
  case'wvuse':case'wvpay':{const w=G.wv;if(G.st!=='waive'||!w||w.pi!==pi)break;G.wv=null;G.st='move';
    if(a==='wvuse'&&mUsePw(p,'rw')){mLog(p.name+' uses a Rent Waiver and skips $'+w.amt);mEv({k:'pw',p:pi,c:'rw',a:w.amt})}else mRentPay(pi,w.to,w.amt,w.s);
    if(G.st==='move')mAfter();break}
  case'grab':{if(!me||!['roll','end'].includes(G.st)||!q||!['p','r','u'].includes(q[2]))break;const ow=G.o[s];
    if(ow<0||ow===pi||!G.pl[ow].alive){err('Pick a property another player owns');break}
    if(q[2]==='p'&&MG[q[4]].some(k=>G.h[k]>0)){err('That colour set has buildings: they must be sold first');break}
    if(!mUsePw(p,'pg')){err('You have no Property Grab card');break}
    mGive(s,pi);mLog(p.name+' grabs '+q[1]+' from '+G.pl[ow].name+'!');mEv({k:'grab',p:pi,o:ow,s});
    if(q[2]==='p'&&MG[q[4]].every(k=>G.o[k]===pi))mEv({k:'set',p:pi,g:q[4]});break}
  case'dep':{if(!G.cfg.sav||!me||!['roll','end'].includes(G.st))break;const v=o.v;if(p.dep){err('You already have savings: claim or withdraw first');break}
    if(!Number.isInteger(v)||v<1||v>p.cash){err('Deposit must be between $1 and your cash');break}
    p.cash-=v;p.dep={a:v,at:p.pos,ok:0};mLog(p.name+' deposits $'+v+' in savings');break}
  case'claim':{const d=p.dep;if(!me||!d||!d.ok)break;const x=Math.round(d.a*(1+SAV_RATE));p.cash+=x;p.dep=null;mLog(p.name+' claims savings: $'+x);mEv({k:'sav',p:pi,a:x});break}
  case'wd':{const d=p.dep;if(!d)break;p.cash+=d.a;p.dep=null;mLog(p.name+' withdraws savings early: $'+d.a+' (no interest)');break}
  case'bk':if(G.st==='debt'&&G.debt&&G.debt.pi===pi)mBust(pi,G.debt.to);break;
  case'build':{if(!q||q[2]!=='p'||G.o[s]!==pi)break;const g=MG[q[4]];
    if(!g.every(k=>G.o[k]===pi&&!G.mg[k])){err('Need the full colour set, none mortgaged');break}
    if(G.h[s]>=5){err('Already a hotel');break}
    if(G.h[s]>Math.min(...g.map(k=>G.h[k]))){err('Build evenly across the set');break}
    const half=o.half&&(p.pw||[]).some(c=>CCH[c][2]==='hh'),cost=half?q[5]/2:q[5];
    if(o.half&&!half){err('You have no Half-price House card');break}
    if(p.cash<cost){err('Not enough cash');break}
    const hs=G.h.filter(x=>x>0&&x<5).reduce((u,x)=>u+x,0),ht=G.h.filter(x=>x===5).length;
    if(G.h[s]<4&&hs>=32){err('No houses left in the bank');break}
    if(G.h[s]===4&&ht>=12){err('No hotels left in the bank');break}
    if(half)mUsePw(p,'hh');p.cash-=cost;G.h[s]++;mLog(p.name+' builds on '+q[1]+(half?' at half price':''));break}
  case'sell':{if(!q||q[2]!=='p'||G.o[s]!==pi||G.h[s]<1)break;const g=MG[q[4]];
    if(G.h[s]<Math.max(...g.map(k=>G.h[k]))){err('Sell evenly across the set');break}
    const hs=G.h.filter(x=>x>0&&x<5).reduce((u,x)=>u+x,0);
    if(G.h[s]===5&&hs>28){err('Not enough houses in the bank to downgrade');break}
    G.h[s]--;p.cash+=q[5]/2;mLog(p.name+' sells a building on '+q[1]);break}
  case'mort':{if(!q||!['p','r','u'].includes(q[2])||G.o[s]!==pi||G.mg[s])break;
    if(q[2]==='p'&&MG[q[4]].some(k=>G.h[k]>0)){err('Sell all buildings in this colour first');break}
    G.mg[s]=1;p.cash+=q[3]/2;mLog(p.name+' mortgages '+q[1]);break}
  case'unmort':{if(!q||!['p','r','u'].includes(q[2])||G.o[s]!==pi||!G.mg[s])break;
    if(p.cash<UNM(q)){err('Need $'+UNM(q)+' to unmortgage');break}
    p.cash-=UNM(q);G.mg[s]=0;mLog(p.name+' unmortgages '+q[1]);break}
  case'tr':{if(G.tr)break;const t=o.to;if(!Number.isInteger(t)||t===pi||!G.pl[t]||!G.pl[t].alive)break;
    const ci=x=>Number.isInteger(x)&&x>0?x:0,ai=x=>Array.isArray(x)?x.filter(n=>Number.isInteger(n)&&n>=0&&n<40).slice(0,28):[];
    const T2={f:pi,t,gc:ci(o.gc),rc:ci(o.rc),gp:ai(o.gp),rp:ai(o.rp)},e=mTrChk(T2);
    if(e){err(e);break}T2.dl=G.cfg.timer?Date.now()+G.cfg.timer*1000:0;G.tr=T2;mLog(p.name+' offers a trade to '+G.pl[t].name);break}
  case'tacc':{const T2=G.tr;if(!T2||T2.t!==pi)break;const e=mTrChk(T2);G.tr=null;if(e){err(e);break}mTrDo(T2);break}
  case'tdec':if(G.tr&&G.tr.t===pi){mLog(p.name+' declined the trade');G.tr=null}break;
  case'tcan':if(G.tr&&G.tr.f===pi)G.tr=null;break;
  }}
/* ----- turn timer (host clock) ----- */
function mSig(){return G.ph!=='run'?'':[G.st,G.ti,G.rn,G.debt?G.debt.pi+':'+G.debt.amt:'',G.auc?G.auc.s+':'+G.auc.bid+':'+G.auc.lead:''].join('|')}
function mDeadline(){const T0=G.cfg.timer*1000;if(G.ph!=='run'||!T0){G.dl=0;G.dt=0;G.sig='';return}
  const s=mSig();if(s===G.sig)return;G.sig=s;
  const d=G.st==='debt'?3*T0:G.st==='auction'?Math.min(T0,AUC_MS):G.st==='move'?0:T0;G.dt=d;G.dl=d?Date.now()+d:0}
function mTimeout(){const st=G.st,p=G.pl[G.ti];
  if(st==='auction'&&G.auc){const A=G.auc;G.pl.forEach((q,i)=>{if(q.alive&&i!==A.lead&&!A.out.includes(i))A.out.push(i)});mLog('Auction time is up');mAucChk();return}
  const w=st==='debt'&&G.debt?G.pl[G.debt.pi]:p;w.to=(w.to||0)+1;if(w.to>=3&&!w.afk){w.afk=true;mLog(w.name+' is AFK')}
  if(st==='roll'){mLog(p.name+' ran out of time: auto-roll');mRoll(G.ti)}
  else if(st==='buy'){mLog(p.name+' ran out of time'+(G.cfg.auc?': property goes to auction':''));mDecline(G.ti)}
  else if(st==='end'){mLog(p.name+' ran out of time');mNext()}
  else if(st==='waive'&&G.wv){const w=G.wv;G.wv=null;G.st='move';mLog(p.name+' ran out of time: pays the rent');mRentPay(w.pi,w.to,w.amt,w.s);if(G.st==='move')mAfter()}
  else if(st==='debt'&&G.debt){mLog(w.name+' ran out of time to pay');mBust(G.debt.pi,G.debt.to)}}
function mTick(){if(!G||G.ph!=='run')return;const now=Date.now();let ch=false;
  if(G.endAt&&now>=G.endAt){mTimeUp();mPush();return}
  if(G.tr&&G.tr.dl&&now>=G.tr.dl){mLog('Trade offer expired');G.tr=null;ch=true}
  if(G.dl&&now>=G.dl){G.dl=0;G.sig='';try{mTimeout()}catch(e){}mDebtChk();ch=true}
  if(ch)mPush()}
function mBuild(){return{g:'tycoon',ph:G.ph,pl:G.pl.map(p=>[p.id,p.name,p.pos,p.cash,p.jail,p.goj,p.alive?1:0,p.mk,p.afk?1:0,p.off?1:0,p.dep?[p.dep.a,p.dep.at,p.dep.ok]:0,(p.pw||[]).map(c=>CCH[c][2]).join(',')]),o:G.o.map(v=>v<0?'x':v).join(''),h:G.h.join(''),mg:G.mg.join(''),ti:G.ti,st:G.st,d:G.d,rn:G.rn,msg:G.msg,log:G.log.slice(-8),ln:G.ln,pot:G.pot,gl:G.endAt?Math.max(0,G.endAt-Date.now()):0,evs:G.evs,auc:G.auc,tr:G.tr,debt:G.debt,wv:G.wv,er:G.er,win:G.win,cfg:G.cfg,tl:G.dl?Math.max(0,G.dl-Date.now()):0,tt:G.dt,trl:G.tr&&G.tr.dl?Math.max(0,G.tr.dl-Date.now()):0,end:G.ph==='over'?{rk:mRank(),nw:G.pl.map((p,i)=>mNW(i)),sr:G.pl.map(p=>p.sr||0),sj:G.pl.map(p=>p.sj||0)}:null}}
function mPush(){mDeadline();const m=mBuild();try{sessionStorage.eg=JSON.stringify(G)}catch(e){}G.evs=[];mrender(m);send(m)}
