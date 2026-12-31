'use strict';
const one=(s,r=document)=>r.querySelector(s),many=(s,r=document)=>[...r.querySelectorAll(s)];
const root=document.documentElement, drawer=one('#drawer'),lookup=one('#lookup'),inner=one('.inner'),results=one('#results'),input=one('#lookup input');
const ui=JSON.parse(one('#ui').textContent);
const bar = one('header'), mobilebar = one('.mobilebar');
function offsets(){
 root.style.setProperty('--top',bar.offsetHeight+'px');
 root.style.setProperty('--scroll',(bar.offsetHeight+mobilebar.offsetHeight+22)+'px');
}
const barObserver = new ResizeObserver(offsets);
barObserver.observe(bar);
barObserver.observe(mobilebar);
offsets();
const shortKey=/Mac|iPhone|iPad/.test(navigator.platform)?'⌘ K':'Ctrl K';
one('#finder kbd').textContent=shortKey;
const chapters=many('.chapter');
const progress = one('.reading-line');
function track(){
 const height = root.scrollHeight - innerHeight;
 progress.style.transform = 'scaleX(' + (height>0?Math.min(1,Math.max(0,scrollY/height)):0) + ')';
 const y=parseFloat(getComputedStyle(root).getPropertyValue('--scroll'))+30;
 const last=window.innerHeight+scrollY>=root.scrollHeight-3;
 const active=last?chapters.at(-1):chapters.filter(el=>el.getBoundingClientRect().top<=y).pop()||chapters[0];
 many('#anchors a').forEach(a=>{
   const same=active && decodeURIComponent(a.hash)==='#'+active.id;
   a.classList.toggle('active',same);
   if(same)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current');
 });
}
track();addEventListener('scroll',track,{passive:true});addEventListener('resize',track);
many('.limits').forEach(x=>x.addEventListener('toggle',track));
function showMenu(title,selectors){
 one('b',drawer).textContent=title;
 inner.replaceChildren();
 for(const sel of selectors){
  const clone=one(sel).cloneNode(true);
  clone.removeAttribute('id');
  if(sel==='#groups')clone.className='groups';
  if(sel==='#anchors')clone.className='anchors';
  inner.append(clone);
 }
 drawer.showModal();inner.scrollTop=0;
}
one('#lang').addEventListener('click',()=>{
 const current=one('#anchors .active');
 const section=one('article :target');
 const anchor=section?.id && Math.abs(section.getBoundingClientRect().top-parseFloat(root.style.getPropertyValue('--scroll')))<40
    ? section.id : scrollY>200 && current ? current.hash : location.hash;
 for(const a of many('#languages a'))a.hash=anchor;
});
one('#browse').onclick=()=>showMenu(ui.docs,['#groups']);
one('#contents').onclick=()=>showMenu(ui.contents,['#anchors']);
for(const d of [drawer,lookup]){
 one('.close',d).onclick=()=>d.close();
 d.addEventListener('click',e=>{
  if(e.target.closest('a'))d.close();
  if(e.target===d){
   const r=d.getBoundingClientRect();
   if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();
  }
 });
}
const normalize=s=>s.toLowerCase().replaceAll('ё','е');
let pages=[],pending;
function loadIndex(){
 if(pending)return pending;
 pending=new Promise((resolve,reject)=>{
  const script=document.createElement('script');
  script.src=ui.index;
  script.onerror=()=>{pending=null;reject(new Error('Search index unavailable'))};
  script.onload=()=>{
   pages=window.ragDocIndex.map(([name,url,section,meta,text])=>({name,url,section,meta,text,heading:normalize(name+' '+section),keywords:normalize(meta),body:normalize(text)}));
   resolve();
  };
  document.head.append(script);
 });
 return pending;
}
let selected=0;
function choose(change){
 const links=many('a',results);if(!links.length)return;
 selected=(selected+change+links.length)%links.length;
 links.forEach((a,n)=>a.classList.toggle('selected',n===selected));
 links[selected].scrollIntoView({block:'nearest'});
}
function draw(){
 const q=normalize(input.value.trim()),terms=q.split(/\s+/).slice(0,9);
 let matches=pages.map(p=>{
  if(!q)return {p,score:p.url===ui.url?10:1};
  let score=0;
  for(const t of terms){
   const weight=p.heading.includes(t)?100:p.keywords.includes(t)?25:p.body.includes(t)?5:0;
   if(!weight)return null;
   score+=weight;
  }
  return {p,score:score+(p.heading.startsWith(q)?100:0)+(p.body.includes(q)?10:0)};
 }).filter(Boolean).sort((a,b)=>b.score-a.score);
 results.replaceChildren();
 if(!matches.length){
   const p=document.createElement('p');p.textContent=ui.empty;results.append(p);
 }
 for(const {p} of matches){
   const a=document.createElement('a'),small=document.createElement('small');
   a.href=p.url;a.textContent=p.name;
   let pos=q?p.body.indexOf(q):-1,word=q;
   if(q&&pos<0){word=terms.find(t=>p.body.includes(t));pos=word?p.body.indexOf(word):-1}
   if(pos>=0){
     const mark=document.createElement('mark');
     mark.textContent=p.text.slice(pos,pos+word.length);
     small.append((pos>48?'…':'')+p.text.slice(Math.max(0,pos-48),pos),mark,p.text.slice(pos+word.length,pos+word.length+90)+(pos+word.length+90<p.text.length?'…':''));
   }else small.textContent=p.section+' · '+p.meta.split(' | ')[0];
   if(p.url===ui.url&&q){
     const part=chapters.find(el=>normalize(el.innerText).includes(q));
     if(part)a.href='#'+part.id;
   }
   a.append(small);results.append(a);
 }
 selected=0;results.scrollTop=0;choose(0);
}
async function search(){
 if(drawer.open)drawer.close();
 if(!lookup.open)lookup.showModal();
 input.value='';input.focus();results.textContent='…';
 try{await loadIndex();draw()}
 catch{results.textContent=ui.empty}

}
one('#finder').onclick=one('#msearch').onclick=search;
input.addEventListener('input',draw);
document.addEventListener('keydown',e=>{
 if((e.metaKey||e.ctrlKey)&&e.code==='KeyK'){e.preventDefault();search();return}
 if(!lookup.open||e.target!==input)return;
 if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();choose(e.key==='ArrowUp'?-1:1)}
 if(e.key==='Enter'){e.preventDefault();one('.selected',results)?.click()}
});
const copied=new WeakMap();
for(const btn of many('button.copy')){
 btn.onclick=async()=>{
  const code=one('code',btn.closest('.codebox'));let ok=false;
  try{await navigator.clipboard.writeText(code.textContent);ok=true}catch{
   const range=document.createRange();range.selectNodeContents(code);
   const sel=window.getSelection();sel.removeAllRanges();sel.addRange(range);
   try{ok=document.execCommand('copy')}catch{}
   if(ok)sel.removeAllRanges();
  }
  clearTimeout(copied.get(btn));
  const text=ok?ui.copied:ui.manual;
  btn.classList.toggle('copied',ok);one('span',btn).textContent=text;
  one('#toast').textContent=ok?ui.copied:ui.manual;
  copied.set(btn,setTimeout(()=>{btn.classList.remove('copied');one('span',btn).textContent=ui.copy;one('#toast').textContent=''},1700));
 };
}

const here=one('#groups [aria-current]');
if(here){
 const side=one('#sidebar');
 if(here.offsetTop>side.clientHeight-60)side.scrollTop=Math.max(0,here.offsetTop-side.clientHeight/3);
}
if(window.mermaid){
 const diagrams=many('.diagram');
 window.mermaid.initialize({startOnLoad:false,securityLevel:'strict',theme:'neutral',suppressErrorRendering:true,flowchart:{htmlLabels:false}});
 (async()=>{
  for(const [n,block] of diagrams.entries()){
   const original=one('code',block).textContent;
   try{
    // Quote parenthesized labels in legacy flowcharts for Mermaid 11.
    const graph=original.replace(/\[([a-z]+ \(rag-[a-z]+\))\]/g, '["$1"]');
    const {svg}=await window.mermaid.render('flow'+n,graph);
    one('.drawing',block).innerHTML=svg;
    one('details',block).open=false;
   } catch {one('.drawing',block).hidden=true}
  }
 })();
}
