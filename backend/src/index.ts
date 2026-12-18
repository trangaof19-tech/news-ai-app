import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import cron from 'node-cron';
import { db, getSettings, initDatabase, saveSettings } from './db.js';
import { syncAllNews } from './services/crawler.js';
import {
  enrichPendingArticles,
  generateDigest,
  isAiConfigured,
  translateAndSummarizeArticle,
} from './services/aiService.js';
import { notifyNewDigest, sendPushNotification } from './services/notificationService.js';

initDatabase();

const app = express();
const PORT = Number(process.env.PORT || 4000);

app.use(cors());
app.use(express.json());

// Helper chuyển row DB -> JSON chuẩn
function mapArticleRow(r: Record<string, unknown>) {
  let keyPoints: string[] = [];
  try {
    keyPoints = JSON.parse(String(r.ai_key_points || '[]'));
  } catch {
    keyPoints = [];
  }
  return {
    id: r.id,
    sourceId: r.source_id,
    sourceName: r.source_name,
    topicId: r.topic_id,
    region: r.region,
    language: r.language,
    originalTitle: r.original_title,
    translatedTitle: r.translated_title,
    url: r.url,
    originalSummary: r.original_summary,
    aiSummary: r.ai_summary,
    aiKeyPoints: keyPoints,
    aiTip: r.ai_tip,
    publishedAt: r.published_at,
    fetchedAt: r.fetched_at,
    bookmarked: Boolean(r.bookmarked),
    isTranslated: Boolean(r.is_translated),
    score: Number(r.score || 0),
  };
}

// 1. Health & Status
app.get('/api/health', (_req, res) => {
  const articleCount = (db.prepare(`SELECT COUNT(*) as c FROM articles`).get() as { c: number }).c;
  const digestCount = (db.prepare(`SELECT COUNT(*) as c FROM digests`).get() as { c: number }).c;
  res.json({
    ok: true,
    aiConfigured: isAiConfigured(),
    geminiModel: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
    articleCount,
    digestCount,
    serverTime: new Date().toISOString(),
  });
});

// 2. Topics (Chủ đề)
app.get('/api/topics', (_req, res) => {
  const rows = db.prepare(`SELECT * FROM topics`).all() as Array<Record<string, unknown>>;
  res.json(
    rows.map((r) => ({
      id: r.id,
      name: r.name,
      icon: r.icon,
      color: r.color,
      description: r.description,
      enabled: Boolean(r.enabled),
    })),
  );
});

app.patch('/api/topics/:id', (req, res) => {
  const { id } = req.params;
  const { enabled } = req.body as { enabled?: boolean };
  if (typeof enabled !== 'boolean') {
    return res.status(400).json({ error: 'Thiếu trường enabled (boolean)' });
  }
  const result = db.prepare(`UPDATE topics SET enabled = ? WHERE id = ?`).run(enabled ? 1 : 0, id);
  if (result.changes === 0) {
    return res.status(404).json({ error: 'Không tìm thấy chủ đề' });
  }
  res.json({ id, enabled });
});

// 3. Sources (Nguồn tin — cho phép bật/tắt & tự thêm nguồn RSS)
app.get('/api/sources', (_req, res) => {
  const rows = db.prepare(`SELECT * FROM sources ORDER BY topic_id, region, name`).all() as Array<
    Record<string, unknown>
  >;
  res.json(
    rows.map((r) => ({
      id: r.id,
      name: r.name,
      topicId: r.topic_id,
      region: r.region,
      type: r.type,
      url: r.url,
      language: r.language,
      enabled: Boolean(r.enabled),
      isCustom: Boolean(r.is_custom),
    })),
  );
});

app.post('/api/sources', (req, res) => {
  const { name, topicId, region, url, language } = req.body as {
    name?: string;
    topicId?: string;
    region?: 'VN' | 'INTL';
    url?: string;
    language?: 'vi' | 'en';
  };
  if (!name?.trim() || !url?.trim() || !topicId?.trim()) {
    return res.status(400).json({ error: 'Vui lòng nhập tên nguồn, chủ đề và đường dẫn RSS' });
  }
  const id = `custom-${crypto.randomBytes(4).toString('hex')}`;
  db.prepare(
    `INSERT INTO sources (id, name, topic_id, region, type, url, language, enabled, is_custom)
     VALUES (?, ?, ?, ?, 'rss', ?, ?, 1, 1)`,
  ).run(id, name.trim(), topicId.trim(), region === 'INTL' ? 'INTL' : 'VN', url.trim(), language === 'en' ? 'en' : 'vi');

  res.status(201).json({
    id,
    name: name.trim(),
    topicId: topicId.trim(),
    region: region === 'INTL' ? 'INTL' : 'VN',
    type: 'rss',
    url: url.trim(),
    language: language === 'en' ? 'en' : 'vi',
    enabled: true,
    isCustom: true,
  });
});

app.patch('/api/sources/:id', (req, res) => {
  const { id } = req.params;
  const { enabled } = req.body as { enabled?: boolean };
  if (typeof enabled !== 'boolean') {
    return res.status(400).json({ error: 'Thiếu trường enabled (boolean)' });
  }
  const result = db.prepare(`UPDATE sources SET enabled = ? WHERE id = ?`).run(enabled ? 1 : 0, id);
  if (result.changes === 0) {
    return res.status(404).json({ error: 'Không tìm thấy nguồn tin' });
  }
  res.json({ id, enabled });
});

app.delete('/api/sources/:id', (req, res) => {
  const { id } = req.params;
  const result = db.prepare(`DELETE FROM sources WHERE id = ? AND is_custom = 1`).run(id);
  if (result.changes === 0) {
    return res.status(404).json({ error: 'Chỉ có thể xóa nguồn tự thêm' });
  }
  res.json({ deleted: true, id });
});

// 4. Keywords (Từ khóa riêng theo dõi thêm)
app.get('/api/keywords', (_req, res) => {
  const rows = db.prepare(`SELECT * FROM keywords ORDER BY id DESC`).all() as Array<Record<string, unknown>>;
  res.json(
    rows.map((r) => ({
      id: r.id,
      keyword: r.keyword,
      topicId: r.topic_id,
      createdAt: r.created_at,
    })),
  );
});

app.post('/api/keywords', (req, res) => {
  const { keyword, topicId } = req.body as { keyword?: string; topicId?: string };
  if (!keyword?.trim()) {
    return res.status(400).json({ error: 'Vui lòng nhập từ khóa' });
  }
  try {
    const now = new Date().toISOString();
    const result = db
      .prepare(`INSERT INTO keywords (keyword, topic_id, created_at) VALUES (?, ?, ?)`)
      .run(keyword.trim(), topicId || null, now);
    res.status(201).json({
      id: Number(result.lastInsertRowid),
      keyword: keyword.trim(),
      topicId: topicId || null,
      createdAt: now,
    });
  } catch {
    res.status(409).json({ error: 'Từ khóa này đã tồn tại' });
  }
});

app.delete('/api/keywords/:id', (req, res) => {
  const result = db.prepare(`DELETE FROM keywords WHERE id = ?`).run(Number(req.params.id));
  if (result.changes === 0) {
    return res.status(404).json({ error: 'Không tìm thấy từ khóa' });
  }
  res.json({ deleted: true });
});

// 5. Articles (Bảng tin & Lưu tin)
app.get('/api/articles', (req, res) => {
  const { topicId, region, bookmarked, q, limit = '50', offset = '0' } = req.query as Record<string, string>;
  const where: string[] = [];
  const params: Array<string | number> = [];

  if (topicId && topicId !== 'all') {
    where.push('topic_id = ?');
    params.push(topicId);
  } else if (bookmarked !== 'true') {
    // Chỉ hiển thị bài thuộc các chủ đề đang bật
    where.push('topic_id IN (SELECT id FROM topics WHERE enabled = 1)');
  }

  if (region === 'VN' || region === 'INTL') {
    where.push('region = ?');
    params.push(region);
  }

  if (bookmarked === 'true') {
    where.push('bookmarked = 1');
  }

  if (q && q.trim()) {
    where.push('(original_title LIKE ? OR translated_title LIKE ? OR original_summary LIKE ? OR ai_summary LIKE ?)');
    const pattern = `%${q.trim()}%`;
    params.push(pattern, pattern, pattern, pattern);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 50));
  const safeOffset = Math.max(0, Number(offset) || 0);

  const rows = db
    .prepare(
      `SELECT * FROM articles ${whereSql} ORDER BY published_at DESC, score DESC LIMIT ? OFFSET ?`,
    )
    .all(...params, safeLimit, safeOffset) as Array<Record<string, unknown>>;

  res.json(rows.map(mapArticleRow));
});

app.post('/api/articles/:id/bookmark', (req, res) => {
  const { id } = req.params;
  const row = db.prepare(`SELECT bookmarked FROM articles WHERE id = ?`).get(id) as
    | { bookmarked: number }
    | undefined;
  if (!row) return res.status(404).json({ error: 'Không tìm thấy bài viết' });

  const next = row.bookmarked ? 0 : 1;
  db.prepare(`UPDATE articles SET bookmarked = ? WHERE id = ?`).run(next, id);
  res.json({ id, bookmarked: Boolean(next) });
});

app.post('/api/articles/:id/translate', async (req, res) => {
  const { id } = req.params;
  if (!isAiConfigured()) {
    return res.status(400).json({
      error: 'Chưa cấu hình GEMINI_API_KEY trong backend/.env. Lấy key miễn phí tại https://aistudio.google.com/apikey',
    });
  }
  try {
    const ok = await translateAndSummarizeArticle(id);
    if (!ok) return res.status(404).json({ error: 'Không tìm thấy hoặc không thể dịch bài viết' });
    const row = db.prepare(`SELECT * FROM articles WHERE id = ?`).get(id) as Record<string, unknown>;
    res.json(mapArticleRow(row));
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

function enrichDigestHighlights(rawHighlights: Array<{ topicId: string; topicName: string; summary: string; articleIds?: string[] }>) {
  return rawHighlights.map((sec) => {
    const ids = Array.isArray(sec.articleIds) ? sec.articleIds : [];
    let articles: Array<{
      id: string;
      title: string;
      summary: string;
      url: string;
      sourceName: string;
      region: string;
    }> = [];
    if (ids.length > 0) {
      const placeholders = ids.map(() => '?').join(',');
      const rows = db
        .prepare(
          `SELECT id, original_title, translated_title, original_summary, ai_summary, url, source_name, region FROM articles WHERE id IN (${placeholders})`,
        )
        .all(...ids) as Array<{
        id: string;
        original_title: string;
        translated_title: string | null;
        original_summary: string;
        ai_summary: string | null;
        url: string;
        source_name: string;
        region: string;
      }>;
      const byId = new Map(rows.map((r) => [r.id, r]));
      articles = ids
        .map((id) => byId.get(id))
        .filter((r): r is NonNullable<typeof r> => Boolean(r))
        .map((r) => ({
          id: r.id,
          title: r.translated_title || r.original_title,
          summary: r.ai_summary || r.original_summary || '',
          url: r.url,
          sourceName: r.source_name,
          region: r.region,
        }));
    }
    return {
      ...sec,
      articleIds: ids,
      articles,
    };
  });
}

// 6. Digests (Báo cáo tổng hợp AI)
app.get('/api/digests', (req, res) => {
  const limit = Math.min(30, Math.max(1, Number(req.query.limit) || 10));
  const rows = db.prepare(`SELECT * FROM digests ORDER BY created_at DESC LIMIT ?`).all(limit) as Array<
    Record<string, unknown>
  >;
  res.json(
    rows.map((r) => ({
      id: r.id,
      title: r.title,
      period: r.period,
      contentMarkdown: r.content_markdown,
      highlights: enrichDigestHighlights(JSON.parse(String(r.highlights || '[]'))),
      articleCount: Number(r.article_count || 0),
      createdAt: r.created_at,
    })),
  );
});

app.post('/api/digests/generate', async (req, res) => {
  try {
    const { sendPush = true } = (req.body || {}) as { sendPush?: boolean };
    const digest = await generateDigest();
    let pushResult = null;
    if (sendPush) {
      pushResult = await notifyNewDigest(digest);
    }
    res.status(201).json({
      digest: {
        ...digest,
        highlights: enrichDigestHighlights(digest.highlights),
      },
      pushResult,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

// 7. Đồng bộ tin ngay lập tức
let isSyncing = false;
app.post('/api/sync', async (_req, res) => {
  if (isSyncing) {
    return res.status(409).json({ error: 'Đang đồng bộ tin tức, vui lòng đợi vài giây...' });
  }
  isSyncing = true;
  try {
    const crawlResult = await syncAllNews();
    const settings = getSettings();
    const aiResult = settings.autoTranslate
      ? await enrichPendingArticles(10)
      : { processed: 0, skippedReason: 'Đã tắt tự động dịch' };
    res.json({ ok: true, crawl: crawlResult, ai: aiResult });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  } finally {
    isSyncing = false;
  }
});

// 8. Settings & Push Notification Registration
app.get('/api/settings', (_req, res) => {
  res.json(getSettings());
});

app.patch('/api/settings', (req, res) => {
  const next = saveSettings(req.body || {});
  res.json(next);
});

app.post('/api/push/register', (req, res) => {
  const { token, platform = 'unknown' } = req.body as { token?: string; platform?: string };
  if (!token?.trim()) {
    return res.status(400).json({ error: 'Thiếu push token' });
  }
  db.prepare(`INSERT OR REPLACE INTO push_tokens (token, platform, updated_at) VALUES (?, ?, ?)`).run(
    token.trim(),
    platform,
    new Date().toISOString(),
  );
  res.json({ registered: true });
});

app.post('/api/push/test', async (_req, res) => {
  const result = await sendPushNotification(
    '🔔 Tin tức AI sẵn sàng!',
    'Thông báo đẩy đã kết nối thành công tới điện thoại của bạn.',
    { type: 'test' },
  );
  res.json(result);
});

// 9. Lập lịch tự động (Cron Jobs)
const syncCronExpr = process.env.SYNC_CRON || '0 */2 * * *';
const digestCronExpr = process.env.DIGEST_CRON || '30 7,12,20 * * *';

if (cron.validate(syncCronExpr)) {
  cron.schedule(syncCronExpr, async () => {
    console.log(`[Cron] Bắt đầu tự động cào tin lúc ${new Date().toISOString()}`);
    try {
      const r = await syncAllNews();
      console.log(`[Cron] Đã thêm ${r.newArticles} tin mới từ ${r.sourcesSucceeded}/${r.sourcesChecked} nguồn.`);
      if (getSettings().autoTranslate) {
        const ai = await enrichPendingArticles(12);
        console.log(`[Cron] AI đã dịch/tóm tắt ${ai.processed} bài.`);
      }
    } catch (err) {
      console.error('[Cron] Lỗi cào tin:', err);
    }
  });
}

if (cron.validate(digestCronExpr)) {
  cron.schedule(digestCronExpr, async () => {
    console.log(`[Cron] Tạo báo cáo định kỳ lúc ${new Date().toISOString()}`);
    try {
      const digest = await generateDigest();
      await notifyNewDigest(digest);
      console.log(`[Cron] Đã tạo & gửi báo cáo: ${digest.title}`);
    } catch (err) {
      console.error('[Cron] Lỗi tạo báo cáo:', err);
    }
  });
}

// 10. Phục vụ giao diện PWA (iOS / Android / Web) trên cùng 1 cổng
const publicDir = path.resolve(process.cwd(), 'public');
if (fs.existsSync(publicDir)) {
  app.use(express.static(publicDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    const indexHtml = path.join(publicDir, 'index.html');
    if (fs.existsSync(indexHtml)) {
      return res.sendFile(indexHtml);
    }
    return next();
  });
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 News AI Server + PWA đang chạy tại http://localhost:${PORT}`);
  console.log(`🤖 Gemini AI: ${isAiConfigured() ? 'ĐÃ KÍCH HOẠT' : 'CHƯA CẤU HÌNH (thêm GEMINI_API_KEY vào .env)'}`);

  // Tự động đồng bộ tin lần đầu nếu DB đang trống (hữu ích khi mới deploy lên Cloud)
  const count = (db.prepare(`SELECT COUNT(*) as c FROM articles`).get() as { c: number }).c;
  if (count === 0) {
    console.log('⏳ Database trống — đang tự động đồng bộ tin tức lần đầu...');
    syncAllNews()
      .then(async (r) => {
        console.log(`✅ Đã nạp ${r.newArticles} tin ban đầu.`);
        if (getSettings().autoTranslate) {
          await enrichPendingArticles(8);
        }
        await generateDigest();
      })
      .catch((err) => console.error('⚠️ Lỗi tự đồng bộ ban đầu:', err));
  }
});
