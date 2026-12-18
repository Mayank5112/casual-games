function deedHTML(t,banner){
  let rows='',kind='TITLE DEED';
  if(t.type==='prop')rows=['Rent','With 1 house','With 2 houses','With 3 houses','With 4 houses','With HOTEL'].map((l,k)=>`<div class="rr"><span>${l}</span><b>${fmt(t.rent[k])}</b></div>`).join('')
    +`<div class="rr dim"><span>Full colour set (no houses)</span><b>${fmt(t.rent[0]*2)}</b></div><div class="rr dim"><span>House / hotel cost</span><b>${fmt(t.hc)}</b></div>`;
  else if(t.type==='station'){kind='RAILROAD';rows=[1,2,3,4].map(n=>`<div class="rr"><span>${n} railroad${n>1?'s':''} owned</span><b>${fmt(25*2**(n-1))}</b></div>`).join('')}
  else{kind='UTILITY';rows='<div class="rr"><span>One utility owned</span><b>4× dice</b></div><div class="rr"><span>Both utilities owned</span><b>10× dice</b></div>'}
  return `<div class="card"><div class="dh ${LIGHT.includes(t.group)?'lt':''}" style="background:${GCOL[t.group]}"><small>${kind}</small><h2>${t.ico?t.ico+' ':''}${t.name}</h2></div>
    <div class="db">${rows}</div><div class="df"><span>Price</span><b>${fmt(t.price)}</b></div>${banner?`<div class="ban">${banner}</div>`:''}<div class="shine"></div></div>`;
}
const eventHTML=(icon,title,text,amount,tone)=>`<div class="card ev ${tone||''}"><div class="ei">${icon}</div><h2>${title}</h2><p>${text}</p>${amount!=null?`<div class="amt">${fmt(amount)}</div>`:''}</div>`;
const cardHTML=(c)=>`<div class="card dk ${c.k}"><div class="dkh">${c.k==='chance'?'CHANCE':'COMMUNITY CHEST'}</div><div class="dki">${c.k==='chance'?'❓':'📦'}</div><p>${c.txt}</p><div class="shine"></div></div>`;
