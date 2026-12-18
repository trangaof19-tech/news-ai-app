import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Digest, HealthInfo, Topic } from '../types';
import { COLORS } from '../theme';
import { AppIcon } from '../components/AppIcon';

interface Props {
  digests: Digest[];
  topics: Topic[];
  health: HealthInfo | null;
  refreshing: boolean;
  onRefresh: () => void;
  onSyncNow: () => Promise<void>;
  onGenerateDigest: () => Promise<void>;
}

export function DigestScreen({
  digests,
  topics,
  health,
  refreshing,
  onRefresh,
  onSyncNow,
  onGenerateDigest,
}: Props) {
  const [syncing, setSyncing] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);

  const topicMap = new Map(topics.map((t) => [t.id, t]));
  const activeDigest = digests[selectedIndex] || digests[0] || null;

  const handleSync = async () => {
    setSyncing(true);
    try {
      await onSyncNow();
    } catch (e) {
      Alert.alert('Lỗi đồng bộ', e instanceof Error ? e.message : String(e));
    } finally {
      setSyncing(false);
    }
  };

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      await onGenerateDigest();
      setSelectedIndex(0);
    } catch (e) {
      Alert.alert('Lỗi tạo báo cáo', e instanceof Error ? e.message : String(e));
    } finally {
      setGenerating(false);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.primary} />
      }
    >
      {/* Hero status banner */}
      <View style={styles.heroCard}>
        <View style={styles.heroHeader}>
          <Text style={styles.heroTitle}>📰 Báo cáo Tin tức AI</Text>
          <View
            style={[
              styles.aiPill,
              health?.aiConfigured ? styles.aiPillOn : styles.aiPillOff,
            ]}
          >
            <Text style={styles.aiPillText}>
              {health?.aiConfigured ? 'AI Gemini: Bật' : 'AI: Chưa nhập Key'}
            </Text>
          </View>
        </View>
        <Text style={styles.heroSub}>
          Tự động gom tin trong nước & quốc tế, dịch tiếng Việt và tổng hợp nhanh theo 8 chủ đề của bạn.
        </Text>

        <View style={styles.heroButtons}>
          <TouchableOpacity
            style={[styles.btn, styles.btnPrimary]}
            onPress={handleSync}
            disabled={syncing}
          >
            {syncing ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <>
                <AppIcon name="sync" size={15} color="#fff" />
                <Text style={styles.btnText}>Cập nhật tin</Text>
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.btn, styles.btnAccent]}
            onPress={handleGenerate}
            disabled={generating}
          >
            {generating ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <>
                <AppIcon name="sparkles" size={15} color="#fff" />
                <Text style={styles.btnText}>Tạo báo cáo mới</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* Selector lịch sử báo cáo */}
      {digests.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.historyRow}>
          {digests.map((d, idx) => (
            <TouchableOpacity
              key={d.id}
              onPress={() => setSelectedIndex(idx)}
              style={[styles.historyChip, idx === selectedIndex && styles.historyChipActive]}
            >
              <Text
                style={[
                  styles.historyChipText,
                  idx === selectedIndex && styles.historyChipTextActive,
                ]}
              >
                {d.title}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      {/* Nội dung báo cáo hiện tại */}
      {activeDigest ? (
        <View style={styles.digestCard}>
          <Text style={styles.digestTitle}>{activeDigest.title}</Text>
          <Text style={styles.digestMeta}>
            Tổng hợp từ {activeDigest.articleCount} tin mới •{' '}
            {new Date(activeDigest.createdAt).toLocaleString('vi-VN')}
          </Text>

          {activeDigest.highlights.map((sec, i) => {
            const topic = topicMap.get(sec.topicId);
            const linkedArticles = sec.articles || [];
            return (
              <View key={`${sec.topicId}-${i}`} style={styles.sectionBox}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>
                    {topic?.icon || '📌'} {sec.topicName}
                  </Text>
                  <Text style={styles.sectionCount}>
                    {linkedArticles.length || sec.articleIds.length} tin
                  </Text>
                </View>

                {linkedArticles.length > 0 ? (
                  <View style={styles.linkList}>
                    {linkedArticles.map((art, idx) => (
                      <TouchableOpacity
                        key={art.id}
                        style={styles.articleLinkRow}
                        onPress={() => Linking.openURL(art.url)}
                        activeOpacity={0.7}
                      >
                        <View style={styles.articleLinkContent}>
                          <Text style={styles.articleLinkTitle}>
                            {idx + 1}. {art.title}
                          </Text>
                          {art.summary ? (
                            <Text style={styles.articleLinkSummary} numberOfLines={3}>
                              {art.summary}
                            </Text>
                          ) : null}
                          <Text style={styles.articleLinkMeta}>
                            {art.region === 'VN' ? '🇻🇳' : '🌍'} {art.sourceName} • Chạm để đọc bài gốc
                          </Text>
                        </View>
                        <AppIcon name="open" size={15} color={COLORS.primary} />
                      </TouchableOpacity>
                    ))}
                  </View>
                ) : (
                  <Text style={styles.sectionBody}>{sec.summary}</Text>
                )}
              </View>
            );
          })}
        </View>
      ) : (
        <View style={styles.emptyBox}>
          <AppIcon name="newspaper" size={40} color={COLORS.textMuted} />
          <Text style={styles.emptyTitle}>Chưa có báo cáo nào</Text>
          <Text style={styles.emptySub}>
            Bấm "Cập nhật tin" để lấy tin mới nhất, sau đó bấm "Tạo báo cáo mới" để xem bản tóm tắt theo chủ đề.
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 14, paddingBottom: 32 },
  heroCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 14,
  },
  heroHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  heroTitle: { color: COLORS.text, fontSize: 18, fontWeight: '800' },
  aiPill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  aiPillOn: { backgroundColor: 'rgba(16, 185, 129, 0.2)' },
  aiPillOff: { backgroundColor: 'rgba(245, 158, 11, 0.2)' },
  aiPillText: { color: COLORS.text, fontSize: 11, fontWeight: '700' },
  heroSub: { color: COLORS.textMuted, fontSize: 13, lineHeight: 19, marginBottom: 14 },
  heroButtons: { flexDirection: 'row', gap: 10 },
  btn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 10,
  },
  btnPrimary: { backgroundColor: COLORS.primary },
  btnAccent: { backgroundColor: COLORS.accent },
  btnText: { color: '#fff', fontSize: 13.5, fontWeight: '700' },
  historyRow: { marginBottom: 12 },
  historyChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginRight: 8,
  },
  historyChipActive: {
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.primary,
  },
  historyChipText: { color: COLORS.textMuted, fontSize: 12, fontWeight: '600' },
  historyChipTextActive: { color: COLORS.primary },
  digestCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  digestTitle: { color: COLORS.text, fontSize: 19, fontWeight: '800', marginBottom: 4 },
  digestMeta: { color: COLORS.textMuted, fontSize: 12, marginBottom: 14 },
  sectionBox: {
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 12,
    padding: 13,
    marginBottom: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  sectionTitle: { color: COLORS.text, fontSize: 15, fontWeight: '700' },
  sectionCount: { color: COLORS.primary, fontSize: 11, fontWeight: '700' },
  sectionBody: { color: '#E2E8F0', fontSize: 13.5, lineHeight: 21, marginBottom: 8 },
  linkList: { gap: 8 },
  articleLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: 'rgba(15, 23, 42, 0.7)',
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  articleLinkContent: { flex: 1 },
  articleLinkTitle: {
    color: '#93C5FD',
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 20,
  },
  articleLinkSummary: {
    color: '#E2E8F0',
    fontSize: 12.8,
    lineHeight: 18.5,
    marginTop: 4,
  },
  articleLinkMeta: {
    color: COLORS.textMuted,
    fontSize: 11.5,
    marginTop: 5,
  },
  emptyBox: {
    alignItems: 'center',
    padding: 32,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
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
