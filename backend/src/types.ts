export type Region = 'VN' | 'INTL';

export type SourceType = 'rss' | 'hackernews' | 'github_trending' | 'devto' | 'google_news';

export interface Topic {
  id: string;
  name: string;
  icon: string;
  color: string;
  description: string;
  enabled: boolean;
}

export interface NewsSource {
  id: string;
  name: string;
  topicId: string;
  region: Region;
  type: SourceType;
  url: string;
  language: 'vi' | 'en';
  enabled: boolean;
  isCustom?: boolean;
}

export interface Article {
  id: string;
  sourceId: string;
  sourceName: string;
  topicId: string;
  region: Region;
  language: 'vi' | 'en';
  originalTitle: string;
  translatedTitle: string | null;
  url: string;
  originalSummary: string;
  aiSummary: string | null;
  aiKeyPoints: string[];
  aiTip: string | null;
  publishedAt: string;
  fetchedAt: string;
  bookmarked: boolean;
  isTranslated: boolean;
  score: number;
}

export interface Digest {
  id: string;
  title: string;
  period: string;
  contentMarkdown: string;
  highlights: {
    topicId: string;
    topicName: string;
    summary: string;
    articleIds: string[];
  }[];
  articleCount: number;
  createdAt: string;
}

export interface UserKeyword {
  id: number;
  keyword: string;
  topicId: string | null;
  createdAt: string;
}

export interface AppSettings {
  digestTimes: string[]; // e.g. ["07:30", "12:30", "20:30"]
  includeVN: boolean;
  includeINTL: boolean;
  autoTranslate: boolean;
  pushEnabled: boolean;
}
