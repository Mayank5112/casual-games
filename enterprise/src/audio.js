/* ================= audio ================= */
let AC=null,muted=false;
const ac=()=>AC||(AC=new (window.AudioContext||window.webkitAudioContext)());
function tone(f,d=.12,type='sine',v=.07,slide=0,when=0){
  if(muted)return;try{const a=ac(),o=a.createOscillator(),g=a.createGain(),t=a.currentTime+when;
  o.type=type;o.frequency.setValueAtTime(f,t);if(slide)o.frequency.exponentialRampToValueAtTime(Math.max(40,f+slide),t+d);
  g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(g).connect(a.destination);o.start(t);o.stop(t+d+.02)}catch(e){}}
function noise(d=.05,v=.05,when=0){
  if(muted)return;try{const a=ac(),n=a.sampleRate*d,b=a.createBuffer(1,n,a.sampleRate),c=b.getChannelData(0);
  for(let i=0;i<n;i++)c[i]=(Math.random()*2-1)*(1-i/n);const s=a.createBufferSource(),g=a.createGain();
  s.buffer=b;g.gain.value=v;s.connect(g).connect(a.destination);s.start(a.currentTime+when)}catch(e){}}
const SFX={
  tick:()=>tone(560,.05,'square',.025),
  dice:()=>{for(let i=0;i<10;i++)noise(.05,.07,i*.1)},
  coin:()=>{tone(988,.08,'square',.04);tone(1319,.2,'square',.04,0,.08)},
  lose:()=>tone(320,.35,'sawtooth',.05,-220),
  card:()=>{tone(330,.12,'triangle',.07,330);noise(.08,.04)},
  buy:()=>{[523,659,784,1047].forEach((f,i)=>tone(f,.16,'triangle',.07,0,i*.07))},
  jail:()=>{tone(200,.5,'sawtooth',.06,-120);tone(150,.5,'square',.04,-80,.15)},
  turn:()=>{tone(784,.12,'sine',.06);tone(1175,.18,'sine',.06,0,.12)},
  warn:()=>tone(880,.06,'square',.03),
  win:()=>{[523,659,784,1047,1319,1568].forEach((f,i)=>tone(f,.35,'triangle',.09,0,i*.12))}
};
const sfx=n=>SFX[n]&&SFX[n]();

