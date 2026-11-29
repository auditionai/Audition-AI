# FILE STRUCTURE — AUDITION-AI

> Bản đồ cấu trúc thư mục và vai trò từng file quan trọng trong dự án gốc (không bao gồm thư mục `preview/` đang xây dựng).

---

## 1. Root Files

| File | Vai trò |
|---|---|
| `index.html` | Entry HTML, tải font `Be Vietnam Pro` & `Inter`, GA `G-32R3PLY2JT`, CSS tokens Light/Dark |
| `index.tsx` | Mount React `<App />` và `tailwind.css` |
| `App.tsx` | Bộ điều phối chính: chọn `MobileApp` vs `DesktopApp` vs `PreviewRouter`, quản lý Desktop History routing, Realtime `generation_terminal_events`, Modals hệ thống |
| `constants.ts` | `APP_CONFIG` (tên app, version `42.0`, 7 menu item chính, 14 `main_features`) |
| `types.ts` | Toàn bộ TypeScript interfaces (`ViewId`, `Feature`, `GeneratedImage`, `AdminQueueJob`, `CreditPackage`, `DanceVideoTemplate`, `DanceVideoJob`, v.v.) |
| `tailwind.config.cjs` | Cấu hình Tailwind (`audi.*` palette, animations, `darkMode: 'class'`) |
| `vite.config.ts` | Cấu hình Vite build, manualChunks, proxy `/api` -> `http://127.0.0.1:9999/.netlify/functions/*` |
| `netlify.toml` | Redirects 55 `/api/*` -> Netlify Functions, SPA fallback, cấu hình `QUEUE_WORKER_MODE` |
| `wrangler.jsonc` | Legacy Cloudflare stub config |

---

## 2. `views/` (Desktop Views & CSS)

| File | Vai trò |
|---|---|
| `views/Landing.tsx` | Trang giới thiệu công khai (`/`), showcase marquee, Vcoin Shop, FAQ, Auth modal |
| `views/Auth.tsx` | Trang Đăng nhập (`/login`) & Đăng ký (`/register`) độc lập |
| `views/Home.tsx` | Trang chủ sau đăng nhập (`/home`, `/app`): Hero carousel, video hướng dẫn, 14 công cụ AI, điểm danh |
| `views/ToolWorkspace.tsx` | Bộ điều phối workspace theo `feature.toolType` (`GenerationTool`, `PromptImageTool`, `VideoTool`, `EditingTool`) |
| `views/features/GenerationTool.tsx` | Studio tạo ảnh Audition 3D (1–8 nhân vật, style preset, pose ref, engine/ratio/res/server) |
| `views/features/PromptImageTool.tsx` | Studio Tạo Ảnh AI Tự Do (`ai_image_tool`, tối đa 5 ảnh tham chiếu) |
| `views/features/VideoTool.tsx` | Studio Tạo Video AI (`video_ai_gen`) & Motion Control (`motion_control_gen`) + AI Script Director |
| `views/features/EditingTool.tsx` | Bộ công cụ chỉnh sửa nhanh (`magic_editor_pro`, `remove_bg_pro`, `sharpen_upscale`) |
| `views/Gallery.tsx` | Lịch sử tạo ảnh/video (`Tác phẩm`) & lịch sử biến động Vcoin (`Chi tiêu Vcoin`), log chi tiết, publish showcase |
| `views/PromptLibrary.tsx` | Thư viện câu lệnh mẫu (`caulenhauClient`), tìm kiếm, lọc nhóm, nạp prompt sang Studio |
| `views/DanceVideoOrders.tsx` | Đặt làm Video AI theo mẫu Dance TikTok (chọn mẫu, upload ảnh nhân vật, theo dõi đơn) |
| `views/TopUp.tsx` | Nạp Vcoin qua SePay QR, chọn gói nạp, áp dụng giftcode giảm giá |
| `views/ManualPaymentGateway.tsx` | Cổng thanh toán chuyển khoản thủ công / QR fallback (`/payment-gateway`) |
| `views/Settings.tsx` | Cài đặt tài khoản (`/profile`): Hồ sơ, Bảo mật (đổi mật khẩu), Nhập Giftcode, nút vào Admin |
| `views/Guide.tsx` | Trang Hướng dẫn sử dụng (`/guide`) |
| `views/About.tsx` | Trang Giới thiệu (`/about`) |
| `views/Support.tsx` | Trung tâm Hỗ trợ khách hàng (`/support`) |
| `views/Admin.tsx` | Trung tâm Quản trị Desktop (13 tab: Tổng quan, Giao dịch, User, Vi phạm code, Queue, Dance Video, Gói nạp, Sự kiện & Code, Bảng giá, Ảnh publish, Style mẫu, Hướng dẫn, Hệ thống) |
| `views/DanceVideoAdminWorkspace.tsx` | Sub-workspace Admin quản lý đơn đặt làm video AI & thư viện video mẫu |
| `views/admin-v2/AdminOperations.tsx` | Các bảng thao tác V2: `TransactionsWorkspaceV2`, `UsersWorkspaceV2`, `GiftcodeAbuseWorkspaceV2` |
| `views/admin-v2/AIUsageAnalyticsV2.tsx` | Bảng phân tích hiệu suất sử dụng 14 công cụ AI |
| `views/admin-v2/QueueWorkspaceV2.tsx` | Workspace giám sát Queue Jobs realtime, cứu job, đối soát, retry theo provider |

---

## 3. `components/` (Shared Desktop & Global UI)

| File | Vai trò |
|---|---|
| `components/Layout.tsx` | Khung giao diện Desktop: Sidebar thu gọn được, Queue HUD, Vcoin card, Profile dropdown, Top header, Promo marquee, Floating mobile dock |
| `components/AppNotificationPopups.tsx` | `SystemAnnouncementModal` (thông báo khi mở app) & `AppEventPopup` (nạp tiền / render xong / lỗi) |
| `components/AppTour.tsx` | Hệ thống hướng dẫn từng bước (`data-tour-id` spotlight overlay) |
| `components/DailyCheckin.tsx` | Modal lịch điểm danh hàng ngày nhận +5 Vcoin |
| `components/DesktopAtmosphere.tsx` | Hiệu ứng nền trang trí (aurora, grid, particles) |
| `components/GenerationDiscountPrice.tsx` | Badge hiển thị giá gốc, giá giảm & đếm ngược sự kiện |
| `components/Icons.tsx` | Bộ icon wrapper thống nhất |
| `components/NotificationSystem.tsx` | Toast notification & Confirm dialog context |
| `components/useModalViewportLock.ts` | Hook khóa cuộn viewport khi mở modal |

---

## 4. `mobile-app/src/` (Mobile V2 Shell)

| Đường dẫn | Vai trò |
|---|---|
| `mobile-app/src/App.tsx` | Router chính cho Mobile (`BrowserRouter`), `AuthContext`, `ThemeContext`, `NotificationProvider` |
| `mobile-app/src/contexts/AuthContext.tsx` | Quản lý phiên đăng nhập, hồ sơ user, balance, role trên Mobile |
| `mobile-app/src/contexts/ThemeContext.tsx` | Quản lý Light / Dark / System theme trên Mobile |
| `mobile-app/src/v2/components/MobileV2Layout.tsx` | Khung Mobile V2 (`AuroraBackdrop` + `MobileV2TopBar` + `<main>` + `MobileV2BottomNav`) |
| `mobile-app/src/v2/components/MobileV2TopBar.tsx` | Thanh trên cùng: Logo, nút Điểm danh, pill Vcoin |
| `mobile-app/src/v2/components/MobileV2BottomNav.tsx` | Thanh 5 tab dưới cùng (`Home`, `Mẫu HOT`, `Lịch sử tạo`, `Nạp tiền`, `Tài khoản`) |
| `mobile-app/src/v2/components/V2RouteHero.tsx` | Header hero theo từng route kèm nút quay lại |
| `mobile-app/src/v2/views/*` | 18 view tối ưu cho Mobile (`AuthV2`, `HomeV2`, `ToolsHubV2`, `WorkspaceImage`, `WorkspacePromptImage`, `WorkspaceVideo`, `WorkspaceEdit`, `GalleryV2`, `PromptLibraryV2`, `DanceVideoOrdersV2`, `TopUpV2`, `PaymentGateway`, `ProfileV2`, `AdminV2`, `About`, `Guide`, `Support`, `V2FeatureViews`) |

---

## 5. `services/`, `shared/`, `utils/` (Business Logic & Data Layer — BẤT KHẢ XÂM PHẠM)

- **`services/`**: `supabaseClient.ts`, `economyService.ts`, `serverQueueService.ts`, `concurrencyService.ts`, `storageService.ts`, `directImageEditService.ts`, `characterImageAssistService.ts`, `characterImageReviewService.ts`, `geminiService.ts`, `videoScriptDirectorService.ts`, `danceVideoService.ts`, `tstVideoService.ts`, `tstCatalog.ts`, `providerCatalog.ts`, `downloadService.ts`, `analyticsService.ts`.
- **`shared/`**: `caulenhauSamples.ts`, `providerRouting.ts`, `gommoServerRouting.ts`, `queueKinds.ts`, `queueRecipes.ts`, `queueErrorClassifier.ts`, `queueRescueState.ts`, `queueLogText.ts`, `providerDisplay.ts`, `providerResultUrl.ts`, `imageEditPrompts.ts`, `imagePromptDefaults.ts`, `shellDetection.ts`, `videoScriptCompiler.ts`, `videoModelPresentation.ts`, `generationSectionTips.ts`, `videoGenerationTips.ts`.
- **`utils/`**: `browserTasks.ts`, `imageProcessor.ts`.

---

## 6. Backend (`netlify/functions/`, `cloudflare/`, `supabase/`)

- **`netlify/functions/`**: 57 endpoint handlers + 21 module nội bộ (`_*.ts`).
- **`cloudflare/`**: 10 Edge/Queue/Storage/Notify workers + cấu hình `*.wrangler.jsonc` + `d1/001_app_visits.sql`.
- **`supabase/migrations/`**: Toàn bộ lịch sử schema, RLS policies, triggers và RPC functions.
