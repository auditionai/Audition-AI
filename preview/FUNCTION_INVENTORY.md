# FUNCTION INVENTORY — AUDITION-AI

> Danh sách đầy đủ toàn bộ chức năng hiện có của Audition-AI (từ nhỏ nhất đến Admin), dùng làm **chuẩn đối chiếu 100%** để đảm bảo cả 10 phiên bản Preview bảo toàn trọn vẹn chức năng.

---

## 1. Xác Thực, Phiên Làm Việc & Bảo Vệ Tài Khoản

| ID | Chức năng | Trang / Component | Kích hoạt & Dữ liệu | API / DB | Trạng thái UI |
|---|---|---|---|---|---|
| `F-AUTH-01` | Đăng nhập Email/Password | `Landing` modal, `Auth`, `AuthV2` | Submit form email + password | `signInWithEmail` -> Supabase Auth | Loading, lỗi sai thông tin, redirect `?next=` / `/home` |
| `F-AUTH-02` | Đăng ký tài khoản mới | `Landing` modal, `Auth`, `AuthV2` | Toggle sang Đăng ký + submit | `signUpWithEmail` -> Supabase Auth + `handle_new_user` | Loading, thông báo xác nhận, lỗi email trùng |
| `F-AUTH-03` | Đăng nhập Google OAuth | `Landing` modal, `Auth`, `AuthV2` | Click "Tiếp tục với Google" | `signInWithGoogle` -> Supabase OAuth | Redirect OAuth callback |
| `F-AUTH-04` | Chế độ Khách (Guest) | `Landing` modal | Click "Bỏ qua & Dùng thử" | Điều hướng `/home` không có session | Hiển thị nút Đăng nhập ở header/sidebar |
| `F-AUTH-05` | Đăng xuất | `Layout` dropdown, `Settings`, `ProfileV2` | Click "Đăng xuất" | `supabase.auth.signOut()`, `clearSupabaseSessionCache` | Chuyển về Landing / Login |
| `F-AUTH-06` | Khóa tài khoản & Bảo trì | `App.tsx`, `Layout.tsx` | Tự động kiểm tra `account_status` & `maintenance_mode` | `getUserProfile`, `getStartupSettings`, `subscribeMaintenanceMode` | Modal chặn toàn màn hình (trừ Admin) |
| `F-AUTH-07` | Điểm danh hàng ngày (+5 Vcoin) | `DailyCheckin`, `Home`, `Layout`, `MobileV2TopBar` | Click "Điểm danh" -> "Nhận thưởng" | `POST /api/checkin-reward` -> `daily_check_ins` + `apply_balance_transaction` | Lịch tháng, streak, chống spam `X-Audition-Device-Key` |

---

## 2. Trang Chủ, Thông Báo & Hướng Dẫn

| ID | Chức năng | Trang / Component | Kích hoạt & Dữ liệu | API / DB | Trạng thái UI |
|---|---|---|---|---|---|
| `F-HOME-01` | Banner Carousel 4 slide | `Home`, `HomeV2` | Click nút `<` / `>` / chấm hoặc CTA trên slide | Tĩnh + `onNavigate` | Chuyển slide mượt, CTA dẫn tới Dance Orders / Prompt / Checkin |
| `F-HOME-02` | Video Hướng dẫn A-Z | `Home`, `HomeV2` | Click play / "Rạp chiếu toàn màn hình" | `getTutorialVideo()` (`system_settings`) | Modal YouTube fullscreen |
| `F-HOME-03` | Danh mục 14 công cụ AI + Lọc | `Home`, `HomeV2`, `ToolsHubV2` | Chọn tab lọc (`Tất cả`, `Tạo Ảnh`, `Video`, `Chỉnh sửa`) & click card | `APP_CONFIG.main_features` + `getFeatureMaintenanceConfig` | Badge `HOT`, badge `Bảo trì` (khóa click nếu non-admin) |
| `F-HOME-04` | Thông báo hệ thống khi mở app | `AppNotificationPopups` (`SystemAnnouncementModal`) | Tự động hiện nếu `isActive` & chưa dismiss 12h | `getStartupSettings()` | Variant `info`/`promo`/`warning`, âm thanh ting, nút link MXH |
| `F-HOME-05` | Popup sự kiện Realtime | `AppNotificationPopups` (`AppEventPopup`) | Sự kiện thanh toán thành công / render xong / lỗi | `generation_terminal_events` Realtime + SePay return | CTA điều hướng `/gallery` hoặc `/topup` |
| `F-HOME-06` | Onboarding App Tour | `AppTour` | Tự chạy theo tần suất hoặc click nút "Hướng dẫn" trong Studio | `getAppToursConfig()` (`system_settings`) | Spotlight overlay, bước Trước/Tiếp/Bỏ qua |
| `F-HOME-07` | Marquee khuyến mãi & Light/Dark Theme | `Layout`, `ProfileV2` | Tự động từ `getActivePromotion`, toggle theme | `promotions` table, `localStorage` | Cập nhật `document.documentElement.classList` |

---

## 3. Studio Tạo Ảnh AI (`GenerationTool`, `PromptImageTool`, `WorkspaceImage`, `WorkspacePromptImage`)

| ID | Chức năng | Chi tiết điều khiển & Dữ liệu | API / DB |
|---|---|---|---|
| `F-GEN-01` | Chuyển đổi 8 chế độ ảnh Audition | `single_photo_gen` (1 NV) -> `group_8_gen` (8 NV); giữ/cập nhật số slot nhân vật tương ứng | `APP_CONFIG.main_features` |
| `F-GEN-02` | Upload & tùy chỉnh từng nhân vật (1–8) | Upload ảnh nhân vật -> nén & up R2 (`inputs/`), chọn giới tính (`Nữ`/`Nam`), **Trợ lý ảnh NV (`Tách Nền` / `Làm Nét` qua `runCharacterAssistantAction`)** | `/api/storage-upload-url`, `/api/direct-image-edit` |
| `F-GEN-03` | Ảnh mẫu bố cục (Pose Reference) | Upload ảnh mẫu (trừ `group_8_gen`), nút xem ảnh mẫu VD (`getGenerationGuideImages`) | `/api/storage-upload-url` |
| `F-GEN-04` | Chọn Style Preset | Chọn style mẫu Audition (`getStylePresets`) | `style_presets` / `/api/edge-config` |
| `F-GEN-05` | Nhập Prompt & Thư viện Prompt mẫu | Textarea prompt + modal chọn prompt từ `caulenhauClient` + tự động nhận prompt được stash từ `/prompt-library` | `caulenhauClient.from('images')` |
| `F-GEN-06` | Chọn Engine, Tỉ lệ, Độ phân giải, Chất lượng, Server | Filter theo `allowedModelsByFeature`, 8 tỉ lệ (`1:1`, `16:9`, `9:16`, `4:3`, `3:4`, `3:2`, `2:3`, `2.35:1`), `1K`/`2K`/`4K`, `low`/`medium`/`high`, server routing (`tst`/`gpti2`), badge giảm giá `GenerationDiscountPrice` | `model_pricing`, `tstCatalog`, `providerCatalog` |
| `F-GEN-07` | Kiểm tra Concurrency & Gửi lệnh Render | Kiểm tra giới hạn luồng (`useConcurrency`), cooldown 60s, trừ Vcoin & enqueue | `POST /api/queue-submit` -> `generated_images` |
| `F-GEN-08` | Tạo Ảnh AI Tự Do (`ai_image_tool`) | Upload tối đa 5 ảnh tham chiếu đa mục đích, prompt tự do (tối đa 10.000 ký tự), không chèn system prompt Audition | `POST /api/queue-submit` (`prompt_image_generate`) |

---

## 4. Studio Tạo Video AI & Motion Control (`VideoTool`, `WorkspaceVideo`)

| ID | Chức năng | Chi tiết điều khiển & Dữ liệu | API / DB |
|---|---|---|---|
| `F-VID-01` | Chế độ Video AI (`video_ai_gen`) | Upload Keyframe (+ End-frame tùy model), chọn model Video (`VEO3`, `Kling 2.5/2.6/3.0/O1`), tỉ lệ, chất lượng, thời lượng, bật/tắt âm thanh, server | `POST /api/queue-submit` (`video_generate`) |
| `F-VID-02` | AI Video Script Director (Claude) | Nhập phong cách, chủ đề, mood âm thanh, lời thoại, trend edit, text overlay -> tạo kịch bản đa cảnh tự động điền vào prompt | `POST /api/video-script-submit` + poll `GET /api/video-script-status` |
| `F-VID-03` | Chế độ Motion Control (`motion_control_gen`) | Upload ảnh nhân vật + video chuyển động mẫu (kiểm tra thời lượng client 3s–30s), prompt, model motion, giá theo giây (`VC/s`) | `POST /api/queue-submit` (`motion_generate`) |

---

## 5. Bộ Công Cụ Chỉnh Sửa Ảnh (`EditingTool`, `WorkspaceEdit`)

| ID | Chức năng | Chi tiết điều khiển & Dữ liệu | API / DB |
|---|---|---|---|
| `F-EDT-01` | Magic Editor Pro (`magic_editor_pro`) | Upload ảnh nguồn, nhập lệnh chỉnh sửa + 8 chip gợi ý nhanh, độ phân giải `1K`/`2K`/`4K`, engine | `POST /api/direct-image-edit` (`gpt-image-2`) |
| `F-EDT-02` | Tách Nền Pro (`remove_bg_pro`) | Upload ảnh nguồn, chọn độ phân giải, tự động tách nền giữ nhân vật | `POST /api/direct-image-edit` |
| `F-EDT-03` | Làm Nét & Upscale 4K (`sharpen_upscale`) | Upload ảnh nguồn, chọn độ phân giải `1K`/`2K`/`4K`, nâng cấp độ nét | `POST /api/direct-image-edit` |

---

## 6. Đặt Làm Video AI, Thư Viện Prompt, Lịch Sử & Nạp Tiền

| ID | Chức năng | Trang | Chi tiết & API / DB |
|---|---|---|---|
| `F-DNC-01` | Xem mẫu & Đặt làm Video Nhảy AI | `DanceVideoOrders` | Tìm kiếm/lọc mẫu (`dance_video_templates`), xem preview video, modal 3 bước (xem mẫu -> upload đủ số ảnh nhân vật -> nhập Zalo/ghi chú & đặt đơn `POST /api/dance-video-order`), theo dõi trạng thái đơn & tải video kết quả |
| `F-PRM-01` | Thư viện Câu lệnh (`caulenhau`) | `PromptLibrary` | Tìm kiếm ngữ nghĩa Việt/Anh, lọc danh mục 2..9, sắp xếp Mới nhất/Dùng nhiều, modal xem chi tiết, Copy prompt, "Sử dụng" (ghi nhận `trackPromptLibrarySampleUse` & điều hướng Studio) |
| `F-GAL-01` | Lịch sử tạo & Lịch sử Vcoin | `Gallery` | Tab `Tác phẩm` (lọc trạng thái, đếm ảnh/video/đang chạy, xóa đơn/hàng loạt, hủy job kèm xem trước hoàn tiền `/api/cancel-generation-job`, tải xuống `/api/download-proxy`, publish Showcase, modal Chi tiết & Progress Logs); Tab `Chi tiêu Vcoin` (`getUnifiedHistory`) |
| `F-TOP-01` | Nạp Vcoin & Thanh toán SePay | `TopUp`, `ManualPaymentGateway` | Banner KM + countdown, danh sách gói nạp, modal Checkout chọn/tự chọn Giftcode giảm giá (`GET /api/topup-giftcodes`), tạo link SePay (`POST /api/create-topup-payment` -> `/api/sepay-checkout`), đồng bộ kết quả `/api/sepay-sync-transaction` |
| `F-SET-01` | Hồ sơ, Bảo mật & Đổi Giftcode | `Settings`, `ProfileV2` | Cập nhật tên/avatar (`updateMyProfile`), đổi mật khẩu (`updatePasswordWithVerification`), nhập & nhận thưởng Giftcode (`POST /api/redeem-giftcode`), link vào Admin |
| `F-INF-01` | Trang Hướng dẫn, Giới thiệu, Hỗ trợ | `Guide`, `About`, `Support` | Nội dung hướng dẫn, thông tin nền tảng, kênh liên hệ hỗ trợ |

---

## 7. Hệ Thống Quản Trị Admin (`Admin.tsx`, `admin-v2/*`, `DanceVideoAdminWorkspace.tsx`, `AdminV2.tsx`)

1. **`overview`**: 6 KPI tổng quan (lượt truy cập, user mới, tổng user, ảnh hôm nay/tổng) + Bảng `AIUsageAnalyticsV2` (14 công cụ, lượt dùng, VC, doanh thu ước tính).
2. **`transactions`**: Duyệt / Từ chối / Xóa giao dịch nạp tiền (đơn lẻ & hàng loạt), nhãn SePay/Giftcode, làm mới.
3. **`users`**: Tìm theo email, lọc trạng thái (online, đã khóa, cảnh báo, vắng 60+/90+ ngày), sắp xếp, phân trang, xem lịch sử chi tiết (`/api/admin-user-history`), sửa tên/Vcoin (bắt buộc lý do)/avatar, reset mật khẩu (`/api/admin-reset-user-password`), mở khóa tài khoản (`/api/admin-account-lock`).
4. **`giftcode_abuse`**: Phát hiện gian lận IP/thiết bị/email, lọc, chọn hàng loạt, thu hồi Vcoin / cảnh báo / khóa tài khoản (`/api/admin-giftcode-action`).
5. **`queue`**: Giám sát Queue Jobs realtime (`admin-queue-jobs`), lọc email/trạng thái/loại/thời gian/stage/stuckOnly, Đối soát (`queue-reconcile`), Cứu job timeout (`force-rescue-failed-jobs`), xem chi tiết & logs (`admin-queue-job-detail`), ghi chú Admin (`admin-update-queue-job-note`), Dừng & hoàn tiền (`admin-stop-queue-job`), Thử lại theo provider (`admin-retry-queue-job`).
6. **`dance_video`**: Quản lý đơn đặt làm video AI (duyệt/xử lý/hoàn thành, upload video kết quả lên R2, xóa/hoàn tiền) + CRUD thư viện video mẫu (`/api/admin-dance-video`).
7. **`packages`**: CRUD gói nạp Vcoin + sắp xếp thứ tự hiển thị.
8. **`marketing`**: Sự kiện giảm giá tạo ảnh/video (%, phạm vi, lịch UTC+7), chiến dịch khuyến mãi nạp tiền, cấu hình banner giftcode, CRUD Giftcode (`reward` & `topup_discount`) + xem lịch sử sử dụng/vi phạm từng code.
9. **`pricing`**: Đồng bộ catalog TST/GPTi2, bật/tắt model hiển thị theo từng feature route, sắp xếp ưu tiên Provider & Server khả dụng realtime, bật/tắt Smart Backup Fallback, mở lại combo bị auto-hide, chỉnh sửa & lưu hàng loạt bảng giá Vcoin (`/api/admin-model-pricing`).
10. **`showcase`**: Quản lý ảnh publish Showcase trên R2 (upload mới, xóa vĩnh viễn).
11. **`styles`**: CRUD Style Preset + tự động phân tích prompt từ ảnh mẫu bằng AI (`analyzeStyleImage`).
12. **`tours`**: Trình dựng App Tour tách riêng Desktop/Mobile (bật/tắt toàn cục, tần suất, nhân bản, kéo thả thứ tự bước, chọn `targetId`).
13. **`system`**: Quét sức khỏe hệ thống (Claude, Supabase, R2), cấu hình link YouTube hướng dẫn, ảnh mẫu `VD Ảnh NV` / `VD Ảnh Mẫu`, popup thông báo khi mở app, cấu hình cổng SePay, bật/tắt Bảo trì toàn hệ thống & Bảo trì từng công cụ, quản lý Claude API Keys, SQL Fix modals, dọn dẹp tài nguyên hết hạn.
