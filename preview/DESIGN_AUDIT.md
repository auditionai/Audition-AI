# DESIGN AUDIT — AUDITION-AI (DESKTOP & MOBILE)

> Đánh giá thực tế từ khảo sát trình duyệt trên https://auditionai.io.vn/ (`1440x900` Desktop & `390x844` Mobile) để kế thừa điểm mạnh và khắc phục triệt để toàn bộ điểm yếu trong 10 phiên bản Preview.

---

## 1. Điểm Mạnh Cần Kế Thừa

1. **Tư duy tách Shell Mobile chuyên biệt (`390x844`)**:
   - Mobile không bị ép thu nhỏ từ bảng/sidebar Desktop mà có luồng thao tác riêng: Bottom Nav 5 tab thuận ngón tay cái, `/generate/image` chia bước rõ ràng (`Single Portrait Lab`), `/admin` Mobile V2 chắt lọc 5 tác vụ khẩn cấp (`Tổng quan`, `Queue`, `Giao dịch` duyệt 1 chạm, `User`, `Hệ thống`).
2. **Độ sâu chức năng cực cao**:
   - Đầy đủ hệ sinh thái: Tạo ảnh 1–8 nhân vật, Trợ lý tách nền/làm nét ngay trong slot nhân vật, AI Video Script Director, Motion Control, Dance Video Orders, Prompt Hub, SePay QR + Giftcode, và Admin 13 phân hệ.
3. **Hỗ trợ Dual Theme (Light & Dark)**:
   - Người dùng có thể chuyển đổi linh hoạt giữa giao diện Sáng và Tối.

---

## 2. Các Lỗi & Hạn Chế Cần Khắc Phục Trong 10 Preview

### A. Lỗi Bố Cục Desktop (`1440x900`)
1. **Che khuất thanh Mode Bar**: Trên `/generate/image` và `/tools/*`, thanh chọn chế độ ngang (`Ảnh Đơn...Nhóm 8`, `Chỉnh sửa ảnh | Tách nền | Làm nét`) bị header cố định che mất một phần phía trên.
2. **Xung đột Dock & Carousel trên `/home`**: Khi thu gọn sidebar, floating dock dưới đáy đè lên nút CTA, và mũi tên `<` / `>` của Hero Carousel xếp dọc lệch bên trái.
3. **Dropdown Profile chồng lấn trong suốt**: Menu `Admin Test` trong sidebar khi mở bị đè trong suốt lên widget `Luồng xử lý` và `Vcoin`.
4. **Cắt chữ ở Admin Cards**: Trên `/admin`, gần như toàn bộ mô tả phụ của 13 thẻ điều hướng bị cắt dấu `...` (`Chỉ số và do...`, `Model, se...`).
5. **Z-index Landing Modal**: Trên `/`, thanh marquee và header nổi nằm đè lên lớp nền tối của Login Modal.

### B. Lỗi Bố Cục Mobile (`390x844`)
1. **Đè chữ Header cố định**: Ở `/home`, `/prompt-library`, `/gallery`, `/topup`, `/profile`, chữ `AUDITION AI` bị nút `Điểm danh` đè lên ở chiều rộng `390px`.
2. **Tràn ngang (Horizontal Overflow/Clipping)**: Trên `/home` và `/generate/video`, mép phải bị cắt (`999.999` Vcoin, nút `>` carousel, badge `HD 1080P`).
3. **Tour Popover đè Bottom Nav**: Hướng dẫn `AppTour` trên `/generate/image` bị che/đè bởi thanh Bottom Nav cố định.
4. **Nháy loading khi đổi viewport**: Chuyển đổi kích thước màn hình đôi khi lộ màn hình chờ thô.

### C. Lỗi Nội Dung, Copy & Trải Nghiệm Chung
1. **Nhãn tỉ lệ ảnh sai**: `4:3`, `3:2`, `2.35:1` là khung ngang nhưng bị gắn nhãn `"Dọc"`.
2. **Hiển thị giá trị JS thô & chính tả**: Hiện chữ `Ảnh 0/Infinity` (nên là `0/∞`), sai chính tả `"Sever"` (thay vì `"Server"`), thiếu dấu cách `"Motion Controlphù hợp"`.
3. **Banner sai ngữ cảnh ở Editing Tools**: `/tools/remove_bg_pro` và `/tools/sharpen_upscale` vẫn hiện mô tả của Magic Editor và lặp chữ `"Engine AI: Engine AI: GPT IMAGE 2"`.
4. **Thứ tự gói nạp Vcoin lộn xộn**: Gói `200 Vcoin` đứng trước `100 Vcoin`.
5. **Modal thiếu `role="dialog"` & `aria-modal="true"`**: Cần bổ sung chuẩn Accessibility cho mọi modal/drawer.
6. **Media bị lỗi `ERR_BLOCKED_BY_ORB` / broken image**: Cần có fallback placeholder thẩm mỹ & kiểm soát `crossOrigin` / error state mượt mà khi ảnh/video mẫu không tải được.

---

## 3. Tiêu Chuẩn Thiết Kế Bắt Buộc Cho `preview1` – `preview10`

- **Zero clipping, zero overlap** ở mọi breakpoint (`360px`, `390px`, `768px`, `1024px`, `1440px`, `1920px`).
- **Sửa toàn bộ lỗi copy/nhãn/thứ tự** ngay trong tầng trình bày của cả 10 Preview.
- **Desktop và Mobile có layout độc lập** (tối ưu cho từng thiết bị) nhưng **đồng nhất 100% nhận diện, màu sắc, typography, icon, motion language**.
- **Loại bỏ cảm giác "AI-generated / SaaS template"**: Áp dụng triệt để `unslop` (không lạm dụng purple glow, không card hóa mọi thứ vô tội vạ, spacing có nhịp điệu, typography có cá tính).
