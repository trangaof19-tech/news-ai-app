import React, { useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Article, Topic } from '../types';
import { COLORS } from '../theme';

interface Props {
  article: Article;
  topic?: Topic;
  onToggleBookmark: (id: string) => void;
  onTranslate: (id: string) => Promise<void>;
}

function formatTimeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.max(1, Math.floor(diffMs / 60000));
  if (mins < 60) return `${mins} phút trước`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  return `${days} ngày trước`;
}

export function ArticleCard({ article, topic, onToggleBookmark, onTranslate }: Props) {
  const [translating, setTranslating] = useState(false);

  const handleTranslate = async () => {
    setTranslating(true);
    try {
      await onTranslate(article.id);
    } finally {
      setTranslating(false);
    }
  };

  const displayTitle = article.translatedTitle || article.originalTitle;
  const displaySummary = article.aiSummary || article.originalSummary;
  const isForeignUntranslated = article.language !== 'vi' && !article.isTranslated;

  return (
    <View style={styles.card}>
      {/* Header metadata */}
      <View style={styles.metaRow}>
        <View style={styles.badges}>
          {topic && (
            <View style={[styles.topicBadge, { borderColor: topic.color }]}>
              <Text style={styles.topicText}>
                {topic.icon} {topic.name}
              </Text>
            </View>
          )}
          <View
            style={[
              styles.regionBadge,
              article.region === 'VN' ? styles.regionVN : styles.regionINTL,
            ]}
          >
            <Text style={styles.regionText}>
              {article.region === 'VN' ? '🇻🇳 VN' : '🌍 Quốc tế'}
            </Text>
          </View>
        </View>
        <Text style={styles.timeText}>{formatTimeAgo(article.publishedAt)}</Text>
      </View>

      {/* Title */}
      <TouchableOpacity onPress={() => Linking.openURL(article.url)} activeOpacity={0.75}>
        <Text style={styles.title}>{displayTitle}</Text>
      </TouchableOpacity>

      {article.translatedTitle && article.language !== 'vi' && (
        <Text style={styles.originalTitle} numberOfLines={2}>
          Gốc: {article.originalTitle}
        </Text>
      )}

      {/* Summary */}
      <Text style={styles.summary} numberOfLines={4}>
        {displaySummary}
      </Text>

      {/* AI Key Points */}
      {article.aiKeyPoints && article.aiKeyPoints.length > 0 && (
        <View style={styles.keyPointsBox}>
          {article.aiKeyPoints.map((kp, idx) => (
            <Text key={idx} style={styles.keyPointItem}>
              • {kp}
            </Text>
          ))}
        </View>
      )}

      {/* AI Tip / Lesson */}
      {article.aiTip ? (
        <View style={styles.tipBox}>
          <Text style={styles.tipText}>💡 {article.aiTip}</Text>
        </View>
      ) : null}

      {/* Footer Actions */}
      <View style={styles.footer}>
        <Text style={styles.sourceName} numberOfLines={1}>
          {article.sourceName}
        </Text>

        <View style={styles.actions}>
          {!article.isTranslated && (
            <TouchableOpacity
              style={styles.actionBtn}
              onPress={handleTranslate}
              disabled={translating}
            >
              {translating ? (
                <ActivityIndicator size="small" color={COLORS.primary} />
              ) : (
                <>
                  <Ionicons name="sparkles" size={14} color={COLORS.primary} />
                  <Text style={styles.actionText}>
                    {isForeignUntranslated ? 'Dịch AI' : 'Tóm tắt AI'}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={styles.iconBtn}
            onPress={() => onToggleBookmark(article.id)}
          >
            <Ionicons
              name={article.bookmarked ? 'bookmark' : 'bookmark-outline'}
              size={18}
              color={article.bookmarked ? COLORS.warning : COLORS.textMuted}
            />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.iconBtn}
            onPress={() => Linking.openURL(article.url)}
          >
            <Ionicons name="open-outline" size={18} color={COLORS.textMuted} />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    gap: 8,
  },
  badges: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    flex: 1,
  },
  topicBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    backgroundColor: COLORS.surfaceAlt,
  },
  topicText: {
    color: COLORS.text,
    fontSize: 11,
    fontWeight: '600',
  },
  regionBadge: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 999,
  },
  regionVN: {
    backgroundColor: 'rgba(239, 68, 68, 0.16)',
  },
  regionINTL: {
    backgroundColor: 'rgba(59, 130, 246, 0.16)',
  },
  regionText: {
    color: COLORS.text,
    fontSize: 10,
    fontWeight: '600',
  },
  timeText: {
    color: COLORS.textMuted,
    fontSize: 11,
  },
  title: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 22,
    marginBottom: 4,
  },
  originalTitle: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontStyle: 'italic',
    marginBottom: 6,
  },
  summary: {
    color: '#CBD5E1',
    fontSize: 13.5,
    lineHeight: 20,
    marginTop: 2,
  },
  keyPointsBox: {
    marginTop: 8,
    padding: 10,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 10,
    gap: 4,
  },
  keyPointItem: {
    color: '#E2E8F0',
    fontSize: 12.5,
    lineHeight: 18,
  },
  tipBox: {
    marginTop: 8,
    padding: 10,
    borderRadius: 10,
    backgroundColor: COLORS.tipBg,
    borderWidth: 1,
    borderColor: COLORS.tipBorder,
  },
  tipText: {
    color: '#FBCFE8',
    fontSize: 12.5,
    lineHeight: 18,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  sourceName: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: '500',
    flex: 1,
    marginRight: 8,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: COLORS.primarySoft,
  },
  actionText: {
    color: COLORS.primary,
    fontSize: 12,
    fontWeight: '600',
  },
  iconBtn: {
    padding: 5,
  },
});
