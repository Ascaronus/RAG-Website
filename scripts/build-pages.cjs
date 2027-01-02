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
const esc = value => value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const alt = [...codes.map(code=>[code,url(code)]),['x-default',origin]];
const template = read('index.html');
const {renderDirectory, count, featured} = require('./source-directory.cjs');
// Parse the scripts we ship, without executing any DOM code in Node.
for (const asset of ['scene.js','page.js','directory.js','header.js','solutions.js']) {
  new (require('node:vm').Script)(read('rag-page/'+asset), {filename:asset});
}
const labels = require('../documentation/ui.json');
const headerHash = ext => createHash('sha256').update(read('rag-page/header.'+ext)).digest('hex').slice(0,12);
const directoryVersion = createHash('sha256').update(read('rag-page/directory.css')).update(read('rag-page/directory.js')).digest('hex').slice(0,12);
const styleVersion = createHash('sha256').update(read('rag-page/style.css')).digest('hex').slice(0,12);
const scriptVersion = createHash('sha256').update(read('rag-page/scene.js')).update(read('rag-page/page.js')).digest('hex').slice(0,12);
assert.match(template, /<script type="application\/json" id="ui-strings"><\/script>/);
fs.mkdirSync(output,{recursive:true});
fs.cpSync(path.join(dir,'rag-page'),file('rag-page'),{recursive:true,
  filter: source => !['locales','walkthrough.gif'].includes(path.basename(source))
});
assert.ok(template.includes('<!-- SEO -->'));
assert.ok(template.includes('<!-- locales -->'));
function metadata(code,words,tag) {
  const title = esc(words.seo), description = esc(words.description);
  const publisher = {'@id':origin+'#organization'};
  const software = {'@id':origin+'#software'};
  const structured = {
    '@context':'https://schema.org',
    '@graph':[
      {'@type':'Organization',...publisher,name:'RAG Engine',url:origin,sameAs:[repo],logo:origin+'rag-page/mark.svg'},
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
    '<meta property="og:site_name" content="RAG Engine">',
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
function meter(level) {
  const bars = tiers.map((_, i) =>
    '<i style="--height:'+(22+i*9.75)+'%"'+(i<level?' class="lit"':'')+'></i>');
  return '<span class="tier-meter" aria-hidden="true">'+bars.join('')+'</span>';
}
function renderTiers(stages, formatUSD) {
  assert.equal(stages.length, tiers.length);
  return stages.map(([stage, description], i) => {
    assert.ok(stage && description, 'Missing support level '+(i+1));
    return '<li><div class="tier-price"><bdi dir="ltr">'+formatUSD(tiers[i])+'</bdi>'+
      meter(i+1)+'</div><strong>'+esc(stage)+'</strong><span>'+esc(description)+'</span></li>';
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
const spectra = Object.fromEntries(codes.map(code=>[code, JSON.parse(read('spectra/'+code+'.json'))]));
function render(code, tag) {
  const words = languages[code];
  const {page, support, demo} = spectra[code];
  for (const section of ['page','support','demo','directory']) {
    assert.deepEqual(Object.keys(spectra[code][section]).sort(), Object.keys(spectra.en[section]).sort(), code+' '+section);
  }
  for (const line of [...Object.values(page), ...Object.values(spectra[code].directory), ...Object.values(support).filter(v=>typeof v==='string'),
                      ...demo.steps,demo.setup,demo.memoryBenefit]) assert.ok(line.trim(), code+' empty string');
  assert.equal(demo.scenarios.length, 3);
  assert.equal(demo.steps.length, 8);
  assert.equal(support.note.split('{net}').length, 2);
  for (const s of demo.scenarios) {
    assert.ok(s.q && s.next && s.lesson && s.answers.some(Boolean));
    assert.equal(s.answers.length,3);
    assert.equal(s.hits.length,3);
    for (const [icon, source, ref, excerpt] of s.hits) {
      assert.ok(source && ref && excerpt);
      assert.ok(fs.existsSync(file('rag-page/i/'+(icon==='elastic'?'elasticsearch':icon)+'.svg')));
    }
  }
  const formatUSD = new Intl.NumberFormat(code, {
    numberingSystem:'latn',style:'currency',currency:'USD',currencyDisplay:'narrowSymbol',maximumFractionDigits:0
  }).format;
  // Landing pages default to English, while historical unprefixed guides are Russian.
  const prefix = code === 'en' ? './' : '../';
  const guide = origin + (code === 'ru' ? '' : code+'/');
  const entries = codes.map(key=>'<a lang="'+key+'" hreflang="'+key+'" dir="auto" href="'+prefix+folder(key)+'"'+
    (key === code?' aria-current="page"':'')+'>'+esc(languages[key].name)+'</a>');
  const {address, note, copyAddress, copied, manual} = support;
  const strings = JSON.stringify({demo,copy:words.copy,copied:words.copied,
    wallet:{address,note,copyAddress,copied,manual}}).replaceAll('<','\\u003c');
  const directory = renderDirectory(spectra[code].directory, demo, page, labels[code].empty, esc);
  const markup = template
    .replace('<!-- streams -->', () => directory.streams)
    .replace('<!-- directory -->', () => directory.directory)
    .replace('<!-- license text -->', () => licenseHtml)
    .replace('<!-- tier meter -->', () => meter(tiers.length))
    .replace('<!-- support tiers -->', () => renderTiers(support.stages,formatUSD))
    .replace('id="ui-strings"></script>',()=> 'id="ui-strings">'+strings+'</script>')
    .replace(/<html [^>]+>/,'<html lang="'+code+'" dir="'+(code==='ar'?'rtl':'ltr')+'">')
    .replace('<!-- SEO -->',()=>metadata(code,words,tag))
    .replace('<!-- locales -->',()=>entries.join('\n'))
    .replace(/data-guide="([^"]+)"/g,(_,route)=>'href="'+guide+route+'"')
    .replace(/\{\{([\w.]+)\}\}/g, (_,key) => {
      if (key.startsWith('page.')) {
        const value = page[key.slice(5)];
        return code==='ru' && key==='page.memoryTitle' ? esc(value).replace('. ','.<br>') : esc(value);
      }
      if (key.startsWith('support.')) return esc(support[key.slice(8)]);
      if (key === 'contribPlan' || key === 'bugCheck') {
        assert.ok(words[key].includes('GitHub Issues'), code+' missing issue tracker in '+key);
        return esc(words[key]).replace('GitHub Issues',
          '<a href="'+repo+'/issues" target="_blank" rel="noopener noreferrer"><bdi>GitHub Issues</bdi> <span aria-hidden="true">↗</span></a>');
      }
      if (key === 'headerStyle') return headerHash('css');
      if (key === 'headerScript') return headerHash('js');
      if (key === 'directoryVersion') return directoryVersion;
      if (key === 'sourceCount') return String(count);
      if (key === 'styleVersion') return styleVersion;
      if (key === 'solutionsVersion') return createHash('sha256').update(read('rag-page/solutions.js')).digest('hex').slice(0,12);
      if (key === 'scriptVersion') return scriptVersion;
      if (key === 'tierRange') return formatUSD(tiers[0])+' – '+formatUSD(tiers.at(-1));
      if (key === 'releaseLabel') return esc(tag ? words.releases+' '+tag : words.releases);
      if (key === 'releaseTag') return esc(tag || words.releases);
      if (key === 'releaseUrl') return repo + (tag ? '/releases/tag/'+tag : '/releases');
      if (key === 'langCode') return code.toUpperCase();
      assert.ok(words[key], code+' missing '+key);
      return esc(words[key]);
    })
    .replaceAll('"./rag-page/', '"'+prefix+'rag-page/');
  assert.equal((markup.match(/data-source="/g)||[]).length,count);
  assert.equal((markup.match(/class="source"/g)||[]).length,featured.length);
  assert.equal((markup.match(/aria-current="page"/g)||[]).length,1);
  assert.ok(markup.includes('href="'+prefix+'rag-page/style.css?v='+styleVersion+'"'), code+' stale stylesheet');
  assert.ok(!markup.includes('undefined'));
  assert.ok(markup.includes('<link rel="canonical" href="'+url(code)+'">'));
  assert.ok(markup.includes('<title>'+esc(words.seo)+'</title>'));
  assert.ok(markup.includes('<h1>'+esc(page.headline)+'</h1>') && markup.includes(esc(page.benefit)));
  assert.equal((markup.match(/rel="alternate" hreflang=/g)||[]).length,codes.length+1);
  for (const [,src] of markup.matchAll(/(?:href|src)="(\.\.?\/rag-page\/[^"]+)"/g))
    assert.ok(fs.existsSync(file(folder(code)+src.split('?')[0])),code+': '+src);
  assert.ok(markup.includes('<meta name="description" content="'+esc(words.description)+'">'));
  for (const [lang,href] of alt)
    assert.ok(markup.includes('<link rel="alternate" hreflang="'+lang+'" href="'+href+'">'));
  assert.ok(!markup.includes('noindex') && !markup.includes('{{') && !markup.includes('data-guide='));
  assert.equal((markup.match(/class="tier-price"/g)||[]).length,tiers.length);
  assert.ok(markup.includes('<details class="evolution" id="evolution">'));
  const sponsor = markup.match(/<a class="sponsor-profile"[^>]*>[\s\S]*?<\/a>/g) || [];
  assert.equal(sponsor.length, 1, code+' missing or duplicate Sponsors link');
  assert.ok(sponsor[0].includes('href="https://github.com/sponsors/Ascaronus"'));
  for (const text of [support.sponsorAction,support.frequency,'i/coin.svg']) assert.ok(sponsor[0].includes(esc(text)));
  const range = markup.match(/id="tier-range" dir="ltr">([^<]+)<\/bdi>/)[1];
  assert.equal(range.replace(/\D/g,''), String(tiers[0])+tiers.at(-1), code+' invalid tier range');
  for (const id of ['donation','pay-TON','pay-TRON','photons','bits','calculator','lesson','demo','tokens','memory','connect','start'])
    assert.ok(markup.includes('id="'+id+'"'), code+' missing '+id);
  for (const route of ['README','QUICKSTART','integrations','SOURCES','examples/lesson-collector','examples/agent-lessons','SECURITY'])
    assert.ok(markup.includes('href="'+guide+route+'.html"'), code+' missing guide '+route);
  for (const part of ['header','footer']) {
    const region=markup.split('<'+part)[1].split('</'+part+'>')[0];
    for (const link of ['mailto:','discord.com/users/','linkedin.com/in/',repo,'data-fund',esc(support.give),esc(support.star)])
      assert.ok(region.includes(link),code+' missing '+link+' in '+part);
  }
  for (const name of ['report','contribute','license','policy']) {
    assert.ok(markup.includes('href="#'+name+'" aria-haspopup="dialog"'), code+' missing footer link '+name);
    assert.ok(new RegExp('<dialog[^>]* id="'+name+'"').test(markup),code+' missing dialog '+name);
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
    'docs/index.html', 'docs/rag-page/solutions.js', 'docs/sources.json', 'LICENSE', 'docs/rag-page/locales/'+code+'.json', 'docs/spectra/'+code+'.json');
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
  execFileSync('python3', [path.join(__dirname, 'solutions.py'),output], {stdio:'inherit'});
  console.log('Rendered '+codes.length+' locales into '+output);
  writeBadge(output, tag);
  console.log('Built release.svg for ' + (tag || 'GitHub Releases'));
});
