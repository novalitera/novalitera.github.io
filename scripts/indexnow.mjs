import { readFile, writeFile } from 'node:fs/promises';

const [previous, current, next] = process.argv.slice(2);
const key = process.env.INDEXNOW_KEY;
if (!/^[a-zA-Z0-9-]{8,128}$/.test(key ?? '')) throw new Error('Invalid IndexNow key.');
const load = async path => JSON.parse(await readFile(path, 'utf8'));
const done = await load(previous);
const target = await load(current);
const site = new URL(process.env.SITE_URL);
const keyLocation = new URL(`${key}.txt`, site);
for (const url of Object.keys(target)) {
  if (!url.startsWith(site.href)) throw new Error('Manifest URL outside the deployed site.');
}
const pending = [...new Set([...Object.keys(target), ...Object.keys(done)])]
  .filter(url => url.startsWith(site.href) && target[url] !== done[url]);
const validKey = await fetch(keyLocation, { signal: AbortSignal.timeout(15000) });
if (!validKey.ok || (await validKey.text()).trim() !== key) throw new Error('IndexNow key is unavailable on the deployed site.');
await writeFile(next, JSON.stringify(done));
for (let offset = 0; offset < pending.length; offset += 5000) {
  const urlList = pending.slice(offset, offset + 5000);
  let accepted = false;
  for (let attempt = 0; attempt < 3; attempt++) {
    const response = await fetch('https://api.indexnow.org/indexnow', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ host: site.host, key, keyLocation, urlList }), signal: AbortSignal.timeout(20000),
    }).catch(() => undefined);
    console.log(`IndexNow batch (${urlList.length} URLs): ${response?.status ?? 'network error'}`);
    if (response && [200, 202].includes(response.status)) { accepted = true; break; }
    if (response && response.status < 500 && response.status !== 429) break;
    const retry = response?.headers.get('Retry-After');
    const delay = retry ? (/^\d+$/.test(retry) ? Number(retry) * 1000 : Date.parse(retry) - Date.now()) : 1000 * 2 ** attempt;
    if (attempt < 2 && Number.isFinite(delay) && delay >= 0 && delay <= 30000) await new Promise(resolve => setTimeout(resolve, delay));
    else break;
  }
  if (!accepted) throw new Error('IndexNow submission failed. Unacknowledged URLs remain pending for the next run.');
  for (const url of urlList) {
    if (Object.hasOwn(target, url)) done[url] = target[url];
    else delete done[url];
  }
  await writeFile(next, JSON.stringify(done));
}
console.log(`${pending.length} changed, new or removed URLs.`);
