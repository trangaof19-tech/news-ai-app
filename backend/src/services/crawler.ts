import crypto from 'node:crypto';
import Parser from 'rss-parser';
import { db, getSettings } from '../db.js';
import { NewsSource, UserKeyword } from '../types.js';

const rssParser = new Parser({
  timeout: 12000,
  headers: {
    'User-Agent': 'NewsAI-Aggregator/1.0 (+https://github.com)',
    Accept: 'application/rss+xml, application/xml, text/xml, */*',
  },
});

interface RawItem {
  title: string;
  url: string;
  summary: string;
  publishedAt: string;
  score?: number;
}

function makeId(url: string): string {
  return crypto.createHash('sha256').update(url.trim().toLowerCase()).digest('hex').slice(0, 20);
}

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function safeIsoDate(input?: string | number | null): string {
  if (!input) return new Date().toISOString();
  const d = new Date(input);
  if (Number.isNaN(d.getTime())) return new Date().toISOString();
  return d.toISOString();
}

async function fetchRssSource(url: string, limit = 8): Promise<RawItem[]> {
  const feed = await rssParser.parseURL(url);
  const items = (feed.items || []).slice(0, limit);
  return items
    .filter((item) => item.title && item.link)
    .map((item) => ({
      title: stripHtml(item.title || '').slice(0, 240),
      url: (item.link || '').trim(),
      summary: stripHtml(item.contentSnippet || item.content || item.summary || '').slice(0, 600),
      publishedAt: safeIsoDate(item.isoDate || item.pubDate),
      score: 50,
    }));
}

async function fetchHackerNews(limit = 8): Promise<RawItem[]> {
  const res = await fetch('https://hacker-news.firebaseio.com/v0/topstories.json', {
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`HN status ${res.status}`);
  const ids = (await res.json()) as number[];
  const topIds = ids.slice(0, limit);

  const stories = await Promise.all(
    topIds.map(async (id) => {
      try {
        const r = await fetch(`https://hacker-news.firebaseio.com/v0/item/${id}.json`, {
          signal: AbortSignal.timeout(8000),
        });
        if (!r.ok) return null;
        return (await r.json()) as {
          id: number;
          title?: string;
          url?: string;
          score?: number;
          time?: number;
          descendants?: number;
        };
      } catch {
        return null;
      }
    }),
  );

  return stories
    .filter((s): s is NonNullable<typeof s> => Boolean(s && s.title))
    .map((s) => ({
      title: s.title || '',
      url: s.url || `https://news.ycombinator.com/item?id=${s.id}`,
      summary: `Hacker News thảo luận (${s.score ?? 0} điểm, ${s.descendants ?? 0} bình luận).`,
      publishedAt: safeIsoDate((s.time ?? Date.now() / 1000) * 1000),
      score: Math.min(100, 40 + (s.score ?? 0) / 10),
    }));
}

async function fetchGithubTrending(limit = 8): Promise<RawItem[]> {
  const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const url = `https://api.github.com/search/repositories?q=created:>${since}&sort=stars&order=desc&per_page=${limit}`;
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'NewsAI-Aggregator/1.0',
      Accept: 'application/vnd.github+json',
    },
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) throw new Error(`GitHub status ${res.status}`);
  const data = (await res.json()) as {
    items?: Array<{
      full_name: string;
      html_url: string;
      description: string | null;
      stargazers_count: number;
      language: string | null;
      pushed_at: string;
    }>;
  };

  return (data.items || []).map((repo) => ({
    title: `[GitHub] ${repo.full_name} (${repo.stargazers_count.toLocaleString()} ★)`,
    url: repo.html_url,
    summary: `${repo.description || 'Dự án mã nguồn mở đang lên xu hướng trên GitHub.'}${
      repo.language ? ` Ngôn ngữ: ${repo.language}.` : ''
    }`,
    publishedAt: safeIsoDate(repo.pushed_at),
    score: Math.min(100, 60 + repo.stargazers_count / 200),
  }));
}

async function fetchDevTo(url: string, limit = 8): Promise<RawItem[]> {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'NewsAI-Aggregator/1.0' },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Dev.to status ${res.status}`);
  const items = (await res.json()) as Array<{
    title: string;
    url: string;
    description: string;
    published_at: string;
    positive_reactions_count: number;
  }>;

  return items.slice(0, limit).map((a) => ({
    title: a.title,
    url: a.url,
    summary: a.description || 'Bài viết công nghệ nổi bật trên Dev.to.',
    publishedAt: safeIsoDate(a.published_at),
    score: Math.min(100, 45 + (a.positive_reactions_count ?? 0) / 5),
  }));
}

async function fetchBySource(source: NewsSource): Promise<RawItem[]> {
  switch (source.type) {
    case 'hackernews':
      return fetchHackerNews(8);
    case 'github_trending':
      return fetchGithubTrending(8);
    case 'devto':
      return fetchDevTo(source.url, 8);
    case 'rss':
    case 'google_news':
    default:
      return fetchRssSource(source.url, 8);
  }
}

export interface SyncResult {
  sourcesChecked: number;
  sourcesSucceeded: number;
  newArticles: number;
  errors: Array<{ sourceId: string; error: string }>;
}

export async function syncAllNews(): Promise<SyncResult> {
  const settings = getSettings();

  const enabledTopics = db
    .prepare(`SELECT id FROM topics WHERE enabled = 1`)
    .all() as Array<{ id: string }>;
  const enabledTopicIds = new Set(enabledTopics.map((t) => t.id));

  const sourceRows = db
    .prepare(`SELECT * FROM sources WHERE enabled = 1`)
    .all() as Array<{
    id: string;
    name: string;
    topic_id: string;
    region: 'VN' | 'INTL';
    type: NewsSource['type'];
    url: string;
    language: 'vi' | 'en';
    enabled: number;
  }>;

  const activeSources: NewsSource[] = sourceRows
    .map((r) => ({
      id: r.id,
      name: r.name,
      topicId: r.topic_id,
      region: r.region,
      type: r.type,
      url: r.url,
      language: r.language,
      enabled: Boolean(r.enabled),
    }))
    .filter((s) => {
      if (!enabledTopicIds.has(s.topicId)) return false;
      if (s.region === 'VN' && !settings.includeVN) return false;
      if (s.region === 'INTL' && !settings.includeINTL) return false;
      return true;
    });

  // Tự động tạo nguồn Google News động cho các từ khóa riêng của người dùng
  const keywordRows = db.prepare(`SELECT * FROM keywords`).all() as Array<{
    id: number;
    keyword: string;
    topic_id: string | null;
    created_at: string;
  }>;
  const userKeywords: UserKeyword[] = keywordRows.map((k) => ({
    id: k.id,
    keyword: k.keyword,
    topicId: k.topic_id,
    createdAt: k.created_at,
  }));

  for (const kw of userKeywords) {
    const encoded = encodeURIComponent(kw.keyword);
    activeSources.push({
      id: `kw-${kw.id}`,
      name: `Từ khóa: ${kw.keyword}`,
      topicId: kw.topicId || 'it',
      region: 'VN',
      type: 'google_news',
      url: `https://news.google.com/rss/search?q=${encoded}&hl=vi&gl=VN&ceid=VN:vi`,
      language: 'vi',
      enabled: true,
    });
  }

  const insertArticle = db.prepare(`
    INSERT OR IGNORE INTO articles (
      id, source_id, source_name, topic_id, region, language,
      original_title, translated_title, url, original_summary,
      ai_summary, ai_key_points, ai_tip, published_at, fetched_at,
      bookmarked, is_translated, score
    ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, NULL, '[]', NULL, ?, ?, 0, 0, ?)
  `);

  let newArticles = 0;
  let sourcesSucceeded = 0;
  const errors: Array<{ sourceId: string; error: string }> = [];

  // Chạy song song theo batch nhỏ để nhanh nhưng không bị rate-limit
  const BATCH_SIZE = 5;
  for (let i = 0; i < activeSources.length; i += BATCH_SIZE) {
    const batch = activeSources.slice(i, i + BATCH_SIZE);
    await Promise.all(
      batch.map(async (source) => {
        try {
          const items = await fetchBySource(source);
          sourcesSucceeded += 1;
          const now = new Date().toISOString();

          for (const item of items) {
            if (!item.url || !item.title) continue;
            const id = makeId(item.url);

            // Tăng điểm nếu tiêu đề hoặc tóm tắt khớp từ khóa riêng của người dùng
            let score = item.score ?? 50;
            const lowerText = `${item.title} ${item.summary}`.toLowerCase();
            for (const kw of userKeywords) {
              if (lowerText.includes(kw.keyword.toLowerCase())) {
                score += 25;
              }
            }

            const result = insertArticle.run(
              id,
              source.id,
              source.name,
              source.topicId,
              source.region,
              source.language,
              item.title,
              item.url,
              item.summary || item.title,
              item.publishedAt,
              now,
              score,
            );
            if (result.changes > 0) {
              newArticles += 1;
            }
          }
        } catch (err) {
          errors.push({
            sourceId: source.id,
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }),
    );
  }

  return {
    sourcesChecked: activeSources.length,
    sourcesSucceeded,
    newArticles,
    errors,
  };
}
