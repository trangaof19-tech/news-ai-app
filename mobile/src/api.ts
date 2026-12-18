import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import {
  AppSettings,
  Article,
  Digest,
  HealthInfo,
  NewsSource,
  Topic,
  UserKeyword,
} from './types';

const API_URL_STORAGE_KEY = '@news_ai_api_url';

function detectDefaultApiUrl(): string {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.location?.origin) {
      const port = window.location.port;
      // Khi chạy bản PWA tích hợp cùng Backend hoặc deploy trên Cloud (Render/Vercel)
      if (port !== '8081' && port !== '19006') {
        return window.location.origin;
      }
    }
    return 'http://localhost:4000';
  }
  // Tự động lấy IP máy tính từ Expo Dev Server khi mở bằng Expo Go trên điện thoại thật
  const hostUri = Constants.expoConfig?.hostUri || (Constants as unknown as { manifest2?: { extra?: { expoGo?: { debuggerHost?: string } } } })?.manifest2?.extra?.expoGo?.debuggerHost;
  if (hostUri) {
    const host = hostUri.split(':')[0];
    if (host && host !== 'localhost' && host !== '127.0.0.1') {
      return `http://${host}:4000`;
    }
  }
  return Platform.OS === 'android' ? 'http://10.0.2.2:4000' : 'http://localhost:4000';
}

let cachedBaseUrl: string | null = null;

export async function getApiBaseUrl(): Promise<string> {
  if (cachedBaseUrl) return cachedBaseUrl;
  const saved = await AsyncStorage.getItem(API_URL_STORAGE_KEY);
  cachedBaseUrl = saved?.trim() || detectDefaultApiUrl();
  return cachedBaseUrl;
}

export async function setApiBaseUrl(url: string): Promise<string> {
  const cleaned = url.trim().replace(/\/+$/, '');
  cachedBaseUrl = cleaned || detectDefaultApiUrl();
  if (cleaned) {
    await AsyncStorage.setItem(API_URL_STORAGE_KEY, cleaned);
  } else {
    await AsyncStorage.removeItem(API_URL_STORAGE_KEY);
  }
  return cachedBaseUrl;
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const baseUrl = await getApiBaseUrl();
  const res = await fetch(`${baseUrl}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
    ...options,
  });

  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const errBody = (await res.json()) as { error?: string };
      if (errBody.error) msg = errBody.error;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  return (await res.json()) as T;
}

export const api = {
  health: () => request<HealthInfo>('/api/health'),
  getTopics: () => request<Topic[]>('/api/topics'),
  toggleTopic: (id: string, enabled: boolean) =>
    request<{ id: string; enabled: boolean }>(`/api/topics/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled }),
    }),
  getSources: () => request<NewsSource[]>('/api/sources'),
  toggleSource: (id: string, enabled: boolean) =>
    request<{ id: string; enabled: boolean }>(`/api/sources/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled }),
    }),
  addSource: (payload: {
    name: string;
    topicId: string;
    region: 'VN' | 'INTL';
    url: string;
    language: 'vi' | 'en';
  }) =>
    request<NewsSource>('/api/sources', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteSource: (id: string) =>
    request<{ deleted: boolean }>(`/api/sources/${id}`, { method: 'DELETE' }),
  getKeywords: () => request<UserKeyword[]>('/api/keywords'),
  addKeyword: (keyword: string, topicId?: string) =>
    request<UserKeyword>('/api/keywords', {
      method: 'POST',
      body: JSON.stringify({ keyword, topicId }),
    }),
  deleteKeyword: (id: number) =>
    request<{ deleted: boolean }>(`/api/keywords/${id}`, { method: 'DELETE' }),
  getArticles: (params?: {
    topicId?: string;
    region?: 'VN' | 'INTL' | 'ALL';
    bookmarked?: boolean;
    q?: string;
    limit?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params?.topicId && params.topicId !== 'all') qs.set('topicId', params.topicId);
    if (params?.region && params.region !== 'ALL') qs.set('region', params.region);
    if (params?.bookmarked) qs.set('bookmarked', 'true');
    if (params?.q?.trim()) qs.set('q', params.q.trim());
    if (params?.limit) qs.set('limit', String(params.limit));
    const query = qs.toString();
    return request<Article[]>(`/api/articles${query ? `?${query}` : ''}`);
  },
  toggleBookmark: (id: string) =>
    request<{ id: string; bookmarked: boolean }>(`/api/articles/${id}/bookmark`, {
      method: 'POST',
    }),
  translateArticle: (id: string) =>
    request<Article>(`/api/articles/${id}/translate`, { method: 'POST' }),
  getDigests: () => request<Digest[]>('/api/digests'),
  generateDigest: (sendPush = true) =>
    request<{ digest: Digest }>('/api/digests/generate', {
      method: 'POST',
      body: JSON.stringify({ sendPush }),
    }),
  syncNow: () =>
    request<{
      ok: boolean;
      crawl: { sourcesChecked: number; sourcesSucceeded: number; newArticles: number };
      ai: { processed: number; skippedReason?: string };
    }>('/api/sync', { method: 'POST' }),
  getSettings: () => request<AppSettings>('/api/settings'),
  updateSettings: (partial: Partial<AppSettings>) =>
    request<AppSettings>('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify(partial),
    }),
  registerPushToken: (token: string, platform: string) =>
    request<{ registered: boolean }>('/api/push/register', {
      method: 'POST',
      body: JSON.stringify({ token, platform }),
    }),
  testPush: () =>
    request<{ expoSent: number; telegramSent: boolean; errors: string[] }>('/api/push/test', {
      method: 'POST',
    }),
};
