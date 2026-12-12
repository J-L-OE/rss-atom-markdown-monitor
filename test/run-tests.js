import assert from 'node:assert/strict';
import { fetchFeedItems, parseFeedXml } from '../src/rss.js';

function runUnitTests() {
  console.log('--- Running Bet 8 Unit Tests ---');

  const nowMs = Date.parse('2026-12-12T12:00:00Z');
  const rssXml = `<?xml version="1.0"?>
  <rss version="2.0"><channel><title>Tech Feed</title>
    <item>
      <title>New AI Agent Framework</title>
      <link>https://example.com/ai-agent</link>
      <pubDate>Sat, 12 Dec 2026 08:00:00 GMT</pubDate>
      <description><![CDATA[<p>Open-source <b>MCP</b> framework.</p>]]></description>
      <category>AI</category>
    </item>
    <item>
      <title>Sponsored Ad Post</title>
      <link>https://example.com/ad</link>
      <pubDate>Sat, 12 Dec 2026 09:00:00 GMT</pubDate>
    </item>
    <item>
      <title>Old Post</title>
      <link>https://example.com/old</link>
      <pubDate>Mon, 01 Dec 2026 09:00:00 GMT</pubDate>
    </item>
  </channel></rss>`;

  const rssItems = parseFeedXml(rssXml, 'https://example.com/rss', {
    hoursBack: 48,
    includeKeywords: ['agent'],
    excludeKeywords: ['sponsored'],
    nowMs,
  });
  assert.equal(rssItems.length, 1);
  assert.equal(rssItems[0].title, 'New AI Agent Framework');
  assert.equal(rssItems[0].summary, 'Open-source MCP framework.');

  const atomXml = `<?xml version="1.0"?>
  <feed xmlns="http://www.w3.org/2005/Atom"><title>Release Notes</title>
    <entry>
      <title>v2.0 Released</title>
      <link rel="alternate" href="https://example.com/v2"/>
      <id>urn:uuid:v2</id>
      <updated>2026-12-12T10:00:00Z</updated>
      <summary>Major performance upgrade.</summary>
    </entry>
  </feed>`;
  const atomItems = parseFeedXml(atomXml, 'https://example.com/atom', { hoursBack: 48, nowMs });
  assert.equal(atomItems.length, 1);
  assert.equal(atomItems[0].link, 'https://example.com/v2');

  console.log('Bet 8 unit tests passed!');
}

async function runLiveTests() {
  console.log('\n--- Running Bet 8 Live RSS Feed Test (Hacker News Frontpage) ---');
  const items = await fetchFeedItems('https://hnrss.org/frontpage', { hoursBack: 72, maxItemsPerFeed: 3 });
  assert.ok(items.length > 0, 'Expected live HN RSS items');
  assert.ok(items[0].title && items[0].link);
  console.log('Sample HN item:', JSON.stringify(items[0], null, 2));
  console.log('Live integration tests passed!');
}

runUnitTests();
await runLiveTests();
