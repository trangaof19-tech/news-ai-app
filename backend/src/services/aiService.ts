import crypto from 'node:crypto';
import { db } from '../db.js';
import { Article, Digest } from '../types.js';

function getGeminiConfig() {
  return {
    apiKey: (process.env.GEMINI_API_KEY || '').trim(),
    model: (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim(),
  };
}

export function isAiConfigured(): boolean {
  return getGeminiConfig().apiKey.length > 0;
}

const FALLBACK_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3.0-flash', 'gemini-2.5-flash-lite'];

async function callGeminiJson<T>(prompt: string): Promise<T | null> {
  const { apiKey, model } = getGeminiConfig();
  if (!apiKey) return null;

  const modelsToTry = Array.from(new Set([model, ...FALLBACK_MODELS]));
  let lastError = '';

  for (const currentModel of modelsToTry) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${currentModel}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.3,
          responseMimeType: 'application/json',
        },
      }),
      signal: AbortSignal.timeout(30000),
    });

    if (res.status === 404 || res.status === 503 || res.status === 429) {
      lastError = `(${currentModel} HTTP ${res.status}): ${(await res.text()).slice(0, 160)}`;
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
  }

  throw new Error(`Không tìm thấy model Gemini khả dụng (404): ${lastError.slice(0, 200)}`);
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
  const prompt = `Bạn là trợ lý biên tập tin tức chuyên nghiệp cho người dùng Việt Nam quan tâm về IT, GitHub, AI, Kinh tế, Thuế, Kiểm toán Nhà nước và Ngân sách.

Hãy xử lý bài viết sau:
- Chủ đề: ${row.topic_id}
- Nguồn: ${row.source_name}
- Ngôn ngữ gốc: ${row.language}
- Tiêu đề gốc: ${row.original_title}
- Nội dung tóm tắt gốc: ${row.original_summary}

Yêu cầu trả về đúng JSON với cấu trúc:
{
  "translatedTitle": "${isForeign ? 'Tiêu đề dịch sang tiếng Việt tự nhiên, giữ nguyên thuật ngữ chuyên ngành (GitHub, AI, API, INTOSAI...)' : 'Tiêu đề tiếng Việt ngắn gọn, rõ ý'}",
  "summary": "Tóm tắt 2-3 câu ngắn gọn bằng tiếng Việt nêu rõ bản chất tin tức",
  "keyPoints": ["Ý chính 1", "Ý chính 2", "Ý chính 3"],
  "tip": "1 mẹo áp dụng thực tế hoặc bài học rút ra (đặc biệt hữu ích cho Mẹo AI, IT, Thuế, Kiểm toán Nhà nước), hoặc null nếu không cần"
}`;

  const result = await callGeminiJson<EnrichedArticlePayload>(prompt);
  if (!result) return false;

  db.prepare(
    `UPDATE articles
     SET translated_title = ?, ai_summary = ?, ai_key_points = ?, ai_tip = ?, is_translated = 1
     WHERE id = ?`,
  ).run(
    result.translatedTitle || row.original_title,
    result.summary || row.original_summary,
    JSON.stringify(Array.isArray(result.keyPoints) ? result.keyPoints.slice(0, 4) : []),
    result.tip || null,
    articleId,
  );

  return true;
}

export async function enrichPendingArticles(limit = 12): Promise<{ processed: number; skippedReason?: string }> {
  if (!isAiConfigured()) {
    return { processed: 0, skippedReason: 'Chưa cấu hình GEMINI_API_KEY trong file .env' };
  }

  // Ưu tiên dịch bài tiếng Anh trước, sau đó đến bài tiếng Việt mới nhất chưa tóm tắt
  const rows = db
    .prepare(
      `SELECT id FROM articles
       WHERE is_translated = 0
       ORDER BY (CASE WHEN language != 'vi' THEN 0 ELSE 1 END), score DESC, published_at DESC
       LIMIT ?`,
    )
    .all(limit) as Array<{ id: string }>;

  let processed = 0;
  for (const row of rows) {
    try {
      const ok = await translateAndSummarizeArticle(row.id);
      if (ok) processed += 1;
    } catch (err) {
      console.error(`[AI] Lỗi xử lý bài ${row.id}:`, err instanceof Error ? err.message : err);
    }
  }
  return { processed };
}

function detectPeriodLabel(): string {
  const hour = new Date().getHours();
  if (hour < 11) return 'Bản tin Sáng';
  if (hour < 17) return 'Bản tin Trưa / Chiều';
  return 'Bản tin Tối';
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

  const period = detectPeriodLabel();
  const dateStr = new Date().toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const title = `${period} — ${dateStr}`;

  // Nhóm bài theo chủ đề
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
      const compactInput = Array.from(grouped.entries()).map(([topicId, items]) => ({
        topicId,
        topicName: topicMap.get(topicId)?.name || topicId,
        articles: items.map((a) => ({
          id: a.id,
          source: a.source_name,
          region: a.region,
          title: a.translated_title || a.original_title,
          summary: (a.ai_summary || a.original_summary).slice(0, 260),
        })),
      }));

      const prompt = `Bạn là trợ lý tổng hợp báo cáo tin tức nhanh cho điện thoại.
Dựa trên danh sách tin tức theo từng chủ đề dưới đây, hãy viết một bản báo cáo tiếng Việt súc tích, dễ đọc trong 2 phút, dịch toàn bộ nội dung tiếng Anh sang tiếng Việt tự nhiên.

Dữ liệu đầu vào:
${JSON.stringify(compactInput)}

Trả về đúng JSON:
{
  "overview": "2 câu tổng quan những điểm nóng nhất hôm nay",
  "sections": [
    {
      "topicId": "id chủ đề",
      "topicName": "Tên chủ đề",
      "summary": "Tóm tắt 3-4 dòng những tin nổi bật nhất và mẹo/lưu ý quan trọng (nếu có)",
      "articleIds": ["id1", "id2"]
    }
  ]
}`;

      const aiDigest = await callGeminiJson<{
        overview: string;
        sections: Digest['highlights'];
      }>(prompt);

      if (aiDigest && Array.isArray(aiDigest.sections) && aiDigest.sections.length > 0) {
        contentMarkdown += `> ${aiDigest.overview}\n\n`;
        for (const sec of aiDigest.sections) {
          const icon = topicMap.get(sec.topicId)?.icon || '📰';
          highlights.push(sec);
          contentMarkdown += `## ${icon} ${sec.topicName}\n${sec.summary}\n\n`;
        }
      }
    } catch (err) {
      console.error('[AI] Fallback tạo báo cáo cơ bản do lỗi Gemini:', err instanceof Error ? err.message : err);
    }
  }

  // Fallback nếu chưa cấu hình GEMINI_API_KEY hoặc AI gặp lỗi
  if (highlights.length === 0) {
    contentMarkdown += isAiConfigured()
      ? `_Tổng hợp tự động ${recentRows.length} tin mới nhất._\n\n`
      : `_Chế độ tổng hợp nhanh (Thêm GEMINI_API_KEY trong backend/.env để AI tự động dịch tiếng Việt và phân tích sâu hơn)._\n\n`;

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
