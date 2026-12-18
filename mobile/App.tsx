import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { api } from './src/api';
import { registerForPushNotificationsAsync } from './src/notifications';
import { COLORS } from './src/theme';
import {
  AppSettings,
  Article,
  Digest,
  HealthInfo,
  NewsSource,
  Topic,
  UserKeyword,
} from './src/types';
import { DigestScreen } from './src/screens/DigestScreen';
import { FeedScreen } from './src/screens/FeedScreen';
import { BookmarksScreen } from './src/screens/BookmarksScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';

type TabKey = 'digest' | 'feed' | 'bookmarks' | 'settings';

const DEFAULT_SETTINGS: AppSettings = {
  digestTimes: ['07:30', '12:30', '20:30'],
  includeVN: true,
  includeINTL: true,
  autoTranslate: true,
  pushEnabled: true,
};

export default function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('digest');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [sources, setSources] = useState<NewsSource[]>([]);
  const [keywords, setKeywords] = useState<UserKeyword[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [digests, setDigests] = useState<Digest[]>([]);
  const [articles, setArticles] = useState<Article[]>([]);
  const [bookmarkedArticles, setBookmarkedArticles] = useState<Article[]>([]);

  const [selectedTopic, setSelectedTopic] = useState<string>('all');
  const [selectedRegion, setSelectedRegion] = useState<'ALL' | 'VN' | 'INTL'>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const loadArticles = useCallback(async () => {
    const [feedList, bmList] = await Promise.all([
      api.getArticles({
        topicId: selectedTopic,
        region: selectedRegion,
        q: searchQuery,
        limit: 60,
      }),
      api.getArticles({ bookmarked: true, limit: 60 }),
    ]);
    setArticles(feedList);
    setBookmarkedArticles(bmList);
  }, [selectedTopic, selectedRegion, searchQuery]);

  const loadAll = useCallback(async () => {
    try {
      setErrorMsg(null);
      const [h, t, s, k, st, d] = await Promise.all([
        api.health(),
        api.getTopics(),
        api.getSources(),
        api.getKeywords(),
        api.getSettings(),
        api.getDigests(),
      ]);
      setHealth(h);
      setTopics(t);
      setSources(s);
      setKeywords(k);
      setSettings(st);
      setDigests(d);
      await loadArticles();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Không kết nối được Backend. Hãy vào tab Cài đặt kiểm tra địa chỉ Server.',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [loadArticles]);

  useEffect(() => {
    loadAll();
    registerForPushNotificationsAsync().catch(() => {});
  }, [loadAll]);

  useEffect(() => {
    if (!loading) {
      loadArticles().catch(() => {});
    }
  }, [selectedTopic, selectedRegion, searchQuery, loading, loadArticles]);

  const handleRefresh = () => {
    setRefreshing(true);
    loadAll();
  };

  const handleSyncNow = async () => {
    const res = await api.syncNow();
    await loadAll();
    Alert.alert(
      'Đồng bộ xong!',
      `Đã lấy ${res.crawl.newArticles} tin mới từ ${res.crawl.sourcesSucceeded}/${res.crawl.sourcesChecked} nguồn.\nAI xử lý: ${res.ai.processed} bài.`,
    );
  };

  const handleGenerateDigest = async () => {
    await api.generateDigest(true);
    await loadAll();
    Alert.alert('Đã tạo báo cáo!', 'Bản tin tổng hợp mới nhất đã sẵn sàng.');
  };

  const handleToggleBookmark = async (id: string) => {
    await api.toggleBookmark(id);
    await loadArticles();
  };

  const handleTranslate = async (id: string) => {
    try {
      await api.translateArticle(id);
      await loadArticles();
    } catch (err) {
      Alert.alert('Thông báo AI', err instanceof Error ? err.message : String(err));
    }
  };

  const handleToggleTopic = async (id: string, enabled: boolean) => {
    await api.toggleTopic(id, enabled);
    await loadAll();
  };

  const handleAddKeyword = async (keyword: string, topicId?: string) => {
    await api.addKeyword(keyword, topicId);
    await loadAll();
  };

  const handleDeleteKeyword = async (id: number) => {
    await api.deleteKeyword(id);
    await loadAll();
  };

  const handleUpdateSettings = async (partial: Partial<AppSettings>) => {
    const updated = await api.updateSettings(partial);
    setSettings(updated);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="light" />

      {/* Top App Bar */}
      <View style={styles.topBar}>
        <Text style={styles.appTitle}>Tin Tức AI</Text>
        <Text style={styles.appSubtitle}>
          {health ? `${health.articleCount} tin • ${topics.filter((t) => t.enabled).length} chủ đề` : 'Đang kết nối...'}
        </Text>
      </View>

      {/* Banner lỗi kết nối nếu có */}
      {errorMsg && (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>⚠️ {errorMsg}</Text>
          <TouchableOpacity onPress={handleRefresh}>
            <Text style={styles.retryText}>Thử lại</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Nội dung màn hình chính */}
      <View style={styles.body}>
        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={COLORS.primary} />
            <Text style={styles.loadingText}>Đang tải dữ liệu tin tức...</Text>
          </View>
        ) : activeTab === 'digest' ? (
          <DigestScreen
            digests={digests}
            topics={topics}
            health={health}
            refreshing={refreshing}
            onRefresh={handleRefresh}
            onSyncNow={handleSyncNow}
            onGenerateDigest={handleGenerateDigest}
          />
        ) : activeTab === 'feed' ? (
          <FeedScreen
            articles={articles}
            topics={topics}
            selectedTopic={selectedTopic}
            selectedRegion={selectedRegion}
            searchQuery={searchQuery}
            refreshing={refreshing}
            onSelectTopic={setSelectedTopic}
            onSelectRegion={setSelectedRegion}
            onChangeSearch={setSearchQuery}
            onRefresh={handleRefresh}
            onToggleBookmark={handleToggleBookmark}
            onTranslate={handleTranslate}
          />
        ) : activeTab === 'bookmarks' ? (
          <BookmarksScreen
            articles={bookmarkedArticles}
            topics={topics}
            refreshing={refreshing}
            onRefresh={handleRefresh}
            onToggleBookmark={handleToggleBookmark}
            onTranslate={handleTranslate}
          />
        ) : (
          <SettingsScreen
            topics={topics}
            sources={sources}
            keywords={keywords}
            settings={settings}
            onToggleTopic={handleToggleTopic}
            onAddKeyword={handleAddKeyword}
            onDeleteKeyword={handleDeleteKeyword}
            onUpdateSettings={handleUpdateSettings}
            onReloadAll={loadAll}
          />
        )}
      </View>

      {/* Bottom Tab Bar */}
      <View style={styles.tabBar}>
        {(
          [
            { key: 'digest', label: 'Báo cáo', icon: 'sparkles' },
            { key: 'feed', label: 'Bảng tin', icon: 'newspaper' },
            { key: 'bookmarks', label: 'Đã lưu', icon: 'bookmark' },
            { key: 'settings', label: 'Cài đặt', icon: 'options' },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              style={styles.tabItem}
              onPress={() => setActiveTab(tab.key)}
            >
              <Ionicons
                name={active ? tab.icon : (`${tab.icon}-outline` as keyof typeof Ionicons.glyphMap)}
                size={21}
                color={active ? COLORS.primary : COLORS.textMuted}
              />
              <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{tab.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.surface },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  appTitle: { color: COLORS.text, fontSize: 19, fontWeight: '800' },
  appSubtitle: { color: COLORS.textMuted, fontSize: 12, fontWeight: '600' },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(239, 68, 68, 0.18)',
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  errorText: { color: '#FCA5A5', fontSize: 12, flex: 1, marginRight: 8 },
  retryText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  body: { flex: 1, backgroundColor: COLORS.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  loadingText: { color: COLORS.textMuted, marginTop: 10, fontSize: 13 },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 8,
    paddingBottom: 10,
  },
  tabItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 },
  tabLabel: { color: COLORS.textMuted, fontSize: 11, fontWeight: '600' },
  tabLabelActive: { color: COLORS.primary },
});
