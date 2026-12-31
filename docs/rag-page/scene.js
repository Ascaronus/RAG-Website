'use strict';
// Let the static artwork and typography paint before adding canvas effects.
function animatePrism() {
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const hero=$('.optic'), beam=$('.beam');
const channels=$$('.source');
// Light travels in image coordinates. The artwork itself stays fixed.
function surface(canvas,draw){
 const c=canvas.getContext('2d');
 if(!c)return;
 let width=0,height=0,active=false,id,time=0,last=0,ratio=0;
 function resize(){
  if(!active)return;
  const scale=Math.min(innerWidth<700?1.15:1.6,devicePixelRatio||1);
  if(width===canvas.clientWidth&&height===canvas.clientHeight&&ratio===scale)return;
  width=canvas.clientWidth;height=canvas.clientHeight;ratio=scale;
  canvas.width=width*ratio;canvas.height=height*ratio;
  c.setTransform(ratio,0,0,ratio,0,0);
  if(width)draw(c,width,height,time);
 }
 const tick=now=>{
  if(now-last>=(innerWidth<650?33:22)){
   time+=Math.min(.05,(now-last)*.001);last=now;
   if(width)draw(c,width,height,time);
  }
  id=requestAnimationFrame(tick);
 };
 function update(){
  cancelAnimationFrame(id);
  resize();
  if(motion.matches)return;
  if(active&&!document.hidden&&!$('dialog[open]')){last=performance.now();id=requestAnimationFrame(tick)}
 }
 new ResizeObserver(resize).observe(canvas);
 new IntersectionObserver(([view])=>{active=view.isIntersecting;update()}).observe(canvas);
 document.addEventListener('visibilitychange',update);
 motion.addEventListener('change',update);
 $$('dialog').forEach(d=>new MutationObserver(update).observe(d,{attributes:true,attributeFilter:['open']}));
}
const glow=document.createElement('canvas');glow.width=glow.height=128;
const gc=glow.getContext('2d'),shine=gc.createRadialGradient(64,64,0,64,64,64);
[[0,'#ffffff'],[.045,'#e7faff'],[.12,'#82cbffad'],[.23,'#5088ff55'],[.52,'#3455ff19'],[1,'#1420ff00']].forEach(([f,col])=>shine.addColorStop(f,col));
gc.fillStyle=shine;gc.fillRect(0,0,128,128);
const light=(c,x,y,r,a,stretch=1)=>{c.globalAlpha=Math.max(0,Math.min(1,a));c.drawImage(glow,x-r*stretch,y-r,2*r*stretch,2*r)};
let px=0,py=0,angleX=0,angleY=0,lit=-1,charge=0;
const pool=Array.from({length:142},(_,i)=>[Math.random(),Math.pow(Math.random(),1.4)*.47*(i%2?1:-1),Math.random()*.18+.12,.55+Math.random()*.95,Math.random()*8]);
hero.addEventListener('pointermove',e=>{
 const b=beam.getBoundingClientRect();px=(e.clientX-b.left)/b.width-.5;py=(e.clientY-b.top)/b.height-.5;
});
hero.onpointerleave=()=>{px=py=0;lit=-1};
hero.addEventListener('pointerdown',()=>charge=1);
channels.forEach((node,i)=>{
 node.addEventListener('pointerenter',()=>{lit=i;charge=1});
 node.addEventListener('pointerleave',()=>lit=-1);
 node.addEventListener('focus',()=>{lit=i;charge=1});
 node.addEventListener('blur',()=>lit=-1);
});
let paths=[];
function pathSizes(){
 lit=-1;
 paths=channels.filter(x=>x.offsetWidth).map(el=>[el.offsetLeft,el.offsetTop]);
}
new ResizeObserver(pathSizes).observe(beam);pathSizes();
surface($('#photons'),(c,w,h,time)=>{
 const cx=.4965*w,cy=.5*h;
 c.clearRect(0,0,w,h);c.globalCompositeOperation='lighter';
 const small=w<920;
 angleX+=(px-angleX)*.08;angleY+=(py-angleY)*.08;
 const energy=1+charge*.75;charge*=.954;
 const shift=angleY*h*.12;
 const curve=(offset,u,j)=>cy+offset*(1-u)**1.55+Math.sin(Math.PI*u)*(shift+Math.sin(time*1.25+j)*h*.025);
 for(let j=0;j<(small?14:26);j++){
  const offset=h*.47*Math.sin(4.13*j+.33);
  c.beginPath();c.moveTo(0,cy+offset);
  c.bezierCurveTo(cx*.35,cy+.56*offset+shift,cx*.64,cy+Math.sin(time+j)*h*.025+shift,cx,cy);
  c.strokeStyle=j%3?'#557dff':'#a97aff';c.globalAlpha=.065+.065*(1+Math.sin(time*1.8+j*2));c.lineWidth=.55+(j%3)*.19;c.stroke();
 }
 for(let j=0;j<(small?54:pool.length);j++){
  const [s,k,vel,r,d]=pool[j],u=(s+time*vel)%1,v=Math.max(0,u-.014*r);
  const x=cx*u,y=curve(k*h,u,d);
  c.lineWidth=r*.96;c.strokeStyle=j%3?'#bbd6ff':'#f4ddff';c.globalAlpha=.7*(1-u*.44);
  c.beginPath();c.moveTo(cx*v,curve(k*h,v,d));c.lineTo(x,y);c.stroke();
  light(c,x,y,r*5,.84);
 }
 paths.forEach(([x,y],j)=>{
  const hot=j===lit,spread=Math.sin(time*.88+j)*6;
  c.globalAlpha=hot?.92:.18;c.strokeStyle=hot?'#beebff':'#709aff';c.lineWidth=hot?1.45:.8;c.beginPath();
  c.moveTo(x,y);c.quadraticCurveTo((x+cx)/2,cy+spread,cx,cy);c.stroke();
  for(let n=0;n<(hot?6:2);n++){
   const u=(n/(hot?6:2)+time*(hot?.65:.35)+j*.254)%1;
   light(c,x+(cx-x)*u,cy+(y-cy)*(1-u)**2+2*spread*u*(1-u),hot?22:11,.95,1.3);
  }
 });
 // A brighter ray pulls one source into focus before continuing along the output.
 const run=time/1.9, phase=run%1;
 const lead=paths[lit>=0?lit:Math.floor(run)%paths.length];
 if(lead&&phase<.87){
  const [x,y]=lead;
  const pulsePos=u=>u<.52?[x+(cx-x)*u/.52,cy+(y-cy)*(1-u/.52)**2]:[cx+(w-cx)*(u-.52)/.35,cy];
  const [tx,ty]=pulsePos(phase);
  c.beginPath();c.moveTo(tx,ty);
  for(let n=1;n<=16;n++)c.lineTo(...pulsePos(Math.max(0,phase-n*.004)));
  c.lineWidth=1.6;c.strokeStyle='#ceeaff';c.globalAlpha=.9;c.stroke();
  light(c,tx,ty,38,.97,1.4);
  light(c,tx,ty,9,.97,3);
  light(c,cx,cy,h*.38,Math.exp(-(((phase-.52)*21)**2))*.84);
 }
 const cycle=(time*.41)%1;
 for(let i=0;i<3;i++){
  const u=(cycle+i*.3333)%1,sx=cx+(w-cx)*u;
  light(c,sx,cy,19,.83,2.3);light(c,sx,cy,41,.32,1.5);
  c.fillStyle='#e7ffff';c.globalAlpha=.8;c.fillRect(sx-w*.035,cy-1,w*.036,2);
 }
 const pulse=energy*(.74+.22*Math.sin(7.72*time));
 light(c,cx,cy,h*.18,pulse);light(c,cx,cy,h*.052,pulse*.86,5);
 const tx=w*.497,ty=h*.107;
 const facets=[[tx,ty],[w*.367,h*.765],[w*.632,h*.759],[tx,ty]];
 for(let k=0;k<2;k++){
  const pos=(time*.27+1+k*1.52+angleX*.72)%3,index=Math.floor(pos),u=pos-index;
  const [x,y]=facets[index],[x2,y2]=facets[index+1];
  light(c,x+(x2-x)*u,y+(y2-y)*u,20,energy*.9);
 }
 light(c,tx,ty,18,.5+.3*Math.sin(2*time),1.7);
 c.globalAlpha=1;
});
surface($('#bits'),(c,w,h,time)=>{
 c.clearRect(0,0,w,h);c.globalCompositeOperation='lighter';
 for(let i=0;i<60;i++){
  const u=(time*(.1+.025*(i%5))+i*.197)%1;
  const x=w*(.49+.19*Math.sin(i*23)+.012*Math.sin(time+2*i)),y=h*(.68-u*.64);
  light(c,x,y,3+(i%5),Math.sin(Math.PI*u)*.76);
 }
 light(c,w*(.44+.09*Math.sin(time*.85)),h*.41,w*.24,.32+.22*Math.sin(time*2.2));
 c.globalAlpha=1;
});

}

function startEffects(){
 requestAnimationFrame(()=>{
  if(window.requestIdleCallback)window.requestIdleCallback(animatePrism,{timeout:500});
  else requestAnimationFrame(animatePrism);
 });
}
if(document.readyState==='complete')startEffects();
else window.addEventListener('load',startEffects,{once:true});
