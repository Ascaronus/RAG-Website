// Run node scripts/build-pages.cjs. All output stays outside docs/.
const fs = require('node:fs');
const {execFileSync} = require('node:child_process');
const path = require('node:path');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const dir = path.resolve(__dirname, '..', 'docs');
const output = path.resolve(__dirname, '..', 'build', 'pages');
const file = name => path.join(output, name);
const read = name => fs.readFileSync(path.join(dir, name),'utf8');
const origin = 'https://ragengine.dev/';
const repo = 'https://github.com/Ascaronus/RAG';
const folder = code => code === 'en' ? '' : code+'/';
const url = code => origin + folder(code);
const regions = {en:'en_US','zh-CN':'zh_CN','zh-TW':'zh_TW',es:'es_ES',ru:'ru_RU',de:'de_DE',fr:'fr_FR',ja:'ja_JP','pt-BR':'pt_BR',ko:'ko_KR',it:'it_IT',tr:'tr_TR',pl:'pl_PL',uk:'uk_UA',ar:'ar_SA'};
const codes = Object.keys(regions);
const languages = Object.fromEntries(codes.map(code =>
  [code, JSON.parse(read('rag-page/locales/'+code+'.json'))]
));
const fields = Object.keys(languages.en).sort();
for (const code of codes) {
  const words = languages[code];
  assert.deepEqual(Object.keys(words).sort(), fields, code+' translation keys');
  for (const key of fields) assert.ok(words[key]?.trim(), code+': '+key);
}
const ui = ["a0", "a1", "a2", "a3", "ask", "azure2", "confluence1", "confluence3", "connectText", "copied", "copy", "copyAddress", "criteria", "demoConnect", "demoResult", "demoSearch", "discord0", "elastic2", "example", "indexText", "jira1", "jira3", "manual", "next", "notion0", "q0", "q1", "q2", "q3", "reply", "restart", "retrieveText", "searchText", "sentry2", "slack0", "slack1", "slack3"];
const esc = value => value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const alt = [...codes.map(code=>[code,url(code)]),['x-default',origin]];
const template = read('index.html');
const styleVersion = createHash('sha256').update(read('rag-page/style.css')).digest('hex').slice(0,12);
const scriptVersion = createHash('sha256').update(read('rag-page/scene.js')).update(read('rag-page/page.js')).digest('hex').slice(0,12);
assert.match(template, /<script type="application\/json" id="ui-strings"><\/script>/);
fs.mkdirSync(output,{recursive:true});
fs.cpSync(path.join(dir,'rag-page'),file('rag-page'),{recursive:true,
  filter: source => !['locales','walkthrough.gif'].includes(path.basename(source))
});
assert.match(template,/<!-- SEO -->[\s\S]+<!-- \/SEO -->/);
assert.match(template,/<!-- locales -->[\s\S]*<!-- \/locales -->/);
function metadata(code,words,tag) {
  const title = esc(words.seo), description = esc(words.description);
  const publisher = {'@id':origin+'#organization'};
  const software = {'@id':origin+'#software'};
  const structured = {
    '@context':'https://schema.org',
    '@graph':[
      {'@type':'Organization',...publisher,name:'RAG Engine',url:origin,sameAs:[repo],logo:origin+'rag-page/favicon.svg'},
      {'@type':'SoftwareApplication',...software,name:'RAG Engine',url:origin,
        applicationCategory:'DeveloperApplication',operatingSystem:'Linux, Windows',
        description:words.description,publisher,
        ...(tag ? {softwareVersion:tag,releaseNotes:repo+'/releases/tag/'+tag} : {}),
        license:'https://www.apache.org/licenses/LICENSE-2.0',
        offers:{'@type':'Offer',price:'0',priceCurrency:'USD',url:repo}},
      {'@type':'SoftwareSourceCode','@id':origin+'#source',name:'Ascaronus RAG',
        codeRepository:repo,programmingLanguage:'Python',targetProduct:software,
        license:'https://www.apache.org/licenses/LICENSE-2.0'},
      {'@type':'WebSite','@id':origin+'#website',name:'RAG Engine',url:origin,inLanguage:codes,publisher},
      {'@type':'WebPage','@id':url(code)+'#page',name:words.seo,url:url(code),isPartOf:{'@id':origin+'#website'},
        inLanguage:code,description:words.description,mainEntity:software,publisher}
    ]
  };
  return [
    '<!-- SEO -->',
    '<title>'+title+'</title>',
    '<meta name="description" content="'+description+'">',
    '<meta name="robots" content="index,follow,max-image-preview:large">',
    '<link rel="canonical" href="'+url(code)+'">',
    ...alt.map(([locale,href])=>'<link rel="alternate" hreflang="'+locale+'" href="'+href+'">'),
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="Ascaronus RAG">',
    '<meta property="og:locale" content="'+regions[code]+'">',
    ...codes.filter(other=>other!==code).map(other=>'<meta property="og:locale:alternate" content="'+regions[other]+'">'),
    '<meta property="og:url" content="'+url(code)+'">',
    '<meta property="og:title" content="'+title+'">',
    '<meta property="og:description" content="'+description+'">',
    '<meta property="og:image" content="'+origin+'rag-page/social.png">',
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    '<meta property="og:image:alt" content="'+title+'">',
    '<meta name="twitter:card" content="summary_large_image">',
    '<meta name="twitter:title" content="'+title+'">',
    '<meta name="twitter:description" content="'+description+'">',
    '<meta name="twitter:image" content="'+origin+'rag-page/social.png">',
    '<script type="application/ld+json">'+JSON.stringify(structured).replaceAll('<','\\u003c')+'</script>',
    '<!-- /SEO -->'
  ].join('\n');
}
const tiers = [3, 5, 10, 25, 50, 100, 250, 500, 1000];
function renderTiers(words, formatUSD) {
  return tiers.map((amount,i) => {
    const stage = words['stage'+(i+1)];
    const text = words['tier'+(i+1)];
    assert.ok(stage && text, 'Missing support level '+(i+1));
    return `<li>
      <div class="stage-price">
        <svg width="46" height="22" viewBox="0 0 46 22" fill="currentColor" aria-hidden="true">${
          tiers.map((_,n) => `<rect x="${5*n}" y="${17-2*n}" width="3" height="${4+2*n}" rx="1.5" opacity="${n<=i?1:0.2}"/>`).join('')
        }</svg>
        <strong dir="ltr">${formatUSD(amount)}</strong>
      </div>
      <b class="stage-name">${esc(stage)}</b>
      <span>${esc(text)}</span>
    </li>`;
  }).join('\n');
}
// Both repositories ship the same license. Keep the original English wording.
const licenseText = fs.readFileSync(path.resolve(dir,'../LICENSE'),'utf8').trim();
assert.match(licenseText, /^Apache License\s+Version 2\.0,/);
const licenseHtml = licenseText.split(/\r?\n\s*\r?\n/).map(block => {
  const paragraph = block.trim().replace(/\s+/g,' ');
  const attr = /^\([a-d]\)/.test(paragraph) ? ' class="subclause"' : '';
  const text = esc(paragraph).replace(/^(\d+\. [^.]+\.|(?:APPENDIX:|TERMS AND CONDITIONS|END OF TERMS).*)/, '<strong>$1</strong>');
  return '<p'+attr+'>'+text+'</p>';
}).join('\n');
function render(code, tag) {
  const words = languages[code];
  const formatUSD = new Intl.NumberFormat(code, {
    numberingSystem: 'latn', style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol', maximumFractionDigits: 0
  }).format;
  const prefix = code === 'en' ? './' : '../';
  const entries = codes.map(key=>'<a lang="'+key+'" hreflang="'+key+'" dir="auto" href="'+prefix+folder(key)+'"'+
    (key === code?' aria-current="page"':'')+'>'+esc(languages[key].name)+'</a>');
  const strings = JSON.stringify(Object.fromEntries(ui.map(key=>[key,words[key]]))).replaceAll('<','\\u003c');
  const markup = template
    // A soft break does not add characters to the address copied via textContent.
    .replace(/(<figcaption>[^\n]*?<code dir="ltr">)([A-Za-z0-9_-]+)(<\/code>)/g,
      (_, start, address, end) => start + address.slice(0, address.length / 2) +
        '<wbr>' + address.slice(address.length / 2) + end)
    .replace('<!-- license text -->', () => licenseHtml)
    .replace('<!-- support tiers -->', () => renderTiers(words, formatUSD))
    .replace('id="ui-strings"></script>',()=> 'id="ui-strings">'+strings+'</script>')
    .replace(/<html [^>]+>/,'<html lang="'+code+'" data-theme="dark" dir="'+(code==='ar'?'rtl':'ltr')+'">')
    .replace(/<!-- SEO -->[\s\S]*?<!-- \/SEO -->/,()=>metadata(code,words,tag))
    .replace(/<!-- locales -->[\s\S]*?<!-- \/locales -->/,()=>['<!-- locales -->',...entries,'<!-- /locales -->'].join('\n'))
    .replace(/\{\{(\w+)\}\}/g, (_,key) => {
      if (key === 'contribPlan' || key === 'bugCheck') {
        // Leave the link in its natural position in each language.
        assert.ok(words[key].includes('GitHub Issues'), code+' missing issue tracker in '+key);
        return esc(words[key]).replace('GitHub Issues',
          '<a href="'+repo+'/issues" target="_blank" rel="noopener noreferrer"><bdi>GitHub Issues</bdi> <span aria-hidden="true">↗</span></a>');
      }
      if (key === 'styleVersion') return styleVersion;
      if (key === 'tierRange') return formatUSD(tiers[0]) + ' – ' + formatUSD(tiers.at(-1));
      if (key === 'releaseLabel') return esc(tag ? words.releases+' '+tag : words.releases);
      if (key === 'releaseTag') return esc(tag || words.releases);
      if (key === 'releaseUrl') return repo + (tag ? '/releases/tag/'+tag : '/releases');
      if (key === 'langCode') return code.toUpperCase();
      if (key === 'email') return 'Email';
      assert.ok(words[key], code+' missing '+key);
      return esc(words[key]);
    })
    .replace(/(data-label="(\w+)"[^>]*?aria-label=")[^"]*/g,(_,tag,key)=>tag+esc(words[key]+(key==='language'?' · '+words.name:'')))
    .replace(/(<span dir="ltr">)[^<]*(<\/span><svg class="chevron")/,(_,a,b)=>a+code.toUpperCase()+b)
    .replace(/(id="privacy" href="[^"]+\/)PRIVACY(?:\.ru)?\.md/,(_,tag)=>tag+(code==='ru'?'PRIVACY.ru.md':'PRIVACY.md'))
    .replace(/src="(\.\/rag-page\/(?:scene|page)\.js)"/g, (_,src)=> 'src="'+src+'?v='+scriptVersion+'"')
    .replaceAll('"./rag-page/', '"'+prefix+'rag-page/');
  assert.equal((markup.match(/aria-current="page"/g)||[]).length,1);
  assert.ok(markup.includes('href="'+prefix+'rag-page/style.css?v='+styleVersion+'"'), code+' stale stylesheet');
  assert.ok(!markup.includes('undefined'));
  assert.ok(markup.includes('<link rel="canonical" href="'+url(code)+'">'));
  assert.ok(markup.includes('<title>'+esc(words.seo)+'</title>'));
  assert.ok(markup.includes(esc(words.lead)) && markup.includes(esc(words.accent)));
  assert.equal((markup.match(/rel="alternate" hreflang=/g)||[]).length,codes.length+1);
  for (const [,src] of markup.matchAll(/(?:href|src)="(\.\.?\/rag-page\/[^"]+)"/g))
    assert.ok(fs.existsSync(file(folder(code)+src.split('?')[0])),code+': '+src);
  assert.ok(markup.includes('<meta name="description" content="'+esc(words.description)+'">'));
  for (const [lang,href] of alt)
    assert.ok(markup.includes('<link rel="alternate" hreflang="'+lang+'" href="'+href+'">'));
  assert.ok(!markup.includes('noindex') && !markup.includes('{{'));
  assert.equal((markup.match(/class="stage-name"/g)||[]).length, tiers.length);
  assert.ok(markup.includes('<details class="evolution">'), 'Support levels should start collapsed');
  const sponsor = markup.match(/<a class="sponsors"[^>]*>[\s\S]*?<\/a>/g) || [];
  assert.equal(sponsor.length, 1, code+' missing or duplicate Sponsors link');
  assert.ok(sponsor[0].includes('href="https://github.com/sponsors/Ascaronus"'));
  assert.ok(sponsor[0].includes(esc(words.sponsorAction)));
  const range = markup.match(/<details class="evolution">[\s\S]*?<small dir="ltr">([^<]+)<\/small>/)[1];
  assert.equal(range.replace(/\D/g,''), String(tiers[0])+tiers.at(-1), code+' invalid tier range');
  assert.ok(!markup.includes('id="motion"'));
  for (const key of ['star','support','q0','a0','memory','memoryBenefit','collector','verified','cliSetup']) assert.ok(markup.includes(esc(words[key])));
  assert.equal((markup.match(/class="orb-tag"/g)||[]).length,36);
  assert.equal((markup.match(/DeepSeek Harness/g)||[]).length,2);
  assert.ok(sponsor[0].includes(esc(words.frequency)));
  for (const id of ['fund', 'foot-fund']) {
    const button = markup.split('<button id="'+id+'"')[1]?.split('</button>')[0];
    assert.ok(button?.includes('<span>'+esc(words.donate)+'</span>'), code+' missing donation label on '+id);
  }
  for (const name of ['report','contribute','license']) {
    assert.ok(markup.includes('href="#'+name+'" aria-haspopup="dialog"'), code+' missing footer link '+name);
    assert.ok(markup.includes('<dialog class="resource" id="'+name+'"'), code+' missing dialog '+name);
  }
  assert.ok(markup.includes(licenseHtml) && markup.includes(repo+'/issues/new?template=bug_report.yml'));
  const graph = JSON.parse(markup.match(/<script type="application\/ld\+json">(.+?)<\/script>/)[1])['@graph'];
  for (const type of ['SoftwareApplication','Organization','WebPage'])
    assert.ok(graph.some(node => node['@type'] === type));
  fs.mkdirSync(file(folder(code)),{recursive:true});
  fs.writeFileSync(file(folder(code)+'index.html'),markup);
}

// Publish only this file from docs/public. Keep a single source for both Pages builds.
const securityPath = '.well-known/security.txt';
const security = read('public/' + securityPath);
const fieldsFor = name => security.split(/\r?\n/)
  .filter(line => line.toLowerCase().startsWith(name + ':'))
  .map(line => line.slice(name.length + 1).trim());
const contacts = fieldsFor('contact');
assert.ok(contacts.length, 'security.txt needs a Contact');
for (const contact of contacts) {
  assert.ok(!/\s/.test(contact) && /^(https:\/\/|mailto:|tel:).+/i.test(contact)
    && URL.canParse(contact), 'Invalid security.txt Contact');
}
assert.ok(fieldsFor('canonical').includes(origin + securityPath), 'Wrong security.txt Canonical');
const expires = fieldsFor('expires');
assert.equal(expires.length, 1, 'security.txt needs exactly one Expires');
assert.match(expires[0], /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/, 'Use UTC for security.txt Expires');
const expiry = Date.parse(expires[0]);
assert.ok(Number.isFinite(expiry) && new Date(expiry).toISOString() === expires[0].replace('Z', '.000Z'),
  'Invalid security.txt Expires date');
const remaining = expiry - Date.now();
assert.ok(remaining > 0, 'security.txt expired on ' + expires[0]);
if (remaining <= 30 * 86400000) console.warn('::warning::Renew security.txt before ' + expires[0]);
fs.mkdirSync(file('.well-known'), {recursive:true});
fs.copyFileSync(path.join(dir, 'public', securityPath), file(securityPath));

fs.writeFileSync(file('robots.txt'),'User-agent: *\nAllow: /\nSitemap: '+origin+'sitemap.xml\n');
// Date the template and each translation independently of build time and asset hashes.
const git = (...args) => execFileSync('git', args, {cwd:path.dirname(dir), encoding:'utf8'}).trim();
assert.equal(git('rev-parse','--is-shallow-repository'), 'false', 'Sitemap dates require full website history (fetch-depth: 0)');
function lastmod(code) {
  const seconds = git('log','--first-parent','-1','--format=%ct','--',
    'docs/index.html', 'LICENSE', 'docs/rag-page/locales/'+code+'.json');
  assert.ok(/^\d+$/.test(seconds) && Number(seconds)*1000 <= Date.now(), code+' invalid content timestamp');
  return new Date(Number(seconds)*1000).toISOString().replace('.000Z','Z');
}
// Use exactly the same set of language variants in the HTML and XML.
const variants = alt.map(([lang,href]) =>
  '    <xhtml:link rel="alternate" hreflang="'+lang+'" href="'+href+'"/>');
const rows = codes.map(code => [
  '  <url>', '    <loc>'+url(code)+'</loc>', '    <lastmod>'+lastmod(code)+'</lastmod>', ...variants, '  </url>'
].join('\n'));
fs.writeFileSync(file('sitemap.xml'),['<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',...rows,'</urlset>',''].join('\n'));

const { latestTag, writeBadge } = require('./release.cjs');
latestTag().then(tag => {
  for (const code of codes) render(code, tag);
  console.log('Rendered '+codes.length+' locales into '+output);
  writeBadge(output, tag);
  console.log('Built release.svg for ' + (tag || 'GitHub Releases'));
});
