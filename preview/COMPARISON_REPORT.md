# COMPARISON REPORT — 10 PHIÊN BẢN OS vs 3D OS (`preview1` – `preview10`)

> Đánh giá tổng thể 10 phiên bản Hệ điều hành (5 OS & 5 3D WebGL OS) dựa trên `tsc --noEmit`, `vite build`, và kiểm thử Playwright thực tế (`1440x900` Desktop & `390x844` Mobile).

---

## 1. Phân Nhóm & So Sánh 10 Hệ Điều Hành

| # | Tên OS | Nhóm | Nền 3D WebGL | Đặc Trưng Bố Cục & Điều Hướng | Điểm TB |
|---|---|---|---|---|---|
| **preview1** | **Aether Spatial 3D OS** | 3D OS | `spatial-orbs` | Kính không gian VisionOS, Dynamic Island trên cùng, Rail bi tròn nổi bên trái, Window Grabber | **9.6 / 10** |
| **preview2** | **Nexus Cyberdeck 3D OS** | 3D OS | `cyber-terrain` | Địa hình lưới 3D, Top Telemetry HUD, Cửa sổ Tiling vát góc 45° | **9.4 / 10** |
| **preview3** | **Cupertino Studio OS** | OS | — | Menu Bar ` Audition`, Cửa sổ macOS Traffic-Lights, Finder Sidebar, Dock nổi trung tâm | **9.6 / 10** |
| **preview4** | **Vortex 3D Stage OS** | 3D OS | `concert-prism` | Sân khấu 3D ánh sáng ruby/amber, Stage Director Bar, Transport Dock | **9.4 / 10** |
| **preview5** | **Win98 Retro Studio OS** | OS | — | Cửa sổ xám `#C0C0C0` 3D bevel cổ điển, thanh `#000080`, Taskbar + `Start` Menu | **9.3 / 10** |
| **preview6** | **Hyprland Tiling OS** | OS | — | Arch/Wayland Waybar, Workspaces `1..9`, `Rofi ⌘K` Launcher, Tiling Gaps | **9.5 / 10** |
| **preview7** | **Orbital Planet 3D OS** | 3D OS | `orbital-planet` | Hành tinh 3D wireframe & quỹ đạo xoay, Mission Control Window, Orbital Dock | **9.4 / 10** |
| **preview8** | **Botanic Paper OS** | OS | — | Bàn làm việc giấy kem ban ngày, Manila Folder Tabs nhô lên khỏi bìa hồ sơ | **9.5 / 10** |
| **preview9** | **Holodeck Matrix 3D OS** | 3D OS | `isometric-cubes` | Ma trận lập phương Isometric 3D, Top Command Ribbon, **Inspector bên phải** | **9.4 / 10** |
| **preview10** | **Arcade Console OS** | OS | — | Giao diện máy chơi game cầm tay, Cartridge Shelf, Thanh phím `[A][B][Y]` | **9.4 / 10** |

---

## 2. Kết Quả Kiểm Thử Kỹ Thuật (Quan Sát Thực Tế)

- **Build & Typecheck**: `0` lỗi TypeScript, `vite build` thành công.
- **Playwright (MS Edge headless)** qua cả 10 OS:
  - `overflowCount: 0` trên cả Desktop (`1440x900`) và Mobile (`390x844`).
  - `errorCount: 0` (không lỗi JS/console).
  - `has3DCanvas: true` xác nhận WebGL `<canvas>` hoạt động trên cả 5 bản 3D OS (`preview1`, `preview2`, `preview4`, `preview7`, `preview9`).
  - `modalOk: true` xác nhận dialog hệ thống và Điểm danh hoạt động ổn định.
