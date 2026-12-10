import React, { useEffect, useRef, useState } from 'react';
import { PreviewLandingComponentProps } from '../preview/shared/PreviewInstance';
import { PvIcon } from '../preview/shared/PreviewIcons';
import { animatePageEntrance } from '../preview/shared/motionEngine';
import { getLandingMediaConfig } from '../services/economyService';
import {
  DEFAULT_LANDING_MEDIA,
  normalizeLandingMediaConfig,
  type LandingMediaConfig,
} from './landingMediaConfig';
import { useIsMobileViewport } from './hooks/useViewport';
import { LandingDesktop } from './landing/Landing.desktop';
import { LandingMobile } from './landing/Landing.mobile';

export const Preview10Landing: React.FC<PreviewLandingComponentProps> = ({
  isAuthenticated,
  onEnterStudio,
  onLogin,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const isMobile = useIsMobileViewport(768);
  const [themeMode, setThemeMode] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem('pv10_theme_mode') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [spotlightPrompt, setSpotlightPrompt] = useState('');
  const [mobileIndustry, setMobileIndustry] = useState<'fashion' | 'beauty'>('fashion');
  const [activePersona, setActivePersona] = useState(0);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [footerInfoKey, setFooterInfoKey] = useState<string | null>(null);
  const [media, setMedia] = useState<LandingMediaConfig>(() => {
    try {
      const cached = localStorage.getItem('pv10_landing_media_cache_v2');
      if (cached) return normalizeLandingMediaConfig(JSON.parse(cached));
    } catch {
      // ignore
    }
    return DEFAULT_LANDING_MEDIA;
  });

  useEffect(() => animatePageEntrance(rootRef.current, 'monolith-precision'), []);
  useEffect(() => {
    let mounted = true;
    void getLandingMediaConfig()
      .then((raw) => {
        if (mounted && raw) {
          const normalized = normalizeLandingMediaConfig(raw);
          setMedia(normalized);
          try {
            localStorage.setItem('pv10_landing_media_cache_v2', JSON.stringify(normalized));
          } catch {
            // ignore
          }
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const toggleTheme = (next: 'light' | 'dark') => {
    setThemeMode(next);
    try {
      localStorage.setItem('pv10_theme_mode', next);
    } catch {
      // ignore
    }
  };

  const goStudio = () => (isAuthenticated ? onEnterStudio() : onLogin('login'));
  const isDark = themeMode === 'dark';

  const heroBrandGradient = isDark
    ? 'bg-gradient-to-r from-white via-[#67e8f9] to-[#22d3ee] bg-clip-text text-transparent'
    : 'bg-gradient-to-r from-[#076f77] via-[#0ea5ad] to-[#22d3ee] bg-clip-text text-transparent';

  const viewProps = {
    isAuthenticated,
    onLogin,
    isDark,
    themeMode,
    toggleTheme,
    goStudio,
    media,
    heroBrandGradient,
    spotlightPrompt,
    setSpotlightPrompt,
    mobileIndustry,
    setMobileIndustry,
    activePersona,
    setActivePersona,
    openFaq,
    setOpenFaq,
    setFooterInfoKey,
  };

  return (
    <div
      ref={rootRef}
      data-pv-mode={themeMode}
      className="pv-root pv-theme-10 min-h-screen w-full relative overflow-x-hidden"
    >
      {isMobile ? <LandingMobile {...viewProps} /> : <LandingDesktop {...viewProps} />}

      {/* ==================== FOOTER INFO MODAL ==================== */}
      {footerInfoKey && (() => {
        const FOOTER_INFO_CONTENT: Record<string, { category: string; title: string; summary: string; bullets: string[] }> = {
          'Tạo ảnh AI': {
            category: 'Sản phẩm',
            title: 'Tạo ảnh AI 3D & Chân dung',
            summary: 'Tạo ảnh nhân vật 3D Audition và chân dung siêu thực với GPT Image 2.6, Nano Banana Pro và nhiều model hàng đầu.',
            bullets: [
              'Hỗ trợ ảnh đơn, ảnh đôi và ảnh nhóm từ 3–8 nhân vật.',
              'Giữ nguyên khuôn mặt, kiểu tóc và trang phục từ ảnh tham chiếu.',
              'Tùy chọn độ phân giải 1K, 2K, 4K sắc nét.',
            ],
          },
          'Tạo video AI': {
            category: 'Sản phẩm',
            title: 'Tạo video AI chất lượng cao',
            summary: 'Chuyển đổi ảnh hoặc mô tả văn bản thành video chuyển động mượt mà với MiniMax H3 Max, Seedance 2.0, Kling 3.0 và Grok.',
            bullets: [
              'Hỗ trợ tạo video từ ảnh tham chiếu (Image-to-Video) và nhiều ảnh.',
              'Tùy chỉnh tỷ lệ khung hình, thời lượng và chất lượng đầu ra.',
              'Tích hợp Đạo diễn Claude AI hỗ trợ viết kịch bản chuyển động.',
            ],
          },
          'Motion Control': {
            category: 'Sản phẩm',
            title: 'Điều khiển chuyển động (Motion Control)',
            summary: 'Đồng bộ động tác nhảy, biểu cảm và chuyển động từ video mẫu sang nhân vật 3D của bạn.',
            bullets: [
              'Giữ nguyên ngoại hình nhân vật từ ảnh gốc.',
              'Hỗ trợ MiniMax H3 Max (nhiều ảnh) và Motion 2.6 / 3.0 dự phòng.',
              'Tự động đồng bộ thời lượng và tỷ lệ khung hình theo video mẫu.',
            ],
          },
          'AI Apps': {
            category: 'Sản phẩm',
            title: 'Bộ công cụ AI Apps chuyên biệt',
            summary: 'Tổng hợp các công cụ xử lý ảnh thông minh giúp hoàn thiện sản phẩm chỉ với vài cú nhấp.',
            bullets: [
              'Chỉnh sửa ảnh theo yêu cầu (Magic Editor Pro).',
              'Làm nét & nâng cấp độ phân giải ảnh lên 4K.',
              'Tách nền sạch, giữ chi tiết tóc và phụ kiện.',
            ],
          },
          'Bảng giá': {
            category: 'Hỗ trợ',
            title: 'Bảng giá Vcoin linh hoạt',
            summary: 'Chỉ trả phí cho đúng lượt tạo bạn sử dụng — không ràng buộc gói cước hằng tháng, Vcoin không giới hạn thời hạn.',
            bullets: [
              'Nạp tiền tự động 24/7 qua mã QR SePay, cộng Vcoin trong vài giây.',
              'Thường xuyên có mã giảm giá trực tiếp 10% – 20% trên gói nạp.',
              'Hoàn 100% Vcoin ngay lập tức nếu tác vụ render gặp lỗi.',
            ],
          },
          'Hướng dẫn': {
            category: 'Hỗ trợ',
            title: 'Hướng dẫn sử dụng nhanh',
            summary: 'Bắt đầu tạo ảnh và video AI chỉ với 3 bước đơn giản trên giao diện tiếng Việt.',
            bullets: [
              'Bước 1: Chọn công cụ (Tạo ảnh, Tạo video hoặc Motion Control) trong Studio.',
              'Bước 2: Tải lên ảnh tham chiếu và nhập mô tả (hoặc chọn mẫu có sẵn).',
              'Bước 3: Nhấn Tạo và tải kết quả về thiết bị trong vòng 7 ngày.',
            ],
          },
          'Kho Prompt': {
            category: 'Hỗ trợ',
            title: 'Kho Prompt & Video mẫu',
            summary: 'Thư viện ý tưởng tạo ảnh và video mẫu được tuyển chọn sẵn để bạn tham khảo và áp dụng ngay.',
            bullets: [
              'Hơn 1.400+ video mẫu từ Seedance, Kling và Grok.',
              'Nhấn "Sử dụng" để điền nhanh prompt và thiết lập vào Studio.',
              'Tìm kiếm theo từ khóa hoặc lọc theo từng model AI.',
            ],
          },
          'Nhận credits': {
            category: 'Hỗ trợ',
            title: 'Nhận Vcoin miễn phí mỗi ngày',
            summary: 'Tích lũy Vcoin thưởng thông qua điểm danh hằng ngày, mời bạn bè và chuỗi nhiệm vụ sáng tạo.',
            bullets: [
              'Điểm danh hằng ngày nhận ngay Vcoin miễn phí.',
              'Hoàn thành mốc chuỗi ngày liên tiếp để nhận phần thưởng lớn.',
              'Nhập giftcode sự kiện trực tiếp trong trang Hồ sơ.',
            ],
          },
          'Liên hệ': {
            category: 'Hỗ trợ',
            title: 'Liên hệ & Hỗ trợ khách hàng',
            summary: 'Đội ngũ Audition AI luôn sẵn sàng giải đáp thắc mắc về tính năng và giao dịch nạp Vcoin 24/7.',
            bullets: [
              'Email hỗ trợ: support@auditionai.io.vn',
              'Hotline: 0824.280.497',
              'Tra cứu lịch sử tạo và giao dịch Vcoin trực tiếp tại mục Hồ sơ.',
            ],
          },
          'Về chúng tôi': {
            category: 'Công ty',
            title: 'Về Audition AI',
            summary: 'AUDITION AI Photo Studio — được thiết kế và phát triển bởi CodyCN dành cho cộng đồng Audition & sáng tạo 3D Việt Nam.',
            bullets: [
              'Tích hợp các model AI tạo ảnh 3D và video hàng đầu trong 1 tài khoản.',
              'Giao diện tiếng Việt trực quan, tối ưu cho cả máy tính và điện thoại.',
              'Thanh toán QR SePay nhanh chóng, minh bạch chi phí từng lượt tạo.',
            ],
          },
          'Blog': {
            category: 'Công ty',
            title: 'Blog & Cập nhật tính năng',
            summary: 'Nơi chia sẻ mẹo viết prompt, cập nhật model AI mới và các xu hướng sáng tạo nội dung 3D.',
            bullets: [
              'Cập nhật liên tục các phiên bản model mới (GPT Image 2.6, MiniMax H3 Max, Kling 3.0).',
              'Hướng dẫn giữ nét nhân vật và phối ánh sáng điện ảnh.',
              'Thông báo các chương trình ưu đãi giờ vàng và giftcode mới.',
            ],
          },
          'Developers API': {
            category: 'Công ty',
            title: 'Hạ tầng & Hàng đợi xử lý AI',
            summary: 'Hệ thống điều phối hàng đợi đa luồng giúp xử lý đồng thời nhiều tác vụ ảnh và video ổn định.',
            bullets: [
              'Hỗ trợ chạy song song nhiều luồng tạo ảnh và video.',
              'Tự động định tuyến nguồn xử lý tối ưu tốc độ và độ ổn định.',
              'Theo dõi tiến độ render theo thời gian thực ngay trong Studio.',
            ],
          },
          'Điều khoản': {
            category: 'Pháp lý',
            title: 'Điều khoản sử dụng',
            summary: 'Khi sử dụng Audition AI, người dùng cam kết tuân thủ quy định về nội dung an toàn và quyền sở hữu trí tuệ.',
            bullets: [
              'Không sử dụng dịch vụ để tạo nội dung vi phạm pháp luật, bạo lực hoặc phản cảm.',
              'Người dùng chịu trách nhiệm đối với hình ảnh tham chiếu và nội dung tải lên.',
              'Audition AI có quyền tạm khóa tài khoản nếu phát hiện hành vi gian lận hoặc lạm dụng.',
            ],
          },
          'Bảo mật': {
            category: 'Pháp lý',
            title: 'Chính sách bảo mật & Lưu trữ',
            summary: 'Chúng tôi tôn trọng quyền riêng tư của bạn và bảo vệ dữ liệu tài khoản theo tiêu chuẩn an toàn.',
            bullets: [
              'Ảnh/Video kết quả được lưu trữ tạm tối đa 7 ngày trên R2 để bạn tải về thiết bị.',
              'Sau 7 ngày, file media trên hệ thống sẽ được tự động dọn dẹp.',
              'Thông tin giao dịch và lịch sử sử dụng Vcoin được bảo mật theo từng tài khoản.',
            ],
          },
          'Chính sách hoàn tiền': {
            category: 'Pháp lý',
            title: 'Chính sách hoàn Vcoin',
            summary: 'Bảo vệ quyền lợi người dùng với cơ chế hoàn Vcoin tự động khi tác vụ gặp sự cố.',
            bullets: [
              'Hoàn lại 100% Vcoin ngay lập tức nếu tác vụ render thất bại hoặc lỗi hệ thống.',
              'Có thể hủy job đang chờ trong hàng đợi để nhận lại Vcoin theo quy định.',
              'Vcoin đã nạp không hết hạn sử dụng và được bảo lưu toàn vẹn trong tài khoản.',
            ],
          },
        };
        const info = FOOTER_INFO_CONTENT[footerInfoKey] || {
          category: 'Thông tin',
          title: footerInfoKey,
          summary: 'Khám phá đầy đủ tính năng tạo ảnh và video AI trên Audition AI.',
          bullets: [],
        };
        return (
          <div
            className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
            onClick={() => setFooterInfoKey(null)}
          >
            <div
              className="pv-modal-pop w-full max-w-lg rounded-2xl border border-[var(--pv-border)] bg-[var(--pv-surface)] p-5 sm:p-6 shadow-2xl space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 border-b border-[var(--pv-border)] pb-3">
                <div>
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)] text-[10.5px] font-bold mb-1.5">
                    {info.category}
                  </span>
                  <h3 className="pv-display text-lg font-extrabold text-[var(--pv-text)]">{info.title}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setFooterInfoKey(null)}
                  className="p-1.5 rounded-lg border border-[var(--pv-border)] text-[var(--pv-muted)] hover:text-[var(--pv-text)] cursor-pointer"
                >
                  <PvIcon name="close" previewId="preview10" size={14} />
                </button>
              </div>

              <p className="text-xs sm:text-sm text-[var(--pv-text)] leading-relaxed">{info.summary}</p>

              {info.bullets.length > 0 && (
                <ul className="space-y-2 rounded-xl border border-[var(--pv-border)] bg-[var(--pv-panel)] p-3.5 text-xs text-[var(--pv-muted)]">
                  {info.bullets.map((b) => (
                    <li key={b} className="flex items-start gap-2">
                      <span className="mt-1 w-1.5 h-1.5 rounded-full bg-[var(--pv-accent)] shrink-0" />
                      <span className="leading-relaxed text-[var(--pv-text)]/90">{b}</span>
                    </li>
                  ))}
                </ul>
              )}

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setFooterInfoKey(null)}
                  className="px-4 py-2 rounded-xl border border-[var(--pv-border)] text-xs font-semibold text-[var(--pv-muted)] hover:text-[var(--pv-text)] cursor-pointer"
                >
                  Đóng
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFooterInfoKey(null);
                    goStudio();
                  }}
                  className="tst-btn-cyan px-4 py-2 text-xs font-extrabold cursor-pointer"
                >
                  Truy cập Studio →
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
