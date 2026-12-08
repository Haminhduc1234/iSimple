# iSimple — Web App Lịch Âm Dương, Thu Chi & Thông Báo

Ứng dụng web responsive chạy mượt trên cả **Desktop** (Sidebar đa cột) và **Mobile** (Bottom Navigation + PWA), xây dựng bằng **Next.js (App Router)**, **Tailwind CSS**, **Flaticon UIcons**, lưu trữ trên **Firebase** và tối ưu để deploy lên **Vercel**.

## Tính năng chính

1. **Xem Lịch Âm Dương Việt Nam**
   - Chuyển đổi chính xác Dương lịch ↔ Âm lịch (múi giờ UTC+7), hỗ trợ tháng nhuận.
   - Hiển thị Can Chi (Năm, Tháng, Ngày), Ngày Hoàng Đạo, Giờ Hoàng Đạo và các ngày lễ lớn.
   - Ghi chú sự kiện theo ngày và công cụ đổi ngày Âm ↔ Dương nhanh.

2. **Quản lý Thu Chi hàng ngày**
   - Ghi nhận Khoản Thu / Khoản Chi theo danh mục với icon Flaticon trực quan.
   - Thống kê Tổng Thu, Tổng Chi, Số dư tháng, cơ cấu chi tiêu theo danh mục và nhóm giao dịch theo ngày.

3. **Bắn thông báo cho người dùng**
   - Hộp thư thông báo In-App real-time (đánh dấu đã đọc, mức độ ưu tiên: Thông thường / Quan trọng / Khẩn cấp).
   - Gửi thông báo tới **Tất cả người dùng** hoặc **Từng người dùng cụ thể**.
   - Hỗ trợ **Web Push Notification (Firebase Cloud Messaging)** qua API Route `/api/notifications/send` và `public/firebase-messaging-sw.js`.

4. **Chế độ Demo (Không cần cấu hình Firebase trước)**
   - Nếu chưa điền biến môi trường Firebase, ứng dụng tự động chạy **Chế độ Demo** với dữ liệu mẫu lưu trong `localStorage` để bạn kiểm thử giao diện ngay lập tức.

---

## Cài đặt & Chạy Local

```bash
npm install
cp .env.example .env.local
npm run dev
```

Mở trình duyệt tại `http://localhost:3000`.

---

## Cấu hình Firebase

1. Tạo project tại [Firebase Console](https://console.firebase.google.com/).
2. Bật **Authentication** (Email/Password và/hoặc Google).
3. Bật **Cloud Firestore** và dán nội dung từ `firestore.rules` vào tab **Rules**.
4. Vào **Project Settings → General → Your apps (Web)** để lấy các biến `NEXT_PUBLIC_FIREBASE_*`.
5. Vào **Project Settings → Cloud Messaging → Web Push certificates** để tạo **VAPID Key** (`NEXT_PUBLIC_FIREBASE_VAPID_KEY`).
6. Vào **Project Settings → Service accounts → Generate new private key** để lấy `FIREBASE_CLIENT_EMAIL` và `FIREBASE_PRIVATE_KEY` cho API gửi Push trên server.

---

## Deploy lên Vercel

1. Push mã nguồn lên GitHub / GitLab / Bitbucket.
2. Import repository vào [Vercel](https://vercel.com/).
3. Thêm toàn bộ các biến môi trường trong `.env.example` vào **Project Settings → Environment Variables** trên Vercel.
4. Nhấn **Deploy** (Vercel tự nhận diện Next.js và cấu hình header cho `firebase-messaging-sw.js` qua `vercel.json`).
