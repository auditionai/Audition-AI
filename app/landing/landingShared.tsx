import React from 'react';
import type { LandingMediaConfig } from '../landingMediaConfig';

export interface LandingViewProps {
  isAuthenticated: boolean;
  onLogin: (mode?: 'login' | 'register') => void;
  isDark: boolean;
  themeMode: 'light' | 'dark';
  toggleTheme: (next: 'light' | 'dark') => void;
  goStudio: () => void;
  media: LandingMediaConfig;
  heroBrandGradient: string;
  spotlightPrompt: string;
  setSpotlightPrompt: (v: string) => void;
  mobileIndustry: 'fashion' | 'beauty';
  setMobileIndustry: (v: 'fashion' | 'beauty') => void;
  activePersona: number;
  setActivePersona: (v: number) => void;
  openFaq: number | null;
  setOpenFaq: (v: number | null) => void;
  setFooterInfoKey: (v: string | null) => void;
}

export const BrandMark: React.FC<{ brand: string; size?: number }> = ({ brand, size = 18 }) => {
  switch (brand) {
    case 'Google':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <path d="M21.8 12.23c0-.72-.06-1.41-.18-2.08H12v3.94h5.5a4.7 4.7 0 0 1-2.04 3.08v2.56h3.3c1.93-1.78 3.04-4.4 3.04-7.5Z" fill="#4285F4" />
          <path d="M12 22c2.76 0 5.07-.91 6.76-2.47l-3.3-2.56c-.91.61-2.08.98-3.46.98-2.66 0-4.91-1.8-5.72-4.21H2.87v2.64A10.2 10.2 0 0 0 12 22Z" fill="#34A853" />
          <path d="M6.28 13.74A6.14 6.14 0 0 1 5.96 12c0-.6.11-1.19.32-1.74V7.62H2.87A10.2 10.2 0 0 0 1.8 12c0 1.65.4 3.21 1.07 4.38l3.41-2.64Z" fill="#FBBC05" />
          <path d="M12 6.05c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.06 2.99 14.75 2 12 2 8.01 2 4.56 4.29 2.87 7.62l3.41 2.64c.81-2.41 3.06-4.21 5.72-4.21Z" fill="#EA4335" />
        </svg>
      );
    case 'OpenAI':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="4.5" />
          <path d="M12 3a4.5 4.5 0 0 1 4.5 4.5M21 12a4.5 4.5 0 0 1-4.5 4.5M12 21a4.5 4.5 0 0 1-4.5-4.5M3 12a4.5 4.5 0 0 1 4.5-4.5" />
        </svg>
      );
    case 'Kling':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="8.5" stroke="url(#klingGrad)" strokeWidth="2.8" />
          <circle cx="12" cy="12" r="3" fill="#22d3ee" />
          <defs>
            <linearGradient id="klingGrad" x1="3" y1="3" x2="21" y2="21">
              <stop stopColor="#4ade80" />
              <stop offset="1" stopColor="#22d3ee" />
            </linearGradient>
          </defs>
        </svg>
      );
    case 'ByteDance':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <rect x="4" y="6" width="3" height="12" rx="1.5" fill="#38bdf8" />
          <rect x="9" y="10" width="3" height="8" rx="1.5" fill="#22d3ee" />
          <rect x="14" y="7" width="3" height="10" rx="1.5" fill="#60a5fa" />
          <rect x="19" y="4" width="3" height="14" rx="1.5" fill="#3b82f6" />
        </svg>
      );
    case 'Minimax':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <path d="M4 15c1.5-5 3.5-7 5-7s2.5 8 4 8 2.5-9 4-9 2 4 3 8" stroke="#f43f5e" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'Luma':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <path d="M12 3 20 8.5v7L12 21l-8-5.5v-7L12 3Z" fill="url(#lumaGrad)" />
          <defs>
            <linearGradient id="lumaGrad" x1="4" y1="3" x2="20" y2="21">
              <stop stopColor="#38bdf8" />
              <stop offset="1" stopColor="#818cf8" />
            </linearGradient>
          </defs>
        </svg>
      );
    case 'xAI':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
          <path d="M4 4h3.5l5.1 6.9L17.8 4H20l-6.3 8.4L20.5 20H17l-5.5-7.4L5.9 20H3.7l6.6-8.8L4 4Z" />
        </svg>
      );
    case 'Anthropic':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
          <path d="M14.6 5h2.7l5.2 14h-2.8l-1.1-3.1h-4.7L12.8 19H10l4.6-14Zm.1 8.5h3.1L16.3 9l-1.6 4.5ZM6.7 5h2.6l5.1 14h-2.8L6.7 5Z" />
        </svg>
      );
    case 'Runway':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="4" y="4" width="16" height="16" rx="4" />
          <path d="M9 16V8h4a2.5 2.5 0 0 1 0 5H9m3.5 0 3 3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'Midjourney':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 17c3-2 13-2 16 0M7 15c1-4 4-8 8-10-1 4-1 7 0 10M12 15c.5-3 2-6 4-8" />
        </svg>
      );
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 4 20 19H4L12 4Z" />
        </svg>
      );
  }
};

export const PARTNER_LOGOS = [
  { name: 'Luma' },
  { name: 'Minimax' },
  { name: 'Runway' },
  { name: 'Midjourney' },
  { name: 'Black Forest' },
  { name: 'Google' },
  { name: 'OpenAI' },
  { name: 'Anthropic' },
  { name: 'Kling' },
  { name: 'ByteDance' },
  { name: 'xAI' },
];

export const TST_FAQ = [
  {
    q: 'Audition AI Studio là gì?',
    a: 'Là nền tảng tạo ảnh và video 3D AI chuyên biệt cho cộng đồng Audition, cho phép bạn tạo ảnh nhân vật đơn/đôi/nhóm, video AI và Motion Control giữ đúng gương mặt và trang phục chỉ từ ảnh tham chiếu.',
  },
  {
    q: 'Tôi có cần biết viết prompt tiếng Anh phức tạp không?',
    a: 'Không. Bạn có thể gõ tiếng Việt tự nhiên, sử dụng Đạo diễn Claude AI hỗ trợ viết kịch bản, hoặc chọn trực tiếp các mẫu prompt & video mẫu có sẵn chỉ với 1 lần chạm.',
  },
  {
    q: 'Vcoin là gì và thanh toán như thế nào?',
    a: 'Vcoin (1 Vcoin = 1.000đ) là đơn vị dùng chung cho mọi tính năng tạo ảnh và video trên Audition AI. Bạn có thể nạp tự động 24/7 qua mã QR SePay, và được hoàn lại 100% Vcoin nếu lượt tạo gặp lỗi hệ thống.',
  },
  {
    q: 'Ảnh và video tạo ra được lưu trữ bao lâu?',
    a: 'Ảnh và video kết quả được lưu trữ trên hệ thống R2 trong vòng 7 ngày kể từ khi tạo. Bạn nên tải về thiết bị sớm để lưu giữ lâu dài.',
  },
  {
    q: 'Tính năng Motion Control hoạt động như thế nào?',
    a: 'Chỉ cần tải lên 1 video chuyển động mẫu (tối đa 15 giây) và ảnh nhân vật Audition, AI sẽ đồng bộ vũ đạo, biểu cảm và chuyển động sang nhân vật của bạn.',
  },
  {
    q: 'Tôi có mất phí khi sử dụng không?',
    a: 'Bạn có thể đăng ký miễn phí, điểm danh nhận Vcoin hằng ngày, hoàn thành chuỗi nhiệm vụ để nhận thưởng và nạp thêm Vcoin từ 10.000đ khi cần dùng các model cao cấp.',
  },
  {
    q: 'Ảnh tạo ra có giữ được nét nhân vật Audition không?',
    a: 'Có. Công nghệ Reference Preservation giúp giữ nguyên khuôn mặt, kiểu tóc, phụ kiện và phong cách 3D đặc trưng của nhân vật Audition.',
  },
  {
    q: 'Liên hệ hỗ trợ khi gặp sự cố nạp Vcoin ở đâu?',
    a: 'Bạn có thể liên hệ trực tiếp qua Email support@auditionai.io.vn hoặc Hotline 0824.280.497 để được đội ngũ Audition AI hỗ trợ 24/7.',
  },
];
