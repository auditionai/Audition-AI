# PROJECT ANALYSIS — AUDITION-AI

> **Mục tiêu tài liệu**: Tổng quan toàn diện kiến trúc, công nghệ, luồng dữ liệu, cơ chế xác thực/phân quyền và mô hình vận hành của **Audition-AI (`AUDITION AI Studio 42.0`)** trước khi thiết kế và triển khai 10 phiên bản giao diện độc lập (`preview1`–`preview10`).

---

## 1. Tổng Quan Sản Phẩm & Công Nghệ

- **Tên ứng dụng**: `AUDITION AI Studio 42.0` (`constants.ts` -> `APP_CONFIG.app`)
- **Miền sản phẩm**: Nền tảng tạo ảnh 3D, tạo video AI, điều khiển chuyển động (Motion Control), chỉnh sửa ảnh AI và đặt làm video nhảy AI theo phong cách Audition, tích hợp hệ thống ví Vcoin, nạp tiền SePay QR, Giftcode, Điểm danh hàng ngày, Thư viện Prompt và Trung tâm Quản trị Admin.
- **Ngôn ngữ mặc định**: Tiếng Việt (`vi`), hỗ trợ type `Language = 'vi' | 'en'`.
- **Theme mặc định**: Light/Dark (`Theme = 'light' | 'dark'`, desktop phát hiện `prefers-color-scheme: dark`, mobile có `ThemeContext` hỗ trợ Light/Dark/System).

### Tech Stack Chính (`package.json`)
| Lớp | Công nghệ & Phiên bản | Vai trò |
|---|---|---|
| **Frontend Core** | React `^18.3.1`, TypeScript `^5.5.3`, Vite `^5.4.1` | SPA & Code-splitting (`React.lazy`) |
| **Routing** | `react-router-dom` `^6.30.3` (Mobile V2), History API (`App.tsx` Desktop) | Điều hướng đa nền tảng |
| **Styling** | Tailwind CSS `^3.4.17`, PostCSS `^10.5.4`, CSS Variables | Utility classes + custom CSS tokens |
| **Animation & 3D** | `gsap` `^3.15.1`, `three` `^0.187.0` (`@types/three`) | Motion & 3D WebGL/WebGPU |
| **Icons & Charts** | `lucide-react` `^0.469.0`, `recharts` `^2.12.7` | Biểu tượng & biểu đồ |
| **Client Vision** | `@mediapipe/tasks-vision` `^0.10.35` | Phân tích dáng/khuôn mặt phía client (`utils/imageProcessor.ts`) |
| **Auth & DB Client** | `@supabase/supabase-js` `^2.99.2` | Auth, PostgreSQL REST/RPC, Realtime |
| **Backend Serverless** | Netlify Functions (`@netlify/functions` `^5.1.5`), Express `^5.2.1` | API nghiệp vụ, SePay, Admin, Proxy |
| **Edge & Queues** | Cloudflare Workers, Queues, R2, KV, D1 (`cloudflare/*.js`) | Edge API routing, R2 media, Queue workers |
| **AI Providers** | Trạm Sáng Tạo (TST), GPTi2 (`gpti2.store`), Claude Vision/Director (`claude-sonnet-4-6`) | Render ảnh, video, motion, phân tích style & kịch bản |
| **Testing** | Playwright `^1.52.0`, ESLint `^8.57.1` | E2E/UI verification & linting |

---

## 2. Kiến Trúc Tổng Thể (High-Level Architecture)

```text
+-----------------------------------------------------------------------+
|                         CLIENT (Browser SPA)                          |
|  index.tsx -> App.tsx                                                 |
|   ├── /preview1..10/*  -> preview/PreviewRouter.tsx (Isolated UIs)    |
|   ├── Mobile (<=767px) -> mobile-app/src/App.tsx (React Router v6)    |
|   └── Desktop (>767px) -> AppContent + components/Layout.tsx          |
+-----------------------------------+-----------------------------------+
                                    |
        +---------------------------+---------------------------+
        v                                                       v
+-------------------------------+               +-------------------------------+
|    Supabase (PostgreSQL)      |               |   Edge API (/api/*)           |
|  - Auth (Email + Google)      |               |  Cloudflare api-worker.js     |
|  - RLS + SECURITY DEFINER RPC |               |   ├── R2 (Images/Video)       |
|  - Realtime:                  |               |   ├── KV (Config Cache)       |
|    generation_terminal_events |               |   ├── D1 (app_visits)         |
+-------------------------------+               |   └── Proxy -> Netlify Fn     |
                                                +---------------+---------------+
                                                                |
                                        +-----------------------+-----------------------+
                                        v                       v                       v
                              +------------------+    +------------------+    +------------------+
                              | CF Queue Router  |    | CF Direct Edit / |    | External APIs    |
                              | -> GPTi2 Worker  |    | Video Script /   |    | - TST API        |
                              | -> TST Worker    |    | Operations Cron  |    | - GPTi2 Store    |
                              +------------------+    +------------------+    | - Claude Gateway |
                                                                              | - SePay / TG Bot |
                                                                              +------------------+
```

---

## 3. Cơ Chế Dual-Shell (Desktop vs Mobile)

- File `shared/shellDetection.ts` quyết định shell dựa trên:
  1. Query override: `?desktop=1` hoặc `?mobile=1`.
  2. Viewport width: `Math.min(window.innerWidth, document.documentElement.clientWidth) <= 767` -> Mobile Shell (`mobile-app/src/App.tsx`), ngược lại -> Desktop Shell (`App.tsx`).
- **Điểm quan trọng cho Preview**: Mỗi phiên bản `preview1`–`preview10` chạy trong `preview/PreviewRouter.tsx` độc lập khỏi `MobileApp` và `DesktopApp`, tự quản lý responsive (Desktop + Mobile layout riêng biệt nhưng đồng bộ concept) và tái sử dụng nguyên vẹn tầng `services/*` & `shared/*` của hệ thống gốc.

---

## 4. Cơ Chế Xác Thực, Phân Quyền & Bảo Mật

1. **Authentication (`services/supabaseClient.ts`)**:
   - Đăng nhập Email/Mật khẩu (`signInWithEmail`), Đăng ký (`signUpWithEmail`), Google OAuth (`signInWithGoogle`).
   - Lưu session cache 5 giây; gắn header `Authorization: Bearer <jwt>` và `X-Audition-Device-Key: <uuid>` (chống lạm dụng điểm danh / giftcode đa tài khoản).
2. **Authorization (RBAC)**:
   - Bảng `public.users` chứa `is_admin`, `is_vip`, `account_status` (`active`/`warned`/`locked`), `vcoin_balance`.
   - RLS `check_is_admin()` bảo vệ toàn bộ dữ liệu nhạy cảm.
   - Các thao tác tiền tệ (cộng/trừ Vcoin, thanh toán SePay, enqueue job, hoàn tiền, giftcode) đều nằm trong PostgreSQL `SECURITY DEFINER` RPC chỉ cấp quyền cho `service_role`.
3. **Bảo Vệ Trạng Thái & Chế Độ Bảo Trì**:
   - `maintenance_mode` khóa toàn hệ thống đối với non-admin.
   - `feature_maintenance` khóa từng tính năng trong `APP_CONFIG.main_features` đối với non-admin.
   - `account_status === 'locked'` hiển thị modal khóa tài khoản với lý do cụ thể.

---

## 5. Luồng Xử Lý Dữ Liệu Chính

1. **Luồng Tạo Ảnh / Video AI (Queue Pipeline)**:
   - Client chuẩn hóa/nén ảnh tham chiếu (`utils/imageProcessor.ts`) -> lấy Signed URL qua `/api/storage-upload-url` -> upload trực tiếp lên Cloudflare R2 (`inputs/`).
   - Client gọi `enqueueServerJob()` (`POST /api/queue-submit`) với `queueKind` và `recipe` (`shared/queueRecipes.ts`).
   - Backend kiểm tra giá (`model_pricing` + `generation_discount`), trừ Vcoin an toàn qua RPC, tạo dòng `generated_images` (`status: 'queued'`), đẩy job vào Cloudflare Queue Router (`gpti2` hoặc `tst`).
   - Worker xử lý, lưu kết quả vào R2 (`users/{uid}/generated/...`), cập nhật `generated_images` -> trigger `generation_terminal_events` -> Desktop nhận Realtime event + popup thông báo; Mobile/Gallery poll nhẹ qua `/api/gallery-images`.
2. **Luồng Chỉnh Sửa Ảnh Trực Tiếp (Direct Edit)**:
   - `magic_editor_pro`, `remove_bg_pro`, `sharpen_upscale` gọi `/api/direct-image-edit`, xử lý qua `gpt-image-2` và lưu R2.
3. **Luồng Nạp Vcoin (SePay)**:
   - Client chọn gói (`credit_packages`) + áp dụng Giftcode giảm giá (`topup_discount`) -> `POST /api/create-topup-payment` -> redirect sang `/api/sepay-checkout` -> thanh toán QR SePay -> Webhook `/api/sepay-ipn` hoặc đồng bộ `/api/sepay-sync-transaction` cộng Vcoin.
