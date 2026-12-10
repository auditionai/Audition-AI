import React from 'react';
import { APP_CONFIG } from '../../constants';
import { PvIcon } from '../../preview/shared/PreviewIcons';
import { Preview10Logo } from '../components/Logo';
import { ViewId } from '../../types';

interface Preview10AboutProps {
  onNavigate?: (view: ViewId) => void;
  onSelectFeature?: (featureId: string) => void;
}

const CAPABILITIES = [
  {
    icon: 'image' as const,
    title: 'Tạo Ảnh 3D & Giữ Dáng Pose Mẫu',
    desc: 'Hỗ trợ từ Ảnh Đơn, Ảnh Đôi đến Nhóm 3–8 nhân vật với bộ chọn giới tính riêng từng ô và công nghệ bám dáng Pose mẫu chuẩn xác.',
  },
  {
    icon: 'video' as const,
    title: 'Tạo Video AI Chuyển Động Mượt',
    desc: 'Biến ảnh nhân vật Audition thành clip sống động từ 1 hoặc 2 khung hình, giữ nguyên trang phục, kiểu tóc và ánh sáng sân khấu.',
  },
  {
    icon: 'film' as const,
    title: 'Motion Control (Ánh Xạ Vũ Điệu)',
    desc: 'Đồng bộ chuyển động cơ thể và biểu cảm từ video mẫu sang nhân vật 3D Audition, phù hợp làm clip TikTok, Reels & MV Fam.',
  },
  {
    icon: 'book' as const,
    title: 'Thư Viện Prompt & Kho Media Cloud',
    desc: 'Kho hàng trăm câu lệnh mẫu phân loại theo số lượng nhân vật, kết hợp Kho media lưu trữ toàn bộ sản phẩm 4K để tái sử dụng nhanh.',
  },
];

const CORE_ENGINES = [
  {
    step: '01',
    name: 'Claude Vision & Reference Lock',
    detail: 'Phân tích đặc điểm khuôn mặt, phụ kiện, trang phục nhân vật và tỷ lệ giới tính để giữ nguyên bản sắc nhân vật Audition.',
  },
  {
    step: '02',
    name: 'Multi-Model Image & Video Suite',
    detail: 'Tích hợp GPT Image 2.5/2.6 Flare & Sunburst, Nano Banana 3/Pro, MiniMax H3 Max, Kling AI và Veo với độ phân giải lên tới 4K/8K.',
  },
  {
    step: '03',
    name: 'Smart Queue & Cloud R2 Storage',
    detail: 'Hàng đợi xử lý đa luồng ổn định, tự động hoàn Vcoin khi lỗi kỹ thuật và lưu trữ kết quả tốc độ cao.',
  },
];

export const Preview10About: React.FC<Preview10AboutProps> = ({
  onNavigate,
  onSelectFeature,
}) => {
  return (
    <div className="w-full max-w-6xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
      {/* Hero Showcase */}
      <section className="tst-card rounded-3xl p-6 sm:p-8 lg:p-10">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5">
            <Preview10Logo className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl shadow-md" />
            <div className="space-y-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-3 py-0.5 rounded-full tst-selected-soft text-xs font-extrabold pv-mono">
                  {APP_CONFIG.app.version}
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border border-[var(--pv-border)] bg-[var(--pv-panel)] text-[var(--pv-muted)]">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  <span>Hệ thống ổn định</span>
                </span>
              </div>
              <h1 className="pv-display text-2xl sm:text-3xl font-extrabold text-[var(--pv-text)] tracking-tight">
                {APP_CONFIG.app.name}
              </h1>
              <p className="text-sm text-[var(--pv-muted)] max-w-xl leading-relaxed">
                {APP_CONFIG.branding.tagline.vi} — Nền tảng sáng tạo hình ảnh và video 3D chuyên biệt dành cho cộng đồng Audition.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => (onSelectFeature ? onSelectFeature('single_photo_gen') : onNavigate?.('tools'))}
              className="h-10 px-4 rounded-xl bg-[#0ea5ad] hover:bg-[#06b6d4] text-[#04212a] text-xs font-extrabold inline-flex items-center gap-2 transition cursor-pointer"
            >
              <PvIcon name="image" previewId="preview10" size={14} />
              <span>Bắt đầu Tạo Ảnh</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate?.('guide')}
              className="h-10 px-4 rounded-xl border border-[var(--pv-border)] bg-[var(--pv-surface)] hover:border-[#076f77] text-[var(--pv-text)] text-xs font-bold inline-flex items-center gap-2 transition cursor-pointer"
            >
              <PvIcon name="book" previewId="preview10" size={14} />
              <span>Hướng dẫn</span>
            </button>
          </div>
        </div>

        {/* Key Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-7 pt-6 border-t border-[var(--pv-border)]">
          {[
            { label: 'Chế độ nhân vật', value: 'Đơn · Đôi · Nhóm 3–8' },
            { label: 'Chất lượng xuất', value: 'Lên tới 4K Ultra HD' },
            { label: 'Hệ thống AI', value: 'Đa Model Ảnh & Video' },
            { label: 'Hỗ trợ & Bảo hành', value: '24/7 · Hoàn Vcoin lỗi' },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl border border-[var(--pv-border)] bg-[var(--pv-panel)] p-3.5"
            >
              <div className="text-[11px] font-semibold text-[var(--pv-muted)]">{stat.label}</div>
              <div className="text-xs sm:text-sm font-extrabold text-[var(--pv-text)] mt-1">{stat.value}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Capabilities Grid */}
      <section className="space-y-3">
        <h2 className="pv-display text-lg font-extrabold text-[var(--pv-text)] px-1">
          Tính năng nổi bật trên nền tảng
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {CAPABILITIES.map((cap) => (
            <article
              key={cap.title}
              className="tst-card rounded-2xl p-5 flex items-start gap-3.5"
            >
              <div className="w-10 h-10 rounded-xl tst-selected-soft flex items-center justify-center shrink-0">
                <PvIcon name={cap.icon} previewId="preview10" size={19} />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-extrabold text-[var(--pv-text)]">{cap.title}</h3>
                <p className="text-xs text-[var(--pv-muted)] leading-relaxed">{cap.desc}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* About Us & Core Tech */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-5 tst-card rounded-3xl p-6 space-y-3">
          <div className="flex items-center gap-2.5">
            <PvIcon name="about" previewId="preview10" size={18} className="text-[#076f77]" />
            <h2 className="pv-display text-base font-extrabold text-[var(--pv-text)]">Về chúng tôi</h2>
          </div>
          <p className="text-xs sm:text-[13px] text-[var(--pv-muted)] leading-relaxed">
            <strong>{APP_CONFIG.app.name}</strong> được xây dựng dành riêng cho game thủ và cộng đồng sáng tạo nội dung Audition, giúp biến những bức ảnh chụp nhân vật trong game thành tác phẩm nghệ thuật 3D, ảnh đôi couple, ảnh Fam nhóm 8 người và video vũ đạo chất lượng cao chỉ trong vài bước.
          </p>
          <p className="text-xs sm:text-[13px] text-[var(--pv-muted)] leading-relaxed">
            Mục tiêu của chúng tôi là mang lại giao diện trực quan, tốc độ xử lý nhanh và trải nghiệm đồng nhất từ tạo ảnh, dựng video đến quản lý thư viện cá nhân.
          </p>
          <div className="pt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onNavigate?.('support')}
              className="px-3.5 py-2 rounded-xl border border-[var(--pv-border)] bg-[var(--pv-panel)] hover:border-[#076f77] text-xs font-bold text-[var(--pv-text)] cursor-pointer"
            >
              Liên hệ Hỗ trợ →
            </button>
            <button
              type="button"
              onClick={() => onNavigate?.('topup')}
              className="px-3.5 py-2 rounded-xl tst-selected-soft text-xs font-bold cursor-pointer"
            >
              Xem Bảng giá Vcoin →
            </button>
          </div>
        </section>

        <section className="lg:col-span-7 tst-card rounded-3xl p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <PvIcon name="activity" previewId="preview10" size={18} className="text-[#076f77]" />
            <h2 className="pv-display text-base font-extrabold text-[var(--pv-text)]">Công nghệ cốt lõi</h2>
          </div>
          <div className="space-y-3">
            {CORE_ENGINES.map((eng) => (
              <div
                key={eng.step}
                className="rounded-2xl border border-[var(--pv-border)] bg-[var(--pv-panel)] p-4 flex items-start gap-3"
              >
                <span className="w-7 h-7 rounded-lg bg-[#0ea5ad] text-[#04212a] text-xs font-extrabold pv-mono flex items-center justify-center shrink-0">
                  {eng.step}
                </span>
                <div className="space-y-1">
                  <h3 className="text-xs sm:text-sm font-extrabold text-[var(--pv-text)]">{eng.name}</h3>
                  <p className="text-xs text-[var(--pv-muted)] leading-relaxed">{eng.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
