import { Actor, log } from 'apify';
import { extractCleanArticle, fetchFeedItems } from './rss.js';

async function safeCharge(eventName, count) {
  if (!count || count <= 0) return false;
  try {
    const res = await Actor.charge({ eventName, count });
    return Boolean(res?.eventChargeLimitReached);
  } catch (err) {
    log.debug(`Charge skipped (${eventName}): ${err.message}`);
    return false;
  }
}

await Actor.init();

const input = (await Actor.getInput()) ?? {};
const feedUrls = Array.isArray(input.feedUrls) ? input.feedUrls.filter(Boolean) : [];
const hoursBack = Math.max(1, Math.min(720, Number(input.hoursBack) || 48));
const includeKeywords = Array.isArray(input.includeKeywords) ? input.includeKeywords : [];
const excludeKeywords = Array.isArray(input.excludeKeywords) ? input.excludeKeywords : [];
const extractArticleText = Boolean(input.extractArticleText);
const maxItemsPerFeed = Math.max(1, Math.min(500, Number(input.maxItemsPerFeed) || 50));
const maxConcurrency = Math.max(1, Math.min(20, Number(input.maxConcurrency) || 5));

if (feedUrls.length === 0) {
  log.warning('No feedUrls provided.');
  await Actor.exit();
}

const allItems = [];
let idx = 0;

async function feedWorker() {
  while (idx < feedUrls.length) {
    const url = feedUrls[idx++];
    try {
      const items = await fetchFeedItems(url, {
        hoursBack,
        includeKeywords,
        excludeKeywords,
        maxItemsPerFeed,
      });
      allItems.push(...items);
    } catch (err) {
      log.warning(`Failed feed ${url}: ${err?.message || err}`);
    }
  }
}

await Promise.all(Array.from({ length: Math.min(maxConcurrency, feedUrls.length) }, () => feedWorker()));

const seen = new Set();
const unique = [];
for (const item of allItems) {
  const key = item.guid || item.link;
  if (!seen.has(key)) {
    seen.add(key);
    unique.push(item);
  }
}
unique.sort((a, b) => String(b.publishedAt || '').localeCompare(String(a.publishedAt || '')));

let extractedCount = 0;
if (extractArticleText && unique.length > 0) {
  let aIdx = 0;
  async function articleWorker() {
    while (aIdx < unique.length) {
      const row = unique[aIdx++];
      const ext = await extractCleanArticle(row.link);
      row.articleText = ext.articleText;
      row.articleWordCount = ext.articleWordCount;
      if (ext.articleText) extractedCount++;
    }
  }
  await Promise.all(Array.from({ length: Math.min(maxConcurrency, unique.length) }, () => articleWorker()));
}

if (unique.length > 0) {
  await Actor.pushData(unique);
  const stop = await safeCharge('item-returned', unique.length);
  if (!stop && extractArticleText && extractedCount > 0) {
    await safeCharge('article-extracted', extractedCount);
  }
}

log.info(`Done. Returned ${unique.length} feed item(s).`);
await Actor.exit();
