const site = process.env.SEO_SITE_URL || 'https://novalitera.github.io/';
const end = new Date();
end.setUTCDate(end.getUTCDate() - 3);
const start = new Date(end);
start.setUTCDate(start.getUTCDate() - 27);
const date = value => value.toISOString().slice(0, 10);
const payload = { startDate: date(start), endDate: date(end), rowLimit: 25000 };
const report = {};
const collect = async (label, run) => {
  try {
    report[label] = { status: 'available', data: await run() };
  } catch (error) {
    report[label] = { status: 'unavailable', ...(error.status && { httpStatus: error.status }) };
  }
};
async function request(url, options) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(20000), redirect: 'error' });
  if (!response.ok) throw Object.assign(new Error('Statistics request failed.'), { status: response.status });
  return response.json();
}
const googleToken = process.env.SEARCH_CONSOLE_ACCESS_TOKEN;
const bingKey = process.env.BING_WEBMASTER_API_KEY;
const property = process.env.SEARCH_CONSOLE_PROPERTY || site;
await Promise.all([
  collect('google', async () => {
    if (!googleToken) throw new Error();
    const headers = { Authorization: `Bearer ${googleToken}`, 'Content-Type': 'application/json' };
    const endpoint = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(property)}/searchAnalytics/query`;
    const query = dimensions => request(endpoint, { headers, method: 'POST', body: JSON.stringify({ ...payload, dimensions }) });
    const [totals, markets, pages, queries] = await Promise.all([query([]), query(['country']), query(['page']), query(['query'])]);
    const inspection = process.env.SEARCH_CONSOLE_INSPECT_URL;
    const index = inspection ? await request('https://searchconsole.googleapis.com/v1/urlInspection/index:inspect',
      { headers, method: 'POST', body: JSON.stringify({ siteUrl: property, inspectionUrl: inspection }) }) : null;
    return { totals, markets, pages, queries, index };
  }),
  collect('bing', async () => {
    if (!bingKey) throw new Error();
    const query = method => {
      const url = new URL(method, 'https://ssl.bing.com/webmaster/api.svc/json/');
      url.search = new URLSearchParams({ siteUrl: site, apikey: bingKey });
      return request(url);
    };
    const [pages, queries, crawl] = await Promise.all(['GetPageStats', 'GetQueryStats', 'GetCrawlStats'].map(query));
    return { pages, queries, crawl };
  }),
]);
console.log(JSON.stringify(report, null, 2));
