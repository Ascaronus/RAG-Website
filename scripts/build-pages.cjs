// Run node scripts/build-pages.cjs. All output stays outside docs/.
const fs = require('node:fs');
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
const tiers = [
  ['Supporter', 3], ['Builder', 5], ['Researcher', 10],
  ['Optimizer', 25], ['Innovator', 50], ['Architect', 100],
  ['Accelerator', 250], ['Core Sponsor', 500], ['Strategic Partner', 1000]
];
const formatUSD = amount => '$' + amount.toLocaleString('en-US');
function renderTiers(words) {
  return tiers.map(([name,amount],i) => {
    const level = i + 1;
    const text = words['tier'+level];
    assert.ok(text, 'Missing description for '+name);
    return `<li>
      <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
        <circle cx="16" cy="16" r="13" fill="none" stroke="var(--border)" stroke-width="2"/>
        <circle cx="16" cy="16" r="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" pathLength="${tiers.length}" stroke-dasharray="${level} ${tiers.length}" transform="rotate(-90 16 16)"/>
        <text x="16" y="20" text-anchor="middle" fill="currentColor" font-size="11">${level}</text>
      </svg>
      <bdi lang="en">${name}</bdi><strong dir="ltr">${formatUSD(amount)}</strong>
      <span>${esc(text)}</span>
    </li>`;
  }).join('\n');
}
function render(code, tag) {
  const words = languages[code];
  const prefix = code === 'en' ? './' : '../';
  const entries = codes.map(key=>'<a lang="'+key+'" hreflang="'+key+'" dir="auto" href="'+prefix+folder(key)+'"'+
    (key === code?' aria-current="page"':'')+'>'+esc(languages[key].name)+'</a>');
  const strings = JSON.stringify(Object.fromEntries(ui.map(key=>[key,words[key]]))).replaceAll('<','\\u003c');
  const markup = template
    .replace('<!-- support tiers -->', () => renderTiers(words))
    .replace('id="ui-strings"></script>',()=> 'id="ui-strings">'+strings+'</script>')
    .replace(/<html [^>]+>/,'<html lang="'+code+'" data-theme="dark" dir="'+(code==='ar'?'rtl':'ltr')+'">')
    .replace(/<!-- SEO -->[\s\S]*?<!-- \/SEO -->/,()=>metadata(code,words,tag))
    .replace(/<!-- locales -->[\s\S]*?<!-- \/locales -->/,()=>['<!-- locales -->',...entries,'<!-- /locales -->'].join('\n'))
    .replace(/\{\{(\w+)\}\}/g, (_,key) => {
      if (key === 'tierRange') return formatUSD(tiers[0][1]) + ' – ' + formatUSD(tiers[tiers.length - 1][1]);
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
  assert.equal((markup.match(/<bdi lang="en">/g)||[]).length, tiers.length);
  assert.ok(!markup.includes('id="motion"'));
  for (const key of ['star','support','q0','a0','memory','memoryBenefit','collector','verified','cliSetup']) assert.ok(markup.includes(esc(words[key])));
  assert.equal((markup.match(/class="orb-tag"/g)||[]).length,36);
  assert.equal((markup.match(/DeepSeek Harness/g)||[]).length,2);
  assert.ok(markup.includes('id="foot-fund"') && markup.includes('id="fund"'));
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
// Use exactly the same set of language variants in the HTML and XML.
const variants = alt.map(([lang,href]) =>
  '    <xhtml:link rel="alternate" hreflang="'+lang+'" href="'+href+'"/>');
const rows = codes.map(code => [
  '  <url>', '    <loc>'+url(code)+'</loc>', ...variants, '  </url>'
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
