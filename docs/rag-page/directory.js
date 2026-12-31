(() => {
  const list = document.querySelector('#source-catalog');
  if (!list) return;
  const input = list.querySelector('input');
  const groups = Array.from(list.querySelectorAll('.source-group'));
  const normalize = text => text.normalize('NFKD').toLowerCase().replace(/\p{M}|[\s./_-]+/gu,'');
  const records = Array.from(list.querySelectorAll('a[data-source]'), a => ({
    a, fields: [a.querySelector('bdi').textContent,a.dataset.source,a.dataset.alias,
      a.parentNode.querySelector('.source-group-title').textContent.slice(2)].map(normalize)
  }));
  function filter() {
    const q = normalize(input.value);
    let hits = 0;
    for (const {a,fields} of records) {
      a.hidden = !fields.some(field=>field.includes(q));
      if (!a.hidden) hits++;
    }
    groups.forEach(g => g.hidden = !g.querySelector('a:not([hidden])'));
    list.querySelector('output').textContent = hits+' / '+records.length;
    list.querySelector('.zero').hidden = hits !== 0;
  }
  list.querySelector('.source-filter').hidden = false;
  input.addEventListener('input',filter);
  window.addEventListener('pageshow',filter);
  filter();
})();
