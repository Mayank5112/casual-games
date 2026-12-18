function cubeFaces(){
  const pat={1:[4],2:[0,8],3:[0,4,8],4:[0,2,6,8],5:[0,2,4,6,8],6:[0,2,3,5,6,8]};
  const tr={1:'translateZ(1.8vh)',6:'rotateY(180deg) translateZ(1.8vh)',3:'rotateY(90deg) translateZ(1.8vh)',4:'rotateY(-90deg) translateZ(1.8vh)',2:'rotateX(90deg) translateZ(1.8vh)',5:'rotateX(-90deg) translateZ(1.8vh)'};
  return [1,2,3,4,5,6].map(v=>`<div class="face f${v}" data-v="${v}">${Array.from({length:9},(_,c)=>pat[v].includes(c)?'<i class="p"></i>':'<i></i>').join('')}</div>`).join('');
}
function cubeSize(){return $('cube0').offsetWidth/2}
function setCube(k,v,instant){
  const el=$('cube'+k),h=cubeSize()||26;
  el.querySelectorAll('.face').forEach(f=>{const n=+f.dataset.v;
    f.style.transform={1:`translateZ(${h}px)`,6:`rotateY(180deg) translateZ(${h}px)`,3:`rotateY(90deg) translateZ(${h}px)`,4:`rotateY(-90deg) translateZ(${h}px)`,2:`rotateX(90deg) translateZ(${h}px)`,5:`rotateX(-90deg) translateZ(${h}px)`}[n]});
  const a={1:[0,0],6:[0,180],3:[0,-90],4:[0,90],2:[-90,0],5:[90,0]}[v];
  const spin=instant?0:720*(++rollCount%6+2);
  if(instant)el.style.transition='none';
  el.style.transform=`rotateX(${a[0]+spin}deg) rotateY(${a[1]+spin}deg)`;
  if(instant){void el.offsetWidth;el.style.transition=''}
}

