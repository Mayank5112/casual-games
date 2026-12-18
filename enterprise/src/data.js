const $=id=>document.getElementById(id);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const fmt=n=>'$'+Math.round(n).toLocaleString('en-US');
const esc=s=>s.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const MARKERS=['🎩','🚗','🐕','🚢','🐈','🚀','👑','🦖','🐉','⚓','🦅','🛵'];
const COLORS=['#ef4444','#3b82f6','#22c55e','#f59e0b','#a855f7','#14b8a6'];
const GCOL={brown:'#8b5a3c',lblue:'#7dd3fc',pink:'#f472b6',orange:'#fb923c',red:'#ef4444',yellow:'#facc15',green:'#22c55e',dblue:'#3b5bdb',station:'#cbd5e1',util:'#e2e8f0'};
const LIGHT=['lblue','yellow','station','util'];
const P=(name,price,group,rent,hc)=>({type:'prop',name,price,group,rent,hc});
const S=name=>({type:'station',name,price:200,group:'station',ico:'🚆'});
const U=(name,ico)=>({type:'util',name,price:150,group:'util',ico});
const T=[
 {type:'go',name:'GO',ico:'➜'},
 P('Mediterranean Avenue',60,'brown',[2,10,30,90,160,250],50),
 {type:'fund',name:'Community Chest',ico:'📦'},
 P('Baltic Avenue',60,'brown',[4,20,60,180,320,450],50),
 {type:'tax',name:'Income Tax',ico:'💸',amt:200},
 S('Reading Railroad'),
 P('Oriental Avenue',100,'lblue',[6,30,90,270,400,550],50),
 {type:'chance',name:'Chance',ico:'❓'},
 P('Vermont Avenue',100,'lblue',[6,30,90,270,400,550],50),
 P('Connecticut Avenue',120,'lblue',[8,40,100,300,450,600],50),
 {type:'jail',name:'Jail',ico:'🔒'},
 P('St. Charles Place',140,'pink',[10,50,150,450,625,750],100),
 U('Electric Company','⚡'),
 P('States Avenue',140,'pink',[10,50,150,450,625,750],100),
 P('Virginia Avenue',160,'pink',[12,60,180,500,700,900],100),
 S('Pennsylvania Railroad'),
 P('St. James Place',180,'orange',[14,70,200,550,750,950],100),
 {type:'fund',name:'Community Chest',ico:'📦'},
 P('Tennessee Avenue',180,'orange',[14,70,200,550,750,950],100),
 P('New York Avenue',200,'orange',[16,80,220,600,800,1000],100),
 {type:'park',name:'Free Parking',ico:'🅿️'},
 P('Kentucky Avenue',220,'red',[18,90,250,700,875,1050],150),
 {type:'chance',name:'Chance',ico:'❓'},
 P('Indiana Avenue',220,'red',[18,90,250,700,875,1050],150),
 P('Illinois Avenue',240,'red',[20,100,300,750,925,1100],150),
 S('B&O Railroad'),
 P('Atlantic Avenue',260,'yellow',[22,110,330,800,975,1150],150),
 P('Ventnor Avenue',260,'yellow',[22,110,330,800,975,1150],150),
 U('Water Works','💧'),
 P('Marvin Gardens',280,'yellow',[24,120,360,850,1025,1200],150),
 {type:'gotojail',name:'Go To Jail',ico:'👮'},
 P('Pacific Avenue',300,'green',[26,130,390,900,1100,1275],200),
 P('North Carolina Avenue',300,'green',[26,130,390,900,1100,1275],200),
 {type:'fund',name:'Community Chest',ico:'📦'},
 P('Pennsylvania Avenue',320,'green',[28,150,450,1000,1200,1400],200),
 S('Short Line'),
 {type:'chance',name:'Chance',ico:'❓'},
 P('Park Place',350,'dblue',[35,175,500,1100,1300,1500],200),
 {type:'tax',name:'Luxury Tax',ico:'💎',amt:75},
 P('Boardwalk',400,'dblue',[50,200,600,1400,1700,2000],200)
].map((t,i)=>({...t,i}));
const gidx=g=>T.filter(t=>t.group===g).map(t=>t.i);

