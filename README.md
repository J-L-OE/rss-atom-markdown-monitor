# RSS, Atom & News Feed Monitor + Clean Article Extractor

High-volume, browserless RSS 2.0 & Atom feed monitor for **n8n, Make, AI agents, and podcast/news aggregation pipelines**.

## Features

* **RSS 2.0 + Atom:** Parses standard news feeds, blogs, changelogs, and podcast enclosures (`enclosureUrl`).
* **Smart Rolling Window & Keyword Filters:** Filter by `hoursBack`, `includeKeywords`, and `excludeKeywords` with automatic deduplication.
* **Optional Clean Article Extraction:** Fetches each article link and strips navigation/ads to return clean readable text + word count.

## Transparent Pay-Per-Event Pricing

| Event | Price | Trigger |
| :--- | :--- | :--- |
| `item-returned` | **$0.0005** ($0.50 / 1K items) | Charged per matching feed item returned |
| `article-extracted` | **$0.002** ($2.00 / 1K articles) | Optional add-on only when `extractArticleText` is enabled and article text is extracted |
