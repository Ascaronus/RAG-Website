'use strict';
// Shared by the landing pages and guides, including deep links.
const topBar = document.querySelector('header');
const refreshHeader = () => topBar.classList.toggle('pinned', window.scrollY>12);
window.addEventListener('scroll',refreshHeader,{passive:true});
refreshHeader();

const menu=document.querySelector('#languages'),nav=document.querySelector('#nav'),lang=document.querySelector('#lang'),burger=document.querySelector('#burger');
const contactsButton = document.querySelector('#contacts'), contactsPanel = document.querySelector('#contact-list');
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

const themeButton = document.getElementById('theme');
const themeRoot = document.documentElement;
function reflectTheme(){
 const light = themeRoot.dataset.theme === 'light';
 themeButton.setAttribute('aria-pressed',String(light));
 const tint = document.querySelector('meta[name="theme-color"]');
 if(tint)tint.content = light ? '#f6f9ff' : '#030407';
}
themeButton.onclick = () => {
 const next = themeRoot.dataset.theme === 'light' ? 'dark' : 'light';
 themeRoot.dataset.theme = next;
 try{localStorage.setItem('rag-theme',next)}catch{}
 reflectTheme();
};
function restoreTheme(){
 try{themeRoot.dataset.theme=localStorage.getItem('rag-theme')==='light'?'light':'dark'}catch{}
 reflectTheme();
}
window.addEventListener('storage',e=>{if(e.key==='rag-theme'||e.key===null)restoreTheme()});
window.addEventListener('pageshow',e=>{if(e.persisted)restoreTheme()});
reflectTheme();
