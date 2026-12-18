import React from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Article, Topic } from '../types';
import { COLORS } from '../theme';
import { ArticleCard } from '../components/ArticleCard';

interface Props {
  articles: Article[];
  topics: Topic[];
  refreshing: boolean;
  onRefresh: () => void;
  onToggleBookmark: (id: string) => void;
  onTranslate: (id: string) => Promise<void>;
}

export function BookmarksScreen({
  articles,
  topics,
  refreshing,
  onRefresh,
  onToggleBookmark,
  onTranslate,
}: Props) {
  const topicMap = new Map(topics.map((t) => [t.id, t]));

  return (
    <FlatList
      style={styles.container}
      contentContainerStyle={styles.content}
      data={articles}
      keyExtractor={(item) => item.id}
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
          <Ionicons name="bookmark-outline" size={44} color={COLORS.textMuted} />
          <Text style={styles.emptyTitle}>Chưa có bài viết đã lưu</Text>
          <Text style={styles.emptySub}>
            Bấm biểu tượng đánh dấu ở bất kỳ bài tin nào để lưu lại đọc sau (rất tiện cho các mẹo AI hoặc văn bản thuế/kiểm toán).
          </Text>
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 14, paddingBottom: 32 },
  emptyBox: {
    alignItems: 'center',
    padding: 36,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginTop: 20,
  },
  emptyTitle: { color: COLORS.text, fontSize: 16, fontWeight: '700', marginTop: 12 },
  emptySub: {
    color: COLORS.textMuted,
    fontSize: 13,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 19,
  },
});
