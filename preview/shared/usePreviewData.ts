import { useEffect, useState } from 'react';
import { APP_CONFIG } from '../../constants';
import {
  getActivePromotion,
  getPackages,
  getTutorialVideo,
  getUserProfile,
  subscribeCheckinStatus,
} from '../../services/economyService';
import { getShowcaseImages } from '../../services/storageService';
import {
  getProviderConcurrencyLimits,
  getProviderQueueStats,
  useActiveQueueProvider,
  useConcurrency,
} from '../../services/concurrencyService';
import { CreditPackage, PromotionCampaign, UserProfile, ViewId } from '../../types';

export const HERO_SLIDES = [
  {
    eyebrow: 'MOTION CONTROL SERVICE',
    title: 'Đặt Làm Video AI',
    highlight: 'Copy Dance Mẫu',
    description:
      'Chọn video Dance AI mẫu, gửi ảnh nhân vật game và nhận video chuyển động đúng theo mẫu. Xử lý từ 15–30 phút, tối đa 24 giờ.',
    buttonLabel: 'Chọn video mẫu',
    view: 'dance_video_orders' as ViewId,
    imageLight: '/assets/audition-characters/desktop-hero-squad-light-v2.webp',
    imageDark: '/assets/audition-characters/desktop-hero-squad-v2.webp',
    mobileImageLight: '/assets/audition-characters/mobile-hero-squad-light-v2.webp',
    mobileImageDark: '/assets/audition-characters/mobile-hero-squad-v2.webp',
    mobileObjectPosition: '56% 8%',
  },
  {
    eyebrow: 'AUDITION AI STUDIO 2027',
    title: 'Tạo Ảnh & Video AI',
    highlight: 'Nhân Vật Audition 3D',
    description:
      'Studio AI dành riêng cho cộng đồng Audition: tạo ảnh nhân vật 3D sắc nét, đội hình nhiều người và video chuyển động điện ảnh.',
    buttonLabel: 'Bắt đầu tạo ảnh',
    view: 'tools' as ViewId,
    imageLight: '/assets/audition-characters/desktop-hero-crew-light.webp',
    imageDark: '/assets/audition-characters/desktop-hero-crew.webp',
    mobileImageLight: '/assets/audition-characters/mobile-hero-crew-light.webp',
    mobileImageDark: '/assets/audition-characters/mobile-hero-crew.webp',
    mobileObjectPosition: '58% 6%',
  },
  {
    eyebrow: 'COUPLE UNIVERSE',
    title: 'Kể Câu Chuyện',
    highlight: 'Của Hai Người',
    description:
      'Ghép đôi nhân vật Audition trong những khung hình hip-hop, ánh sáng sân khấu và bố cục 3D được tối ưu tự động.',
    buttonLabel: 'Mở Couple Mode',
    view: 'tools' as ViewId,
    imageLight: '/assets/audition-characters/desktop-hero-couple-light-v2.webp',
    imageDark: '/assets/audition-characters/desktop-hero-couple-v2.webp',
    mobileImageLight: '/assets/audition-characters/mobile-hero-couple-light-v2.webp',
    mobileImageDark: '/assets/audition-characters/mobile-hero-couple-v2.webp',
    mobileObjectPosition: '60% 14%',
  },
  {
    eyebrow: 'CREATIVE SQUAD',
    title: 'Khám Phá Mọi',
    highlight: 'Công Cụ AI Nổi Bật',
    description:
      'Tạo đội hình, dựng video, chỉnh sửa ảnh và quản lý toàn bộ tác phẩm trong một hệ sinh thái sáng tạo thống nhất.',
    buttonLabel: 'Xem tất cả công cụ',
    view: 'tools' as ViewId,
    imageLight: '/assets/audition-characters/feature-image-ai-light.webp',
    imageDark: '/assets/audition-characters/feature-image-ai.webp',
    mobileImageLight: '/assets/audition-characters/feature-image-ai-light.webp',
    mobileImageDark: '/assets/audition-characters/feature-image-ai.webp',
    mobileObjectPosition: '76% 8%',
  },
  {
    eyebrow: 'MAGIC PHOTO EDITOR',
    title: 'Chỉnh Sửa Ảnh AI',
    highlight: 'Tách Nền & Làm Nét 4K',
    description:
      'Thay đổi trang phục, xóa vật thể thừa, tách phông nền tự động và phục hồi chi tiết nhân vật sắc nét chỉ trong một chạm.',
    buttonLabel: 'Mở Edit Ảnh',
    view: 'tools' as ViewId,
    imageLight: '/assets/audition-characters/feature-edit-ai-light.webp',
    imageDark: '/assets/audition-characters/feature-edit-ai.webp',
    mobileImageLight: '/assets/audition-characters/feature-edit-ai-light.webp',
    mobileImageDark: '/assets/audition-characters/feature-edit-ai.webp',
    mobileObjectPosition: '76% 8%',
  },
  {
    eyebrow: 'NEXT-GEN VIDEO STUDIO',
    title: 'Biến Ảnh Thành',
    highlight: 'Video Chuyển Động',
    description:
      'Tạo clip ngắn điện ảnh với Grok Video, Kling & Seedance từ ảnh nhân vật Audition, giữ nguyên thần thái và chuyển động mượt mà.',
    buttonLabel: 'Tạo Video Ngay',
    view: 'video' as ViewId,
    imageLight: '/assets/audition-characters/feature-video-ai-light.webp',
    imageDark: '/assets/audition-characters/feature-video-ai.webp',
    mobileImageLight: '/assets/audition-characters/feature-video-ai-light.webp',
    mobileImageDark: '/assets/audition-characters/feature-video-ai.webp',
    mobileObjectPosition: '78% 6%',
  },
];

export const FAQ_ITEMS = [
  {
    q: 'Audition AI Studio là gì?',
    a: 'Hệ sinh thái AI chuyên biệt cho cộng đồng Audition: tạo ảnh nhân vật 3D, ảnh couple, đội hình squad, chỉnh sửa ảnh 4K và dựng video chuyển động Motion Control.',
  },
  {
    q: 'Tôi có mất phí khi sử dụng không?',
    a: 'Mỗi lượt tạo ảnh/video sử dụng Vcoin linh hoạt (từ 3 Vcoin). Bạn có thể điểm danh hằng ngày để nhận thêm Vcoin hoặc nạp gói SePay QR tự động 24/7.',
  },
  {
    q: 'Ảnh và video tạo ra có giữ được nét nhân vật không?',
    a: 'Hệ thống hỗ trợ khóa đặc trưng nhân vật từ ảnh tham chiếu kết hợp bảng pose và các model thế hệ mới như GPT Image 2.6, Nano Banana Pro, Kling & Seedance.',
  },
  {
    q: 'Làm sao để nạp Vcoin và bắt đầu ngay?',
    a: 'Chỉ cần đăng nhập, chọn mục Nạp Vcoin và quét mã QR SePay. Hệ thống tự động đối soát và cộng Vcoin trong vài giây.',
  },
];

export const extractYouTubeId = (url?: string): string => {
  if (!url) return 'ba2WR8txe_c';
  const clean = url.trim();
  const match = clean.match(/(?:[?&]v=|\/embed\/|\/live\/|\/shorts\/|^https?:\/\/youtu\.be\/|\/v\/)([^&#?]+)/);
  if (match && match[1]) return match[1];
  if (/^[a-zA-Z0-9_-]{11}$/.test(clean)) return clean;
  return 'ba2WR8txe_c';
};

export function useLandingData() {
  const [packages, setPackages] = useState<CreditPackage[]>([]);
  const [activePromo, setActivePromo] = useState<PromotionCampaign | null>(null);
  const [showcase, setShowcase] = useState<Array<{ author: string; url: string }>>([
    { author: '@NeoArtist', url: '/assets/audition-characters/desktop-hero-squad-v2.webp' },
    { author: '@CoupleVibe', url: '/assets/audition-characters/desktop-hero-couple-v2.webp' },
    { author: '@StageLight', url: '/assets/audition-characters/desktop-hero-crew.webp' },
    { author: '@AuditionPro', url: '/assets/audition-characters/auth-login-dark.webp' },
  ]);

  useEffect(() => {
    let mounted = true;
    Promise.all([getPackages(), getActivePromotion(), getShowcaseImages()])
      .then(([pkgs, promo, imgs]) => {
        if (!mounted) return;
        if (pkgs?.length) setPackages(pkgs);
        setActivePromo(promo || null);
        if (imgs?.length) {
          setShowcase(
            imgs.slice(0, 8).map((img) => ({
              author: `@${img.userName || 'Creator'}`,
              url: img.url,
            }))
          );
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const displayPackages =
    packages.length > 0
      ? packages.slice(0, 8)
      : [
          { id: '10', name: '10 Vcoin', vcoin: 10, price: 10000, isPopular: false },
          { id: '20', name: '20 Vcoin', vcoin: 20, price: 20000, isPopular: false },
          { id: '50', name: '50 Vcoin', vcoin: 50, price: 50000, isPopular: true },
          { id: '100', name: '100 Vcoin', vcoin: 100, price: 100000, isPopular: true },
          { id: '200', name: '200 Vcoin', vcoin: 200, price: 200000, isPopular: false },
          { id: '500', name: '500 Vcoin', vcoin: 500, price: 500000, isPopular: false },
        ];

  return { packages: displayPackages, activePromo, showcase, features: APP_CONFIG.main_features };
}

export function useHomeData() {
  const [isCheckedInToday, setIsCheckedInToday] = useState(false);
  const [tutorialConfig, setTutorialConfig] = useState({
    url: 'https://www.youtube.com/watch?v=ba2WR8txe_c',
    isActive: true,
  });

  useEffect(() => {
    let mounted = true;
    getTutorialVideo()
      .then((cfg) => {
        if (mounted && cfg) setTutorialConfig(cfg);
      })
      .catch(() => {});
    const unsub = subscribeCheckinStatus((status) => {
      setIsCheckedInToday(Boolean(status?.isCheckedInToday));
    });
    return () => {
      mounted = false;
      unsub();
    };
  }, []);

  return {
    isCheckedInToday,
    tutorialConfig,
    youtubeId: extractYouTubeId(tutorialConfig.url),
    features: APP_CONFIG.main_features,
  };
}

export function useShellData(isAuthenticated: boolean) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const activeProvider = useActiveQueueProvider();
  const { queueStats: rawQueueStats } = useConcurrency();
  const limits = getProviderConcurrencyLimits(activeProvider);
  const queueStats = getProviderQueueStats(rawQueueStats, activeProvider);

  useEffect(() => {
    if (!isAuthenticated) {
      setProfile(null);
      return;
    }
    const load = (force = false) => {
      void getUserProfile(force ? { force: true } : undefined).then((p) => {
        if (p) setProfile(p);
      });
    };
    load(false);
    const onBalanceUpdated = () => load(true);
    window.addEventListener('balance_updated', onBalanceUpdated);
    return () => window.removeEventListener('balance_updated', onBalanceUpdated);
  }, [isAuthenticated]);

  return { profile, queueStats, limits };
}
