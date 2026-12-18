import React from 'react';
import {
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Article, Topic } from '../types';
import { COLORS } from '../theme';
import { ArticleCard } from '../components/ArticleCard';

interface Props {
  articles: Article[];
  topics: Topic[];
  selectedTopic: string;
  selectedRegion: 'ALL' | 'VN' | 'INTL';
  searchQuery: string;
  refreshing: boolean;
  onSelectTopic: (topicId: string) => void;
  onSelectRegion: (region: 'ALL' | 'VN' | 'INTL') => void;
  onChangeSearch: (q: string) => void;
  onRefresh: () => void;
  onToggleBookmark: (id: string) => void;
  onTranslate: (id: string) => Promise<void>;
}

export function FeedScreen({
  articles,
  topics,
  selectedTopic,
  selectedRegion,
  searchQuery,
  refreshing,
  onSelectTopic,
  onSelectRegion,
  onChangeSearch,
  onRefresh,
  onToggleBookmark,
  onTranslate,
}: Props) {
  const topicMap = new Map(topics.map((t) => [t.id, t]));
  const enabledTopics = topics.filter((t) => t.enabled);

  return (
    <View style={styles.container}>
      {/* Thanh tìm kiếm + lọc VN/Quốc tế */}
      <View style={styles.filterHeader}>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={16} color={COLORS.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Tìm tin IT, GitHub, AI, Thuế, KTNN, Ngân sách..."
            placeholderTextColor={COLORS.textMuted}
            value={searchQuery}
            onChangeText={onChangeSearch}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => onChangeSearch('')}>
              <Ionicons name="close-circle" size={16} color={COLORS.textMuted} />
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.regionRow}>
          {(['ALL', 'VN', 'INTL'] as const).map((reg) => (
            <TouchableOpacity
              key={reg}
              style={[styles.regionBtn, selectedRegion === reg && styles.regionBtnActive]}
              onPress={() => onSelectRegion(reg)}
            >
              <Text
                style={[styles.regionBtnText, selectedRegion === reg && styles.regionBtnTextActive]}
              >
                {reg === 'ALL' ? 'Tất cả' : reg === 'VN' ? '🇻🇳 Trong nước' : '🌍 Quốc tế'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Thanh chủ đề */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.topicScroll}>
          <TouchableOpacity
            style={[styles.topicChip, selectedTopic === 'all' && styles.topicChipActive]}
            onPress={() => onSelectTopic('all')}
          >
            <Text
              style={[styles.topicChipText, selectedTopic === 'all' && styles.topicChipTextActive]}
            >
              🔥 Tất cả
            </Text>
          </TouchableOpacity>

          {enabledTopics.map((t) => (
            <TouchableOpacity
              key={t.id}
              style={[styles.topicChip, selectedTopic === t.id && styles.topicChipActive]}
              onPress={() => onSelectTopic(t.id)}
            >
              <Text
                style={[styles.topicChipText, selectedTopic === t.id && styles.topicChipTextActive]}
              >
                {t.icon} {t.name}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Danh sách bài viết */}
      <FlatList
        data={articles}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.primary} />
        }
        renderItem={({ item }) => (
          <ArticleCard
            article={item}
            topic={topicMap.get(item.topicId)}
            onToggleBookmark={onToggleBookmark}
            onTranslate={onTranslate}
          />
        )}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Ionicons name="planet-outline" size={40} color={COLORS.textMuted} />
            <Text style={styles.emptyText}>Chưa có tin phù hợp bộ lọc hiện tại.</Text>
            <Text style={styles.emptySub}>Kéo xuống để làm mới hoặc vào tab Báo cáo bấm "Cập nhật tin".</Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  filterHeader: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 8,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 8,
    marginBottom: 10,
  },
  searchInput: { flex: 1, color: COLORS.text, fontSize: 13.5, padding: 0 },
  regionRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  regionBtn: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: COLORS.surfaceAlt,
    alignItems: 'center',
  },
  regionBtnActive: { backgroundColor: COLORS.primarySoft, borderWidth: 1, borderColor: COLORS.primary },
  regionBtnText: { color: COLORS.textMuted, fontSize: 12, fontWeight: '600' },
  regionBtnTextActive: { color: COLORS.primary },
  topicScroll: { flexGrow: 0 },
  topicChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: COLORS.surfaceAlt,
    marginRight: 8,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  topicChipActive: { backgroundColor: COLORS.primarySoft, borderColor: COLORS.primary },
  topicChipText: { color: COLORS.textMuted, fontSize: 12.5, fontWeight: '600' },
  topicChipTextActive: { color: COLORS.primary },
  listContent: { padding: 14, paddingBottom: 32 },
  emptyBox: { alignItems: 'center', padding: 36 },
  emptyText: { color: COLORS.text, fontSize: 15, fontWeight: '700', marginTop: 10 },
  emptySub: { color: COLORS.textMuted, fontSize: 12.5, textAlign: 'center', marginTop: 4 },
});
