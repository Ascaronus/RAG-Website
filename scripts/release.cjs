// Resolve the latest published version once per Pages build, never in a visitor's browser.
const fs = require('node:fs');
const path = require('node:path');

const validTag = tag => typeof tag === 'string' && /^v[0-9][0-9a-zA-Z.+_-]{0,30}$/.test(tag);

async function latestTag() {
  if (process.env.GITHUB_ACTIONS !== 'true') return '';
  try {
    const response = await fetch('https://api.github.com/repos/Ascaronus/RAG/releases/latest', {
      headers: { 'User-Agent': 'RAG-Website', Accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const { tag_name: tag, draft, prerelease } = await response.json();
    if (draft || prerelease || !validTag(tag))
      throw new Error('Unexpected release metadata');
    return tag;
  } catch (error) {
    console.warn('Release API unavailable:', error.message);
  }
  // Shared Actions runners can exhaust the anonymous API quota.
  // Read the public latest-release redirect without following it.
  try {
    const releases = 'https://github.com/Ascaronus/RAG/releases/';
    const response = await fetch(releases + 'latest', {
      method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(5000)
    });
    const location = response.headers.get('location');
    if (![301, 302, 303, 307, 308].includes(response.status) || !location)
      throw new Error('Unexpected release redirect: HTTP ' + response.status);
    const target = new URL(location, releases).href;
    const prefix = releases + 'tag/';
    const tag = target.slice(prefix.length);
    if (!target.startsWith(prefix) || !validTag(tag)) throw new Error('Unexpected release URL');
    return tag;
  } catch (error) {
    console.warn('Using the unversioned releases link:', error.message);
    return '';
  }
}

function writeBadge(output, tag) {
  const value = tag || 'GitHub';
  const width = 68 + value.length * 7;
  const label = tag ? 'Release ' + tag : 'Releases on GitHub';
  fs.writeFileSync(path.join(output, 'release.svg'), `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="20" role="img" aria-label="${label}">
  <title>${label}</title>
  <clipPath id="r"><rect width="${width}" height="20" rx="3"/></clipPath>
  <g clip-path="url(#r)">
    <rect width="54" height="20" fill="#555"/>
    <rect x="54" width="${width-54}" height="20" fill="#0969b4"/>
  </g>
  <g fill="#fff" text-anchor="middle" font-family="Verdana,DejaVu Sans,sans-serif" font-size="11">
    <text x="27" y="14">release</text>
    <text x="${(54+width)/2}" y="14">${value}</text>
  </g>
</svg>\n`);
}

module.exports = { latestTag, writeBadge };
