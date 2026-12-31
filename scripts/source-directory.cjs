// On production builds documentation/verify.py also checks these IDs against RAG.
const assert = require('node:assert/strict');
const groups = require('../docs/sources.json');
const src = Object.assign({}, ...Object.values(groups));
const count = Object.keys(src).length;
assert.equal(count, Object.values(groups).reduce((n,g)=>n+Object.keys(g).length,0));
const featured = ['slack','gitlab','jira','discord','notion','github','gdrive',
                  'confluence','sentry','azure-devops','elasticsearch','postgres'];
const aliases = {git:'GitHub code RAG_REPOS', github:'GitHub Issues pull requests GITHUB_REPOS',
  'youtrack-att':'YouTrack PDF Office', kiwi:'TCMS', s3:'Amazon AWS MinIO', teams:'Microsoft Teams',
  web:'HTML URL', local:'PDF Office', gdrive:'Google Docs Sheets Slides', postgres:'PostgreSQL',
  'rest-api':'HTTP JSON', logs:'logs', rss:'RSS Atom', loki:'Grafana Loki LogQL'};

const initials = {youtrack:'YT','youtrack-att':'Y+', s3:'S3', 'rest-api':'{}', teams:'MS',
  testrail:'TR',telegram:'TG',sharepoint:'SP',bitbucket:'BB', servicenow:'SN', nextcloud:'NC',
  opensearch:'OS', gitea:'GT', mattermost:'MM',qase:'QA',logs:'LG',web:'W',local:'FS',loki:'LK'};

function renderDirectory(words, demo, page, empty, esc) {
  const title = id => esc(src[id].label || words[id]);
  const guide = id => 'data-guide="SOURCES.html#'+esc(src[id].anchor)+'"';
  const logo = id => './rag-page/i/'+src[id].icon+'.svg';
  const streams = featured.map(id => {
    const name = title(id);
    const scenario = demo.scenarios.findIndex(s=>s.hits.some(hit=>hit[1]===src[id].label));
    const dest = scenario < 0 ? guide(id) : 'href="#demo" data-scenario="'+scenario+'"';
    return '<a class="source" '+dest+' title="'+name+'"><img loading="lazy" decoding="async" fetchpriority="low" src="'+logo(id)+'" alt="'+name+'"></a>';
  }).join('\n');
  const panels = Object.entries(groups).map(([key,items],n)=>{
    const links = Object.keys(items).map(id=>{
      const name = title(id);
      const mark = src[id].icon
        ? '<img width="19" height="19" loading="lazy" src="'+logo(id)+'" alt="">'
        : '<span class="initial" aria-hidden="true" dir="ltr">'+esc(initials[id]||id.slice(0,2).toUpperCase())+'</span>';
      return '<a '+guide(id)+' data-source="'+id+'" data-alias="'+esc(aliases[id]||'')+
        '">'+mark+'<bdi>'+name+'</bdi><span class="jump" aria-hidden="true">↗</span></a>';
    });
    return '<div class="source-group"><div class="source-group-title"><span aria-hidden="true">0'+(n+1)+
      '</span>'+esc(words[key])+'</div>'+links.join('\n')+'</div>';
  });
  const directory = '<div class="source-directory" id="source-catalog" role="region" aria-label="'+esc(page.allSources)+'">'+
    '<div class="source-filter" hidden><label><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6.8"/><path d="m15 15 6 6"/></svg>'+
    '<input type="search" id="source-query" autocomplete="off" dir="auto" aria-label="'+esc(words.find)+'" placeholder="'+esc(words.find)+'"></label>'+
    '<output for="source-query" aria-live="polite" dir="ltr">'+count+' / '+count+'</output></div>'+
    '<div class="source-list">'+panels.join('\n')+'</div><div class="zero" hidden>'+esc(empty)+'</div></div>';
  return {streams, directory};
}
module.exports = {renderDirectory,count,featured};
