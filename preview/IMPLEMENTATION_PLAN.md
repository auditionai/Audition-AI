# IMPLEMENTATION PLAN — 10 PHIÊN BẢN GIAO DIỆN AUDITION-AI (`preview1` – `preview10`)

> Kế hoạch kiến trúc, cô lập môi trường, áp dụng Skill thiết kế và đặc tả 10 phong cách giao diện hoàn toàn khác biệt cho Audition-AI.

---

## 1. Kiến Trúc Cô Lập & Bảo Toàn Logic (`preview/shared/`)

Để bảo toàn **100% chức năng, API contracts, database và business logic gốc** mà không sửa đổi `views/`, `components/`, `services/`, `shared/`, `netlify/`, `cloudflare/`, `supabase/`:

1. **`preview/PreviewRouter.tsx`**:
   - Bộ định tuyến độc lập cho `/preview1/*` đến `/preview10/*`.
   - Quản lý trạng thái điều hướng nội bộ trong prefix `/preview{N}/...`, tách biệt hoàn toàn khỏi CSS và state của production.
   - *(Lưu ý kỹ thuật)*: Chỉ mở rộng regex `previewMatch` trong `App.tsx` từ `preview10` sang `preview([1-9]|10)` để Vite/React lazy-load được cả 10 preview qua `/preview1`–`/preview10` mà không chạm bất kỳ logic nào của `DesktopApp` hay `MobileApp`.
2. **`preview/shared/` (Headless Adapter Layer — Không chứa CSS global xung đột)**:
   - `usePreviewAuth.ts`: Bọc `supabaseClient.ts` & `economyService.getUserProfile()`, xử lý login/register/Google/logout, `userRole` (`admin` / `user`), `account_status`, `maintenanceMode`, `featureMaintenance`, `systemAnnouncement`.
   - `usePreviewCatalog.ts`: Bọc `APP_CONFIG.main_features`, `tstCatalog.ts`, `providerCatalog.ts`, `economyService` (`getModelPricing`, `getStylePresets`, `getGenerationDiscountConfig`, `getPackages`, `getActivePromotion`, `getTopupGiftcodes`, `getTutorialVideo`, `getGenerationGuideImages`).
   - `usePreviewConcurrency.ts`: Bọc `concurrencyService.ts` (format chuẩn `∞` thay cho `Infinity`).
   - `PreviewShellRouter.ts`: Quản lý route matching thống nhất cho mọi trang (`landing`, `login`, `register`, `home`, `image`, `prompt_image`, `video`, `motion`, `edit`, `dance_orders`, `prompt_library`, `gallery`, `topup`, `payment_gateway`, `profile`, `guide`, `about`, `support`, `admin`).
   - `motionEngine.ts`: Helper GSAP (`gsap.context`, `prefers-reduced-motion`, stagger entrances, timeline transitions) dọn dẹp sạch sẽ khi unmount.
   - `ThreeStage.tsx`: Helper Three.js WebGL canvas có `ResizeObserver`, `dispose()` đầy đủ geometry/material/renderer để tránh memory leak, tùy biến visual shader/geometry theo từng theme.
3. **10 Thư Mục Độc Lập (`preview/preview1/` .. `preview/preview10/`)**:
   - Mỗi thư mục có `DESIGN_CONCEPT.md`, `theme.css` (scoped CSS variables + `.p{N}-*` class prefix — **tuyệt đối không rò rỉ CSS ra ngoài**), `Shell.tsx`, `views/*` (đầy đủ 100% trang từ Landing, Auth, Home, Image/Video/Edit Studios, Dance Orders, Prompt Library, Gallery, TopUp, Payment Gateway, Profile, Guide/About/Support, đến Admin Control Center 13 module), và các báo cáo kiểm thử (`TEST_REPORT.md`, `FUNCTION_COMPATIBILITY.md`, `RESPONSIVE_AUDIT.md`, `KNOWN_ISSUES.md`).

---

## 2. Áp Dụng Các Skill Bắt Buộc

1. **`unslop`**:
   - Loại bỏ hoàn toàn purple-neon slop đại trà, card hóa vô tội vạ, gradient text lạm dụng, chữ nhảy/pulse vô nghĩa, và sửa toàn bộ lỗi copy/nhãn đã phát hiện trong `DESIGN_AUDIT.md` (nhãn tỉ lệ `4:3`/`3:2`/`2.35:1` thành Ngang, `0/∞` thay `0/Infinity`, sửa chính tả `Server`, sắp xếp đúng thứ tự gói Vcoin).
   - Mỗi preview có *Direction* rõ ràng: *Product, Character, World, Moments, Signature*.
2. **`ui-ux-pro-max`**:
   - Đảm bảo contrast >= 4.5:1, vùng chạm >= 44×44px trên mobile, `role="dialog"` + `aria-modal="true"` cho mọi modal/drawer, không overflow ngang ở `360px`–`1920px`.
3. **`gsap-core` / `gsap-timeline` / `gsap-react`**:
   - Dùng `gsap.context()` trong `useEffect` cho page transitions, stagger reveal, drawer/modal choreography, và `matchMedia('(prefers-reduced-motion: reduce)')`.
4. **`threejs-fundamentals`**:
   - Tích hợp Three.js WebGL stage có chủ đích ở các theme phù hợp (ví dụ: 3D Orbital Ring / Wireframe Stage, Iridescent Ribbon, Isometric Grid Plane, Volumetric Particle Field) với cleanup `renderer.dispose()`.
5. **`lucian-uxui` / `lucian-uxui-prompt`**:
   - Tham khảo và port các pattern tương tác tinh tế (segmented controls, command palettes, dock bars, toast notifications, tab indicators) theo đúng `--ux-*` / token riêng của từng preview.

---

## 3. Tổng Quan 10 Design Concept Hoàn Toàn Khác Biệt

| # | Tên Concept | Thế Giới & Cảm Hứng | Palette Chủ Đạo | Typography | Navigation & Bố Cục Desktop | Navigation & Bố Cục Mobile | Điểm Nhận Diện & Motion/3D |
|---|---|---|---|---|---|---|---|
| **preview1** | **OBSIDIAN ATELIER** | Studio thời trang cao cấp & phòng tối Leica | Đen than `#0A0A0C`, Bạch kim `#F5F5F7`, Vàng Champagne `#D4AF37` | `Cormorant Garamond` + `Plus Jakarta Sans` + `JetBrains Mono` | Top Editorial Bar tối giản + Rail trái siêu mảnh (64px) mở rộng hover; Studio chia 2 cột đối xứng tỷ lệ vàng | Top Header chữ Serif mảnh + Bottom Pill Dock nổi 5 nút | Đường kẻ hairline vàng kim, GSAP curtain reveal, Three.js golden dust field |
| **preview2** | **SWISS KINETIC** | Tạp chí thiết kế Thụy Sĩ & In ấn Bauhaus | Trắng giấy `#F4F3EF`, Đen mực `#111111`, Đỏ Vermilion `#E63946` | `Space Grotesk` + `Inter` + `IBM Plex Mono` | Lưới 12 cột lộ rõ đường chia 1px solid, Header ngang chia ô bảng, không bo góc (`0px`), không shadow | Grid 2px border sắc nét, Bottom tab bar dạng thanh công cụ in ấn | Số thứ tự `01.`–`14.`, GSAP crisp snap transitions, zero blur |
| **preview3** | **AERO GLASS OS** | Hệ điều hành không gian (Spatial OS / Vision) | Xám sương `#EEF2F6` / Kính mờ `rgba(255,255,255,0.68)`, Xanh Sapphire `#0066FF` | `SF Pro / Inter` + `JetBrains Mono` | Floating macOS-style Window + Bottom Centered Glass Dock + Top Status Menu Bar | Floating translucent island bar + Sheet drawers | Backdrop blur đa tầng, Three.js iridescent glass orb, GSAP spring physics |
| **preview4** | **CYBER DECK MK-IV** | Buồng lái phi thuyền & Thiết bị phần cứng Pro | Than chì `#0D1117`, Xanh Lục Radar `#00E5A3`, Cam Hổ Phách `#FF9F1C` | `Chakra Petch` + `Inter` + `Fira Code` | Cockpit Frame: Top Telemetry HUD + Split Command Rail + Góc vát 45° (`clip-path`) | Tactical HUD header + 5-key mechanical bottom bar | Đường scanline tinh tế, Three.js 3D wireframe terrain grid, GSAP telemetry stagger |
| **preview5** | **BOTANICAL SILK** | Nhật ký nghệ thuật & Studio gốm sứ thủ công | Kem lụa `#FAF6F0`, Xanh Rêu `#2D4F3E`, Đất Nung `#C86D51` | `Fraunces` + `DM Sans` | Asymmetric Editorial: Sidebar nổi bên phải hoặc Top Ribbon hữu cơ, bo góc mềm `24px` | Soft cream sheet + Floating leaf-pill bottom bar | Họa tiết giấy Washi, GSAP organic ease (`power2.out`), chuyển cảnh mượt như lụa |
| **preview6** | **NEO BRUTAL POP** | Xưởng Poster Pop-Art & Arcade Tokyo | Vàng Chanh `#FFE600`, Trắng `#FFFFFF`, Đen viền `3px #000`, Tím Cobalt `#3A0CA3` | `Syne` + `Plus Jakarta Sans` | Hard-offset shadow (`4px 4px 0 #000`), Top Ticker + Chunky Tab Blocks | Chunky 3px-bordered bottom dock + Sticker badges | GSAP punchy bounce (`back.out(1.7)`), tương tác nhấn nút lún thật |
| **preview7** | **NOIR CINEMA** | Phòng dựng phim điện ảnh & Color Grading | Đen phim `#070709`, Bạc `#E2E8F0`, Đỏ Crimson `#DC2626` | `Bebas Neue` / `Oswald` + `Inter` | Widescreen Letterbox Top Bar + Timeline Scrubber Footer + Inspector Panel | Cinema viewfinder top bar + Director bottom bar | Tỉ lệ khung hình 2.35:1, Three.js anamorphic lens flare particles, GSAP film-reel wipe |
| **preview8** | **PRISM AURORA** | Sân khấu ánh sáng 3D & Hologram | Tím Đêm `#090612`, Bạc Hà `#38BDF8`, Hồng San Hô `#FB7185` | `Outfit` + `Manrope` | Command Palette (`Ctrl+K`) + Floating Split Rail + Bento Studio Canvas | Aurora-tinted glass bottom dock + Swipeable cards | Three.js 3D rotating prism crystal ở Hero, GSAP fluid morphing |
| **preview9** | **MONOLITH PRO** | Công cụ kỹ thuật số chuẩn Linear / Raycast | Đen tuyền `#09090B`, Xám kẽm `#18181B`, Trắng tinh `#FAFAFA`, Indigo `#6366F1` | `Inter` + `JetBrains Mono` | Ultra-dense Command Sidebar + Breadcrumb + Keyboard-first (`⌘K` switcher) | Minimalist dark zinc bar + Crisp 1px-border sheets | Micro-interactions 150ms chuẩn mực, bảng dữ liệu mật độ cao siêu gọn |
| **preview10** | **SOLARIZED SAND** | Studio kiến trúc & Ánh sáng sa mạc | Cát ấm `#F5EFE6`, Nâu Espresso `#2C221E`, Đồng Đỏ `#B45309` | `Playfair Display` + `Plus Jakarta Sans` | Top Horizontal Mega-Nav + Split Canvas 60/40 + Architectural Elevation | Warm sand top bar + Minimalist terracotta bottom nav | Three.js warm geometric sun-ring, GSAP architectural slide & fade |
