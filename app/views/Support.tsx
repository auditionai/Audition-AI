import React from 'react';
import { useNotification } from '../../components/NotificationSystem';
import { PvIcon } from '../../preview/shared/PreviewIcons';
import { ViewId } from '../../types';

interface Preview10SupportProps {
  onNavigate: (view: ViewId) => void;
}

const SUPPORT_CHANNELS = [
  {
    title: 'Zalo / Hotline Admin',
    badge: 'Phản hồi nhanh nhất',
    desc: 'Hỗ trợ trực tiếp vấn đề nạp Vcoin, chụp ảnh nhân vật Audition và đơn Đặt Làm Video AI.',
    value: '0824.280.497',
    copyValue: '0824280497',
    href: 'tel:0824280497',
    actionText: 'Gọi / Nhắn Zalo',
    icon: 'activity' as const,
  },
  {
    title: 'Email Hỗ Trợ Kỹ Thuật',
    badge: '24/7',
    desc: 'Báo lỗi hệ thống, kiểm tra giao dịch nạp Vcoin hoặc gửi yêu cầu hoàn Vcoin đối với job lỗi.',
    value: 'support@auditionai.vn',
    copyValue: 'support@auditionai.vn',
    href: 'mailto:support@auditionai.vn',
    actionText: 'Gửi Email ngay',
    icon: 'support' as const,
  },
  {
    title: 'Fanpage Facebook Audition AI',
    badge: 'Cộng đồng & Tin tức',
    desc: 'Nhắn tin Messenger cho admin, xem showcase ảnh mới và cập nhật khuyến mãi sự kiện.',
    value: 'Facebook Audition AI',
    copyValue: 'https://www.facebook.com/profile.php?id=61573249500027',
    href: 'https://www.facebook.com/profile.php?id=61573249500027',
    actionText: 'Mở Facebook →',
    icon: 'user' as const,
  },
  {
    title: 'Kênh TikTok Audition AI',
    badge: 'Video mẫu & Tips',
    desc: 'Xem video hướng dẫn tạo ảnh/video AI, nhận trend Motion Control mới nhất mỗi tuần.',
    value: '@auditionai.io.vn',
    copyValue: 'https://www.tiktok.com/@auditionai.io.vn',
    href: 'https://www.tiktok.com/@auditionai.io.vn',
    actionText: 'Mở TikTok →',
    icon: 'play' as const,
  },
];

export const Preview10Support: React.FC<Preview10SupportProps> = ({ onNavigate }) => {
  const { notify } = useNotification();

  const handleCopy = (val: string, label: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(val);
      notify(`Đã sao chép ${label}`, 'success');
    }
  };

  return (
    <div className="w-full max-w-6xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
      {/* Hero Banner */}
      <section className="tst-card rounded-3xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2.5 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full tst-selected-soft text-xs font-bold">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Trung tâm Hỗ trợ 24/7</span>
          </div>
          <h1 className="pv-display text-2xl sm:text-3xl font-extrabold text-[var(--pv-text)] tracking-tight">
            Hỗ Trợ Khách Hàng Audition AI
          </h1>
          <p className="text-sm text-[var(--pv-muted)] leading-relaxed">
            Đội ngũ kỹ thuật & Admin luôn sẵn sàng hỗ trợ về tài khoản, nạp Vcoin, hướng dẫn tạo ảnh/video và xử lý sự cố render.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('guide')}
            className="h-10 px-4 rounded-xl bg-[#0ea5ad] hover:bg-[#06b6d4] text-[#04212a] text-xs font-extrabold inline-flex items-center gap-2 transition cursor-pointer"
          >
            <PvIcon name="book" previewId="preview10" size={14} />
            <span>Xem Hướng dẫn chi tiết</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('topup')}
            className="h-10 px-4 rounded-xl border border-[var(--pv-border)] bg-[var(--pv-surface)] hover:border-[#076f77] text-[var(--pv-text)] text-xs font-bold inline-flex items-center gap-2 transition cursor-pointer"
          >
            <PvIcon name="coins" previewId="preview10" size={14} />
            <span>Bảng giá & Nạp Vcoin</span>
          </button>
        </div>
      </section>

      {/* 4 Contact Channels */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {SUPPORT_CHANNELS.map((ch) => (
          <article
            key={ch.title}
            className="tst-card rounded-2xl p-5 flex flex-col justify-between gap-4"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl tst-selected-soft flex items-center justify-center shrink-0">
                    <PvIcon name={ch.icon} previewId="preview10" size={17} />
                  </div>
                  <h2 className="text-sm font-extrabold text-[var(--pv-text)]">{ch.title}</h2>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold border border-[var(--pv-border)] bg-[var(--pv-panel)] text-[var(--pv-muted)]">
                  {ch.badge}
                </span>
              </div>
              <p className="text-xs text-[var(--pv-muted)] leading-relaxed">{ch.desc}</p>
            </div>

            <div className="flex items-center gap-2 pt-2 border-t border-[var(--pv-border)]">
              <div className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs font-bold pv-mono text-[var(--pv-text)] truncate">
                {ch.value}
              </div>
              <button
                type="button"
                onClick={() => handleCopy(ch.copyValue, ch.title)}
                className="h-9 px-3 rounded-xl border border-[var(--pv-border)] bg-[var(--pv-surface)] hover:border-[#076f77] text-xs font-bold text-[var(--pv-text)] shrink-0 cursor-pointer"
              >
                Sao chép
              </button>
              <a
                href={ch.href}
                target={ch.href.startsWith('http') ? '_blank' : undefined}
                rel="noreferrer"
                className="h-9 px-3.5 rounded-xl bg-[#0ea5ad] hover:bg-[#06b6d4] text-[#04212a] text-xs font-extrabold inline-flex items-center shrink-0"
              >
                {ch.actionText}
              </a>
            </div>
          </article>
        ))}
      </section>

      {/* Policy & Troubleshooting Steps */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 tst-card rounded-3xl p-5 sm:p-6 space-y-4">
          <h2 className="pv-display text-base font-extrabold text-[var(--pv-text)]">
            Quy trình hỗ trợ nhanh (3 bước)
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              {
                num: '01',
                title: 'Chuẩn bị thông tin',
                desc: 'Chụp màn hình lỗi (nếu có) và ghi nhớ tên tài khoản hoặc mã giao dịch Vcoin.',
              },
              {
                num: '02',
                title: 'Nhắn Zalo / Facebook',
                desc: 'Gửi trực tiếp qua Zalo 0824.280.497 hoặc Fanpage để Admin kiểm tra log hệ thống.',
              },
              {
                num: '03',
                title: 'Xử lý & Hoàn Vcoin',
                desc: 'Các lệnh render lỗi hệ thống sẽ được hoàn Vcoin tự động hoặc Admin hỗ trợ xử lý ngay.',
              },
            ].map((step) => (
              <div
                key={step.num}
                className="rounded-2xl border border-[var(--pv-border)] bg-[var(--pv-panel)] p-4 space-y-1.5"
              >
                <span className="inline-flex w-7 h-7 rounded-lg bg-[#0ea5ad] text-[#04212a] text-xs font-extrabold pv-mono items-center justify-center">
                  {step.num}
                </span>
                <h3 className="text-xs font-extrabold text-[var(--pv-text)] pt-1">{step.title}</h3>
                <p className="text-[11.5px] text-[var(--pv-muted)] leading-relaxed">{step.desc}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-5 tst-card rounded-3xl p-5 sm:p-6 space-y-3">
          <h2 className="pv-display text-base font-extrabold text-[var(--pv-text)]">
            Chính sách hoàn Vcoin & Đặt làm Video
          </h2>
          <ul className="space-y-2.5 text-xs text-[var(--pv-muted)] leading-relaxed">
            <li className="flex items-start gap-2">
              <span className="text-[#076f77] font-bold">•</span>
              <span>
                <strong className="text-[var(--pv-text)]">Tạo Ảnh / Video AI lỗi kỹ thuật:</strong> Hệ thống tự động hoàn lại 100% Vcoin về ví ngay khi tác vụ báo lỗi.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-[#076f77] font-bold">•</span>
              <span>
                <strong className="text-[var(--pv-text)]">Đơn Đặt Làm Video AI:</strong> Chỉ hỗ trợ hủy hoặc hoàn Vcoin khi đơn vẫn ở trạng thái chờ và chưa được Admin tiếp nhận xử lý.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-[#076f77] font-bold">•</span>
              <span>
                <strong className="text-[var(--pv-text)]">Chậm cộng Vcoin khi chuyển khoản:</strong> Gửi ảnh bill chuyển khoản qua Zalo để Admin đối soát trong 1–3 phút.
              </span>
            </li>
          </ul>
          <div className="pt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onNavigate('about')}
              className="px-3.5 py-2 rounded-xl border border-[var(--pv-border)] bg-[var(--pv-panel)] hover:border-[#076f77] text-xs font-bold text-[var(--pv-text)] cursor-pointer"
            >
              Thông tin ứng dụng →
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
