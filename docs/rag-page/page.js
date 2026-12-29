'use strict';
const root = document.documentElement;
const $ = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const save = (key,value) => { try { localStorage.setItem(key,value); } catch {} };
// A language URL has stable content regardless of browser settings or earlier visits.
const assets = new URL('.', document.currentScript.src);
const requested = new URL(location.href);
const language = requested.searchParams.get('lang');
const selected = all('#choices a').find(link => link.lang === language);
const embedded = $('#ui-strings').textContent;
let lang = root.lang;
let words;
if (embedded) {
  // A Pages build includes the translated HTML and the active UI strings.
  words = JSON.parse(embedded);
  if (language !== null) {
    const target = new URL(selected?.href || location.href);
    requested.searchParams.delete('lang');
    target.search = requested.search;
    target.hash = requested.hash;
    if (target.pathname !== location.pathname) location.replace(target);
    else history.replaceState(null, '', target);
  }
}
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let paused = reduced.matches || Boolean(navigator.connection?.saveData), stage = 0, mode = 0;
const stageNames = ['connectText','indexText','searchText','retrieveText'];
const choices = $('#choices'), nav = $('#navigation');
const scripts = [
  $('#start-code').textContent,
  'docker compose up -d --build\ncurl -sS http://127.0.0.1:8080/health',
  JSON.stringify({mcp:{rag:{type:'remote',url:'http://127.0.0.1:8081/mcp',enabled:true}}},null,2),
  `read -rsp "RAG_API_KEY: " RAG_KEY; echo
curl -sS -X POST http://127.0.0.1:8080/search \\
  -H "x-api-key: $RAG_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"query":"FastEmbed","top_k":3,"hybrid":true}'
unset RAG_KEY`
];
function showStep(index) {
  stage = index;
  all('#steps button').forEach((b,i) => b.setAttribute('aria-pressed',String(i === stage)));
  $('#explain').textContent = words[stageNames[stage]];
  $('#example').hidden = stage !== 2;
  $('#example').textContent = '“' + words.example + '”';
}
function showMode(index) {
  mode = index;
  all('#modes button').forEach((b,i) => b.setAttribute('aria-pressed', String(i === mode)));
  $('#start-code').textContent = scripts[mode];
  $('#copy').textContent = words.copy;
}
function updateMotion() {
  root.classList.toggle('still',paused);
}
function closeMenus() {
  choices.hidden = true;
  nav.classList.remove('open');
  $('#language').setAttribute('aria-expanded','false');
  $('#menu').setAttribute('aria-expanded','false');
}
// A fragment records the last link clicked, not the current reading position.
const landmarks = () => all('.hero, #memory, #savings, .actions, .scene, #features, #architecture, #technologies, #integrations, #start, footer');
choices.addEventListener('click', event => {
  const link = event.target.closest('a');
  if (!link || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
  closeMenus();
  if (link.lang === lang) {
    event.preventDefault();
    (document.querySelector('#language').offsetWidth?$('#language'):$('#menu')).focus({preventScroll:true});
    return;
  }
  const blocks = landmarks();
  const index = scrollY === 0 ? -1 : blocks.findLastIndex(node => node.getBoundingClientRect().top <= 125);
  const position = {
    url: link.href, time: Date.now(), index,
    top: index < 0 ? scrollY : blocks[index].getBoundingClientRect().top,
    bottom: scrollY + innerHeight >= root.scrollHeight - 2,
    memory: $('#memory').open, expanded: $('#savings').open, stage, mode
  };
  try { sessionStorage.setItem('rag-position',JSON.stringify(position)); } catch {}
});
function restorePosition() {
  let pos;
  try {
    pos = JSON.parse(sessionStorage.getItem('rag-position'));
    sessionStorage.removeItem('rag-position');
  } catch { return; }
  if (!pos || pos.url !== location.href || Date.now()-pos.time > 15000) return;
  $('#memory').open = !!pos.memory;
  $('#savings').open = pos.expanded;
  showStep(pos.stage);
  showMode(pos.mode);
  const move = () => {
    const block = landmarks()[pos.index];
    const y = block ? scrollY + block.getBoundingClientRect().top - pos.top : pos.top;
    scrollTo({top: pos.bottom ? root.scrollHeight : y, behavior:'instant'});
  };
  move();
  const initial = scrollY;
  document.fonts.ready.then(() => { if (scrollY === initial) move(); });
}
$('#language').onclick = () => {
  const open = choices.hidden;
  closeMenus();
  if (open) {
    choices.hidden = false;
    $('#language').setAttribute('aria-expanded','true');
    $('#choices [aria-current=page]').focus({preventScroll:true});
  }
};
$('#menu').onclick = () => {
  const open = !nav.classList.contains('open');
  closeMenus();
  if (open) {
    nav.classList.add('open');
    $('#menu').setAttribute('aria-expanded','true');
    $('nav a').focus({preventScroll:true});
  }
};
document.addEventListener('click', e => { if (!e.target.closest('#picker,#menu')) closeMenus(); });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (!choices.hidden) (document.querySelector('#language').offsetWidth?$('#language'):$('#menu')).focus();
    else if (nav.classList.contains('open')) $('#menu').focus();
    closeMenus();
  }
});
document.addEventListener('focusin', e => {if (!e.target.closest('header')) closeMenus();});
all('#steps button').forEach((b,i) => b.onclick = () => showStep(i));
all('#modes button').forEach((b,i) => b.onclick = () => showMode(i));
function bindCopy(button,code) {
  let timer;
  button.onclick = async () => {
    let ok = false;
    try { await navigator.clipboard.writeText(code.textContent); ok = true; }
    catch {
      const selection = getSelection();
      selection.selectAllChildren(code);
      try { ok = document.execCommand('copy'); } catch {}
      if (ok) selection.removeAllRanges();
    }
    clearTimeout(timer);
    button.textContent = ok ? words.copied : 'Ctrl / ⌘ + C';
    timer = setTimeout(() => { button.textContent = words.copy; },1700);
  };
}
bindCopy($('#copy'),$('#start-code'));
bindCopy($('#sample-copy'),$('#sample'));
bindCopy($('#dev-copy'),$('#dev-code'));
const dialog = $('#walkthrough');
const policy = $('#policy');
const article = $('#policy article');
let policyLoad;
async function openPolicy() {
  if (policy.open) return;
  policy.showModal();
  schedule();
  // The two official texts stay outside the initial download.
  const locale = lang === 'ru' ? 'ru' : 'en';
  article.lang = locale;
  article.replaceChildren();
  try {
    policyLoad ??= fetch(new URL('privacy.json',assets)).then(r=>r.json());
    const rows = await policyLoad;
    for (const row of rows) {
      const el = document.createElement(row.tag);
      el.textContent = row[locale];
      article.append(el);
    }
  } catch { policyLoad = null; } // Repository links remain available offline from the page.
}
$('#privacy').onclick = e => { e.preventDefault(); openPolicy(); };
$('#policy button').onclick = () => policy.close();
policy.addEventListener('close',schedule);

window.addEventListener('hashchange',()=>{ if (location.hash === '#privacy') openPolicy(); });
// Replayable example only. Never contact a visitor's local MCP endpoint.
let step = 0;
function showDemo(n) {
  step = n;
  dialog.dataset.step = String(n);
  $('#lookup').hidden = n !== 1;
  $('#ticket').hidden = n !== 2;
  $('#demo-source').hidden = n === 2;
  $('#demo-text').textContent = [words.demoConnect,words.demoSearch,words.demoResult][n];
  all('#demo-steps button').forEach((button,i) => button.setAttribute('aria-pressed',String(i === n)));
  $('#filename').textContent = ['OpenCode · MCP', 'Jira · APP-218', 'OpenCode · Jira / APP-218'][n];
  $('#sample').textContent = [words.ask,words.criteria,words.reply][n];
  $('#sample-copy').textContent = words.copy;
  $('#advance').textContent = n === 2 ? words.restart : words.next;
  $('#mini-core').innerHTML = sculpture(.66 + .36*n,.35,n === 1 ? .8 : .15,0,root.dataset.theme==='light')
    .replaceAll('id="','id="demo-').replaceAll('url(#','url(#demo-');
}
all('#demo-steps button').forEach((button,i) => button.onclick = () => showDemo(i));
$('#ticket').onclick = () => showDemo(1);
$('#advance').onclick = () => showDemo((step + 1) % 3);
$('#demo').onclick = () => {
  showDemo(0);
  dialog.showModal();
  dialog.scrollTop = 0;
  schedule();
};
$('#close').onclick = () => dialog.close();
dialog.addEventListener('click',e => {
  const box = dialog.getBoundingClientRect();
  if (e.target === dialog && (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom)) dialog.close();
});
dialog.addEventListener('close',schedule);

// Reuse the product site's projected plates. Only the SVG drawing changes on a frame.
const model=$('#model'), scene=$('.scene'), sky=$('#sky'), ctx=sky.getContext('2d');

const names=all('.orb-tag').map(el=>el.dataset.source);
const tags=all('.orb-tag');
const tau=2*Math.PI, sin=Math.sin, cos=Math.cos, clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
let elapsed=0,last=0,frame=0,visible=!("IntersectionObserver" in window),active=-1,drag=null,yaw=0,pitch=0,speed=0,afterDrag=0;
let width=0,pixel=0,dim=[],light=false,ink='',gold='',painted=false;
let selectedSet=new Set(), focusTag=-1;
const stageBox=$('#orbit');
const stars=Array.from({length:155},(_,j)=>{
 const r=100+188*Math.sqrt((j*.317)%1),t=j*13.73;
 return [320+r*cos(t),300+r*sin(t),j%12===1?1.3:.66];
});
function resizeScene(){
 width=stageBox.clientWidth||600;
 pixel=Math.min(2,window.devicePixelRatio||1)*width/640;
 sky.width=Math.round(640*pixel);sky.height=Math.round(600*pixel);
 ctx.setTransform(sky.width/640,0,0,sky.height/600,0,0);
 dim=tags.map(a=>[a.offsetWidth*640/width,a.offsetHeight*640/width]);
 selectedSet.clear();
}
function stroke(points,opacity,weight=1,colour=ink){
 ctx.strokeStyle=colour;ctx.lineWidth=weight;ctx.globalAlpha=opacity;
 ctx.beginPath();ctx.moveTo(points[0][0],points[0][1]);
 for(let i=1;i<points.length;i++)ctx.lineTo(points[i][0],points[i][1]);ctx.stroke();
}
function dot(x,y,r,o,colour=gold){
 ctx.globalAlpha=o;ctx.fillStyle=colour;ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fill();
}
function spark(x,y,r,o){
 dot(x,y,r*3.7,.062*o);dot(x,y,r*2,.17*o);dot(x,y,r,o);
}
function project(x,y,z){
 const u=x*cos(yaw)+z*sin(yaw),v=z*cos(yaw)-x*sin(yaw);
 const b=pitch+.14,yy=y*cos(b)-v*sin(b),zz=y*sin(b)+v*cos(b);
 const k=1250/(1250-zz);
 return [320+u*k,300+yy*k,zz/260];
}
function sphere(t,b,r=258){return project(r*cos(b)*cos(t),r*sin(b),r*cos(b)*sin(t))}
const world=[];
const sizes=[5,8,10,8,5],latitudes=[-1.015,-.50,0,.50,1.015];
sizes.forEach((n,j)=>{for(let i=0;i<n;i++)world.push([tau*i/n+.18+j*.3,latitudes[j]])});
function background(){
 ctx.clearRect(0,0,640,600);
 const halo=ctx.createRadialGradient(320,300,40,320,300,290);
 halo.addColorStop(0,light?'#bf945523':'#f4c27a23');
 halo.addColorStop(.76,light?'#bca4850c':'#8e76550a');
 halo.addColorStop(.9,light?'#ae875013':'#deb47312');halo.addColorStop(1,'#9a7c4600');
 ctx.globalAlpha=1;ctx.fillStyle=halo;ctx.fillRect(0,0,640,600);
 stars.forEach(([x,y,r],i)=>dot(x,y,r,.24+.15*sin(elapsed+i*8),ink));
 
 for(let j=0;j<10;j++){
  const a=tau*j/10;
  stroke(Array.from({length:49},(_,k)=>sphere(a,Math.PI*(k/48-.5))),.115,.95);
 }
 for(const b of latitudes)stroke(Array.from({length:85},(_,k)=>sphere(tau*k/84,b)),.15,1);
 ctx.globalAlpha=.24;ctx.strokeStyle=ink;ctx.lineWidth=1.2;ctx.beginPath();ctx.arc(320,300,264,0,tau);ctx.stroke();
 for(let k=0;k<108;k++){
  const a=k*tau/108;
  const r=k%9===0?280:274;
  stroke([[320+270*cos(a),300+270*sin(a)],[320+r*cos(a),300+r*sin(a)]],k%9===0?.38:.18,1);
 }
}
function channel(p,i){
 const [x,y,z]=p,hot=i===active||i===focusTag;
 const dx=x-320,dy=y-300, len=Math.hypot(dx,dy);
 const intensity=clamp((z+1)/2,.04,1);
 const curl=(.22*z+.08);
 const tx=320+dx*.085,ty=300+dy*.085;
 const mx=320+.62*dx-dy*curl,my=300+.62*dy+dx*curl;
 const fx=320+.28*dx-dy*.31,fy=300+.28*dy+dx*.31;
 const pos=t=>{
  const b=1-t;
  return [x*b**3+3*mx*b*b*t+3*fx*b*t*t+tx*t**3,y*b**3+3*my*b*b*t+3*fy*b*t*t+ty*t**3];
 };
 ctx.lineWidth=hot?2.25:1;
 ctx.strokeStyle=ink;ctx.globalAlpha=hot?.92:(.07+intensity*.235);
 ctx.beginPath();ctx.moveTo(x,y);ctx.bezierCurveTo(mx,my,fx,fy,tx,ty);ctx.stroke();
 let t=(i*.618033+elapsed*(.205+.023*(i%5)))%1;
 if(len>94){
  for(let a=0;a<5;a++){
   const [sx,sy]=pos(Math.max(0,t-a*.018));
   dot(sx,sy,(5-a)*.38,(1-a/5)*(.48+intensity*.38));
  }
  const [sx,sy]=pos(t);
  spark(sx,sy,hot?3.6:1.65+intensity*.78,.52+intensity*.45);
 }
 spark(x,y,hot?5:2+1.28*intensity,hot?1:.45+intensity*.55);
}
function arrange(points){
 const compact=width<445;
 const reserve=compact?122:133,limit=(compact?10:12);
 const sorted=points.map(([x,y,z],i)=>{
  const rad=Math.hypot(x-320,y-300);
  const locked=active===i||focusTag===i;
  const score=(locked?100:0)+(selectedSet.has(i)?1.15:0)+rad/235+.56*z+(["Slack","Jira","GitLab","GitHub","Sentry","Discord","Azure DevOps","Elasticsearch","Confluence","Notion","Google Drive","Microsoft Teams"].includes(names[i])?.55:0);
  return {i,x,y,z,rad,score,locked};
 }).sort((a,b)=>b.score-a.score);
 const rects=[],next=new Set();
 for(const {i,x,y,z,rad,locked} of sorted){
  if(next.size>=limit)break;
  if(!locked&&(rad<reserve+33||z<-.56))continue;
  
  const [w,h]=dim[i],unit=640/width;
  const x1=clamp(x+(x-320)*(.135),w/2+1,639-w/2),y1=clamp(y+(y-300)*(.086),h/2+2,598-h/2);
  const box=[x1-w/2,y1-h/2,x1+w/2,y1+h/2];
  if(!locked&&rects.some(([l,t,r,b])=>box[0]<r+6*unit&&box[2]>l-6*unit&&box[1]<b+5*unit&&box[3]>t-5*unit))continue;
  if(!locked&&Math.abs(x1-320)<reserve+w*.39&&Math.abs(y1-300)<reserve+h*.25)continue;
  rects.push(box);next.add(i);
  const node=tags[i];
  node.style.transform='translate3d('+(x1/unit).toFixed(2)+'px,'+(y1/unit).toFixed(2)+'px,0) translate(-50%,-50%)';
  node.style.setProperty('--z',String(Math.round((z+1)*8)));
  if(!selectedSet.has(i)||!painted)node.classList.add('lit');
 }
 tags.forEach((a,i)=>{if(!next.has(i))a.classList.remove('lit')});
 selectedSet=next;painted=true;
}
function paint(){
 if(!visible)return;
 if(!width)resizeScene();
 light=root.dataset.theme==='light';ink=light?'#845e2d':'#ecd4ae';gold=light?'#8c5c20':'#ffdda4';
 background();
 const points=world.map(([a,b])=>sphere(a,b));
 points.map((v,i)=>[v,i]).sort((a,b)=>a[0][2]-b[0][2]).forEach(([v,i])=>channel(v,i));
 arrange(points);
 const tilt=clamp(.37+pitch*.31+.018*sin(elapsed*.52),.2,.59);
 const angle=.66+yaw*.92+sin(elapsed*.36)*.1;
 const scale=.555;
 model.innerHTML='<g transform="translate(320 300) scale('+scale+') translate(-320 -300)">'+sculpture(angle,tilt,.22+.18*sin(elapsed*.8)+(active>=0?.2:0),elapsed,light)+'</g>';
}
const frameInterval=1000/(matchMedia("(max-width: 760px)").matches||navigator.hardwareConcurrency<=4||navigator.connection?.saveData?15:27);
function tick(now){
 if(now-last>=frameInterval){
  const dt=Math.min(.075,(now-last)/1000);last=now;elapsed+=dt;
  if(!drag&&active<0&&focusTag<0){
   yaw+=dt*(.088+speed);speed*=Math.exp(-dt*3.6);
  }
  paint();
 }
 frame=requestAnimationFrame(tick);
}
function schedule(){
 cancelAnimationFrame(frame);
 if(!paused&&visible&&!document.hidden&&!$('dialog[open]'))frame=requestAnimationFrame(tick);
}
const themeIcon = $('#theme').innerHTML;
function updateIcon() {
  $('#theme').innerHTML = root.dataset.theme === 'light' ?
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M21 14A9.4 9.4 0 0 1 10 3a9.3 9.3 0 1 0 11 11Z"/></svg>' : themeIcon;
}
updateIcon();
$('#theme').onclick = () => {
  root.dataset.theme = root.dataset.theme==='light'?'dark':'light';
  save('rag-theme',root.dataset.theme);
  updateIcon();
  paint();
};
reduced.addEventListener('change',e => {paused = e.matches; updateMotion(); schedule();});
document.addEventListener('visibilitychange',schedule);
if ('IntersectionObserver' in window) new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  if(visible){resizeScene();paint();last=performance.now()}
  schedule();
}).observe(scene);
stageBox.addEventListener('pointerdown',e=>{
 if(!e.isPrimary||e.button!==0)return;
 drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,pitch,t:e.timeStamp,prev:e.clientX,moved:false};
 speed=0;
});
stageBox.addEventListener('pointermove',e=>{
 if(!drag||drag.id!==e.pointerId)return;
 const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
 if(!drag.moved&&Math.hypot(dx,dy)<5)return;
 if(!drag.moved){
  stageBox.setPointerCapture(e.pointerId);drag.moved=true;active=-1;focusTag=-1;
 }
 speed=clamp((e.clientX-drag.prev)*3500/width/Math.max(12,e.timeStamp-drag.t),-3.3,3.3);
 yaw=drag.yaw+dx*5/width;pitch=clamp(drag.pitch+dy*2.25/width,-1.2,1.2);
 drag.t=e.timeStamp;drag.prev=e.clientX;
 if(paused)paint();
});
function stopRotation(e){
 if(!drag||drag.id!==e.pointerId)return;
 if(drag.moved)afterDrag=performance.now()+150;
 if(paused||e.timeStamp-drag.t>90)speed=0;
 drag=null;
}
for(const type of ['pointerup','pointercancel','lostpointercapture'])window.addEventListener(type,stopRotation);
stageBox.addEventListener('keydown',e=>{
 if (e.code==='Space' && e.target===stageBox) { e.preventDefault(); paused=!paused; updateMotion(); schedule(); return; }
 if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home'].includes(e.key))return;
 e.preventDefault();speed=0;
 if(e.key==='Home')yaw=pitch=0;
 else if(e.key==='ArrowLeft'||e.key==='ArrowRight')yaw+=e.key==='ArrowLeft'?-.26:.26;
 else pitch=clamp(pitch+(e.key==='ArrowUp'?-.2:.2),-1.2,1.2);
 paint();
});
tags.forEach((a,i)=>{
 a.addEventListener('pointerenter',e=>{if(!drag&&e.pointerType!=='touch'){active=i;paint()}});
 a.addEventListener('pointerleave',()=>{if(active===i){active=-1;paint()}});
 a.onfocus=()=>{if(a.matches(':focus-visible')){focusTag=i;paint()}};
 a.onblur=()=>{focusTag=-1};
 a.onclick=e=>{
  if(performance.now()<afterDrag){e.preventDefault();return}
  if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  e.preventDefault();
  const target=all('#sources bdi').find(el=>el.textContent===a.dataset.source);
  if(!target)return;
  all('#sources bdi').forEach(el=>el.classList.toggle('selected',el===target));
  target.tabIndex=-1;target.focus({preventScroll:true});
  target.scrollIntoView({block:'center',behavior:reduced.matches?'instant':'smooth'});
 };
});
new ResizeObserver(()=>{if(visible&&width!==stageBox.clientWidth){resizeScene();paint()}}).observe(stageBox);
document.fonts.ready.then(()=>{if(visible){resizeScene();paint()}});
function startPage() {
  restorePosition();
  updateMotion();
  if (location.hash === '#privacy') requestAnimationFrame(openPolicy);
  paint();
  schedule();
}
startPage();

// Footer resources stay on the current language page, including direct links.
const resources = all('dialog.resource');
function syncResource() {
  for (const panel of resources) {
    if (location.hash !== '#'+panel.id) {
      if (panel.open) panel.close();
    } else if (!panel.open) {
      panel.showModal();
      panel.scrollTop = 0;
      schedule();
    }
  }
}
for (const panel of resources) {
  panel.querySelector('.x').onclick = () => panel.close();
  panel.addEventListener('click', event => {
    if (event.target !== panel) return;
    const box = panel.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right ||
        event.clientY < box.top || event.clientY > box.bottom) panel.close();
  });
  panel.addEventListener('close', () => {
    if (location.hash === '#'+panel.id) {
      if (history.state?.resource === panel.id) history.back();
      else history.replaceState(history.state, '', location.pathname+location.search);
    }
    schedule();
  });
  const link = $('.foot a[href="#'+panel.id+'"]');
  link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    history.pushState({resource:panel.id}, '', link.hash);
    syncResource();
  });
}
window.addEventListener('hashchange', syncResource);
syncResource();

(()=>{
const examples=[
  [words.q0, ['Slack · #launch',words.slack0], ['Discord · #early-access',words.discord0], ['Notion · Launch',words.notion0]],
  [words.q1, ['Jira · IMP-142',words.jira1], ['GitLab · import/limits.py','MAX_ROWS_PER_BATCH = 10_000'], ['Confluence · CSV',words.confluence1], ['Slack · #import',words.slack1]],
  [words.q2, ['Sentry · payments-api',words.sentry2], ['Elasticsearch · payments-logs',words.elastic2], ['Azure DevOps · PR #384',words.azure2]],
  [words.q3, ['Jira · PAY-317',words.jira3], ['Confluence · PAY-317',words.confluence3], ['Slack · #payments',words.slack3]]
];
const answers=[words.a0,words.a1,words.a2,words.a3];
const tabs=Array.from(document.querySelectorAll('.switcher button'));
tabs.forEach((btn,i)=>btn.onclick=()=>{
 tabs.forEach(t=>t.setAttribute('aria-pressed',String(t===btn)));
 document.querySelector('#query').textContent=examples[i][0];
 document.querySelector('#answer-text').textContent=answers[i];
 document.querySelector('#hits').replaceChildren(...examples[i].slice(1).map(([src,excerpt])=>{
 const hit=document.createElement('div');hit.className='hit';const b=document.createElement('b'),p=document.createElement('p');const [brand,detail]=src.split(' · ');
 const origin=document.createElement('span');origin.textContent=brand;b.append(origin,' · '+detail);p.textContent=excerpt;hit.append(b,p);return hit;
 }));
});tabs[0].click();

const pay=document.querySelector('#donation');
const choices=Array.from(pay.querySelectorAll('[data-net]'));
const copyWallet=pay.querySelector('#wallet-copy');
const label=copyWallet.querySelector('span');
let feedback,revision=0;
function resetCopy(){
  revision++;
  clearTimeout(feedback);
  label.textContent=words.copyAddress;
}
function selectNetwork(btn){
  resetCopy();
  for(const item of choices){
    item.setAttribute('aria-pressed',String(item===btn));
    pay.querySelector('#pay-'+item.dataset.net).hidden=item!==btn;
  }
}
choices.forEach(btn=>btn.onclick=()=>selectNetwork(btn));
copyWallet.onclick=async()=>{
  resetCopy();
  const current=revision;
  const code=pay.querySelector('figure:not([hidden]) code');
  let ok=false;
  try{await navigator.clipboard.writeText(code.textContent);ok=true}
  catch{
    if(current!==revision)return;
    const range=document.createRange();range.selectNodeContents(code);
    const s=window.getSelection();s.removeAllRanges();s.addRange(range);
    try{ok=document.execCommand('copy')}catch{}
    if(ok)s.removeAllRanges();
  }
  if(current!==revision)return;
  label.textContent=ok?words.copied:words.manual;
  feedback=setTimeout(resetCopy,2200);
};
function openDonation(){
  pay.querySelector('.evolution').open=false;
  resetCopy();
  pay.showModal();schedule();
  pay.scrollTop=0;
}
document.querySelectorAll('#fund,#foot-fund').forEach(btn=>btn.onclick=openDonation);
pay.querySelector('.x').onclick=()=>pay.close();
pay.onclose=()=>{
  resetCopy();schedule();
  if(location.hash==='#donate')history.replaceState(history.state,'',location.pathname+location.search);
};
function openLinkedDonation(){
  if(location.hash==='#donate'&&!pay.open)openDonation();
}
window.addEventListener('hashchange',openLinkedDonation);
openLinkedDonation();
pay.onclick=e=>{
  if(e.target!==pay)return;
  const r=pay.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)pay.close();
};

document.querySelector('#small-theme').onclick=()=>document.querySelector('#theme').click();
document.querySelector('#small-language').onclick=e=>{
  e.stopPropagation();
  document.querySelector('#language').click();
};
})();
