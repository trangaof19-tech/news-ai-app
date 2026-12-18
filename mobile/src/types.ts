export type Region = 'VN' | 'INTL';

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
  type: string;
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

export interface DigestArticleRef {
  id: string;
  title: string;
  summary?: string;
  url: string;
  sourceName: string;
  region: Region;
}

export interface DigestHighlight {
  topicId: string;
  topicName: string;
  summary: string;
  articleIds: string[];
  articles?: DigestArticleRef[];
}

export interface Digest {
  id: string;
  title: string;
  period: string;
  contentMarkdown: string;
  highlights: DigestHighlight[];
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
  digestTimes: string[];
  includeVN: boolean;
  includeINTL: boolean;
  autoTranslate: boolean;
  pushEnabled: boolean;
}

export interface HealthInfo {
  ok: boolean;
  aiConfigured: boolean;
  geminiModel: string;
  articleCount: number;
  digestCount: number;
  serverTime: string;
}
