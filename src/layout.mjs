import { privacy } from './privacy.mjs';
import { languages } from './locales.mjs';
import { icon } from './icons.mjs';
import { escape, fromRoot, journalPath, json, localPath } from './markup.mjs';

const localeTags = { en: 'en_US', cs: 'cs_CZ', es: 'es_ES', fr: 'fr_FR', ru: 'ru_RU' };
const profiles = [
  { label: 'Bluesky', url: 'https://bsky.app/profile/novalitera.bsky.social' },
  { label: 'Mastodon', url: 'https://mastodon.social/@novalitera', rel: 'me' },
  { label: 'Facebook', url: 'https://www.facebook.com/1409334285605655' },
  { label: 'Instagram', url: 'https://www.instagram.com/novalitera.books/' },
  { label: 'Threads', url: 'https://www.threads.com/@novalitera.books' },
  { label: 'Tumblr', url: 'https://www.tumblr.com/novalitera' },
  { label: 'Pinterest', url: 'https://cz.pinterest.com/novaliterabooks/' },
];
const profileLabels = { en: 'Social profiles', cs: 'Sociální sítě', es: 'Redes sociales',
  fr: 'Réseaux sociaux', ru: 'Социальные сети' };
export const alternatesFor = suffix => Object.fromEntries(Object.keys(languages).map(lang => [lang, localPath(lang, suffix)]));

export function layout({ site, lang, t, path, alternates, title, description, main, schema,
  type = 'website', image, scripts = [], canonicalPath = path, localeNavigation = alternates }) {
  const base = fromRoot(path);
  const absolute = destination => escape(new URL(destination, site).href);
  const canonical = absolute(canonicalPath);
  const cover = image || 'assets/social.jpg';
  const brand = `<a class="brand" href="${base}${localPath(lang)}"><img src="${base}assets/logo.svg" width="38" height="38" alt=""><span>NOVALITERA</span></a>`;
  const localeLinks = Object.entries(languages).map(([code, name]) =>
    `<li><a href="${base}${localeNavigation[code] ?? localPath(code, 'journal/')}" lang="${code}" hreflang="${code}"${lang === code ? ' aria-current="page"' : ''}>${name}</a></li>`).join('');
  const breadcrumb = path ? { '@type': 'BreadcrumbList', '@id': absolute(path) + '#breadcrumbs',
    itemListElement: [{ '@type': 'ListItem', position: 1, name: 'NOVALITERA', item: absolute(localPath(lang)) },
      { '@type': 'ListItem', position: 2, name: title, item: absolute(path) }] } : undefined;
  const proof = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'Organization', '@id': `${site.href}#publisher`, name: 'NOVALITERA', url: site.href, slogan: 'Ideas without borders.', logo: new URL('assets/logo.svg', site).href, sameAs: profiles.map(profile => profile.url) },
      { '@type': 'WebSite', '@id': `${site.href}#website`, url: site.href, name: 'NOVALITERA', inLanguage: Object.keys(languages), publisher: { '@id': `${site.href}#publisher` } },
      schema,
      ...(breadcrumb ? [breadcrumb] : []),
    ],
  };

  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta name="p:domain_verify" content="ed3707717670325580739c5f1fde4f34">
<meta name="theme-color" content="#172C2E">
<title>${escape(title)}</title>
<meta name="description" content="${escape(description)}">
<link rel="canonical" href="${canonical}">
${Object.entries(alternates).map(([code, href]) => `<link rel="alternate" hreflang="${code}" href="${absolute(href)}">`).join('\n')}
${alternates.en !== undefined ? `<link rel="alternate" hreflang="x-default" href="${absolute(alternates.en)}">` : ''}
<link rel="alternate" type="application/rss+xml" title="Novalitera Journal" href="${base}${journalPath(lang)}rss.xml">
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="NOVALITERA">
<meta property="og:title" content="${escape(title)}">
<meta property="og:description" content="${escape(description)}">
<meta property="og:url" content="${canonical}">
<meta property="og:locale" content="${localeTags[lang]}">
${Object.keys(alternates).filter(code => code !== lang).map(code => `<meta property="og:locale:alternate" content="${localeTags[code]}">`).join('\n')}
<meta property="og:image" content="${absolute(cover)}">
${image ? '' : '<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">'}
<meta name="twitter:card" content="${image ? 'summary' : 'summary_large_image'}">
<link rel="icon" href="${base}assets/logo.svg" type="image/svg+xml">
<link rel="preload" href="${base}assets/fonts/serif.woff" as="font" type="font/woff" crossorigin>
<link rel="stylesheet" href="${base}assets/site.css">
<link rel="stylesheet" href="${base}assets/v2.css">
<script type="application/ld+json">${json(proof)}</script>
${scripts.map(script => `<script type="module" src="${base}assets/${script}"></script>`).join('')}
</head>
<body>
<a class="skip" href="#main">${t.skip}</a>
<header class="site-header">
  <div class="container header-inner">
    ${brand}
    <nav class="navigation" aria-label="NOVALITERA">
      <a href="${base}${localPath(lang, 'catalog/')}">${t.catalog}</a>
      <a href="${base}${localPath(lang)}#editions">${t.editions}</a>
      <a href="${base}${journalPath(lang)}">Journal</a>
      <a href="${base}${localPath(lang)}#about">${t.about}</a>
    </nav>
    <details class="locale">
      <summary aria-label="${t.language}">${icon('globe')} <span>${lang.toUpperCase()}</span>${icon('chevron')}</summary>
      <ul>${localeLinks}</ul>
    </details>
  </div>
</header>
<main id="main">
${main}
</main>
<footer class="site-footer">
  <div class="container footer-inner">
    <div>
      ${brand}<p>${t.footer}</p>
      <nav class="footer-social" aria-label="${profileLabels[lang]}">
        ${profiles.map(({ label, url, rel }) => `<a href="${url}"${rel ? ` rel="${rel}"` : ''}>${label}${icon('external')}</a>`).join('')}
      </nav>
    </div>
    <div class="privacy"><a href="${base}${localPath(lang, 'privacy/')}">${escape(privacy[lang].title)}</a></div>
  </div>
</footer>
</body>
</html>
`;
}
