import 'dotenv/config';
import { initDatabase } from '../db.js';
import { syncAllNews } from '../services/crawler.js';
import { enrichPendingArticles, generateDigest } from '../services/aiService.js';
import { notifyNewDigest } from '../services/notificationService.js';

async function main() {
  initDatabase();
  console.log('⏳ Đang đồng bộ tin tức từ 8 chủ đề (VN & Quốc tế)...');
  const syncRes = await syncAllNews();
  console.log(
    `✅ Xong cào tin: ${syncRes.newArticles} bài mới (${syncRes.sourcesSucceeded}/${syncRes.sourcesChecked} nguồn thành công).`,
  );
  if (syncRes.errors.length > 0) {
    console.log('⚠️ Một số nguồn gặp lỗi tạm thời:', syncRes.errors.slice(0, 5));
  }

  const aiRes = await enrichPendingArticles(10);
  console.log(`🤖 AI xử lý: ${aiRes.processed} bài${aiRes.skippedReason ? ` (${aiRes.skippedReason})` : ''}`);

  if (process.argv.includes('--digest')) {
    const digest = await generateDigest();
    console.log(`📰 Đã tạo báo cáo: ${digest.title} (${digest.articleCount} tin)`);
    if (process.argv.includes('--push')) {
      const push = await notifyNewDigest(digest);
      console.log('🔔 Kết quả gửi thông báo:', push);
    }
  }
}

main().catch((err) => {
  console.error('❌ Lỗi:', err);
  process.exit(1);
});
