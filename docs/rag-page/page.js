'use strict';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const root = document.documentElement;
const assets = new URL('.',document.currentScript.src);
const ui = JSON.parse($('#ui-strings').textContent);
const payStrings = ui.wallet;
const icon = name => '<svg aria-hidden="true"><use href="#'+name+'"/></svg>';
const logo = name => '<img alt="" src="'+new URL('i/'+(name==='elastic'?'elasticsearch':name)+'.svg',assets).href+'">';
const escapeText = value => {
  const span = document.createElement('span');
  span.textContent = value;
  return span.innerHTML;
};
const modal = d => { d.showModal(); d.scrollTop=0; };
let current = 0;
function openHit(index){
 $$('.matches details').forEach((el,k)=>el.open=k===index);
 $$('.cite').forEach((el,k)=>el.classList.toggle('active',k===index));
}
function demo(i,preferred){
 current=i;
 const s=ui.demo.scenarios[i];
 $$('.tabs button').forEach((b,k)=>b.setAttribute('aria-pressed',String(k===i)));
 $('#question').textContent=s.q;
 $('#matches').innerHTML=s.hits.map(([file,app,id,excerpt],k)=>'<details><summary><span class="row">'+logo(file)+'<b>' +escapeText(app)+'</b><small>' +escapeText(id)+'</small>'+icon('plus')+'</span></summary><p>' +escapeText(excerpt)+'</p></details>').join('');
 $('#answer').innerHTML=s.answers.map((a,k)=>escapeText(a)+'<button class="cite" aria-label="'+escapeText(s.hits[k][1]).replaceAll('"','&quot;')+'">'+(k+1)+'</button>').join(' ');
 $$('.matches details').forEach((el,k)=>el.querySelector('summary').onclick=e=>{
  e.preventDefault();openHit(el.open?-1:k);
 });
 $$('.cite').forEach((b,k)=>b.onclick=()=>{openHit(k);if(innerWidth<970)$('#matches').scrollIntoView({block:'nearest'})});
 openHit(Math.max(0,s.hits.findIndex(x=>x[0]===preferred||x[1].toLowerCase()===preferred)));
 $('.answer').classList.remove('enter');void $('.answer').offsetWidth;$('.answer').classList.add('enter');
}
$$('[data-scenario]').forEach(b=>b.onclick=()=>demo(+b.dataset.scenario,b.querySelector('img')?.alt.toLowerCase()));
function lesson(step) {
  const item = ui.demo.scenarios[current];
  const steps = ui.demo.steps;
  const notes = [steps[6],ui.demo.memoryBenefit,steps[7]+' · '+item.hits.map(x=>x[1]).join(', ')];
  const next = $('#steps');
  next.innerHTML = '<h3 id="lessonTitle"></h3><div class="row">'+
    logo(step===2?'openai':'claude')+(step===2?'Codex':'Claude Code')+
    '</div><p></p><blockquote></blockquote><p class="aside"></p><button class="btn white"></button><a class="plain"></a>';
  next.querySelector('h3').textContent = steps[step];
  next.querySelector('p').textContent = step===2 ? item.next : item.q;
  next.querySelector('blockquote').textContent = item.lesson;
  next.querySelector('.aside').textContent = notes[step];
  next.querySelector('button').textContent = steps[3+step];
  next.querySelector('a').textContent = ui.demo.setup;
  next.querySelector('a').href = $('.memory-guides a:last-child').href;
 next.querySelector('button').onclick=()=>step===2?$('#lesson').close():lesson(step+1);
 if(!$('#lesson').open)modal($('#lesson'));else {$('#lesson').scrollTop=0;next.querySelector('button').focus({preventScroll:true})}
}
$('#openMemory').onclick=$('#recall').onclick=()=>lesson(0);
const fmt=n=>n.toString().replace(/\B(?=(\d{3})+(?!\d))/g,' ');
const vol=$('#volume'),part=$('#portion'),fixed=$('#fixed');
function calculate(){
 part.max=vol.value;
 const a=Number(vol.value)+Number(fixed.value), b=Number(part.value)+Number(fixed.value);
 [vol,part,fixed].forEach((r,k)=>$('#v'+(k+1)).textContent=fmt(+r.value));
 $('#rate').textContent=(b<a?'−':'')+Math.abs((a-b)*100/a).toLocaleString(root.lang,{numberingSystem:'latn',maximumFractionDigits:a-b<1500?1:0})+'%';
 $('#amount').textContent=fmt(a)+' → '+fmt(b);
}
$$('input[type=range]').forEach(sl=>sl.oninput=calculate);
$('#reset').onclick=()=>{vol.value=part.max=60000;part.value=6000;fixed.value=5000;calculate()};
$$('[data-calc]').forEach(b=>b.onclick=()=>{calculate();modal($('#calculator'))});
$$('dialog').forEach(d=>{
 d.querySelector('.close').onclick=()=>d.close();
 d.onclick=e=>{if(e.target!==d)return;const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()};
});
$('#copy').onclick=async()=>{
 try{await navigator.clipboard.writeText($('#cmd').textContent)}
 catch{const r=document.createRange();r.selectNodeContents($('#cmd'));getSelection().removeAllRanges();getSelection().addRange(r);if(!document.execCommand('copy'))return}
 $('#copy').innerHTML=icon('check');setTimeout(()=>$('#copy').innerHTML=icon('copy-glyph'),1500);
};

const recipients = Object.freeze({
  "TON": "UQBdm8vB0PMmJnxB3kMDd106bVgHURMZYSVCCcg91X5_caDO",
  "TRON": "TM61Q84avv3yRxpbcAH7zkmQzxuPjZVpHX"
});

// Project actions share one locale and network across the header and footer.
const funding = $('#donation'), address = $('#wallet-address');
const copyAddress = $('#copy-address'), copyState = $('#copy-state');
let paymentNetwork = 'TON', copyTimer, copyGeneration = 0;

function resetReceipt() {
  clearTimeout(copyTimer);
  copyGeneration++;
  copyState.innerHTML = icon('copy-glyph');
  copyAddress.lastElementChild.textContent = payStrings.copyAddress;
}
function selectNetwork(network) {
  resetReceipt();
  paymentNetwork = network;
  $$('[data-network]').forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.network === network)));
  const value = recipients[network];
  // A soft break at the midpoint preserves the exact text for copying.
  const middle = Math.ceil(value.length / 2);
  const first = document.createElement('span'), last = document.createElement('span');
  const head = document.createElement('b'), tail = document.createElement('b');
  head.textContent = value.slice(0,6);
  tail.textContent = value.slice(-6);
  first.append(head, value.slice(6,middle));
  last.append(value.slice(middle,-6), tail);
  address.replaceChildren(first, document.createElement('wbr'), last);
  address.setAttribute('aria-label', payStrings.address + ' · ' + network + ' · ' + value);
  // Replace the image before changing networks so a previous QR is never shown with the new address.
  const nextQR = document.createElement('img');
  nextQR.width = nextQR.height = 184;
  nextQR.alt = 'QR · ' + network;
  nextQR.src = new URL(network.toLowerCase()+'.svg', assets).href;
  $('.qr-paper').replaceChildren(nextQR);
  $('#asset').textContent = network === 'TON' ? 'TON  ·  GRAM / USDT' : 'TRON  ·  USDT (TRC-20)';
  const [before,after] = payStrings.note.split('{net}');
  const strong = document.createElement('bdi');
  strong.textContent = network;
  $('#wallet-tip').replaceChildren(before, strong, after);
}
function openFunding() {
  closeMenus();
  selectNetwork(paymentNetwork);
  if(!funding.open)modal(funding);
}
$$('[data-fund]').forEach(btn => btn.onclick = openFunding);
$$('[data-network]').forEach(btn => btn.onclick = () => selectNetwork(btn.dataset.network));
funding.addEventListener('close', () => {
  $('#evolution').open = false;
  resetReceipt();
  if(['#donate','#project-evolution'].includes(location.hash)) history.replaceState(history.state, '', location.pathname + location.search);
});
function handleDonationLink(){
  if(!['#donate','#project-evolution'].includes(location.hash))return;
  $('#evolution').open = location.hash === '#project-evolution';
  openFunding();
  funding.scrollTop = 0;
}
window.addEventListener('hashchange',handleDonationLink);
window.addEventListener('DOMContentLoaded',handleDonationLink);
copyAddress.onclick = async () => {
  resetReceipt();
  const value = recipients[paymentNetwork], generation = copyGeneration;
  try {
    await navigator.clipboard.writeText(value);
    if (generation !== copyGeneration) return;
    copyState.innerHTML = icon('check');
    copyAddress.lastElementChild.textContent = payStrings.copied;
  } catch {
    if (generation !== copyGeneration) return;
    const range = document.createRange();
    address.focus();
    range.selectNodeContents(address);
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    copyAddress.lastElementChild.textContent = payStrings.manual;
  }
  copyTimer = setTimeout(resetReceipt,3000);
};
const topBar = $('header');
const refreshHeader = () => topBar.classList.toggle('pinned', window.scrollY>12);
window.addEventListener('scroll',refreshHeader,{passive:true});
refreshHeader();

const menu=$('#languages'),nav=$('#nav'),lang=$('#lang'),burger=$('#burger');
const contactsButton = $('#contacts'), contactsPanel = $('#contact-list');
const dropdowns = [[contactsButton, contactsPanel], [lang, menu], [burger, nav]];
function closeMenus() {
  for (const [trigger, panel] of dropdowns) {
    trigger.setAttribute('aria-expanded','false');
    if (panel === nav) panel.classList.remove('open');
    else panel.hidden = true;
  }
}
for (const [trigger, panel] of dropdowns) {
  trigger.onclick = () => {
    const opening = trigger.getAttribute('aria-expanded') !== 'true';
    closeMenus();
    if (!opening) return;
    trigger.setAttribute('aria-expanded','true');
    if (panel === nav) panel.classList.add('open');
    else panel.hidden = false;
  };
}
document.addEventListener('click', e => {
  if (!e.target.closest('#contacts,#lang,#burger')) closeMenus();
});
document.addEventListener('focusin', e => {
  for (const [trigger,panel] of dropdowns) {
    if (trigger.getAttribute('aria-expanded') === 'true' &&
        !panel.contains(e.target) && !trigger.contains(e.target)) closeMenus();
  }
});
document.addEventListener('keydown',e=>{
  if(e.key!=='Escape') return;
  const current = dropdowns.find(([button]) => button.getAttribute('aria-expanded')==='true');
  closeMenus();
  if(current)current[0].focus({preventScroll:true});
});

const policy = $('#policy');
let privacyRows;
async function openResource(dialog) {
  closeMenus();
  if (!dialog.open) modal(dialog);
  if (dialog !== policy || privacyRows) return;
  const article = $('#policy article');
  const locale = root.lang === 'ru' ? 'ru' : 'en';
  article.lang = locale;
  try {
    const response = await fetch(new URL('privacy.json', assets));
    if (!response.ok) return;
    privacyRows = await response.json();
    article.replaceChildren(...privacyRows.map(row => {
      const node = document.createElement(row.tag);
      node.textContent = row[locale];
      return node;
    }));
  } catch { privacyRows = null; } // Direct links to both source files stay available.
}
for (const link of $$('.more a')) {
  const dialog = $(link.hash);
  link.onclick = event => { event.preventDefault(); openResource(dialog); };
  dialog.addEventListener('close', () => {
    if (location.hash === link.hash || (dialog === policy && location.hash === '#privacy'))
      history.replaceState(history.state,'',location.pathname + location.search);
  });
}
function handleResourceLink() {
  const hash = location.hash === '#privacy' ? '#policy' : location.hash;
  const link = $$('.more a').find(a=>a.hash===hash);
  if (link) openResource($(link.hash));
}
$('#dev-copy').onclick = async event => {
  const button=event.currentTarget;
  const code=$('#dev-code');
  try {
    await navigator.clipboard.writeText(code.textContent);
    button.textContent=ui.copied;
    setTimeout(()=>button.textContent=ui.copy,1800);
  } catch {
    const selection=getSelection(), range=document.createRange();
    range.selectNodeContents(code);
    selection.removeAllRanges();
    selection.addRange(range);
  }
};
window.addEventListener('hashchange',handleResourceLink);
window.addEventListener('DOMContentLoaded',handleResourceLink);
demo(0);
