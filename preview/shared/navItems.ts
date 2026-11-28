import { Feature, ViewId } from '../../types';
import { PvIconName } from './PreviewIcons';

export interface PreviewNavItem {
  id: ViewId;
  label: string;
  shortLabel: string;
  code: string;
  icon: PvIconName;
  badge?: string;
  adminOnly?: boolean;
}

export const PRIMARY_NAV: PreviewNavItem[] = [
  { id: 'home', label: 'Trang Chủ', shortLabel: 'Home', code: '01', icon: 'home' },
  { id: 'tools', label: 'Tạo Ảnh AI', shortLabel: 'Ảnh AI', code: '02', icon: 'image', badge: 'HOT' },
  { id: 'video', label: 'Tạo Video AI', shortLabel: 'Video', code: '03', icon: 'video' },
  { id: 'dance_video_orders', label: 'Đặt Làm Video', shortLabel: 'Đặt Dance', code: '04', icon: 'film' },
  { id: 'prompt_library', label: 'Thư Viện Prompt', shortLabel: 'Prompt', code: '05', icon: 'book' },
  { id: 'topup', label: 'Nạp Vcoin', shortLabel: 'Nạp VC', code: '06', icon: 'coins' },
  { id: 'gallery', label: 'Lịch Sử Tạo', shortLabel: 'Lịch sử', code: '07', icon: 'layers' },
  { id: 'admin', label: 'Quản Trị Admin', shortLabel: 'Admin', code: '08', icon: 'shield', adminOnly: true },
];

export const SECONDARY_NAV: PreviewNavItem[] = [
  { id: 'settings', label: 'Hồ sơ & Cài đặt', shortLabel: 'Hồ sơ', code: '09', icon: 'settings' },
  { id: 'guide', label: 'Hướng dẫn', shortLabel: 'Guide', code: '10', icon: 'guide' },
  { id: 'support', label: 'Hỗ trợ', shortLabel: 'Hỗ trợ', code: '11', icon: 'support' },
  { id: 'about', label: 'Giới thiệu', shortLabel: 'About', code: '12', icon: 'about' },
];

export function isPreviewNavActive(
  itemId: ViewId,
  currentView: ViewId,
  selectedFeature: Feature | null
) {
  if (itemId === 'tools') {
    return currentView === 'tool_workspace' && selectedFeature?.toolType !== 'video';
  }
  if (itemId === 'video') {
    return currentView === 'tool_workspace' && selectedFeature?.toolType === 'video';
  }
  return currentView === itemId;
}
