import { db, getSettings } from '../db.js';
import { Digest } from '../types.js';

export interface PushResult {
  expoSent: number;
  telegramSent: boolean;
  errors: string[];
}

export async function sendPushNotification(
  title: string,
  body: string,
  data?: Record<string, unknown>,
): Promise<PushResult> {
  const settings = getSettings();
  const result: PushResult = { expoSent: 0, telegramSent: false, errors: [] };

  if (!settings.pushEnabled) {
    return result;
  }

  // 1. Gửi Expo Push Notification (Android & iOS — miễn phí)
  const tokenRows = db.prepare(`SELECT token FROM push_tokens`).all() as Array<{ token: string }>;
  const validTokens = tokenRows
    .map((r) => r.token)
    .filter((t) => t.startsWith('ExponentPushToken[') || t.startsWith('ExpoPushToken['));

  if (validTokens.length > 0) {
    try {
      const messages = validTokens.map((to) => ({
        to,
        sound: 'default',
        title,
        body: body.slice(0, 180),
        data: data || {},
      }));

      const res = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(messages),
        signal: AbortSignal.timeout(10000),
      });

      if (res.ok) {
        result.expoSent = validTokens.length;
      } else {
        result.errors.push(`Expo Push HTTP ${res.status}`);
      }
    } catch (err) {
      result.errors.push(err instanceof Error ? err.message : String(err));
    }
  }

  // 2. Tùy chọn gửi song song qua Telegram Bot (nếu người dùng cấu hình .env)
  const tgToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const tgChatId = (process.env.TELEGRAM_CHAT_ID || '').trim();
  if (tgToken && tgChatId) {
    try {
      const tgRes = await fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: tgChatId,
          text: `📰 *${title}*\n\n${body.slice(0, 3500)}`,
          parse_mode: 'Markdown',
        }),
        signal: AbortSignal.timeout(10000),
      });
      if (tgRes.ok) {
        result.telegramSent = true;
      } else {
        result.errors.push(`Telegram HTTP ${tgRes.status}`);
      }
    } catch (err) {
      result.errors.push(err instanceof Error ? err.message : String(err));
    }
  }

  return result;
}

export async function notifyNewDigest(digest: Digest): Promise<PushResult> {
  const preview =
    digest.highlights.length > 0
      ? digest.highlights
          .slice(0, 3)
          .map((h) => `${h.topicName}: ${h.summary.split('\n')[0]}`)
          .join(' • ')
      : `Đã tổng hợp ${digest.articleCount} tin tức mới theo chủ đề bạn quan tâm.`;

  return sendPushNotification(`📰 ${digest.title}`, preview, {
    type: 'digest',
    digestId: digest.id,
  });
}
