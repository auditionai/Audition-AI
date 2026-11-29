import type { PreviewPageKey } from './types';

export interface PreviewNavItem {
  key: PreviewPageKey;
  label: string;
  shortLabel: string;
  code: string;
  iconName: 'Home' | 'Image' | 'Video' | 'Music' | 'BookOpen' | 'Coins' | 'History' | 'User' | 'Shield';
  adminOnly?: boolean;
  badge?: string;
}

export const PREVIEW_NAV_ITEMS: PreviewNavItem[] = [
  { key: 'home', label: 'Trang chủ', shortLabel: 'Home', code: '01', iconName: 'Home' },
  { key: 'image', label: 'Tạo Ảnh AI', shortLabel: 'Ảnh AI', code: '02', iconName: 'Image', badge: 'HOT' },
  { key: 'video', label: 'Tạo Video AI', shortLabel: 'Video', code: '03', iconName: 'Video' },
  { key: 'dance_orders', label: 'Đặt Làm Video', shortLabel: 'Đặt Video', code: '04', iconName: 'Music' },
  { key: 'prompt_library', label: 'Thư Viện Prompt', shortLabel: 'Mẫu HOT', code: '05', iconName: 'BookOpen', badge: 'HOT' },
  { key: 'topup', label: 'Nạp Vcoin', shortLabel: 'Nạp tiền', code: '06', iconName: 'Coins' },
  { key: 'gallery', label: 'Lịch Sử Tạo', shortLabel: 'Lịch sử', code: '07', iconName: 'History' },
  { key: 'profile', label: 'Tài Khoản', shortLabel: 'Tài khoản', code: '08', iconName: 'User' },
  { key: 'admin', label: 'Quản Trị Admin', shortLabel: 'Admin', code: '09', iconName: 'Shield', adminOnly: true },
];

export const MOBILE_DOCK_KEYS: PreviewPageKey[] = ['home', 'prompt_library', 'gallery', 'topup', 'profile'];
