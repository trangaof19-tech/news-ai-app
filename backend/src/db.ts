import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';
import { AppSettings, NewsSource, Topic } from './types.js';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'news_ai.sqlite');
export const db = new DatabaseSync(DB_PATH);

export const DEFAULT_TOPICS: Topic[] = [
  {
    id: 'it',
    name: 'IT & Lập trình',
    icon: '💻',
    color: '#3B82F6',
    description: 'Tin công nghệ, phần mềm, hạ tầng, lập trình trong nước và quốc tế',
    enabled: true,
  },
  {
    id: 'github',
    name: 'GitHub & Open Source',
    icon: '🐙',
    color: '#6366F1',
    description: 'Dự án GitHub Trending, thư viện mã nguồn mở & công cụ mới cho dev',
    enabled: true,
  },
  {
    id: 'ai',
    name: 'AI & Công nghệ mới',
    icon: '🤖',
    color: '#8B5CF6',
    description: 'Mô hình AI mới, LLM, Agent, nghiên cứu và ứng dụng AI nổi bật',
    enabled: true,
  },
  {
    id: 'ai_tips',
    name: 'Mẹo hay về AI',
    icon: '✨',
    color: '#EC4899',
    description: 'Prompt thực chiến, thủ thuật dùng AI, công cụ tăng hiệu suất hằng ngày',
    enabled: true,
  },
  {
    id: 'economy',
    name: 'Kinh tế',
    icon: '📈',
    color: '#10B981',
    description: 'Kinh tế vĩ mô, doanh nghiệp, thị trường tài chính VN và thế giới',
    enabled: true,
  },
  {
    id: 'tax',
    name: 'Thuế',
    icon: '🧾',
    color: '#F59E0B',
    description: 'Chính sách thuế, thông tư/nghị định mới, hóa đơn điện tử, quyết toán thuế',
    enabled: true,
  },
  {
    id: 'audit',
    name: 'Kiểm toán & KTNN',
    icon: '🔍',
    color: '#0EA5E9',
    description: 'Kiểm toán Nhà nước, kinh nghiệm kiểm toán, phát hiện và quản lý tài chính công',
    enabled: true,
  },
  {
    id: 'budget',
    name: 'Ngân sách',
    icon: '🏛️',
    color: '#EF4444',
    description: 'Ngân sách nhà nước, đầu tư công, thu chi tài chính công và chính sách tài khóa',
    enabled: true,
  },
];

function googleNewsRss(query: string, lang: 'vi' | 'en'): string {
  const encoded = encodeURIComponent(query);
  if (lang === 'vi') {
    return `https://news.google.com/rss/search?q=${encoded}&hl=vi&gl=VN&ceid=VN:vi`;
  }
  return `https://news.google.com/rss/search?q=${encoded}&hl=en-US&gl=US&ceid=US:en`;
}

export const DEFAULT_SOURCES: NewsSource[] = [
  // 1. IT & Lập trình
  {
    id: 'vnexpress-sohoa',
    name: 'VnExpress Số hóa',
    topicId: 'it',
    region: 'VN',
    type: 'rss',
    url: 'https://vnexpress.net/rss/so-hoa.rss',
    language: 'vi',
    enabled: true,
  },
  {
    id: 'tinhte-rss',
    name: 'Tinh tế',
    topicId: 'it',
    region: 'VN',
    type: 'rss',
    url: 'https://tinhte.vn/rss',
    language: 'vi',
    enabled: true,
  },
  {
    id: 'hackernews-top',
    name: 'Hacker News',
    topicId: 'it',
    region: 'INTL',
    type: 'hackernews',
    url: 'https://hacker-news.firebaseio.com/v0/topstories.json',
    language: 'en',
    enabled: true,
  },
  {
    id: 'techcrunch-rss',
    name: 'TechCrunch',
    topicId: 'it',
    region: 'INTL',
    type: 'rss',
    url: 'https://techcrunch.com/feed/',
    language: 'en',
    enabled: true,
  },
  {
    id: 'theverge-rss',
    name: 'The Verge',
    topicId: 'it',
    region: 'INTL',
    type: 'rss',
    url: 'https://www.theverge.com/rss/index.xml',
    language: 'en',
    enabled: true,
  },

  // 2. GitHub & Open Source
  {
    id: 'github-trending',
    name: 'GitHub Trending',
    topicId: 'github',
    region: 'INTL',
    type: 'github_trending',
    url: 'https://api.github.com/search/repositories?q=created:>2025-01-01&sort=stars&order=desc&per_page=10',
    language: 'en',
    enabled: true,
  },
  {
    id: 'devto-opensource',
    name: 'Dev.to (Open Source)',
    topicId: 'github',
    region: 'INTL',
    type: 'devto',
    url: 'https://dev.to/api/articles?tag=opensource&top=7&per_page=8',
    language: 'en',
    enabled: true,
  },
  {
    id: 'gnews-github-vi',
    name: 'Tin GitHub & Open Source (VN)',
    topicId: 'github',
    region: 'VN',
    type: 'google_news',
    url: googleNewsRss('GitHub OR "mã nguồn mở" lập trình', 'vi'),
    language: 'vi',
    enabled: true,
  },

  // 3. AI & Công nghệ mới
  {
    id: 'gnews-ai-vi',
    name: 'Tin AI Việt Nam',
    topicId: 'ai',
    region: 'VN',
    type: 'google_news',
    url: googleNewsRss('"trí tuệ nhân tạo" OR AI công nghệ mới', 'vi'),
    language: 'vi',
    enabled: true,
  },
  {
    id: 'gnews-ai-en',
    name: 'AI News Global',
    topicId: 'ai',
    region: 'INTL',
    type: 'google_news',
    url: googleNewsRss('artificial intelligence LLM OpenAI Gemini Anthropic', 'en'),
    language: 'en',
    enabled: true,
  },
  {
    id: 'huggingface-blog',
    name: 'Hugging Face Blog',
    topicId: 'ai',
    region: 'INTL',
    type: 'rss',
    url: 'https://huggingface.co/blog/feed.xml',
    language: 'en',
    enabled: true,
  },

  // 4. Mẹo hay về AI
  {
    id: 'devto-ai-tips',
    name: 'Dev.to AI & Productivity',
    topicId: 'ai_tips',
    region: 'INTL',
    type: 'devto',
    url: 'https://dev.to/api/articles?tag=ai&top=7&per_page=8',
    language: 'en',
    enabled: true,
  },
  {
    id: 'gnews-ai-tips-en',
    name: 'AI Tips & Prompting (Global)',
    topicId: 'ai_tips',
    region: 'INTL',
    type: 'google_news',
    url: googleNewsRss('"AI tips" OR "prompt engineering" OR "AI tools" productivity', 'en'),
    language: 'en',
    enabled: true,
  },
  {
    id: 'gnews-ai-tips-vi',
    name: 'Mẹo dùng AI & Công cụ AI (VN)',
    topicId: 'ai_tips',
    region: 'VN',
    type: 'google_news',
    url: googleNewsRss('"mẹo dùng AI" OR "công cụ AI" OR "cách dùng ChatGPT" OR "cách dùng Gemini"', 'vi'),
    language: 'vi',
    enabled: true,
  },

  // 5. Kinh tế
  {
    id: 'vnexpress-kinhdoanh',
    name: 'VnExpress Kinh doanh',
    topicId: 'economy',
    region: 'VN',
    type: 'rss',
    url: 'https://vnexpress.net/rss/kinh-doanh.rss',
    language: 'vi',
    enabled: true,
  },
  {
    id: 'cafef-kinhte',
    name: 'CafeF Kinh tế',
    topicId: 'economy',
    region: 'VN',
    type: 'rss',
    url: 'https://cafef.vn/vi-mo-dau-tu.rss',
    language: 'vi',
    enabled: true,
  },
  {
    id: 'cnbc-economy',
    name: 'CNBC Economy',
    topicId: 'economy',
    region: 'INTL',
    type: 'rss',
    url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=20910258',
    language: 'en',
    enabled: true,
  },

  // 6. Thuế
  {
    id: 'gnews-thue-vi',
    name: 'Chính sách Thuế & Tổng cục Thuế',
    topicId: 'tax',
    region: 'VN',
    type: 'google_news',
    url: googleNewsRss('"Tổng cục Thuế" OR "chính sách thuế" OR "quyết toán thuế" OR "hóa đơn điện tử"', 'vi'),
    language: 'vi',
    enabled: true,
  },
  {
    id: 'gnews-thue-intl',
    name: 'Global Tax Policy (OECD)',
    topicId: 'tax',
    region: 'INTL',
    type: 'google_news',
    url: googleNewsRss('global tax policy OECD digital tax', 'en'),
    language: 'en',
    enabled: true,
  },

  // 7. Kiểm toán & Kinh nghiệm Kiểm toán Nhà nước
  {
    id: 'gnews-ktnn-vi',
    name: 'Kiểm toán Nhà nước (KTNN)',
    topicId: 'audit',
    region: 'VN',
    type: 'google_news',
    url: googleNewsRss('"Kiểm toán Nhà nước" OR "kinh nghiệm kiểm toán" OR "kiểm toán công"', 'vi'),
    language: 'vi',
    enabled: true,
  },
  {
    id: 'gnews-audit-intl',
    name: 'Public Audit & INTOSAI',
    topicId: 'audit',
    region: 'INTL',
    type: 'google_news',
    url: googleNewsRss('INTOSAI OR "supreme audit institution" OR "public sector audit"', 'en'),
    language: 'en',
    enabled: true,
  },

  // 8. Ngân sách & Tài chính công
  {
    id: 'gnews-ngansach-vi',
    name: 'Ngân sách Nhà nước & Đầu tư công',
    topicId: 'budget',
    region: 'VN',
    type: 'google_news',
    url: googleNewsRss('"ngân sách nhà nước" OR "đầu tư công" OR "Bộ Tài chính" thu chi ngân sách', 'vi'),
    language: 'vi',
    enabled: true,
  },
  {
    id: 'gnews-budget-intl',
    name: 'Public Finance & Fiscal Policy',
    topicId: 'budget',
    region: 'INTL',
    type: 'google_news',
    url: googleNewsRss('"public finance" OR "fiscal policy" IMF government budget', 'en'),
    language: 'en',
    enabled: true,
  },
];

export const DEFAULT_SETTINGS: AppSettings = {
  digestTimes: ['07:30', '12:30', '20:30'],
  includeVN: true,
  includeINTL: true,
  autoTranslate: true,
  pushEnabled: true,
};

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS topics (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      icon TEXT NOT NULL,
      color TEXT NOT NULL,
      description TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS sources (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      topic_id TEXT NOT NULL,
      region TEXT NOT NULL,
      type TEXT NOT NULL,
      url TEXT NOT NULL,
      language TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      is_custom INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS articles (
      id TEXT PRIMARY KEY,
      source_id TEXT NOT NULL,
      source_name TEXT NOT NULL,
      topic_id TEXT NOT NULL,
      region TEXT NOT NULL,
      language TEXT NOT NULL,
      original_title TEXT NOT NULL,
      translated_title TEXT,
      url TEXT UNIQUE NOT NULL,
      original_summary TEXT NOT NULL,
      ai_summary TEXT,
      ai_key_points TEXT NOT NULL DEFAULT '[]',
      ai_tip TEXT,
      published_at TEXT NOT NULL,
      fetched_at TEXT NOT NULL,
      bookmarked INTEGER NOT NULL DEFAULT 0,
      is_translated INTEGER NOT NULL DEFAULT 0,
      score REAL NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS digests (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      period TEXT NOT NULL,
      content_markdown TEXT NOT NULL,
      highlights TEXT NOT NULL DEFAULT '[]',
      article_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS keywords (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      keyword TEXT UNIQUE NOT NULL,
      topic_id TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS push_tokens (
      token TEXT PRIMARY KEY,
      platform TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_articles_topic ON articles(topic_id);
    CREATE INDEX IF NOT EXISTS idx_articles_published ON articles(published_at DESC);
  `);

  const insertTopic = db.prepare(`
    INSERT OR IGNORE INTO topics (id, name, icon, color, description, enabled)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  for (const t of DEFAULT_TOPICS) {
    insertTopic.run(t.id, t.name, t.icon, t.color, t.description, t.enabled ? 1 : 0);
  }

  const insertSource = db.prepare(`
    INSERT OR IGNORE INTO sources (id, name, topic_id, region, type, url, language, enabled, is_custom)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)
  `);
  for (const s of DEFAULT_SOURCES) {
    insertSource.run(s.id, s.name, s.topicId, s.region, s.type, s.url, s.language, s.enabled ? 1 : 0);
  }

  const insertSetting = db.prepare(`INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)`);
  insertSetting.run('app_settings', JSON.stringify(DEFAULT_SETTINGS));
}

export function getSettings(): AppSettings {
  const row = db.prepare(`SELECT value FROM settings WHERE key = 'app_settings'`).get() as { value: string } | undefined;
  if (!row) return DEFAULT_SETTINGS;
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(row.value) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(partial: Partial<AppSettings>): AppSettings {
  const current = getSettings();
  const next = { ...current, ...partial };
  db.prepare(`INSERT OR REPLACE INTO settings (key, value) VALUES ('app_settings', ?)`).run(JSON.stringify(next));
  return next;
}
