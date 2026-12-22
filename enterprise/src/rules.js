/* ---------- rules: shared by the server engine and the page ---------- */
const TY={prop:'p',station:'r',util:'u',go:'g',fund:'c',chance:'h',tax:'t',jail:'j',park:'f',gotojail:'x'};
const SQ=T.map(t=>[t.name,t.name,TY[t.type],t.type==='tax'?t.amt:t.price,t.group,t.hc,t.rent]);
const MG={};SQ.forEach((q,i)=>{if(q[2]==='p')(MG[q[4]]=MG[q[4]]||[]).push(i)});
const RAIL=[5,15,25,35],UTIL=[12,28];
const CH=[['Advance to GO. Collect $200','to',0],['Advance to Illinois Avenue','to',24],['Advance to St. Charles Place','to',11],['Advance to the nearest Utility. If owned, pay 10x the dice','ut'],['Advance to the nearest Railroad. If owned, pay double rent','rr'],['Advance to the nearest Railroad. If owned, pay double rent','rr'],['Bank pays you dividend of $50','cash',50],['Get Out of Jail Free','goj'],['Go back 3 spaces','back',3],['Go to Jail. Do not pass GO','jail'],['Make general repairs on all your property: $25 per house, $100 per hotel','rep',25,100],['Pay poor tax of $15','cash',-15],['Take a trip to Reading Railroad','to',5],['Take a walk on the Boardwalk','to',39],['You have been elected Chairman of the Board. Pay each player $50','each',-50],['Your building loan matures. Collect $150','cash',150]];
const CCH=[['Advance to GO. Collect $200','to',0],['Bank error in your favor. Collect $200','cash',200],["Doctor's fee. Pay $50",'cash',-50],['From sale of stock you get $50','cash',50],['Get Out of Jail Free','goj'],['Go to Jail. Do not pass GO','jail'],['Holiday fund matures. Receive $100','cash',100],['Income tax refund. Collect $20','cash',20],['It is your birthday. Collect $10 from every player','each',10],['Life insurance matures. Collect $100','cash',100],['Pay hospital fees of $100','cash',-100],['Pay school fees of $50','cash',-50],['Receive $25 consultancy fee','cash',25],['You are assessed for street repairs: $40 per house, $115 per hotel','rep',40,115],['You have won second prize in a beauty contest. Collect $10','cash',10],['You inherit $100','cash',100],
  ['RENT WAIVER: keep this card. Skip one rent payment when you choose','pw','rw'],['RENT WAIVER: keep this card. Skip one rent payment when you choose','pw','rw'],
  ['HALF-PRICE HOUSE: keep this card. Build one house for half the price','pw','hh'],['HALF-PRICE HOUSE: keep this card. Build one house for half the price','pw','hh'],
  ['PROPERTY GRAB: keep this card. On your turn, take any one property from another player','pw','pg']];
const PWN={rw:'Rent Waiver',hh:'Half-price House',pg:'Property Grab'};
const SAV_RATE=.25;
const UNM=q=>Math.ceil(q[3]*11/20);

/* game settings chosen in the lobby (feature flags included) */
const TIMERS=[0,30,45,60,90];
const CFGV={timer:TIMERS,cash:[1000,1500,2000],auc:[0,1],jp:[0,1],dgo:[0,1],tl:[0,30,60,90],rx:[0,1],priv:[0,1],sav:[0,1],ach:[0,1],mayor:[0,1],mayx:[0,1],myst:[0,1]};
const CFG0={timer:0,cash:1500,auc:1,jp:0,dgo:0,tl:0,rx:1,priv:1,sav:1,ach:1,mayor:1,mayx:1,myst:1};

/* tunables */
const AUC_MS=15000,AUC_EXT=5000;          // auction clock, and the time a late bid restores
const TERM=3;                              // rounds per Mayor term; first election after round 3
const MAYOR_AGAIN=false;                   // same player Mayor twice in a row
const SALARY=300,FINE=200,EF_BELOW=500,EF_GIVE=300,GIVEAWAY=200,ROAD_PAY=200,AUC_OFF=.2,AUC_CAP=500;
const MYST_N=4,RAR=['Common','Rare','Epic','Legendary'],RAR_W=[50,30,15,5];

/* Mayor powers: pick exactly 3 when elected */
const MPW={
  ft:['✈️','Free Travel','On a railroad after your move, travel to any other railroad for free (once a turn)'],
  ji:['🛡️','Jail Immunity','Cards, the Go To Jail tile and triple doubles cannot jail you'],
  td:['🧾','Tax Discount','Pay 50% less Income and Luxury Tax'],
  cd:['🏗️','Construction Discount','Houses and hotels cost 50% less'],
  sal:['💼',"Mayor's Salary",'Get $'+SALARY+' at the start of every round'],
  pp:['🏰','Property Protection','One property you choose cannot be grabbed'],
  aa:['🔨','Auction Advantage','Pay 20% less for auctions you win (at most $'+AUC_CAP+' off)'],
  ld:['🎲','Lucky Dice','Once a round, reroll and pick which roll to use'],
  rn:['🤝','Rent Negotiator','Pay 25% less rent to other players'],
  ef:['🚑','Emergency Fund','Once a round, if you have under $'+EF_BELOW+', take $'+EF_GIVE]};
/* Executive Order: once a term, one city policy */
const POL={
  th:['🏖️','Tax Holiday','Nobody pays Income or Luxury Tax for 2 rounds',2],
  rr:['📉','Rent Regulation','All rent is 20% lower for 1 round',1],
  gv:['🎁','Public Giveaway','Every player gets $'+GIVEAWAY+' from the bank',0],
  rc:['🚧','Road Construction','A tile you pick pays $'+ROAD_PAY+' to anyone landing on it for 3 rounds',3]};

/* Mystery Property traits (hidden until the property is bought) */
const TRAITS=[
  ['busy',0,'Busy Street','Rent x1.25',{rm:1.25}],['shop',0,'Corner Shop','Owner gets $15 every round',{inc:15}],
  ['tour',1,'Tourist Spot','Rent x1.5',{rm:1.5}],['office',1,'Rental Office','Owner gets $40 every round',{inc:40}],
  ['hub',2,'Shopping Hub','Rent x2',{rm:2}],['shelter',2,'Tax Shelter','Owner pays no Income or Luxury Tax',{shelter:1}],
  ['gold',3,'Golden Avenue','Rent x3',{rm:3}],['mine',3,'Gold Mine','Owner gets $100 every round',{inc:100}]];

/* achievements: metric m reaches v; rw = reward paid by the bank */
const ACH=[
  ['first','🏠','First Property','Buy your first property','buy',1,0],
  ['tycoon','🏙️','Real Estate Tycoon','Own 10 properties','own',10,100],
  ['million','💰','Millionaire','Reach a net worth of $10,000','nw',10000,0],
  ['escape','🗝️','Lucky Escape','Roll doubles to escape jail','esc',1,0],
  ['spender','💸','Big Spender','Pay the highest rent of the game so far ($500 or more)','spend',1,0],
  ['mogul','⭐','Property Mogul','Own a full colour set','sets',1,50],
  ['aucking','🔨','Auction King','Win 5 auctions','aw',5,100],
  ['comeback','🔥','Comeback King','Fall under 25% of the starting cash in net worth, then reach 150% at least 5 rounds later','cb',1,0],
  ['landlord','🏘️','Landlord','Collect rent 20 times','rcN',20,100]];

/* cosmetics (never change gameplay) */
const AVATARS=['😎','🤠','🥳','🤓','😈','👻','🤖','👽','🦊','🐼','🐯','🐸','🦁','🐵','🧙','🦄'];
const DICE={classic:['Classic',''],ruby:['Ruby',''],gold:['Gold','tycoon'],neon:['Neon','aucking'],ice:['Ice','escape']};
const THEMES={classic:['Classic',''],midnight:['Midnight','mogul'],emerald:['Emerald','landlord'],royal:['Royal','million']};
