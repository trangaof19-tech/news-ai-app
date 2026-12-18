import React, { useEffect, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppSettings, NewsSource, Topic, UserKeyword } from '../types';
import { COLORS } from '../theme';
import { api, getApiBaseUrl, setApiBaseUrl } from '../api';

interface Props {
  topics: Topic[];
  sources: NewsSource[];
  keywords: UserKeyword[];
  settings: AppSettings;
  onToggleTopic: (id: string, enabled: boolean) => Promise<void>;
  onAddKeyword: (kw: string, topicId?: string) => Promise<void>;
  onDeleteKeyword: (id: number) => Promise<void>;
  onUpdateSettings: (partial: Partial<AppSettings>) => Promise<void>;
  onReloadAll: () => Promise<void>;
}

export function SettingsScreen({
  topics,
  sources,
  keywords,
  settings,
  onToggleTopic,
  onAddKeyword,
  onDeleteKeyword,
  onUpdateSettings,
  onReloadAll,
}: Props) {
  const [newKeyword, setNewKeyword] = useState('');
  const [rssName, setRssName] = useState('');
  const [rssUrl, setRssUrl] = useState('');
  const [rssTopic, setRssTopic] = useState('it');
  const [serverUrl, setServerUrl] = useState('');

  useEffect(() => {
    getApiBaseUrl().then(setServerUrl);
  }, []);

  const handleAddKeyword = async () => {
    if (!newKeyword.trim()) return;
    try {
      await onAddKeyword(newKeyword.trim());
      setNewKeyword('');
    } catch (e) {
      Alert.alert('Lỗi', e instanceof Error ? e.message : String(e));
    }
  };

  const handleAddRss = async () => {
    if (!rssName.trim() || !rssUrl.trim()) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập tên nguồn và đường dẫn RSS.');
      return;
    }
    try {
      await api.addSource({
        name: rssName.trim(),
        url: rssUrl.trim(),
        topicId: rssTopic,
        region: rssUrl.includes('.vn') ? 'VN' : 'INTL',
        language: rssUrl.includes('.vn') ? 'vi' : 'en',
      });
      setRssName('');
      setRssUrl('');
      await onReloadAll();
      Alert.alert('Thành công', 'Đã thêm nguồn tin mới!');
    } catch (e) {
      Alert.alert('Lỗi', e instanceof Error ? e.message : String(e));
    }
  };

  const handleSaveServerUrl = async () => {
    const saved = await setApiBaseUrl(serverUrl);
    setServerUrl(saved);
    await onReloadAll();
    Alert.alert('Đã lưu', `Đang kết nối tới: ${saved}`);
  };

  const handleTestPush = async () => {
    try {
      const res = await api.testPush();
      Alert.alert(
        'Kiểm tra thông báo',
        `Expo Push đã gửi: ${res.expoSent} thiết bị\nTelegram: ${res.telegramSent ? 'Đã gửi' : 'Chưa bật'}`,
      );
    } catch (e) {
      Alert.alert('Lỗi', e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* 1. Chọn chủ đề quan tâm */}
      <Text style={styles.sectionHeading}>1. Chủ đề bạn quan tâm</Text>
      <View style={styles.card}>
        {topics.map((t, idx) => (
          <View
            key={t.id}
            style={[styles.row, idx < topics.length - 1 && styles.rowBorder]}
          >
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>
                {t.icon} {t.name}
              </Text>
              <Text style={styles.rowSub}>{t.description}</Text>
            </View>
            <Switch
              value={t.enabled}
              onValueChange={(val) => onToggleTopic(t.id, val)}
              trackColor={{ false: '#334155', true: COLORS.primary }}
              thumbColor="#fff"
            />
          </View>
        ))}
      </View>

      {/* 2. Từ khóa theo dõi riêng */}
      <Text style={styles.sectionHeading}>2. Từ khóa theo dõi riêng</Text>
      <View style={styles.card}>
        <Text style={styles.helperText}>
          Hệ thống sẽ tự động săn tin mới từ Google News cho mỗi từ khóa bạn thêm (vd: "Luật Ngân sách", "Thông tư thuế", "GitHub Copilot").
        </Text>
        <View style={styles.inputRow}>
          <TextInput
            style={styles.input}
            placeholder="Nhập từ khóa mới..."
            placeholderTextColor={COLORS.textMuted}
            value={newKeyword}
            onChangeText={setNewKeyword}
          />
          <TouchableOpacity style={styles.addBtn} onPress={handleAddKeyword}>
            <Ionicons name="add" size={20} color="#fff" />
          </TouchableOpacity>
        </View>

        <View style={styles.chipWrap}>
          {keywords.map((kw) => (
            <View key={kw.id} style={styles.kwChip}>
              <Text style={styles.kwText}>{kw.keyword}</Text>
              <TouchableOpacity onPress={() => onDeleteKeyword(kw.id)}>
                <Ionicons name="close" size={14} color={COLORS.textMuted} />
              </TouchableOpacity>
            </View>
          ))}
          {keywords.length === 0 && (
            <Text style={styles.mutedSmall}>Chưa có từ khóa riêng nào.</Text>
          )}
        </View>
      </View>

      {/* 3. Tùy chọn nguồn & AI */}
      <Text style={styles.sectionHeading}>3. Phạm vi tin tức & Thông báo</Text>
      <View style={styles.card}>
        <View style={[styles.row, styles.rowBorder]}>
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>🇻🇳 Tin trong nước (Việt Nam)</Text>
          </View>
          <Switch
            value={settings.includeVN}
            onValueChange={(v) => onUpdateSettings({ includeVN: v })}
            trackColor={{ false: '#334155', true: COLORS.primary }}
            thumbColor="#fff"
          />
        </View>

        <View style={[styles.row, styles.rowBorder]}>
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>🌍 Tin quốc tế (Tự dịch tiếng Việt)</Text>
          </View>
          <Switch
            value={settings.includeINTL}
            onValueChange={(v) => onUpdateSettings({ includeINTL: v })}
            trackColor={{ false: '#334155', true: COLORS.primary }}
            thumbColor="#fff"
          />
        </View>

        <View style={[styles.row, styles.rowBorder]}>
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>🤖 Tự động dịch & tóm tắt AI</Text>
          </View>
          <Switch
            value={settings.autoTranslate}
            onValueChange={(v) => onUpdateSettings({ autoTranslate: v })}
            trackColor={{ false: '#334155', true: COLORS.primary }}
            thumbColor="#fff"
          />
        </View>

        <View style={styles.row}>
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>🔔 Nhận thông báo báo cáo về điện thoại</Text>
            <Text style={styles.rowSub}>Khung giờ mặc định: {settings.digestTimes.join(', ')}</Text>
          </View>
          <Switch
            value={settings.pushEnabled}
            onValueChange={(v) => onUpdateSettings({ pushEnabled: v })}
            trackColor={{ false: '#334155', true: COLORS.primary }}
            thumbColor="#fff"
          />
        </View>

        <TouchableOpacity style={styles.secondaryBtn} onPress={handleTestPush}>
          <Ionicons name="notifications-outline" size={16} color={COLORS.primary} />
          <Text style={styles.secondaryBtnText}>Gửi thử thông báo về điện thoại</Text>
        </TouchableOpacity>
      </View>

      {/* 4. Tự thêm nguồn RSS */}
      <Text style={styles.sectionHeading}>4. Tự thêm nguồn tin RSS ({sources.length} nguồn đang có)</Text>
      <View style={styles.card}>
        <TextInput
          style={[styles.input, { marginBottom: 8 }]}
          placeholder="Tên nguồn (vd: Blog Công Nghệ)"
          placeholderTextColor={COLORS.textMuted}
          value={rssName}
          onChangeText={setRssName}
        />
        <TextInput
          style={[styles.input, { marginBottom: 8 }]}
          placeholder="Link RSS (https://...)"
          placeholderTextColor={COLORS.textMuted}
          value={rssUrl}
          onChangeText={setRssUrl}
          autoCapitalize="none"
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
          {topics.map((t) => (
            <TouchableOpacity
              key={t.id}
              onPress={() => setRssTopic(t.id)}
              style={[styles.miniChip, rssTopic === t.id && styles.miniChipActive]}
            >
              <Text style={styles.miniChipText}>
                {t.icon} {t.name}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
        <TouchableOpacity style={styles.primaryBtn} onPress={handleAddRss}>
          <Text style={styles.primaryBtnText}>Thêm nguồn RSS</Text>
        </TouchableOpacity>
      </View>

      {/* 5. Kết nối Server Backend */}
      <Text style={styles.sectionHeading}>5. Địa chỉ Server Backend</Text>
      <View style={styles.card}>
        <Text style={styles.helperText}>
          Khi chạy trên điện thoại cùng Wi-Fi với máy tính, nhập IP máy tính (vd: http://192.168.1.10:4000) hoặc link Cloud.
        </Text>
        <View style={styles.inputRow}>
          <TextInput
            style={styles.input}
            value={serverUrl}
            onChangeText={setServerUrl}
            autoCapitalize="none"
            placeholder="http://192.168.1.x:4000"
            placeholderTextColor={COLORS.textMuted}
          />
          <TouchableOpacity style={styles.addBtn} onPress={handleSaveServerUrl}>
            <Ionicons name="checkmark" size={20} color="#fff" />
          </TouchableOpacity>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 14, paddingBottom: 40 },
  sectionHeading: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '800',
    marginTop: 8,
    marginBottom: 8,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 14,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    gap: 10,
  },
  rowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  rowText: { flex: 1 },
  rowTitle: { color: COLORS.text, fontSize: 14, fontWeight: '600' },
  rowSub: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
  helperText: { color: COLORS.textMuted, fontSize: 12.5, lineHeight: 18, marginBottom: 10 },
  inputRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: {
    flex: 1,
    backgroundColor: COLORS.surfaceAlt,
    color: COLORS.text,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
  },
  addBtn: {
    backgroundColor: COLORS.primary,
    padding: 11,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  kwChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.surfaceAlt,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  kwText: { color: COLORS.text, fontSize: 12.5, fontWeight: '600' },
  mutedSmall: { color: COLORS.textMuted, fontSize: 12 },
  secondaryBtn: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: COLORS.primarySoft,
  },
  secondaryBtnText: { color: COLORS.primary, fontSize: 13, fontWeight: '700' },
  miniChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: COLORS.surfaceAlt,
    marginRight: 6,
  },
  miniChipActive: { backgroundColor: COLORS.primarySoft, borderWidth: 1, borderColor: COLORS.primary },
  miniChipText: { color: COLORS.text, fontSize: 12 },
  primaryBtn: {
    backgroundColor: COLORS.primary,
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#fff', fontSize: 13.5, fontWeight: '700' },
});
