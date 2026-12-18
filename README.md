# 📰 Tin Tức AI (iOS PWA + Android — Chi phí 0 đồng)

Ứng dụng điện thoại cá nhân hóa tự động gom tin tức **Trong nước & Quốc tế**, dịch sang tiếng Việt, tổng hợp thành **Báo cáo AI** và gửi thông báo về điện thoại.

## Chủ đề tích hợp sẵn (8 nhóm)
1. 💻 **IT & Lập trình** (VnExpress Số hóa, Tinh tế, Hacker News, TechCrunch, The Verge)
2. 🐙 **GitHub & Open Source** (GitHub Trending, Dev.to, tin mã nguồn mở VN)
3. 🤖 **AI & Công nghệ mới** (Hugging Face Blog, Google News AI VN & Quốc tế)
4. ✨ **Mẹo hay về AI** (Dev.to AI/Productivity, Mẹo dùng AI & Prompting VN & Quốc tế)
5. 📈 **Kinh tế** (VnExpress Kinh doanh, CafeF, CNBC)
6. 🧾 **Thuế** (Tổng cục Thuế, chính sách thuế, quyết toán thuế, OECD Global Tax)
7. 🔍 **Kiểm toán & Kinh nghiệm KTNN** (Kiểm toán Nhà nước, kinh nghiệm kiểm toán, INTOSAI)
8. 🏛️ **Ngân sách** (Ngân sách nhà nước, đầu tư công, Bộ Tài chính, Public Finance)

---

## ⭐ Cách 2 (Khuyên dùng cho iPhone): Cài thành App trên Màn hình chính (PWA 0 đồng)

App Web/PWA đã được đóng gói sẵn vào `backend/public` — chỉ cần chạy **1 dịch vụ duy nhất**, không cần Expo Go và không tốn phí Apple Developer.

### A. Chạy thử ngay trên iPhone qua Wi-Fi nhà (1 phút)
1. Nhấp đúp file `start-pwa.bat` trên máy tính Windows.
2. Mở trình duyệt **Safari** trên iPhone, truy cập `http://<IP-máy-tính>:4000` (vd `http://192.168.1.10:4000`).
3. Bấm nút **Chia sẻ (Share)** ở cạnh dưới → chọn **"Thêm vào Màn hình chính" (Add to Home Screen)** → bấm **Thêm**.

### B. Đưa lên Cloud miễn phí để dùng 24/7 (tắt máy tính vẫn chạy)
1. Tạo 1 repository mới trên **GitHub** và đẩy thư mục `news-ai-app` lên đó.
2. Đăng nhập **https://render.com** (miễn phí) → bấm **New +** → chọn **Blueprint** → chọn repo GitHub vừa tạo (Render sẽ tự đọc file `render.yaml`).
3. Trong phần Environment Variables trên Render, dán **Gemini API Key** miễn phí (lấy tại https://aistudio.google.com/apikey) vào biến `GEMINI_API_KEY`.
   *(Tùy chọn: dán thêm `TELEGRAM_BOT_TOKEN` và `TELEGRAM_CHAT_ID` để nhận báo cáo trực tiếp qua Telegram đúng giờ 07:30, 12:30, 20:30 mỗi ngày).*
4. Bấm **Apply** → đợi ~1 phút là có link `https://tin-tuc-ai.onrender.com`.
5. Mở link đó bằng **Safari trên iPhone** → bấm **Chia sẻ** → **"Thêm vào Màn hình chính"**. Xong!

---

## Cách 1: Chạy trực tiếp bằng Expo Go (Test Native Android / iOS)
1. Cài app **Expo Go** trên điện thoại.
2. Nhấp đúp `start-all.bat` trên máy tính và quét mã QR.

## Xây dựng lại PWA khi bạn sửa giao diện Mobile
```powershell
cd "D:\CV AI ANTI\news-ai-app\mobile"
npx.cmd expo export --platform web
cd "D:\CV AI ANTI\news-ai-app"
node scripts/prepare-pwa.mjs
```
