import * as cheerio from 'cheerio';

const USER_AGENT = 'Mozilla/5.0 (compatible; RssAtomMarkdownMonitor/1.0; +https://apify.com)';

function stripHtml(html) {
  if (!html) return '';
  return cheerio.load(String(html)).text().replace(/\s+/g, ' ').trim();
}

function parseDateIso(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  const ms = Date.parse(s);
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
}

export function parseFeedXml(xml, feedUrl, options = {}) {
  const {
    hoursBack = 48,
    includeKeywords = [],
    excludeKeywords = [],
    maxItemsPerFeed = 50,
    nowMs = Date.now(),
  } = options;

  const $ = cheerio.load(xml || '', { xmlMode: true });
  const cutoffMs = nowMs - Math.max(1, hoursBack) * 3600 * 1000;
  const inc = (includeKeywords || []).map((k) => String(k).trim().toLowerCase()).filter(Boolean);
  const exc = (excludeKeywords || []).map((k) => String(k).trim().toLowerCase()).filter(Boolean);

  const isAtom = $('feed > entry').length > 0 && $('channel > item').length === 0;
  const feedTitle = isAtom
    ? $('feed > title').first().text().trim() || feedUrl
    : $('channel > title').first().text().trim() || feedUrl;

  const rawItems = [];

  if (isAtom) {
    $('feed > entry').each((_, el) => {
      const $el = $(el);
      const title = $el.find('title').first().text().replace(/\s+/g, ' ').trim();
      const altLink = $el.find('link[rel="alternate"]').attr('href') || $el.find('link').first().attr('href') || '';
      const guid = $el.find('id').first().text().trim() || altLink;
      const publishedAt =
        parseDateIso($el.find('published').first().text()) ||
        parseDateIso($el.find('updated').first().text());
      const author = $el.find('author > name').first().text().trim() || null;
      const rawSummary = $el.find('summary').first().text() || $el.find('content').first().text() || '';
      const summary = stripHtml(rawSummary).slice(0, 800) || null;
      const categories = $el.find('category').map((__, c) => $(c).attr('term') || $(c).text()).get().filter(Boolean);
      const enclosureUrl = $el.find('link[rel="enclosure"]').attr('href') || null;
      rawItems.push({ feedUrl, feedTitle, guid, title, link: altLink.trim(), author, publishedAt, categories, summary, enclosureUrl });
    });
  } else {
    $('item').each((_, el) => {
      const $el = $(el);
      const title = $el.find('title').first().text().replace(/\s+/g, ' ').trim();
      const link = $el.find('link').first().text().trim() || $el.find('guid').first().text().trim();
      const guid = $el.find('guid').first().text().trim() || link;
      const publishedAt =
        parseDateIso($el.find('pubDate').first().text()) ||
        parseDateIso($el.find('dc\\:date, date').first().text());
      const author =
        $el.find('dc\\:creator, creator').first().text().trim() ||
        $el.find('author').first().text().trim() ||
        null;
      const rawSummary =
        $el.find('description').first().text() ||
        $el.find('content\\:encoded, encoded').first().text() ||
        '';
      const summary = stripHtml(rawSummary).slice(0, 800) || null;
      const categories = $el.find('category').map((__, c) => $(c).text().trim()).get().filter(Boolean);
      const enclosureUrl = $el.find('enclosure').attr('url') || null;
      rawItems.push({ feedUrl, feedTitle, guid, title, link, author, publishedAt, categories, summary, enclosureUrl });
    });
  }

  const filtered = rawItems.filter((item) => {
    if (!item.title || !item.link) return false;
    if (item.publishedAt && Date.parse(item.publishedAt) < cutoffMs) return false;
    const hay = `${item.title} ${item.summary || ''} ${item.categories.join(' ')}`.toLowerCase();
    if (inc.length > 0 && !inc.some((k) => hay.includes(k))) return false;
    if (exc.length > 0 && exc.some((k) => hay.includes(k))) return false;
    return true;
  });

  filtered.sort((a, b) => String(b.publishedAt || '').localeCompare(String(a.publishedAt || '')));
  return filtered.slice(0, maxItemsPerFeed);
}

export async function fetchFeedItems(feedUrl, options = {}, timeoutMs = 15000) {
  const res = await fetch(feedUrl, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml' },
    redirect: 'follow',
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`Feed HTTP ${res.status} for ${feedUrl}`);
  const xml = await res.text();
  return parseFeedXml(xml, feedUrl, options);
}

export async function extractCleanArticle(url, timeoutMs = 12000) {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml' },
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return { articleText: null, articleWordCount: 0 };
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('text/html') && !ct.includes('application/xhtml')) {
      return { articleText: null, articleWordCount: 0 };
    }
    const html = await res.text();
    const $ = cheerio.load(html);
    $('script, style, noscript, svg, nav, header, footer, aside').remove();
    const container = $('article').first().length ? $('article').first() : $('main').first().length ? $('main').first() : $('body');
    const text = container.text().replace(/\s+/g, ' ').trim();
    const words = text ? text.split(/\s+/).length : 0;
    return {
      articleText: text.slice(0, 4000) || null,
      articleWordCount: words,
    };
  } catch {
    return { articleText: null, articleWordCount: 0 };
  }
}
