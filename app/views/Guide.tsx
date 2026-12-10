import React, { useState } from 'react';
import { PvIcon } from '../../preview/shared/PreviewIcons';

interface Preview10GuideProps {
  onSelectFeature?: (featureId: string) => void;
  onNavigateView?: (view: 'tools' | 'video' | 'prompt_library' | 'gallery' | 'topup') => void;
}

type GuideTabId = 'all' | 'image' | 'video' | 'motion' | 'tips';

interface StepDetail {
  step: string;
  title: string;
  desc: string;
  highlights: string[];
}

const IMAGE_STEPS: StepDetail[] = [
  {
    step: '01',
    title: 'Chọn số lượng nhân vật & Chế độ',
    desc: 'Chọn nhanh Ảnh Đơn (1 NV), Ảnh Đôi (2 NV) hoặc Nhóm 3 – Nhóm 8 ở đầu bảng cấu hình.',
    highlights: ['Tự động mở đúng số ô tải ảnh nhân vật', 'Tự đồng bộ tab Xem mẫu theo số lượng nhân vật'],
  },
  {
    step: '02',
    title: 'Nhập Mô tả ảnh (Prompt) hoặc Chọn mẫu',
    desc: 'Viết ý tưởng bối cảnh, trang phục, ánh sáng vào ô Mô tả ảnh hoặc mở tab Xem mẫu bên phải để áp dụng prompt có sẵn.',
    highlights: ['Bấm "Sử dụng mẫu" để điền thẳng prompt', 'Hỗ trợ cả tiếng Việt lẫn tiếng Anh'],
  },
  {
    step: '03',
    title: 'Tải Ảnh nhân vật, Chọn giới tính & Pose mẫu',
    desc: 'Bấm vào từng ô vuông nhân vật để mở cửa sổ Chọn thành phần (chọn từ Output, Lịch sử hoặc kéo thả ảnh từ máy).',
    highlights: [
      'Chọn giới tính ♀ Nữ / ♂ Nam riêng cho từng nhân vật',
      'Pose mẫu (tùy chọn): AI giữ đúng nhân vật của bạn và tạo theo dáng đứng, góc chụp & bố cục của ảnh Pose mẫu',
    ],
  },
  {
    step: '04',
    title: 'Model AI, Tỷ lệ khung hình & Tùy chỉnh thêm',
    desc: 'Chọn Model AI phù hợp (GPT 2.6 Flare, Nano Banana 3, Nano Banana Pro...), tỷ lệ khung hình (9:16, 3:4, 1:1, 16:9...) và chất lượng 1K/2K/4K.',
    highlights: ['Kiểm tra chi phí Vcoin hiển thị ngay trên nút Tạo ảnh', 'Theo dõi tiến trình ở góc trên thanh công cụ'],
  },
];

const VIDEO_STEPS: StepDetail[] = [
  {
    step: '01',
    title: 'Chọn chế độ tạo Video AI',
    desc: 'Chọn Khung hình → Video (tạo chuyển động từ 1 hoặc 2 ảnh đầu/cuối) hoặc Tham chiếu → Video (giữ ngoại hình nhân vật xuyên suốt).',
    highlights: ['Hỗ trợ ảnh nhân vật 3D Audition sắc nét', 'Tự động giữ màu sắc & trang phục gốc'],
  },
  {
    step: '02',
    title: 'Tải ảnh gốc & Nhập kịch bản chuyển động',
    desc: 'Tải ảnh nhân vật hoặc ảnh khung hình đầu, sau đó mô tả hành động (nhảy, xoay người, ánh mắt, hiệu ứng ánh sáng sân khấu).',
    highlights: ['Prompt ngắn gọn, tập trung vào hành động chính', 'Có thể xem trước mẫu ở tab Xem mẫu'],
  },
  {
    step: '03',
    title: 'Chọn Model Video, Thời lượng & Tỷ lệ',
    desc: 'Tùy chỉnh độ dài clip (5s / 8s / 10s), tỷ lệ khung hình dọc 9:16 (TikTok/Reels) hoặc ngang 16:9.',
    highlights: ['Hàng đợi render ngầm cho phép tạo song song', 'Tự động lưu vào Kho media (Thư viện) sau khi xong'],
  },
];

const MOTION_STEPS: StepDetail[] = [
  {
    step: '01',
    title: 'Tải Video mẫu chuyển động (Motion Reference)',
    desc: 'Tải lên video người thật hoặc nhân vật đang nhảy/diễn động tác (định dạng MP4/MOV rõ nét, ánh sáng đều).',
    highlights: ['Ưu tiên video quay toàn thân hoặc nửa thân rõ khớp tay chân', 'Tránh video quá tối hoặc rung lắc mạnh'],
  },
  {
    step: '02',
    title: 'Tải Ảnh nhân vật Audition của bạn',
    desc: 'Chọn ảnh nhân vật đứng thẳng, rõ mặt và trang phục để AI ánh xạ chính xác lên chuyển động của video mẫu.',
    highlights: ['Ảnh rõ nét giúp giữ nguyên gương mặt và đồ Audition', 'Tùy chọn thêm mô tả bối cảnh phụ ở Bước 4'],
  },
  {
    step: '03',
    title: 'Chọn chất lượng & Xuất Video Motion',
    desc: 'Chọn độ phân giải xuất video, bấm Tạo Motion Control và chờ AI đồng bộ khung hình theo từng nhịp chuyển động.',
    highlights: ['Xem trực tiếp kết quả ngay trên sân khấu bên phải', 'Tải về MP4 chất lượng cao'],
  },
];

const FAQ_ITEMS = [
  {
    q: 'Ảnh nhân vật đầu vào nên chụp như thế nào để AI giữ mặt & đồ chuẩn nhất?',
    a: 'Nên dùng ảnh chụp chính diện hoặc góc nghiêng nhẹ trong game/studio, đủ sáng, không bị che mặt bởi tóc hoặc phụ kiện quá lớn. Khi tạo ảnh nhóm, hãy chọn đúng giới tính ♀ Nữ / ♂ Nam cho từng ô nhân vật.',
  },
  {
    q: 'Tính năng "Pose mẫu" khác gì với "Ảnh nhân vật"?',
    a: 'Ảnh nhân vật cung cấp khuôn mặt, kiểu tóc và trang phục. Còn Pose mẫu chỉ dùng để AI học dáng đứng, cử chỉ tay chân, góc máy và bố cục — nhân vật trong kết quả vẫn là nhân vật của bạn.',
  },
  {
    q: 'Làm sao để nhận Vcoin miễn phí và kiểm tra lịch sử ảnh đã tạo?',
    a: 'Bấm nút "Điểm danh" trên thanh trên cùng mỗi ngày để nhận +5 Vcoin. Toàn bộ ảnh & video đã tạo xong đều được lưu tại mục "Thư viện" trên menu dọc bên trái.',
  },
  {
    q: 'Khi đang xử lý nhiều ảnh cùng lúc thì theo dõi ở đâu?',
    a: 'Bạn có thể theo dõi số lượng tác vụ đang chạy ngay tại thanh trạng thái hàng đợi (biểu tượng Ảnh / Video) ở góc trên bên phải hoặc ở tab "Kết quả" trong Studio.',
  },
];

export const Preview10Guide: React.FC<Preview10GuideProps> = ({
  onSelectFeature,
  onNavigateView,
}) => {
  const [activeTab, setActiveTab] = useState<GuideTabId>('all');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const showSection = (tab: Exclude<GuideTabId, 'all'>) => activeTab === 'all' || activeTab === tab;

  return (
    <div className="w-full max-w-6xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
      {/* Hero Banner */}
      <section className="tst-card rounded-3xl p-6 sm:p-8 relative overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full tst-selected-soft text-xs font-bold">
              <PvIcon name="book" previewId="preview10" size={13} />
              <span>Cẩm nang sử dụng Audition AI</span>
            </div>
            <h1 className="pv-display text-2xl sm:text-3xl font-extrabold text-[var(--pv-text)] tracking-tight">
              Hướng Dẫn Chi Tiết Từng Tính Năng
            </h1>
            <p className="text-sm text-[var(--pv-muted)] leading-relaxed">
              Làm chủ toàn bộ quy trình sáng tạo từ <strong>Tạo Ảnh 3D</strong>, <strong>Tạo Video AI</strong>,{' '}
              <strong>Motion Control</strong> đến cách dùng <strong>Pose mẫu</strong>, <strong>Thư viện Prompt</strong> và <strong>Điểm danh Vcoin</strong>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => window.dispatchEvent(new Event('pv10:open-guide-video'))}
              className="h-10 px-4 rounded-xl bg-[#0ea5ad] hover:bg-[#06b6d4] text-[#04212a] text-xs font-extrabold inline-flex items-center gap-2 shadow-sm transition cursor-pointer"
            >
              <PvIcon name="play" previewId="preview10" size={14} />
              <span>Xem video hướng dẫn · 1:30</span>
            </button>
            <button
              type="button"
              onClick={() => (onSelectFeature ? onSelectFeature('single_photo_gen') : onNavigateView?.('tools'))}
              className="h-10 px-4 rounded-xl border border-[var(--pv-border)] bg-[var(--pv-surface)] hover:border-[#076f77] text-[var(--pv-text)] text-xs font-bold inline-flex items-center gap-2 transition cursor-pointer"
            >
              <PvIcon name="image" previewId="preview10" size={14} />
              <span>Mở Studio Tạo Ảnh</span>
            </button>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="mt-6 pt-5 border-t border-[var(--pv-border)] flex flex-wrap items-center gap-2">
          {[
            { id: 'all' as const, label: 'Tất cả hướng dẫn' },
            { id: 'image' as const, label: '1. Tạo Ảnh AI' },
            { id: 'video' as const, label: '2. Tạo Video AI' },
            { id: 'motion' as const, label: '3. Motion Control' },
            { id: 'tips' as const, label: '4. Prompt, Vcoin & FAQ' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                activeTab === tab.id
                  ? 'tst-selected-soft text-[#076f77]'
                  : 'border border-[var(--pv-border)] bg-[var(--pv-panel)] text-[var(--pv-muted)] hover:text-[var(--pv-text)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {/* 1. Hướng dẫn Tạo Ảnh AI */}
      {showSection('image') && (
        <section className="tst-card rounded-3xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[var(--pv-border)]">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl tst-selected-soft flex items-center justify-center shrink-0">
                <PvIcon name="image" previewId="preview10" size={20} />
              </div>
              <div>
                <h2 className="pv-display text-lg font-extrabold text-[var(--pv-text)]">
                  Tạo Ảnh 3D (Đơn, Đôi & Nhóm 3–8)
                </h2>
                <p className="text-xs text-[var(--pv-muted)]">
                  Biến ảnh chụp nhân vật Audition thành ảnh nghệ thuật 4K theo đúng dáng mẫu và bối cảnh bạn muốn.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => (onSelectFeature ? onSelectFeature('single_photo_gen') : onNavigateView?.('tools'))}
              className="px-3.5 py-2 rounded-xl tst-selected-soft text-xs font-bold shrink-0 cursor-pointer"
            >
              Thử Tạo Ảnh ngay →
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {IMAGE_STEPS.map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-[var(--pv-border)] bg-[var(--pv-panel)] p-4 space-y-2.5"
              >
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-lg bg-[#0ea5ad] text-[#04212a] text-xs font-extrabold pv-mono flex items-center justify-center shrink-0">
                    {item.step}
                  </span>
                  <h3 className="text-sm font-bold text-[var(--pv-text)]">{item.title}</h3>
                </div>
                <p className="text-xs text-[var(--pv-muted)] leading-relaxed">{item.desc}</p>
                <ul className="space-y-1 pt-1">
                  {item.highlights.map((hl) => (
                    <li key={hl} className="text-[11.5px] text-[var(--pv-text)] flex items-start gap-2">
                      <span className="text-[#076f77] font-bold">•</span>
                      <span>{hl}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 2. Hướng dẫn Tạo Video AI */}
      {showSection('video') && (
        <section className="tst-card rounded-3xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[var(--pv-border)]">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl tst-selected-soft flex items-center justify-center shrink-0">
                <PvIcon name="video" previewId="preview10" size={20} />
              </div>
              <div>
                <h2 className="pv-display text-lg font-extrabold text-[var(--pv-text)]">
                  Tạo Video AI
                </h2>
                <p className="text-xs text-[var(--pv-muted)]">
                  Tạo clip chuyển động mượt mà từ ảnh nhân vật hoặc cặp khung hình đầu – cuối.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => (onSelectFeature ? onSelectFeature('video_ai_gen') : onNavigateView?.('video'))}
              className="px-3.5 py-2 rounded-xl tst-selected-soft text-xs font-bold shrink-0 cursor-pointer"
            >
              Mở Tạo Video →
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {VIDEO_STEPS.map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-[var(--pv-border)] bg-[var(--pv-panel)] p-4 space-y-2.5"
              >
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-lg bg-[#0ea5ad] text-[#04212a] text-xs font-extrabold pv-mono flex items-center justify-center shrink-0">
                    {item.step}
                  </span>
                  <h3 className="text-sm font-bold text-[var(--pv-text)]">{item.title}</h3>
                </div>
                <p className="text-xs text-[var(--pv-muted)] leading-relaxed">{item.desc}</p>
                <ul className="space-y-1 pt-1">
                  {item.highlights.map((hl) => (
                    <li key={hl} className="text-[11.5px] text-[var(--pv-text)] flex items-start gap-2">
                      <span className="text-[#076f77] font-bold">•</span>
                      <span>{hl}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 3. Hướng dẫn Motion Control */}
      {showSection('motion') && (
        <section className="tst-card rounded-3xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[var(--pv-border)]">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl tst-selected-soft flex items-center justify-center shrink-0">
                <PvIcon name="film" previewId="preview10" size={20} />
              </div>
              <div>
                <h2 className="pv-display text-lg font-extrabold text-[var(--pv-text)]">
                  Motion Control (Chuyển động theo Video mẫu)
                </h2>
                <p className="text-xs text-[var(--pv-muted)]">
                  Ánh xạ chính xác điệu nhảy, cử chỉ và góc quay từ video mẫu sang nhân vật Audition của bạn.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => (onSelectFeature ? onSelectFeature('motion_control_gen') : onNavigateView?.('video'))}
              className="px-3.5 py-2 rounded-xl tst-selected-soft text-xs font-bold shrink-0 cursor-pointer"
            >
              Mở Motion Control →
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {MOTION_STEPS.map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-[var(--pv-border)] bg-[var(--pv-panel)] p-4 space-y-2.5"
              >
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-lg bg-[#0ea5ad] text-[#04212a] text-xs font-extrabold pv-mono flex items-center justify-center shrink-0">
                    {item.step}
                  </span>
                  <h3 className="text-sm font-bold text-[var(--pv-text)]">{item.title}</h3>
                </div>
                <p className="text-xs text-[var(--pv-muted)] leading-relaxed">{item.desc}</p>
                <ul className="space-y-1 pt-1">
                  {item.highlights.map((hl) => (
                    <li key={hl} className="text-[11.5px] text-[var(--pv-text)] flex items-start gap-2">
                      <span className="text-[#076f77] font-bold">•</span>
                      <span>{hl}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 4. Prompt Library, Vcoin & FAQ */}
      {showSection('tips') && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Quick Modules Guide */}
          <section className="lg:col-span-5 tst-card rounded-3xl p-5 sm:p-6 space-y-4">
            <h2 className="pv-display text-lg font-extrabold text-[var(--pv-text)]">
              Các tiện ích hỗ trợ khác
            </h2>
            <div className="space-y-3">
              {[
                {
                  icon: 'book' as const,
                  title: 'Thư viện Prompt',
                  desc: 'Hàng trăm câu lệnh mẫu phân theo Ảnh đơn, Ảnh đôi, Nhóm 3–8. Bấm "Dùng ngay" để mở Studio với prompt sẵn có.',
                  actionLabel: 'Mở Thư viện Prompt',
                  onClick: () => onNavigateView?.('prompt_library'),
                },
                {
                  icon: 'layers' as const,
                  title: 'Kho media (Thư viện)',
                  desc: 'Lưu trữ toàn bộ ảnh & video bạn đã tạo. Có thể tải xuống 4K hoặc dùng lại làm ảnh tham chiếu trong Chọn thành phần.',
                  actionLabel: 'Mở Kho media',
                  onClick: () => onNavigateView?.('gallery'),
                },
                {
                  icon: 'coins' as const,
                  title: 'Điểm danh & Bảng giá Vcoin',
                  desc: 'Điểm danh mỗi ngày nhận +5 Vcoin miễn phí hoặc nâng cấp gói Vcoin ưu đãi để render tốc độ cao.',
                  actionLabel: 'Xem Bảng giá',
                  onClick: () => onNavigateView?.('topup'),
                },
              ].map((util) => (
                <div
                  key={util.title}
                  className="rounded-2xl border border-[var(--pv-border)] bg-[var(--pv-panel)] p-4 space-y-2"
                >
                  <div className="flex items-center gap-2.5">
                    <PvIcon name={util.icon} previewId="preview10" size={17} className="text-[#076f77]" />
                    <h3 className="text-sm font-bold text-[var(--pv-text)]">{util.title}</h3>
                  </div>
                  <p className="text-xs text-[var(--pv-muted)] leading-relaxed">{util.desc}</p>
                  <button
                    type="button"
                    onClick={util.onClick}
                    className="text-xs font-bold text-[#076f77] hover:underline cursor-pointer"
                  >
                    {util.actionLabel} →
                  </button>
                </div>
              ))}
            </div>
          </section>

          {/* FAQ Accordion */}
          <section className="lg:col-span-7 tst-card rounded-3xl p-5 sm:p-6 space-y-4">
            <h2 className="pv-display text-lg font-extrabold text-[var(--pv-text)]">
              Câu hỏi thường gặp (FAQ)
            </h2>
            <div className="space-y-2.5">
              {FAQ_ITEMS.map((faq, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div
                    key={faq.q}
                    className="rounded-2xl border border-[var(--pv-border)] bg-[var(--pv-panel)] overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
                    >
                      <span className="text-xs sm:text-sm font-bold text-[var(--pv-text)]">{faq.q}</span>
                      <PvIcon
                        name="chevronDown"
                        previewId="preview10"
                        size={16}
                        className={`shrink-0 text-[var(--pv-muted)] transition-transform ${isOpen ? 'rotate-180' : ''}`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-4 pb-4 text-xs text-[var(--pv-muted)] leading-relaxed border-t border-[var(--pv-border)] pt-3">
                        {faq.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
