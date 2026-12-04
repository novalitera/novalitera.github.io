import { access, readFile } from 'node:fs/promises';
import { readCatalog } from './catalog.mjs';
import { languages } from './locales.mjs';
import { bookPath, escape, json, validDate } from './markup.mjs';
import { icon } from './icons.mjs';

export const primaryBookPath = (book, languages) => bookPath(languages.includes(book.language) ? book.language : 'en', book.id);

export async function readBooks(root) {
  const { books, series } = await readCatalog();
  const details = JSON.parse(await readFile(new URL('src/book-details.json', root), 'utf8'));
  const ids = new Set(books.map(book => book.id));
  for (const [id, info] of Object.entries(details)) {
    if (!ids.has(id) || typeof info.description !== 'string' || !info.description.trim() ||
        !validDate(info.publishedOn) || !validDate(info.checkedOn) ||
        (info.free && (info.free.market !== 'US' || !validDate(info.free.checkedOn)))) {
      throw new Error(`Invalid book details: ${id}`);
    }
  }
  const works = JSON.parse(await readFile(new URL('src/book-seo.json', root), 'utf8'));
  const bibliography = new Map(books.map(book => [book.id, book]));
  const metadata = new Map();
  for (const [workId, work] of Object.entries(works)) {
    if (!/^[a-z0-9-]+$/.test(workId) || (work.updatedOn !== undefined && !validDate(work.updatedOn))) throw new Error('Invalid work identifier');
    for (const [lang, id] of Object.entries(work.editions)) {
      const updatedOn = work.copy[lang]?.updatedOn;
      if ((updatedOn !== undefined && (!validDate(updatedOn) || (work.updatedOn && updatedOn < work.updatedOn))) ||
          bibliography.get(id)?.language !== lang || metadata.has(id) || !work.copy[lang]?.seoDescription?.trim()) {
        throw new Error(`Invalid edition association: ${workId}/${lang}`);
      }
      metadata.set(id, { workId, languageEditionId: id, ...work });
    }
  }
  const coverFiles = await Promise.all(books.map(async book => {
    if (!book.coverSource) return false;
    await access(new URL(`assets/covers/${book.id}.webp`, root));
    return access(new URL(`assets/covers-large/${book.id}.webp`, root)).then(() => true, error => {
      if (error.code === 'ENOENT') return false;
      throw error;
    });
  }));
  return { series, books: books.map((book, i) => ({ ...book, details: details[book.id], seo: metadata.get(book.id), hasLargeCover: coverFiles[i] })) };
}

export const coverPath = book => book.coverSource && `assets/${book.hasLargeCover ? 'covers-large' : 'covers'}/${book.id}.webp`;

export function cover(book, base, prominent = false) {
  if (!book.coverSource) return icon('fiction');
  const small = `${base}assets/covers/${book.id}.webp`;
  const sizes = prominent ? '(max-width: 700px) 250px, 320px' : '(max-width: 700px) 43vw, 215px';
  const responsive = book.hasLargeCover ? ` srcset="${small} 320w, ${base}${coverPath(book)} 600w" sizes="${sizes}"` : '';
  return `<img src="${small}"${responsive} width="320" height="480" ${prominent ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" alt="${prominent ? escape(book.title) : ''}">`;
}

export const isFree = book => Boolean(book.details?.free);

export function card(book, lang, t, base, filterable = false) {
  const path = book.language && book.language !== lang ? primaryBookPath(book, Object.keys(languages)) : bookPath(lang, book.id);
  const href = base + path;
  const filterData = { language: book.language, genres: book.genres, authors: book.authors };
  return `<article class="book-card"${filterable ? ` data-book="${escape(json(filterData))}"${book.language === lang ? '' : ' hidden'}` : ''}>
    <a class="cover-link" href="${href}" tabindex="-1" aria-hidden="true">${cover(book, base)}</a>
    <div class="card-copy">
      ${isFree(book) ? `<span class="free-tag">${t.freeLabel}</span>` : ''}
      <h3 lang="${escape(book.language ?? lang)}"><a href="${href}">${escape(book.title)}</a></h3>
      ${book.authors ? `<p class="card-author">${escape(book.authors.join(', '))}</p>` : ''}
      <a class="text-link" href="${isFree(book) ? escape(book.url) : href}" aria-label="${escape(`${isFree(book) ? t.readFree : t.discoverBook} — ${book.title}`)}">${isFree(book) ? t.readFree : t.discoverBook}${icon(isFree(book) ? 'external' : 'arrow')}</a>
    </div>
  </article>`;
}

export function bookSchema(book, series, baseUrl, absolute, seriesUrl) {
  return {
    '@type': 'Book', '@id': `${baseUrl}#book`, name: book.title, url: baseUrl, sameAs: book.url,
    inLanguage: book.language, genre: book.genres,
    publisher: { '@id': absolute('') + '#publisher' },
    ...(book.seo && { exampleOfWork: { '@type': 'CreativeWork', '@id': absolute('') + '#work-' + book.seo.workId,
      workExample: Object.entries(book.seo.editions).map(([lang, id]) =>
        ({ '@id': absolute(bookPath(lang, id)) + '#book' })) } }),
    bookFormat: 'https://schema.org/EBook',
    author: book.authors?.map(name => ({ '@type': 'Person', '@id': absolute('') + '#author-' + encodeURIComponent(name), name })),
    description: book.details?.description,
    datePublished: book.details?.publishedOn,
    image: book.coverSource ? absolute(coverPath(book)) : undefined,
    isPartOf: { '@type': 'BookSeries', '@id': seriesUrl && absolute(seriesUrl) + '#series', name: series.title,
      url: seriesUrl ? absolute(seriesUrl) : series.url, sameAs: series.url },
  };
}

export function formatDate(date, lang) {
  return new Intl.DateTimeFormat(lang, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(date));
}
