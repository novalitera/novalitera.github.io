import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from '../src/build.mjs';
import { readBooks } from '../src/books.mjs';
import { readCatalog, validateCatalog } from '../src/catalog.mjs';
import { matches } from '../src/filters.mjs';
import { parseArticle, renderMarkdown } from '../src/journal.mjs';
import { bookPath, journalPath, localPath } from '../src/markup.mjs';
import { marketingFeed } from '../src/marketing.mjs';

const root = new URL('../', import.meta.url);
const fixture = pathToFileURL(join(await mkdtemp(join(tmpdir(), 'novalitera-test-')), '/'));
const dist = new URL('dist/', fixture);
const journalRoot = new URL('journal/', fixture);
const site = 'https://example.test/novalitera/';
const languages = ['en', 'cs', 'es', 'fr', 'ru'];
const ids = ['t857HQAAABDN0M', 'eCJ6HQAAABADPM', '6UR7HQAAABCTWM', 'VoF7HQAAABAsnM', 'UIF7HQAAABAqnM'];
const catalog = await readCatalog();
const { books } = await readBooks(root);
const freeIds = ['6xUuEgAAQBAJ', 'q8olEgAAQBAJ', 'Vp8sEgAAQBAJ', 'eg8uEgAAQBAJ', 'Mu4tEgAAQBAJ'];
const original = books.find(book => book.id === 'Vp8sEgAAQBAJ');

const read = path => readFile(new URL(path, dist), 'utf8');
const readPage = path => read(path + 'index.html');
const schema = html => JSON.parse(html.match(/<script type="application\/ld\+json">(.+?)<\/script>/s)[1])['@graph'][2];

function article({ title, status = 'published', publishedOn = '2026-07-14', body = '## A heading\n\nRelated *reading*.' }) {
  const metadata = { title, status, summary: 'A & B', publishedOn, books: [original.id] };
  return `---\n${JSON.stringify(metadata)}\n---\n${body}\n`;
}

before(async () => {
  for (const lang of ['en', 'cs']) await mkdir(new URL(`${lang}/`, journalRoot), { recursive: true });
  await writeFile(new URL('en/sample.md', journalRoot), article({ title: 'Test article' }));
  await writeFile(new URL('cs/sample.md', journalRoot), article({ title: 'Testovací článek' }));
  await writeFile(new URL('cs/private-draft.md', journalRoot), article({ title: 'Private fixture', status: 'draft' }));
  await writeFile(new URL('en/future.md', journalRoot),
    article({ title: 'Future publication', publishedOn: '2099-01-01' }));
  await build({ output: dist, journalRoot, siteUrl: site });
});
after(() => rm(fixture, { recursive: true, force: true }));

test('original series and metadata stay intact and five complete books are verified free', async () => {
  for (const id of ids) {
    const group = books.filter(book => book.seriesId === id);
    assert.deepEqual(group.map(book => book.position), [1, 2, 3, 4, 5, 6]);
    assert.ok(group.every(book => book.language === catalog.series.find(item => item.id === id).language));
    for (const book of group) {
      const { details, hasLargeCover, seo, ...preserved } = book;
      assert.deepEqual(preserved, catalog.books.find(entry => entry.id === book.id));
      assert.ok(details.description && details.publishedOn && hasLargeCover);
      await access(new URL(`assets/covers-large/${book.id}.webp`, dist));
      await access(new URL(`assets/instagram/${book.id}.jpg`, dist));
    }
  }
  assert.deepEqual(books.filter(book => book.details.free).map(book => book.id), freeIds);
  assert.throws(() => validateCatalog({ ...catalog, books: [{ ...original, checkedOn: '2026-02-31' }] }), /missing source/);
});

test('facets combine without including entries whose metadata is unknown', () => {
  const selection = { language: 'en', genre: 'Nature', author: original.authors[0] };
  assert.deepEqual(books.filter(book => matches(book, selection)).map(book => book.id), ['06EsEgAAQBAJ']);
  assert.ok(!matches({ language: 'en' }, selection));
  assert.equal(books.filter(book => matches(book, {})).length, 30);
});

test('home, catalog and book details render in all five languages', async () => {
  for (const lang of languages) {
    const home = await readPage(localPath(lang));
    assert.ok(home.includes(`<html lang="${lang}">`));
    assert.equal((home.match(/<article class="edition">/g) || []).length, 5);
    for (const id of ['catalog', 'free', 'latest', 'editions', 'about', 'home-journal-heading']) {
      assert.ok(home.includes(`id="${id}"`));
    }
    const cat = await readPage(localPath(lang, 'catalog/'));
    assert.equal((cat.match(/class="book-card" data-book=/g) || []).length, 30);
    assert.equal((cat.match(/class="series-shelf" data-series hidden/g) || []).length, 4);
    assert.ok(cat.includes(`value="${lang}" selected`));
    for (const id of ids) assert.ok(cat.includes(`/store/books/series?id=${id}`));
    for (const book of books) {
      const path = bookPath(lang, book.id);
      const html = await readPage(path);
      assert.ok(html.includes(`rel="canonical" href="${site}${bookPath(book.language, book.id)}"`));
      const alternates = [...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)">/g)];
      if (lang === book.language) {
        for (const [locale, id] of Object.entries(book.seo.editions)) {
          assert.ok(alternates.some(([, code, href]) => code === locale && href === site + bookPath(locale, id)));
        }
      } else {
        assert.equal(alternates.length, 0);
      }
      assert.ok(html.includes(`href="${book.url}"`));
      assert.ok(html.includes('class="reading-column annotation"'));
      assert.equal(schema(html).description, book.details.description);
      assert.equal(schema(html).datePublished, book.details.publishedOn);
      assert.equal(html.includes('class="market-note"'), Boolean(book.details.free));
      assert.ok(!html.includes('aggregateRating'));
    }
  }
});

test('multilingual Journal publishes versioned feeds, related links and only real alternates', async () => {
  for (const lang of languages) {
    const index = await readPage(journalPath(lang));
    assert.equal(schema(index)['@type'], 'Blog');
    const feed = await read(journalPath(lang) + 'rss.xml');
    assert.ok(feed.includes(`<language>${lang}</language>`));
    if (['en', 'cs'].includes(lang)) assert.ok(feed.includes('<description>A &amp; B</description>'));
    else assert.ok(!feed.includes('<item>'));
  }
  const en = await readPage('journal/sample/');
  assert.ok(en.includes('<em>reading</em>'));
  assert.ok(en.includes(`hreflang="cs" href="${site}cs/journal/sample/"`));
  assert.ok(!en.includes(`hreflang="es" href="${site}es/journal/sample/"`));
  assert.ok(en.includes(`books/${original.id}/`));
  assert.equal(schema(en)['@type'], 'BlogPosting');
  assert.ok((await readPage(bookPath('cs', original.id))).includes('cs/journal/sample/'));
  assert.ok(!(await readPage(bookPath('fr', original.id))).includes('journal/sample/'));
  await assert.rejects(readPage('cs/journal/private-draft/'), { code: 'ENOENT' });

  const sitemap = await read('sitemap.xml');
  assert.equal((sitemap.match(/<loc>/g) || []).length, 57);
  assert.ok(sitemap.includes(`<loc>${site}cs/journal/sample/</loc>`));
  assert.ok(!sitemap.includes('private-draft'));
  assert.ok(!sitemap.includes('/future/'));
  assert.ok((await read('robots.txt')).includes(`Sitemap: ${site}sitemap.xml`));
});

test('Markdown rejects remote image loads and leaves raw HTML inert', () => {
  assert.match(renderMarkdown('<script>alert(1)</script>', '../'), /&lt;script&gt;/);
  assert.ok(!renderMarkdown('[X](javascript:alert%281%29)', '../').includes('href='));
  assert.throws(() => renderMarkdown('![X](https://example.test/remote.jpg)', '../'), /local assets/);
  assert.match(renderMarkdown('![X](assets/social.jpg)', '../'), /src="\.\.\/assets\/social\.jpg"/);
  assert.throws(() => parseArticle(article({ title: 'Entry' }), { lang: 'en', slug: 'x', bookIds: new Set() }), /Invalid article metadata/);
});

test('campaign exports have public fields and exclude drafts', async () => {
  const extra = { ...original, internalNote: 'Private fixture', details: { ...original.details, private: 'Secret fixture' } };
  const sample = marketingFeed({ ...catalog, site, languages, books: [extra] });
  assert.equal(sample.books[0].internalNote, undefined);
  assert.equal(sample.books[0].details.private, undefined);
  const feed = JSON.parse(await read('catalog.json'));
  assert.equal(feed.schemaVersion, 1);
  assert.equal(feed.books.length, 30);
  assert.equal(feed.site, site);
  assert.deepEqual(Object.keys(feed.books[0].pages), languages);
  const journal = JSON.parse(await read('journal.json'));
  assert.equal(journal.articles.length, 2);
  assert.ok(journal.articles.every(article => article.books.includes(original.id)));
});

test('privacy policies use the shared locale, footer and sitemap', async () => {
  for (const lang of languages) {
    const path = localPath(lang, 'privacy/');
    const html = await readPage(path);
    assert.ok(html.includes(`rel="canonical" href="${site}${path}"`));
    assert.ok(html.includes('mailto:novalitera.books@gmail.com'));
    assert.ok(html.includes('Pinterest'));
    const footer = /<div class="privacy"><a href="([^"]+)">/.exec(await readPage(localPath(lang)));
    assert.equal(new URL(footer[1], site + localPath(lang)).href, site + path);
    assert.ok((await read('sitemap.xml')).includes(`<loc>${site}${path}</loc>`));
  }
});

test('one Czech pilot CTA follows the store link and targets the canonical second volume', async () => {
  const pilot = await readPage(bookPath('cs', 'q8olEgAAQBAJ'));
  const actions = pilot.slice(pilot.indexOf('<div id="read">'), pilot.indexOf('class="reading-column annotation"'));
  assert.match(actions, /id=q8olEgAAQBAJ[\s\S]*class="button detail-next" href="\.\.\/\.\.\/\.\.\/cs\/books\/t9smEgAAQBAJ\/">Pokračovat druhým dílem/);
  assert.equal((pilot.match(/class="button detail-next"/g) || []).length, 1);
  for (const [lang, id] of [['en', 'q8olEgAAQBAJ'], ['en', 'Vp8sEgAAQBAJ'], ['cs', 't9smEgAAQBAJ']]) {
    assert.ok(!(await readPage(bookPath(lang, id))).includes('button detail-next'));
  }
});

test('repeat builds preserve the sitemap including the five edition dates', async () => {
  const output = new URL('repeated-dist/', fixture);
  const baseline = await read('sitemap.xml');
  assert.match(baseline, /<loc>[^<]+\/cs\/books\/q8olEgAAQBAJ\/<\/loc><lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/);
  await build({ output, journalRoot, siteUrl: site });
  assert.equal(await readFile(new URL('sitemap.xml', output), 'utf8'), baseline);
});

test('Journal SEO fields preserve the editorial H1 and canonical address', async () => {
  const articleDist = new URL('article-dist/', fixture);
  await build({ output: articleDist, siteUrl: site });
  const path = journalPath('cs', 'life-as-a-millennial');
  const html = await readFile(new URL(path + 'index.html', articleDist), 'utf8');
  const title = 'Dospělost bez návodu: satirická knižní série Ze života mileniála | NOVALITERA';
  const description = 'Kde začít se satirickou knižní sérií Ze života mileniála? Novalitera Journal představuje eseje Michala Tichého o bydlení, práci a dospělosti.';
  for (const part of ['<h1>Dospělost bez návodu</h1>', `<title>${title}</title>`,
    `name="description" content="${description}"`, `property="og:title" content="${title}"`,
    `property="og:description" content="${description}"`, `property="og:url" content="${site}${path}"`,
    `rel="canonical" href="${site}${path}"`]) assert.ok(html.includes(part), part);
});

test('foreign-language catalog cards link to primary routes and keep aliases readable', async () => {
  const html = await readPage(localPath('en', 'catalog/'));
  const cs = books.find(book => book.id === 't9smEgAAQBAJ');
  const card = [...html.matchAll(/<article class="book-card"[\s\S]*?<\/article>/g)]
    .map(([part]) => part).find(part => part.includes(cs.title));
  assert.ok(card);
  const targets = [...card.matchAll(/href="([^"]+)"/g)].map(([, href]) => new URL(href, site + 'catalog/').href);
  assert.deepEqual(targets, Array(3).fill(site + bookPath('cs', cs.id)));
  const alias = await readPage(bookPath('en', cs.id));
  assert.ok(alias.includes(`rel="canonical" href="${site}${bookPath('cs', cs.id)}"`));
});
