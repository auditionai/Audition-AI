# ROUTE MAP — AUDITION-AI

> Bản đồ toàn bộ đường dẫn (URL), `ViewId`, phân quyền và sự khác biệt định tuyến giữa Desktop, Mobile V2 và Preview.

---

## 1. Bảng Định Tuyến Chính Thức (Production)

| URL Path | Desktop (`App.tsx`) | Mobile V2 (`mobile-app/src/App.tsx`) | Quyền truy cập | Ghi chú |
|---|---|---|---|---|
| `/` | `<Landing />` | `<AuthV2 />` (chưa login) / Redirect `/home` (đã login) | Công khai | Desktop có trang Landing marketing; Mobile vào thẳng Auth/Home |
| `/login` | `<Auth initialMode="login" />` | `<AuthV2 />` | Công khai | Hỗ trợ `?next=<path>` |
| `/register` | `<Auth initialMode="register" />` | `<AuthV2 />` | Công khai | Chế độ đăng ký |
| `/home`, `/app` | `<Home />` (`view='home'`) | `<HomeV2 />` | Công khai (Guest) / User | Trang chủ chính |
| `/tools-hub`, `/tools-hub/:category` | *(Không có route riêng, dùng Home/Sidebar)* | `<ToolsHubV2 />` | User | Trung tâm gom nhóm 14 công cụ trên Mobile |
| `/generate/image` | `<ToolWorkspace />` -> `GenerationTool` (hoặc `PromptImageTool` nếu `?tool=ai_image_tool`) | `<ImageStudioV2 />` (`WorkspaceImage`) | User | Hỗ trợ `?tool=single_photo_gen`..`group_8_gen`, `ai_image_tool` |
| `/generate/video` | `<ToolWorkspace />` -> `VideoTool` | `<VideoStudioV2 />` (`WorkspaceVideo`) | User | Hỗ trợ `?tool=video_ai_gen` / `motion_control_gen` |
| `/tools/ai-image` | Fallback `DEFAULT_EDIT_FEATURE` trên Desktop | `<PromptImageStudioV2 />` (`WorkspacePromptImage`) | User | Desktop truy cập qua `/generate/image?tool=ai_image_tool` |
| `/tools`, `/tools/:toolId` | `<ToolWorkspace />` -> `EditingTool` | `<EditStudioV2 />` (`WorkspaceEdit`) | User | `magic_editor_pro`, `remove_bg_pro`, `sharpen_upscale` |
| `/dat-lam-video-ai` | `<DanceVideoOrders />` | `<DanceVideoOrdersV2 />` | User | Đặt làm Video AI theo mẫu Dance TikTok |
| `/prompt-library` | `<PromptLibrary />` | `<PromptLibraryV2 />` | User | Thư viện câu lệnh mẫu `caulenhau` |
| `/gallery` | `<Gallery />` | `<GalleryV2 />` | User | Lịch sử tạo & Lịch sử giao dịch Vcoin |
| `/topup` | `<TopUp />` | `<TopUpV2 />` | User | Nạp Vcoin SePay QR & Giftcode giảm giá |
| `/payment-gateway` | `<ManualPaymentGateway />` (nếu có `pendingTransaction`, else `<TopUp />`) | `<PaymentGatewayV2 />` | User | Thanh toán thủ công / trạng thái trả về |
| `/profile` | `<Settings />` (`view='settings'`) | `<ProfileV2 />` | User | Hồ sơ, Bảo mật, Giftcode, Link Admin |
| `/guide` | `<Guide />` | `<GuideV2 />` | Công khai / User | Hướng dẫn sử dụng |
| `/about` | `<About />` | `<AboutV2 />` | Công khai / User | Giới thiệu |
| `/support` | `<Support />` | `<SupportV2 />` | Công khai / User | Hỗ trợ khách hàng |
| `/admin` | `<Admin isAdmin={userRole === 'admin'} />` | `<AdminV2 />` | **Admin only** | Desktop 13 tabs; Mobile 5 tabs |

---

## 2. Cấu Trúc Định Tuyến Preview (`preview1` – `preview10`)

Mỗi phiên bản Preview được cô lập hoàn toàn dưới prefix `/preview{N}` (với `N = 1..10`) thông qua `preview/PreviewRouter.tsx`:

- `/preview{N}` hoặc `/preview{N}/` -> Landing (hoặc Home nếu đã đăng nhập / tùy chọn)
- `/preview{N}/login`, `/preview{N}/register` -> Auth
- `/preview{N}/home` -> Home Dashboard
- `/preview{N}/generate/image` (`?tool=...`) -> Image Studio (8 chế độ Audition + `ai_image_tool`)
- `/preview{N}/generate/video` (`?tool=...`) -> Video AI & Motion Control Studio
- `/preview{N}/tools/:toolId` -> Editing Studio (`magic_editor_pro`, `remove_bg_pro`, `sharpen_upscale`)
- `/preview{N}/dat-lam-video-ai` -> Dance Video Orders
- `/preview{N}/prompt-library` -> Prompt Library
- `/preview{N}/gallery` -> Gallery & Vcoin Ledger
- `/preview{N}/topup` -> Top-Up & Checkout
- `/preview{N}/payment-gateway` -> Payment Gateway
- `/preview{N}/profile` -> Settings & Profile
- `/preview{N}/guide`, `/preview{N}/about`, `/preview{N}/support` -> Info pages
- `/preview{N}/admin` -> Full Admin Control Center (đầy đủ 13 module quản trị trên Desktop và giao diện quản trị tối ưu trên Mobile)

> **Lưu ý bảo toàn**: Khi chạy trên Preview, mọi liên kết nội bộ đều được prefix `/preview{N}/...`, tuyệt đối không điều hướng nhầm ra route production trừ khi người dùng chủ động thoát Preview.
