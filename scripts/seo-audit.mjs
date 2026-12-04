import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { escape } from '../src/markup.mjs';

const dir = new URL('../dist/', import.meta.url);
const output = new URL('../seo-report/', import.meta.url);
const read = path => readFile(new URL(path, dir), 'utf8');
const errors = [];
const warnings = [];
const pages = new Map();
const titles = new Map();
const incoming = new Set();
const manifest = {};
const decode = value => value.replace(/&(?:amp|quot|lt|gt|#39);/g, entity =>
  ({ '&amp;': '&', '&quot;': '"', '&lt;': '<', '&gt;': '>', '&#39;': "'" })[entity]);

const robots = await read('robots.txt');
const sitemapUrl = new URL(robots.match(/^Sitemap:\s+(\S+)/m)[1]);
const site = new URL('.', sitemapUrl);
const sitemap = await read('sitemap.xml');
const locs = Array.from(sitemap.matchAll(/<loc>(.*?)<\/loc>/gs), ([, loc]) => decode(loc));
const sitemapEntries = new Set(locs);
if (sitemapEntries.size !== locs.length) errors.push('Duplicate sitemap URLs');
const allFiles = await readdir(dir, { recursive: true, withFileTypes: true });
const files = new Set(allFiles.filter(file => file.isFile()).map(file =>
  new URL(relative(fileURLToPath(dir), join(file.parentPath, file.name)), site).href));

for (const file of files) {
  if (!file.endsWith('/index.html')) continue;
  const url = file.slice(0, -'index.html'.length);
  const html = await read(file.slice(site.href.length));
  const canonical = html.match(/<link rel="canonical" href="([^"]+)">/g) ?? [];
  if (canonical.length !== 1) errors.push(`Expected one canonical: ${url}`);
  const target = decode(canonical[0]?.match(/href="([^"]+)"/)[1] ?? '');
  const indexable = url === target;
  if (indexable !== sitemapEntries.has(url)) errors.push(`Canonical/sitemap disagreement: ${url}`);
  if (/[?#]/.test(target)) errors.push(`Canonical contains tracking or fragment: ${url}`);
  const alternates = Object.fromEntries([...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)">/g)]
    .map(([, lang, href]) => [lang, decode(href)]));
  const lang = html.match(/<html lang="([^"]+)"/)?.[1];
  if (!lang || (!indexable && Object.keys(alternates).length) ||
      (Object.keys(alternates).length && alternates[lang] !== url)) errors.push(`Invalid self-reference: ${url}`);
  pages.set(url, { target, alternates });
  if ((html.match(/<h1(?:\s|>)/gi) ?? []).length !== 1) errors.push(`Expected one H1: ${url}`);
  try {
    const data = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    if (data['@context'] !== 'https://schema.org' || !data['@graph']?.every(entity => entity['@type'])) throw new Error();
  } catch { errors.push(`Invalid JSON-LD: ${url}`); }
  if (indexable) {
    const title = html.match(/<title>(.+?)<\/title>/s)?.[1];
    const description = html.match(/<meta name="description" content="([^"]+)">/)?.[1];
    if (!title || !description) errors.push(`Missing metadata: ${url}`);
    if (titles.has(title)) warnings.push(`Duplicate title: ${url} and ${titles.get(title)}`);
    titles.set(title, url);
    const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1] ?? '';
    manifest[url] = createHash('sha256').update(JSON.stringify([title, description, alternates, main])).digest('hex');
  }
  for (const [, attribute, raw] of html.matchAll(/<(?:a|img)\b[^>]*?\s(href|src)="([^"]+)"/g)) {
    const link = new URL(decode(raw), url);
    if (!link.href.startsWith(site.href)) continue;
    const hash = link.hash;
    link.search = '';
    link.hash = '';
    const candidate = link.href.endsWith('/') ? link.href + 'index.html' : link.href;
    if (!files.has(candidate)) errors.push(`Broken ${attribute} from ${url}: ${link.href}${hash}`);
    if (attribute === 'href' && link.href !== url) incoming.add(link.href);
  }
}
for (const [url, page] of pages) {
  if (!sitemapEntries.has(page.target)) errors.push(`Canonical destination unavailable: ${url}`);
  for (const [code, href] of Object.entries(page.alternates)) {
    const back = pages.get(href);
    if (!sitemapEntries.has(href) || !back ||
        (code !== 'x-default' && JSON.stringify(Object.entries(back.alternates).sort()) !==
          JSON.stringify(Object.entries(page.alternates).sort()))) errors.push(`Non-reciprocal hreflang: ${url} → ${href}`);
  }
}
for (const url of locs) {
  if (!pages.has(url)) errors.push(`Missing sitemap page: ${url}`);
  if (url !== site.href && !incoming.has(url)) warnings.push(`Orphan page: ${url}`);
}
const catalog = JSON.parse(await read('catalog.json'));
for (const book of catalog.books) {
  const canonicals = Object.values(book.pages).filter(url => sitemapEntries.has(url));
  if (canonicals.length !== 1) errors.push(`Expected one primary page for ${book.id}`);
  if (book.language && book.pages[book.language] && !canonicals.includes(book.pages[book.language])) errors.push(`Incorrect primary language for ${book.id}`);
  const stale = date => Number.isFinite(Date.parse(date)) && Date.now() - Date.parse(date) > 90 * 86400000;
  if (stale(book.checkedOn)) warnings.push(`Catalog verification older than 90 days: ${book.id}`);
  if (stale(book.details?.free?.checkedOn)) warnings.push(`Free-offer verification older than 90 days: ${book.id}`);
  if (!book.details) warnings.push(`Missing bibliography: ${book.id}`);
}
const report = { books: catalog.books.length, pages: pages.size, indexable: sitemapEntries.size, errors, warnings };
await mkdir(output, { recursive: true });
await writeFile(new URL('report.json', output), JSON.stringify(report, null, 2) + '\n');
await writeFile(new URL('manifest.json', output), JSON.stringify(manifest) + '\n');
await writeFile(new URL('index.html', output), `<!doctype html><html lang="en"><meta charset="utf-8"><title>NOVALITERA SEO audit</title><h1>NOVALITERA SEO audit</h1><p>${report.books} books · ${report.indexable} canonical pages · ${report.pages} HTML pages</p><h2>Errors</h2><ul>${errors.map(item => '<li>' + escape(item) + '</li>').join('')}</ul><h2>Warnings</h2><ul>${warnings.map(item => '<li>' + escape(item) + '</li>').join('')}</ul></html>`);
console.log(JSON.stringify(report, null, 2));
process.exitCode = Number(errors.length > 0);
