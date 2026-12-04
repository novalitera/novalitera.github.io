import { privacy, privacyPage } from './privacy.mjs';
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import { locales } from './locales.mjs';
import { v2 } from './v2-locales.mjs';
import { bookSchema, coverPath, primaryBookPath, readBooks } from './books.mjs';
import { readJournal } from './journal.mjs';
import { alternatesFor, layout } from './layout.mjs';
import { bookPath, fromRoot, journalPath, localPath } from './markup.mjs';
import { marketingFeed } from './marketing.mjs';
import { bookPage, catalogPage, collectionPage, collectionSchema, home, journalArticle, journalHome, journalName } from './pages.mjs';
import { instagramCoverPath } from './social-media.mjs';
import { rss, sitemap } from './feeds.mjs';

const seriesDescriptions = {
  cs: 'Šest satirických knih Michala Tichého o bydlení, práci, ekologii, algoritmech a vztazích ve světě dnešních mileniálů.',
  en: 'Six books of satire by Michal Tichý on housing, work, the climate, algorithms and relationships in millennial life.',
  es: 'Seis libros satíricos de Michal Tichý sobre vivienda, trabajo, ecología, algoritmos y relaciones en la vida milenial.',
  fr: 'Six livres satiriques de Michal Tichý sur le logement, le travail, l’écologie, les algorithmes et les relations chez les milléniaux.',
  ru: 'Шесть сатирических книг Михала Тихого о жилье, работе, экологии, алгоритмах и отношениях в жизни миллениалов.',
};
const seriesPath = series => localPath(series.language, `series/${series.id}/`);
const root = new URL('../', import.meta.url);

export async function build({ output = new URL('dist/', root), journalRoot = new URL('content/journal/', root),
  siteUrl = process.env.SITE_URL || 'https://novalitera.github.io/' } = {}) {
  const site = new URL(siteUrl);
  if (site.protocol !== 'https:' || site.search || site.hash || site.username || site.password) {
    throw new Error('SITE_URL must be an HTTPS base URL');
  }
  if (!site.pathname.endsWith('/')) site.pathname += '/';

  const { books, series } = await readBooks(root);
  const seriesById = new Map(series.map(entry => [entry.id, entry]));
  const booksById = new Map(books.map(entry => [entry.id, entry]));
  const groups = new Map(series.map(entry => [entry.id, { series: entry, books: [] }]));
  for (const book of books) groups.get(book.seriesId).books.push(book);
  for (const group of groups.values()) group.books.sort((a, b) => (a.position ?? 0) - (b.position ?? 0));

  const languages = Object.keys(locales);
  const articles = await readJournal(journalRoot, languages, new Set(booksById.keys()));
  const translatedArticles = new Map();
  const articlesByBook = new Map();
  for (const article of articles) {
    if (!translatedArticles.has(article.slug)) translatedArticles.set(article.slug, {});
    translatedArticles.get(article.slug)[article.lang] = journalPath(article.lang, article.slug);
    for (const id of article.books) {
      const key = `${article.lang}:${id}`;
      if (!articlesByBook.has(key)) articlesByBook.set(key, []);
      articlesByBook.get(key).push(article);
    }
  }

  const absolute = path => new URL(path, site).href;
  const routes = [];
  await rm(output, { recursive: true, force: true });
  await mkdir(output, { recursive: true });
  await cp(new URL('assets/', root), new URL('assets/', output), { recursive: true });
  await cp(new URL('./filters.mjs', import.meta.url), new URL('assets/filters.mjs', output));
  await mkdir(new URL('assets/instagram/', output), { recursive: true });
  for (const book of books) {
    if (!book.coverSource) continue;
    await sharp(fileURLToPath(new URL(coverPath(book), root)))
      .resize(800, 1000, { fit: 'contain', background: '#F4F0E7' }).jpeg({ quality: 87 })
      .toFile(fileURLToPath(new URL(instagramCoverPath(book.id), output)));
  }

  async function page(lang, t, path, alternates, title, description, main, schema, extras) {
    if (!extras?.canonicalPath || extras.canonicalPath === path) routes.push({ path, alternates, lastmod: extras?.lastmod });
    const dir = new URL(path, output);
    await mkdir(dir, { recursive: true });
    await writeFile(new URL('index.html', dir), layout({ site, lang, t, path, alternates, title, description, main, schema, ...extras }));
  }

  for (const lang of languages) {
    const t = { ...locales[lang], ...v2[lang] };
    const localArticles = articles.filter(article => article.lang === lang);
    const localBooks = books.filter(book => book.language === lang);
    const context = { lang, t, books, articles: localArticles };
    const collection = (path, title, description, results) =>
      collectionSchema({ title, description, lang, url: absolute(path), books: results, absolute });

    const homePath = localPath(lang);
    const homeTitle = `NOVALITERA — ${t.hero1} ${t.hero2}`;
    await page(lang, t, homePath, alternatesFor(''), homeTitle, t.intro,
      home({ ...context, base: fromRoot(homePath) }), collection(homePath, homeTitle, t.intro, localBooks.slice(0, 6)));

    const privacyPath = localPath(lang, 'privacy/');
    const policy = privacy[lang];
    await page(lang, t, privacyPath, alternatesFor('privacy/'), `${policy.title} — NOVALITERA`,
      policy.sections[0][1], privacyPage(lang), {
        '@type': 'WebPage', name: policy.title, url: absolute(privacyPath), inLanguage: lang,
      });

    const catalogPath = localPath(lang, 'catalog/');
    const catalogTitle = `${t.catalog} — NOVALITERA`;
    const ordered = [...groups.values()].sort((a, b) => Number(b.series.language === lang) - Number(a.series.language === lang));
    await page(lang, t, catalogPath, alternatesFor('catalog/'), catalogTitle, t.catalogLead,
      catalogPage({ ...context, base: fromRoot(catalogPath), groups: ordered, seriesPath }),
      collection(catalogPath, catalogTitle, t.catalogLead, ordered.flatMap(group => group.books)), { scripts: ['filters.mjs'] });

    for (const group of ordered.filter(group => group.series.language === lang && group.books.length)) {
      const { series, books: editions } = group;
      const path = seriesPath(series);
      const description = editions.every(book => book.seo?.workId.startsWith('millennial-')) && editions.length === 6
        ? seriesDescriptions[lang] : editions.map(book => book.title).join(' · ');
      const title = series.title ?? series.id;
      const schema = collection(path, title, description, editions);
      await page(lang, t, path, { [lang]: path }, title + ' — NOVALITERA', description,
        collectionPage({ title, description, books: editions, lang, t, base: fromRoot(path) }),
        { ...schema, about: { '@type': 'BookSeries', '@id': absolute(path) + '#series', name: title, sameAs: series.url } });
    }
    const editions = new Map();
    for (const book of localBooks.filter(book => book.edition)) {
      if (!editions.has(book.edition)) editions.set(book.edition, []);
      editions.get(book.edition).push(book);
    }
    for (const [edition, items] of editions) {
      const index = ['Society', 'Kids', 'Nature', 'Fiction', 'Knowledge'].indexOf(edition);
      const title = 'NOVALITERA ' + edition;
      const description = t.editionCards[index].description;
      const path = localPath(lang, `editions/${edition.toLowerCase()}/`);
      await page(lang, t, path, { [lang]: path }, title, description,
        collectionPage({ title, description, books: items, lang, t, base: fromRoot(path) }),
        collection(path, title, description, items));
    }

    const journalIndex = journalPath(lang);
    await page(lang, t, journalIndex, alternatesFor('journal/'), `${journalName} — ${new Intl.DisplayNames([lang], { type: 'language' }).of(lang)}`, t.journalIntro,
      journalHome({ ...context, base: fromRoot(journalIndex) }), {
        '@type': 'Blog', name: journalName, url: absolute(journalIndex), description: t.journalIntro, inLanguage: lang,
        blogPost: localArticles.map(article => ({ '@type': 'BlogPosting', url: absolute(journalPath(lang, article.slug)) })),
      });
    await writeFile(new URL(`${journalIndex}rss.xml`, output), rss({ lang, title: journalName, description: t.journalIntro, articles: localArticles, absolute }));

    for (const article of localArticles) {
      const path = journalPath(lang, article.slug);
      await page(lang, t, path, translatedArticles.get(article.slug), article.seoTitle ?? `${article.title} — ${journalName}`,
        article.seoDescription ?? article.summary,
        journalArticle({ lang, t, base: fromRoot(path), article, books: article.books.map(id => booksById.get(id)) }), {
          '@type': 'BlogPosting', headline: article.title, description: article.summary, url: absolute(path),
          inLanguage: lang, datePublished: article.publishedOn,
          publisher: { '@id': `${site.href}#publisher` }, isPartOf: { '@type': 'Blog', url: absolute(journalIndex) },
          '@id': absolute(path) + '#article', dateModified: article.updatedOn,
          mentions: article.books.map(id => ({ '@type': 'Book', '@id': absolute(primaryBookPath(booksById.get(id), languages)) + '#book' })),
          about: article.cluster && { '@type': 'Thing', name: article.cluster },
        }, { type: 'article', lastmod: article.updatedOn ?? article.publishedOn });
    }

    // Write bounded batches so expanding the catalog does not exhaust file descriptors.
    for (let offset = 0; offset < books.length; offset += 32) {
      await Promise.all(books.slice(offset, offset + 32).map(book => {
        const path = bookPath(lang, book.id);
        const series = seriesById.get(book.seriesId);
        const canonicalPath = primaryBookPath(book, languages);
        const editions = Object.entries(book.seo?.editions ?? {}).filter(([code]) => languages.includes(code));
        const bookAlternates = Object.fromEntries(editions.map(([code, id]) => [code, bookPath(code, id)]));
        const copy = book.seo?.copy[lang];
        const description = copy?.seoDescription || (book.language === lang && book.details
          ? book.details.description.replace(/\s+/g, ' ').slice(0, 160).replace(/\s+\S*$/, '') + '…'
          : [book.title, book.authors?.join(', '), t.annotation].filter(Boolean).join(' — '));
        const title = copy ? (book.language === lang ? `${book.title} — NOVALITERA` : `${copy.primaryTopic} · ${book.title} — NOVALITERA`) : `${book.title} — NOVALITERA`;
        const seriesUrl = languages.includes(series.language) ? seriesPath(series) : undefined;
        const sameSeries = groups.get(book.seriesId).books.filter(item => item.id !== book.id);
        const translations = editions.filter(([, id]) => id !== book.id).map(([, id]) => booksById.get(id));
        return page(lang, t, path, path === canonicalPath ? bookAlternates : {}, title, description,
          bookPage({ lang, t, base: fromRoot(path), book, series, translations, sameSeries, seriesUrl,
            articles: articlesByBook.get(`${lang}:${book.id}`) ?? [] }),
          bookSchema(book, series, absolute(canonicalPath), absolute, seriesUrl), { canonicalPath, lastmod: copy?.updatedOn ?? book.seo?.updatedOn,
            localeNavigation: alternatesFor(`books/${book.id}/`), type: 'book', image: coverPath(book) });
      }));
    }
  }

  const key = process.env.INDEXNOW_KEY;
  if (key) {
    if (!/^[a-zA-Z0-9-]{8,128}$/.test(key)) throw new Error('Invalid IndexNow verification key.');
    await writeFile(new URL(`${key}.txt`, output), key + '\n');
  }
  const marketing = marketingFeed({ site: site.href, languages, series, books });
  await Promise.all([
    ...['BingSiteAuth.xml', 'google0f1456affe502586.html', 'tumblr-callback.html', 'tumblr-setup.html'].map(name =>
      cp(new URL(name, root), new URL(name, output))),
    writeFile(new URL('.nojekyll', output), ''),
    writeFile(new URL('catalog.json', output), JSON.stringify(marketing, null, 2) + '\n'),
    writeFile(new URL('journal.json', output), JSON.stringify({ schemaVersion: 1, articles: articles.map(
      ({ lang, slug, title, summary, publishedOn, books }) =>
        ({ lang, title, summary, publishedOn, books, url: absolute(journalPath(lang, slug)) })) }, null, 2) + '\n'),
    writeFile(new URL('robots.txt', output), `User-agent: *\nAllow: /\nSitemap: ${absolute('sitemap.xml')}\n`),
    writeFile(new URL('sitemap.xml', output), sitemap(routes, absolute)),
  ]);
  console.log(`Built ${routes.length} pages, ${languages.length} languages, ${books.length} verified books and ${articles.length} published articles.`);
}
