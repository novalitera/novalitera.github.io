# NOVALITERA SEO Engine 2.0

## Výchozí stav a výsledek

| Metrika | Původní web | Nové sestavení |
| --- | ---: | ---: |
| Evidovaná jazyková vydání | 30 | 30 |
| Existující adresy detailů | 150 | 150 |
| Primární detaily v sitemapě | 150 | 30 |
| Adresy v sitemapě celkem | 175 | 60 |
| Samostatné stránky jazykových sérií | 0 | 5 |
| Publikované jazykové verze článků | 5 | 5 |

Výchozí stav vychází z hlavní větve a sestaveného HTML. Poslední zaznamenané
produkční nasazení proběhlo úspěšně. Přímý HTTP požadavek na produkční
doménu v prostředí vrátil 403, takže veřejný stav indexace nelze z tohoto
ověření odvodit. Pro změny je určena samostatná větev a kontrola před nasazením.

## Knihy a jazyky

`src/book-seo.json` eviduje šest trvalých `workId`, jazykové edice a lokální
redakční texty. Vazby mezi svazky vycházejí z evidovaných názvů, autora,
pořadí v sériích a anotací Google Play Books. Identifikátor vydání je
původní ID katalogu. Záznamy o překladech jsou explicitní a ověřují se proti
katalogu při sestavení. Nové knihy dostávají primární adresu automaticky,
při chybějícím či nepodporovaném jazyce použijí anglické rozhraní. Překlady
se propojí po přidání ověřené mapy díla.

Všechna dosavadní URL se dále generují jako HTML. Varianty rozhraní jiného
jazyka mají canonical na vydání ve skutečném jazyce a zůstávají mimo
sitemapu. Primární stránky mají reciproční `hreflang` mezi skutečnými
vydáními. Anglické vydání slouží jako `x-default` tam, kde existuje.
Jazykový přepínač zachovává identitu vybrané knihy. Odkazy přímo na překlady
jsou uvedené zvlášť v detailu.

Datem `updatedOn` označujte pouze významné zveřejněné změny redakčního
obsahu. Journal používá `updatedOn` nebo `publishedOn`. U stránek bez
spolehlivého data zůstává `lastmod` prázdné. Údaje z Google Play vedou
na konkrétní vydání. Při absentujícím bibliografickém zdroji pro citaci,
ISBN nebo cenu se daný údaj vynechává. Edice se generuje až po přiřazení
skutečné knihy daného jazyka v katalogu. Aktuální katalog přiřazené edice nemá.

JSON-LD propojuje vydání, díla, sérii, vydavatele a články pomocí stabilních
identifikátorů. Způsobilost pro rozšířené výsledky závisí na pravidlech dané
vyhledávací služby a ověřuje se samostatně v jejím nástroji.

## Journal

`content/journal/editorial-plan.json` obsahuje 18 návrhů a 90 lokalizovaných
konceptů s vazbou na knihy a příbuzné náměty. Kalendář používá 14denní odstup
od schválení plánu. Redaktor vybere námět, doplní zdroje, rozpracuje text v
Markdownu, ověří oprávnění k případným ukázkám a teprve při schválení změní
stav na `published` pro konkrétní jazyk a datum vydání. Sestavení zahrne
pouze schválené články, jejichž datum v časové zóně Europe/Prague nastalo.
Na den vydání spusťte nasazení z hlavní větve. Soubor plánu je mimo
výstup webu. Volitelné pole `cluster` seskupuje publikované články v přehledu.

## Kontroly a provoz

```sh
npm ci
npm test
npm run build
npm run seo:audit
npm run seo:stats
```

Audit zapisuje `seo-report/index.html`, `report.json` a obsahový manifest.
Kontroluje primární adresy, reciprocitu, strukturu základních JSON-LD entit,
sitemapu, interní odkazy a obrázky. Chyby zastaví nasazení. Report je
artefaktem Actions. Poznámky k neaktuálním bibliografickým údajům jsou
varování. Terénní Core Web Vitals vyžadují reálná měření návštěvnosti.
Search Console a Bing mají po nasazení používat
`https://novalitera.github.io/sitemap.xml`. Zachované ověřovací soubory
se kopírují z kořene repozitáře. `robots.txt` dovoluje procházení veřejných
stránek vyhledávacím robotům. Například OAI-SearchBot slouží
vyhledávání a GPTBot trénování. Přístup lze řídit pro každý typ samostatně. Přístup trénovacích robotů je samostatné
redakční rozhodnutí a toto vydání aktuální politiku nemění.

### IndexNow

V produkčním repozitáři nastavte veřejnou proměnnou `INDEXNOW_KEY` s
náhodnou hodnotou o délce 8 až 128 znaků z množiny A–Z, a–z, 0–9 a pomlčky.
`INDEXNOW_ENABLED=true` aktivuje generování ověřovacího souboru v kořeni
webu a odesílání po úspěšném produkčním nasazení. Soukromé pracovní
přístupové údaje do tohoto souboru nepatří. První běh odešle kanonické
stránky. Další porovnávají titulky, popisy, jazykové vazby a hlavní obsah.
Potvrzené adresy se uchovávají v artefaktu 90 dní. Pokud záznam vyprší,
následující běh vytvoří nový výchozí stav. HTTP 200 a 202 potvrzují přijetí
oznámení. HTTP 429 a dočasné chyby mají omezené opakování. Běh respektuje
serverem požadovaný delší odstup a ponechává nepotvrzené adresy k novému
pokusu. Používá se oficiální endpoint IndexNow. Pro Google slouží sitemap.

### Volitelné statistiky

`npm run seo:stats` čte krátkodobý OAuth token s přístupem pro čtení
Search Console z `SEARCH_CONSOLE_ACCESS_TOKEN` a klíč Bing z
`BING_WEBMASTER_API_KEY`. Pro jinou vlastnost nastavte
`SEARCH_CONSOLE_PROPERTY` a `SEO_SITE_URL`. Volitelná proměnná
`SEARCH_CONSOLE_INSPECT_URL` zkontroluje stav jedné URL. Výstup JSON
pracuje s daty služeb, slouží k internímu vyhodnocení a při nepřítomnosti
oprávnění uvádí stav `unavailable`. Pro rozpad podle jazyka a typu
obsahu lze párovat URL z API s kanonickými cestami z auditu. Data zemí v
Search Console vyjadřují trh návštěvníka. Jazyk publikace plyne z údajů webu.

### Ověření změny

Lokální audit evidoval 180 stránek, 60 kanonických URL, 30 knih a žádnou
kritickou chybu. Sitemap byla načtena jako XML. Chromium prošlo 18 kontrol
na šířkách 375 a 1280 px pro úvodní stránky všech jazyků a vybrané detaily,
sérii a článek. Kontroly pokryly hlavní nadpis, vodorovné přetékání
a načtené obrázky. Jde o kontrolu sestavení, nikoli měření z návštěvnosti.

Produkční workflow má aktivní výchozí nastavení IndexNow a veřejný ověřovací
klíč. Pokud je třeba odesílání pozastavit, nastavte `INDEXNOW_ENABLED=false`.
Proměnná `INDEXNOW_KEY` může přepsat výchozí veřejný klíč. Testy a pull requesty
IndexNow neodesílají.
