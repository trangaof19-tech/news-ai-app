import crypto from 'node:crypto';
import { db } from '../db.js';
import { Digest } from '../types.js';

function getGeminiConfig() {
  return {
    apiKey: (process.env.GEMINI_API_KEY || '').trim(),
    model: (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim(),
  };
}

export function isAiConfigured(): boolean {
  return getGeminiConfig().apiKey.length > 0;
}

const FALLBACK_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-2.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-3.0-flash',
];

async function callGeminiJson<T>(prompt: string, maxOutputTokens = 2048): Promise<T | null> {
  const { apiKey, model } = getGeminiConfig();
  if (!apiKey) return null;

  const modelsToTry = Array.from(new Set([model, ...FALLBACK_MODELS]));
  let lastError = '';

  for (const currentModel of modelsToTry) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${currentModel}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens,
            responseMimeType: 'application/json',
          },
        }),
        signal: AbortSignal.timeout(18000),
      });

      if (res.status === 404 || res.status === 503 || res.status === 429) {
        lastError = `(${currentModel} HTTP ${res.status}): ${(await res.text()).slice(0, 140)}`;
        continue;
      }

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`Gemini API lỗi (${res.status}): ${errText.slice(0, 200)}`);
      }

      const data = (await res.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) return null;

      const cleaned = rawText
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/```\s*$/i, '')
        .trim();

      return JSON.parse(cleaned) as T;
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      if (lastError.includes('timeout') || lastError.includes('aborted')) {
        continue;
      }
      throw err;
    }
  }

  throw new Error(`Gemini tạm bận ở tất cả model: ${lastError.slice(0, 200)}`);
}

interface EnrichedArticlePayload {
  translatedTitle: string;
  summary: string;
  keyPoints: string[];
  tip: string | null;
}

export async function translateAndSummarizeArticle(articleId: string): Promise<boolean> {
  const row = db
    .prepare(`SELECT * FROM articles WHERE id = ?`)
    .get(articleId) as
    | {
        id: string;
        topic_id: string;
        language: string;
        original_title: string;
        original_summary: string;
        source_name: string;
      }
    | undefined;

  if (!row) return false;
  if (!isAiConfigured()) return false;

  const isForeign = row.language !== 'vi';
  const prompt = `Biên tập nhanh 1 bài báo sang tiếng Việt (giữ thuật ngữ IT/AI/KTNN):
Chủ đề: ${row.topic_id} | Ngôn ngữ: ${row.language}
Tiêu đề: ${row.original_title}
Nội dung: ${row.original_summary.slice(0, 350)}

Trả về JSON ngắn gọn:
{
  "translatedTitle": "${isForeign ? 'Tiêu đề dịch tiếng Việt tự nhiên' : 'Tiêu đề tiếng Việt ngắn gọn'}",
  "summary": "Tóm tắt 2 câu tiếng Việt",
  "keyPoints": ["Ý 1", "Ý 2"],
  "tip": "1 mẹo ngắn nếu có, hoặc null"
}`;

  const result = await callGeminiJson<EnrichedArticlePayload>(prompt, 600);
  if (!result) return false;

  db.prepare(
    `UPDATE articles
     SET translated_title = ?, ai_summary = ?, ai_key_points = ?, ai_tip = ?, is_translated = 1
     WHERE id = ?`,
  ).run(
    result.translatedTitle || row.original_title,
    result.summary || row.original_summary,
    JSON.stringify(Array.isArray(result.keyPoints) ? result.keyPoints.slice(0, 3) : []),
    result.tip || null,
    articleId,
  );

  return true;
}

// Dịch nhanh theo lô (gộp tối đa 10 bài trong 1 request Gemini duy nhất -> nhanh gấp 5-8 lần)
export async function enrichPendingArticles(limit = 10): Promise<{ processed: number; skippedReason?: string }> {
  if (!isAiConfigured()) {
    return { processed: 0, skippedReason: 'Chưa cấu hình GEMINI_API_KEY' };
  }

  const rows = db
    .prepare(
      `SELECT id, topic_id, language, original_title, original_summary
       FROM articles
       WHERE is_translated = 0
       ORDER BY (CASE WHEN language != 'vi' THEN 0 ELSE 1 END), score DESC, published_at DESC
       LIMIT ?`,
    )
    .all(limit) as Array<{
    id: string;
    topic_id: string;
    language: string;
    original_title: string;
    original_summary: string;
  }>;

  if (rows.length === 0) return { processed: 0 };

  const compactList = rows.map((r) => ({
    id: r.id,
    topic: r.topic_id,
    lang: r.language,
    title: r.original_title,
    summary: r.original_summary.slice(0, 220),
  }));

  const prompt = `Dịch tiêu đề sang tiếng Việt tự nhiên (giữ thuật ngữ IT/AI/GitHub/KTNN) và tóm tắt mỗi bài đúng 1-2 câu tiếng Việt cho danh sách sau:
${JSON.stringify(compactList)}

Trả về đúng JSON:
{
  "items": [
    {
      "id": "id gốc",
      "translatedTitle": "Tiêu đề tiếng Việt",
      "summary": "Tóm tắt 1-2 câu tiếng Việt",
      "tip": "Mẹo ngắn (nếu là chủ đề ai_tips hoặc audit), không có thì null"
    }
  ]
}`;

  try {
    const res = await callGeminiJson<{
      items: Array<{ id: string; translatedTitle: string; summary: string; tip?: string | null }>;
    }>(prompt, 2400);

    if (!res || !Array.isArray(res.items)) return { processed: 0 };

    const updateStmt = db.prepare(
      `UPDATE articles
       SET translated_title = ?, ai_summary = ?, ai_tip = COALESCE(?, ai_tip), is_translated = 1
       WHERE id = ?`,
    );

    let processed = 0;
    for (const item of res.items) {
      if (!item.id || !item.translatedTitle) continue;
      const r = updateStmt.run(item.translatedTitle, item.summary || '', item.tip || null, item.id);
      if (r.changes > 0) processed += 1;
    }
    return { processed };
  } catch (err) {
    console.error('[AI Batch] Lỗi dịch theo lô:', err instanceof Error ? err.message : err);
    return { processed: 0, skippedReason: err instanceof Error ? err.message : String(err) };
  }
}

function getVietnamDateParts() {
  const now = new Date();
  const vnHour = Number(
    new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      hour12: false,
      timeZone: 'Asia/Ho_Chi_Minh',
    }).format(now),
  );
  const dateStr = new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(now);
  return { vnHour, dateStr };
}

function detectPeriodLabel(): { period: string; dateStr: string } {
  const { vnHour, dateStr } = getVietnamDateParts();
  let period = 'Bản tin Tối';
  if (vnHour < 11) period = 'Bản tin Sáng';
  else if (vnHour < 17) period = 'Bản tin Trưa / Chiều';
  return { period, dateStr };
}

export async function generateDigest(): Promise<Digest> {
  const topics = db
    .prepare(`SELECT id, name, icon FROM topics WHERE enabled = 1`)
    .all() as Array<{ id: string; name: string; icon: string }>;

  const topicMap = new Map(topics.map((t) => [t.id, t]));
  const enabledIds = topics.map((t) => t.id);

  if (enabledIds.length === 0) {
    throw new Error('Bạn chưa bật chủ đề nào để tạo báo cáo.');
  }

  const placeholders = enabledIds.map(() => '?').join(',');
  const recentRows = db
    .prepare(
      `SELECT * FROM articles
       WHERE topic_id IN (${placeholders})
       ORDER BY published_at DESC, score DESC
       LIMIT 32`,
    )
    .all(...enabledIds) as Array<{
    id: string;
    topic_id: string;
    source_name: string;
    region: string;
    original_title: string;
    translated_title: string | null;
    original_summary: string;
    ai_summary: string | null;
    ai_tip: string | null;
    url: string;
    published_at: string;
  }>;

  const { period, dateStr } = detectPeriodLabel();
  const title = `${period} — ${dateStr}`;

  const grouped = new Map<string, typeof recentRows>();
  for (const r of recentRows) {
    const arr = grouped.get(r.topic_id) || [];
    if (arr.length < 4) {
      arr.push(r);
      grouped.set(r.topic_id, arr);
    }
  }

  const highlights: Digest['highlights'] = [];
  let contentMarkdown = `# ${title}\n\n`;

  if (isAiConfigured() && recentRows.length > 0) {
    try {
      const allSelected = Array.from(grouped.values()).flat();
      const compactInput = allSelected.map((a) => ({
        id: a.id,
        topicId: a.topic_id,
        title: a.translated_title || a.original_title,
        summary: (a.ai_summary || a.original_summary).slice(0, 200),
      }));

      const prompt = `Với mỗi bài viết dưới đây, hãy dịch tiêu đề sang tiếng Việt tự nhiên (nếu là tiếng Anh) và viết đúng 1 câu tóm tắt ngắn gọn bằng tiếng Việt (tối đa 25 từ) nêu rõ điểm chính. Giữ nguyên thuật ngữ chuyên ngành IT/AI/GitHub/KTNN.

Dữ liệu:
${JSON.stringify(compactInput)}

Trả về đúng JSON:
{
  "items": [
    {
      "id": "id gốc",
      "titleVi": "Tiêu đề tiếng Việt ngắn gọn",
      "briefVi": "1 câu tóm tắt cốt lõi bằng tiếng Việt"
    }
  ]
}`;

      const aiRes = await callGeminiJson<{
        items: Array<{ id: string; titleVi: string; briefVi: string }>;
      }>(prompt, 3200);

      if (aiRes && Array.isArray(aiRes.items) && aiRes.items.length > 0) {
        const updateArticle = db.prepare(
          `UPDATE articles
           SET translated_title = ?, ai_summary = ?, is_translated = 1
           WHERE id = ?`,
        );

        const aiMap = new Map<string, { titleVi: string; briefVi: string }>();
        for (const item of aiRes.items) {
          if (!item.id || !item.titleVi) continue;
          aiMap.set(item.id, item);
          updateArticle.run(item.titleVi, item.briefVi || '', item.id);
        }

        for (const [topicId, items] of grouped.entries()) {
          const topicInfo = topicMap.get(topicId);
          const topicName = topicInfo?.name || topicId;
          const icon = topicInfo?.icon || '📰';
          const lines = items.map((a) => {
            const tr = aiMap.get(a.id);
            return `• ${tr?.titleVi || a.translated_title || a.original_title}: ${tr?.briefVi || ''}`;
          });

          highlights.push({
            topicId,
            topicName,
            summary: lines.join('\n'),
            articleIds: items.map((a) => a.id),
          });
          contentMarkdown += `## ${icon} ${topicName}\n${lines.join('\n')}\n\n`;
        }
      }
    } catch (err) {
      console.error('[AI] Fallback tạo báo cáo cơ bản do lỗi Gemini:', err instanceof Error ? err.message : err);
    }
  }

  if (highlights.length === 0) {
    for (const [topicId, items] of grouped.entries()) {
      const topicInfo = topicMap.get(topicId);
      const topicName = topicInfo?.name || topicId;
      const icon = topicInfo?.icon || '📰';
      const lines = items.map((a) => `• ${a.translated_title || a.original_title} (${a.source_name})`);
      const summary = lines.join('\n');

      highlights.push({
        topicId,
        topicName,
        summary,
        articleIds: items.map((a) => a.id),
      });
      contentMarkdown += `## ${icon} ${topicName}\n${summary}\n\n`;
    }
  }

  const digest: Digest = {
    id: crypto.randomUUID(),
    title,
    period,
    contentMarkdown: contentMarkdown.trim(),
    highlights,
    articleCount: recentRows.length,
    createdAt: new Date().toISOString(),
  };

  db.prepare(
    `INSERT INTO digests (id, title, period, content_markdown, highlights, article_count, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    digest.id,
    digest.title,
    digest.period,
    digest.contentMarkdown,
    JSON.stringify(digest.highlights),
    digest.articleCount,
    digest.createdAt,
  );

  return digest;
}
