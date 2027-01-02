'use strict';
(() => {
  const q = s => document.querySelector(s);
  const list = s => Array.from(document.querySelectorAll(s));
  const locale = document.documentElement.lang;
  const format = new Intl.NumberFormat(locale, {numberingSystem:'latn', useGrouping:true}).format;
  const set = (id, value) => { q('#'+id).textContent = value; };

  // The landing dialog and the full calculator use the same input and reset logic.
  function calculator() {
    const inputs = list('[data-count]');
    const rates = new Intl.NumberFormat(locale, {numberingSystem:'latn', maximumFractionDigits:1}).format;
    // Accept grouped integers copied from the result and native mobile keyboards.
    function parse(raw) {
      const s = raw.normalize('NFKC').trim().replace(/[٠-٩۰-۹]/gu, c => c.charCodeAt(0) & 15);
      if (!s) return 0;
      if (!/^(?:\d+|\d{1,3}(?:[ ,.٬'’]\d{3})+)$/.test(s)) return null;
      const n = Number(s.replace(/\D/g,''));
      return n <= 999999999 ? n : null;
    }
    function render() {
      const [docs, hit, base] = inputs.map(i => Number(i.dataset.count));
      const a = docs + base, b = hit + base, d = b - a;
      const ratio = a ? Math.abs(d) / a * 100 : 0;
      let pct = a ? (d < 0 ? '−' : d > 0 ? '+' : '') + rates(ratio)+'%' : '—';
      if (d && a && ratio < .05) pct = '<'+rates(.1)+'%';
      if (d < 0 && b && ratio >= 99.95) pct = '≈−100%';
      if (q('#calculator')) {
        set('rate', pct);
        set('amount', format(a)+' → '+format(b));
        return;
      }
      const label = q('#metric');
      label.textContent = label.dataset[!a?'zero':d<0?'less':d>0?'more':'same'];
      set('pct', pct);
      q('#pct').classList.toggle('long',pct.length>7);
      set('diff',format(Math.abs(d)));
      set('before',format(a));
      set('after',format(b));
      list('.track div').forEach((bar,i) => {
        bar.style.width = 100 * [a,b][i] / Math.max(1,a,b)+'%';
      });
      set('formula',format(docs)+' + '+format(base)+' = '+format(a)+'\n'+
        format(hit)+' + '+format(base)+' = '+format(b)+
        (a ? '\n('+format(b)+' − '+format(a)+') / '+format(a)+' × 100 ≈ '+pct : ''));
    }
    const reset = [];
    inputs.forEach(input => {
      const slider = document.getElementById(input.dataset.slider);
      const limit = Number(slider.max);
      const paint = () => {
        slider.style.setProperty('--fill',100*Number(slider.value)/Number(slider.max)+'%');
        slider.setAttribute('aria-valuetext',format(Number(slider.value)));
      };
      function sync(blur) {
        const value = parse(input.value);
        if (value === null) {
          if (!blur) { input.setAttribute('aria-invalid','true'); return; }
          input.value = format(Number(input.dataset.count));
        } else {
          input.dataset.count = value;
          if (blur) input.value = format(value);
        }
        input.removeAttribute('aria-invalid');
        slider.max = Math.max(limit,Number(input.dataset.count));
        slider.value = input.dataset.count;
        paint();
        render();
      }
      input.addEventListener('input', () => sync(false));
      input.addEventListener('change', () => sync(true));
      input.addEventListener('blur', () => sync(true));
      input.addEventListener('focus', () => {
        input.value = input.dataset.count;
        input.select();
      });
      input.addEventListener('keydown', e => {
        if (e.key==='Enter') input.blur();
      });
      slider.addEventListener('input', () => {
        input.dataset.count = slider.value;
        input.value = format(Number(slider.value));
        paint();
        render();
      });
      reset.push(() => { input.value = input.defaultValue; sync(true); });
    });
    const restore = () => reset.forEach(fn => fn());
    q('#reset').onclick = restore;
    restore();
  }

  function tabs(selector, change) {
    const buttons = list(selector);
    function choose(index) {
      buttons.forEach((b,i) => b.setAttribute('aria-pressed',i===index));
      change(index,choose);
    }
    buttons.forEach((b,i) => b.onclick = () => choose(i));
    choose(0);
  }

  if (q('[data-count]')) calculator();
  if (q('#lesson-steps')) {
    tabs('.steps button',(i, choose) => {
      list('.story [data-step]').forEach((s,n) => s.hidden = i!==n);
      const next = q('#advance');
      next.textContent = list('.steps button')[i].dataset.next+' →';
      next.onclick = () => choose((i+1)%3);
    });
  }
  if (q('#install')) {
    const blocks = list('#install pre');
    const button = q('#copy'), caption = button.textContent;
    tabs('.os button', i => {
      blocks.forEach((block,k) => block.hidden = i!==k);
      button.textContent = caption;
      button.onclick = async () => {
        const code = blocks[i].querySelector('code');
        try {
          await navigator.clipboard.writeText(code.textContent);
          button.textContent = button.dataset.done;
        } catch {
          const range = document.createRange();
          range.selectNodeContents(code);
          getSelection().removeAllRanges();
          getSelection().addRange(range);
          button.textContent = caption+' (Ctrl+C / ⌘C)';
        }
      };
    });
  }
  if (q('#ask')) {
    const field = q('#question'), choices = list('.queries button');
    const entries = list('#hits article');
    const norm = v => v.normalize('NFKC').toLocaleLowerCase(locale).trim();
    const resize = () => {
      field.style.height='auto';
      field.style.height=Math.min(112,field.scrollHeight)+'px';
    };
    const search = () => {
      resize();
      const query = norm(field.value);
      const current = choices.findIndex(b => norm(b.dataset.question)===query);
      choices.forEach((b,i) => b.setAttribute('aria-pressed',current===i));
      const terms = query.split(/[^\p{L}\p{N}]+/u).filter(t => t.length>=2);
      let count = 0;
      entries.forEach((entry,k) => {
        const group = Math.floor(k/3);
        const text = norm(entry.textContent+' '+choices[group].dataset.question+' '+choices[group].textContent);
        const match = current===group || (current<0 && terms.some(t=>text.includes(t)));
        entry.hidden = !match;
        entry.querySelector('details').open = false;
        if (match) count++;
      });
      const hint=q('#hint');
      hint.textContent = count ? hint.dataset.label+' · '+format(count) : hint.dataset.empty;
    };
    choices.forEach(b => b.onclick = () => { field.value=b.dataset.question; search(); });
    q('#ask').onsubmit = e => {e.preventDefault(); search();};
    field.onkeydown = e => {if (e.key==='Enter' && !e.isComposing) {e.preventDefault();search();}};
    field.oninput = search;
    window.addEventListener('resize',resize);
    document.fonts.ready.then(resize);
    search();
  }
})();

