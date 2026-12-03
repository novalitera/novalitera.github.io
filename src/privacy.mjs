import { escape } from './markup.mjs';

export const privacy = {
  en: {
    title: 'Privacy Policy',
    sections: [
      ['Website', 'NOVALITERA publishes this website on GitHub Pages. The site has no visitor accounts, advertising cookies or analytics scripts. GitHub processes web requests and may log IP addresses and related technical information for security. Links to Google Play Books and social networks are subject to those services’ privacy policies.'],
      ['Pinterest integration', 'NOVALITERA uses the Pinterest API to verify its publishing account and public board and to publish book and publisher Pins. The integration uses the account name, board and Pin identifiers, and the media, captions and links that NOVALITERA submits for publication. It does not collect data about followers, visitors or other Pinterest users. The access token is stored in a restricted GitHub Actions secret. Access can be revoked in the connected Pinterest account settings.'],
      ['Contact and privacy requests', 'For questions, access, correction or deletion requests concerning information NOVALITERA handles, email'],
    ],
  },
  cs: {
    title: 'Zásady ochrany osobních údajů',
    sections: [
      ['Web', 'NOVALITERA provozuje tento web na GitHub Pages. Web nepoužívá návštěvnické účty, reklamní cookies ani analytické skripty. GitHub zpracovává požadavky a může z bezpečnostních důvodů zaznamenávat IP adresy a související technické údaje. Na externí odkazy do Knih Google Play a na sociální sítě se vztahují zásady daných služeb.'],
      ['Připojení Pinterestu', 'NOVALITERA používá API Pinterestu k ověření vlastního účtu a veřejné nástěnky a ke zveřejňování Pinů o knihách a nakladatelství. Integrace pracuje s názvem účtu, identifikátory nástěnky a Pinů a s obrázky, popisky a odkazy, které NOVALITERA předává ke zveřejnění. Neshromažďuje údaje o sledujících, návštěvnících ani dalších uživatelích Pinterestu. Přístupový token je uložen v omezeném úložišti tajných údajů GitHub Actions. Přístup lze odvolat v nastavení připojeného účtu Pinterest.'],
      ['Kontakt a žádosti', 'Dotazy a žádosti o přístup, opravu nebo výmaz údajů, které NOVALITERA zpracovává, posílejte na'],
    ],
  },
  es: {
    title: 'Política de privacidad',
    sections: [
      ['Sitio web', 'NOVALITERA aloja este sitio en GitHub Pages. El sitio no utiliza cuentas de visitantes, cookies publicitarias ni scripts de analítica. GitHub procesa las solicitudes y puede registrar direcciones IP y datos técnicos por motivos de seguridad. Las políticas de los servicios externos se aplican a los enlaces a Google Play Libros y a redes sociales.'],
      ['Integración con Pinterest', 'NOVALITERA usa la API de Pinterest para verificar su cuenta y tablero público y publicar Pines de libros y de la editorial. La integración usa el nombre de la cuenta, los identificadores del tablero y de los Pines, y las imágenes, textos y enlaces enviados para publicación. No recoge datos de seguidores, visitantes u otros usuarios. El token se guarda como secreto restringido de GitHub Actions. El acceso puede revocarse en los ajustes de la cuenta de Pinterest conectada.'],
      ['Contacto y solicitudes', 'Para preguntas o solicitudes de acceso, rectificación o supresión de datos tratados por NOVALITERA, escriba a'],
    ],
  },
  fr: {
    title: 'Politique de confidentialité',
    sections: [
      ['Site web', 'NOVALITERA publie ce site sur GitHub Pages. Le site ne comporte ni comptes visiteurs, ni cookies publicitaires, ni scripts de mesure d’audience. GitHub traite les requêtes et peut journaliser les adresses IP et les données techniques connexes pour la sécurité. Les politiques des services externes s’appliquent aux liens vers Google Play Livres et les réseaux sociaux.'],
      ['Intégration Pinterest', 'NOVALITERA utilise l’API Pinterest pour vérifier son compte et son tableau public et pour publier des Épingles sur ses livres et son activité d’édition. L’intégration utilise le nom du compte, les identifiants du tableau et des Épingles, ainsi que les images, textes et liens transmis pour publication. Elle ne collecte pas de données sur les abonnés, les visiteurs ou les autres utilisateurs. Le jeton est conservé dans un secret GitHub Actions à accès restreint. L’accès peut être révoqué dans les paramètres du compte Pinterest connecté.'],
      ['Contact et demandes', 'Pour toute question ou demande d’accès, de rectification ou de suppression relative aux données traitées par NOVALITERA, écrivez à'],
    ],
  },
  ru: {
    title: 'Политика конфиденциальности',
    sections: [
      ['Сайт', 'NOVALITERA размещает этот сайт на GitHub Pages. На сайте нет учётных записей посетителей, рекламных файлов cookie и скриптов аналитики. GitHub обрабатывает запросы и может регистрировать IP-адреса и технические данные в целях безопасности. Для внешних ссылок на Google Play Книги и социальные сети действуют правила этих сервисов.'],
      ['Интеграция с Pinterest', 'NOVALITERA использует API Pinterest для проверки своего аккаунта и общедоступной доски, а также для публикации пинов о книгах и издательстве. Интеграция использует имя аккаунта, идентификаторы доски и пинов, изображения, тексты и ссылки, передаваемые для публикации. Она не собирает данные о подписчиках, посетителях и других пользователях Pinterest. Токен хранится в GitHub Actions как секрет с ограниченным доступом. Доступ можно отозвать в настройках подключённого аккаунта Pinterest.'],
      ['Контакты и запросы', 'Вопросы и запросы на доступ, исправление или удаление данных, которые обрабатывает NOVALITERA, направляйте по адресу'],
    ],
  },
};

export function privacyPage(lang) {
  const { title, sections } = privacy[lang];
  const email = 'novalitera.books@gmail.com';
  return `<article class="container article-page">
    <header class="page-heading reading-column"><h1>${escape(title)}</h1></header>
    <div class="reading-column markdown">
      ${sections.map(([heading, paragraph], index) => `<section><h2>${escape(heading)}</h2>
        <p>${escape(paragraph)}${index === sections.length - 1 ? ` <a href="mailto:${email}">${email}</a>.` : ''}</p></section>`).join('')}
    </div>
  </article>`;
}
