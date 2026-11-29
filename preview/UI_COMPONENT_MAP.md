# UI COMPONENT MAP — AUDITION-AI

> Bản đồ các thành phần giao diện hiện tại trên cả Desktop (`components/`, `views/`) và Mobile V2 (`mobile-app/src/v2/`), giúp đối chiếu 1:1 khi thiết kế 10 phiên bản Preview.

---

## 1. Khung Giao Diện Chính (App Shells)

| Thành phần | Desktop (`components/Layout.tsx`) | Mobile V2 (`MobileV2Layout.tsx`) | Ghi chú cho 10 Preview |
|---|---|---|---|
| **Navigation chính** | Sidebar trái thu gọn được (`Trang Chủ`, `Tạo Ảnh AI`, `Tạo Video AI`, `Đặt Làm Video AI`, `Thư Viện Câu Lệnh`, `Nạp Vcoin`, `Lịch Sử Tạo`, `Quản Trị Admin`) + Floating dock (`lg:hidden`) | Bottom Tab Bar 5 mục (`Home`, `Mẫu HOT`, `Lịch sử tạo`, `Nạp tiền`, `Tài khoản`) + `ToolsHubV2` | Mỗi Preview phải thiết kế hệ thống Navigation riêng biệt (Top rail, Floating dock, Command palette, Split rail, Bento drawer, v.v.) |
| **Header / Topbar** | Nút thu gọn menu, Breadcrumb (`Studio > ...`), nút Light/Dark | Logo `AUDITION AI`, nút `Điểm danh`, Pill số dư Vcoin | Khắc phục triệt để lỗi đè chữ trên mobile `390px` |
| **Telemetry & Ví** | `QueueStatGroup` (Ảnh/Video/Chờ/Sức chứa) + Card Vcoin + Profile dropdown | Pill Vcoin trên TopBar + Thẻ số dư trong `ProfileV2` | Format `Infinity` thành `∞` / `Không giới hạn`, tránh raw JS `Infinity` |
| **Thông báo & Tour** | `SystemAnnouncementModal`, `AppEventPopup`, `AppTour`, `NotificationSystem` | `SystemAnnouncementModal`, `AppEventPopup`, `DailyCheckin` | Giữ nguyên hook dữ liệu, nâng cấp UI modal/toast theo từng theme |

---

## 2. Bản Đồ Component Theo Trang

| Trang | Thành phần UI cốt lõi |
|---|---|
| **Landing (`/`)** | Navbar, Promo Marquee, Hero + CTA, 3 Live Stat Cards, 4 Feature Cards, 4-Step Workflow, AI Showcase Marquee, Vcoin Shop (8 gói), 4 FAQ Accordions, Footer, Auth Modal |
| **Auth (`/login`, `/register`)** | Tabs Đăng nhập/Đăng ký, Input Email/Password (hiện/ẩn mật khẩu), Google OAuth CTA, Guest bypass (nếu từ Landing) |
| **Home (`/home`)** | 4-Slide Hero Carousel, Video Hướng dẫn A-Z + Cinema Modal, 3 Quick-Start Cards, Bộ lọc 4 nhóm + Grid 14 Công cụ AI, Card Điểm danh |
| **Image Studio (`/generate/image`)** | Thanh chọn 8 chế độ Audition (`single`..`group8`) + `ai_image_tool`, Slot nhân vật 1–8 (Upload R2 + Giới tính + **Trợ lý `Tách Nền` / `Làm Nét`**), Pose Reference + ảnh mẫu VD, Style Preset picker, Prompt + Modal Prompt Mẫu, 6 AI Engine cards, 8 Tỉ lệ ảnh, Độ phân giải (`1K`/`2K`/`4K`), Chất lượng GPT, Server selector, Badge Giảm giá + Countdown, Queue guard, Nút Render |
| **Video & Motion Studio (`/generate/video`)** | Switcher `Tạo Video AI` / `Motion Control`, Upload Keyframe/Endframe hoặc Ảnh NV + Video Motion (check 3–30s), **AI Script Director (Claude)**, Model Video (`Veo`/`Kling`), Tỉ lệ, Thời lượng, Âm thanh, Server, Tính giá `VC/s` |
| **Editing Tools (`/tools/:toolId`)** | Switcher 3 tool (`magic_editor_pro`, `remove_bg_pro`, `sharpen_upscale`), Upload ảnh nguồn, Prompt + 8 chip gợi ý (Magic Editor), Độ phân giải, Engine, Nút Thực hiện |
| **Dance Video Orders (`/dat-lam-video-ai`)** | Hero SLA, Tìm kiếm & Lọc danh mục, Grid Video Mẫu (preview + giá), Modal đặt đơn 3 bước (Xem mẫu -> Upload ảnh NV -> Thông tin Zalo/Ghi chú), Danh sách đơn đã đặt |
| **Prompt Library (`/prompt-library`)** | Tìm kiếm, Hot tags, Tabs danh mục 2–9, Sắp xếp Mới nhất/Dùng nhiều, Grid thẻ Prompt, Modal xem chi tiết + Copy + Sử dụng |
| **Gallery (`/gallery`)** | Summary counters, Tabs `Tác phẩm` / `Chi tiêu Vcoin`, Lọc trạng thái, Chọn hàng loạt + Xóa, Hủy job (preview hoàn tiền), Tải xuống, Publish Showcase, Modal Chi tiết & Progress Logs |
| **TopUp & Gateway (`/topup`, `/payment-gateway`)** | Banner KM + Countdown, Grid gói nạp (sắp xếp đúng thứ tự giá trị), Modal Checkout + Bộ chọn Giftcode giảm giá, Redirect SePay / QR Chuyển khoản |
| **Profile & Settings (`/profile`)** | Avatar + Đổi avatar, Tên hiển thị, Đổi mật khẩu, Nhập Giftcode, Theme Switch, Link Guide/About/Support, Nút vào Admin (nếu `isAdmin`), Đăng xuất |
| **Admin Control Center (`/admin`)** | Health Chips (`Claude AI`, `Supabase`, `R2`), 13 Tab điều hướng (`overview`, `transactions`, `users`, `giftcode_abuse`, `queue`, `dance_video`, `packages`, `marketing`, `pricing`, `showcase`, `styles`, `tours`, `system`) trên Desktop + Giao diện quản trị tối ưu trên Mobile |
