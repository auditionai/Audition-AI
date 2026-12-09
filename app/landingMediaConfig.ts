export type LandingMediaAspect = '9:16' | '3:4' | '1:1' | '16:9';

export interface LandingMediaFrameStyle {
  aspect?: LandingMediaAspect;
  fit?: 'cover' | 'contain';
  posY?: number;
}

export interface LandingBeforeAfterItem {
  title: string;
  tag: string;
  type: 'image' | 'video' | 'video-after';
  before?: string;
  after?: string;
  beforeVideo?: string;
  afterVideo?: string;
}

export interface LandingMediaConfig {
  heroChar: string;
  heroTryon: string;
  heroProduct: string;
  heroMotionVideo: string;
  heroMotionPoster: string;
  heroInputVideo: string;
  heroInputVideoPoster: string;
  heroOutputVideo: string;
  heroOutputVideoPoster: string;

  mobileBrandFilmVideo: string;
  mobileBrandFilmPoster: string;
  mobileFashionProduct: string;
  mobileFashionTryon: string;
  mobileFashionVideo: string;
  mobileFashionVideoPoster: string;
  mobileBeautyProduct: string;
  mobileBeautyTryon: string;
  mobileBeautyVideo: string;
  mobileBeautyVideoPoster: string;

  spotlightPortrait: string;
  videoStudioDemoVideo: string;
  videoStudioDemoPoster: string;
  personaMain: string;
  personaGallery: [string, string, string, string];
  rewardsHero: string;

  beforeAfter: LandingBeforeAfterItem[];
  frameStyles?: Record<string, LandingMediaFrameStyle>;
  updatedAt?: string;
}

export const getLandingMediaAspectClass = (aspect?: LandingMediaAspect, fallback = 'aspect-[9/16]') => {
  if (aspect === '9:16') return 'aspect-[9/16]';
  if (aspect === '3:4') return 'aspect-[3/4]';
  if (aspect === '1:1') return 'aspect-square';
  if (aspect === '16:9') return 'aspect-video';
  return fallback;
};

export const getLandingMediaFrame = (
  config: LandingMediaConfig,
  slotKey: string,
  defaultAspect: LandingMediaAspect,
  defaultFit: 'cover' | 'contain' = 'cover',
  defaultPosY = 20,
) => {
  const custom = config.frameStyles?.[slotKey];
  const aspect = custom?.aspect || defaultAspect;
  const fit = custom?.fit || defaultFit;
  const posY = typeof custom?.posY === 'number' && Number.isFinite(custom.posY)
    ? Math.max(0, Math.min(100, Math.round(custom.posY)))
    : defaultPosY;
  return {
    aspect,
    aspectClass: getLandingMediaAspectClass(aspect),
    fit,
    fitClass: fit === 'contain' ? 'object-contain bg-black/40' : 'object-cover',
    posY,
    style: fit === 'cover' ? { objectPosition: `50% ${posY}%` } : undefined,
  };
};

export const DEFAULT_LANDING_MEDIA: LandingMediaConfig = {
  heroChar: '/landing-media/hero-char.webp',
  heroTryon: '/landing-media/hero-tryon.webp',
  heroProduct: '/landing-media/hero-product.webp',
  heroMotionVideo: '/landing-media/hero-motion.mp4',
  heroMotionPoster: '/landing-media/hero-motion-poster.webp',
  heroInputVideo: '/landing-media/hero-input.mp4',
  heroInputVideoPoster: '/landing-media/hero-input-poster.webp',
  heroOutputVideo: '/landing-media/hero-output.mp4',
  heroOutputVideoPoster: '/landing-media/hero-output-poster.webp',

  mobileBrandFilmVideo: '/landing-media/mobile-brand-film.mp4',
  mobileBrandFilmPoster: '/landing-media/mobile-brand-film-poster.webp',
  mobileFashionProduct: '/landing-media/mobile-fashion-product.webp',
  mobileFashionTryon: '/landing-media/mobile-fashion-tryon.webp',
  mobileFashionVideo: '/landing-media/mobile-fashion-video.mp4',
  mobileFashionVideoPoster: '/landing-media/mobile-fashion-video-poster.webp',
  mobileBeautyProduct: '/landing-media/mobile-beauty-product.webp',
  mobileBeautyTryon: '/landing-media/mobile-beauty-tryon.mp4',
  mobileBeautyVideo: '/landing-media/mobile-beauty-video.mp4',
  mobileBeautyVideoPoster: '/landing-media/mobile-beauty-video-poster.webp',

  spotlightPortrait: '/landing-media/spotlight-portrait.webp',
  videoStudioDemoVideo: '/landing-media/video-studio-demo.mp4',
  videoStudioDemoPoster: '/landing-media/video-studio-demo-poster.webp',
  personaMain: '/landing-media/persona-main.webp',
  personaGallery: [
    '/landing-media/persona-01.webp',
    '/landing-media/persona-02.webp',
    '/landing-media/persona-03.webp',
    '/landing-media/persona-04.webp',
  ],
  rewardsHero: 'https://tramsangtao.com/rewards/hero.webp',

  beforeAfter: [
    {
      title: 'Xóa Vật Thể',
      tag: 'AI Tool',
      type: 'image',
      before: 'https://cdn.tramsangtao.com/tools/covers/xoa-vat-the-before.png?v=1775206619',
      after: 'https://cdn.tramsangtao.com/tools/covers/xoa-vat-the-after.png?v=1775206619',
    },
    {
      title: 'Ảnh Sản Phẩm AI',
      tag: 'AI Tool',
      type: 'image',
      before: 'https://cdn.tramsangtao.com/tools/covers/tao-anh-san-pham-before.png?v=1775206619',
      after: 'https://cdn.tramsangtao.com/tools/covers/tao-anh-san-pham-after.png?v=1775206619',
    },
    {
      title: 'AI Clone Video',
      tag: 'Video AI',
      type: 'video',
      beforeVideo: 'https://cdn.tramsangtao.com/tools/covers/ai-clone-video-aff-before.mp4#t=0.1',
      afterVideo: 'https://cdn.tramsangtao.com/tools/covers/ai-clone-video-aff-after.mp4#t=0.1',
    },
    {
      title: 'Tạo Nền Sản Phẩm',
      tag: 'AI Tool',
      type: 'image',
      before: 'https://cdn.tramsangtao.com/tools/covers/tao-nen-san-pham-before.png?v=1775206619',
      after: 'https://cdn.tramsangtao.com/tools/covers/tao-nen-san-pham-after.png?v=1775206619',
    },
    {
      title: 'AI Animal Dancing',
      tag: 'Trending',
      type: 'video',
      beforeVideo: 'https://cdn.tramsangtao.com/tools/covers/ai-animal-dancing-before.mp4#t=0.1',
      afterVideo: 'https://cdn.tramsangtao.com/tools/covers/ai-animal-dancing-after.mp4#t=0.1',
    },
    {
      title: 'Ảnh Thẻ AI',
      tag: 'AI Tool',
      type: 'image',
      before: 'https://cdn.tramsangtao.com/tools/covers/anh-the-ai-before.png?v=1775206619',
      after: 'https://cdn.tramsangtao.com/tools/covers/anh-the-ai-after.png?v=1775206619',
    },
    {
      title: 'Nâng Cấp Ảnh 4K',
      tag: 'Upscale',
      type: 'image',
      before: 'https://cdn.tramsangtao.com/tools/covers/nang-cap-anh-4k-before.png?v=1775206619',
      after: 'https://cdn.tramsangtao.com/tools/covers/nang-cap-anh-4k-after.png?v=1775206619',
    },
    {
      title: 'Video Sản Phẩm',
      tag: 'Video AI',
      type: 'video-after',
      before: 'https://cdn.tramsangtao.com/tools/covers/tao-video-san-pham-before.png',
      afterVideo: 'https://cdn.tramsangtao.com/tools/covers/tao-video-san-pham-after-v3.mp4#t=0.1',
    },
  ],
};

const LOCAL_BUNDLED_R2_MAP: Record<string, string> = {
  'https://pub-8df5b6053ef34f3e81f0f266372c0ab2.r2.dev/images/1796801502056-d7fa6aa5-de4b-41d4-a040-4c4ff46354c6.png': '/landing-media/hero-char.webp',
  'https://pub-8df5b6053ef34f3e81f0f266372c0ab2.r2.dev/images/1796801472845-d1f27dc5-655a-463b-971b-b5c11233dfd0.png': '/landing-media/hero-tryon.webp',
  'https://pub-8df5b6053ef34f3e81f0f266372c0ab2.r2.dev/images/1796801468948-cc1217e5-980b-4f74-9e3d-7c45a14a54e7.png': '/landing-media/hero-product.webp',
  'https://pub-8df5b6053ef34f3e81f0f266372c0ab2.r2.dev/videos/1796802180954-5dca3fd5-48b1-490b-a50d-82fcc446223e.mp4': '/landing-media/hero-motion.mp4',
  'https://pub-8df5b6053ef34f3e81f0f266372c0ab2.r2.dev/videos/1796801779548-1b6c96f7-31ac-400b-9d8f-53361a9477dc.mp4': '/landing-media/hero-input.mp4',
  'https://pub-8df5b6053ef34f3e81f0f266372c0ab2.r2.dev/videos/1796801426553-52a57448-bd26-4e35-924c-93c801f4eec5.mp4': '/landing-media/hero-output.mp4',
  'https://pub-8df5b6053ef34f3e81f0f266372c0ab2.r2.dev/videos/1796796783629-99e2d3c2-2583-4c9d-b67d-5bb9f8e9bb28.mp4': '/landing-media/mobile-brand-film.mp4',
  'https://pub-8df5b6053ef34f3e81f0f266372c0ab2.r2.dev/images/1796799742276-4256dbb7-ff09-4dfa-ad5b-53f3ba3afa4d.png': '/landing-media/mobile-fashion-product.webp',
  'https://pub-8df5b6053ef34f3e81f0f266372c0ab2.r2.dev/images/1796799746326-9a5448b4-6b26-403d-a7c4-f7218169de11.png': '/landing-media/mobile-fashion-tryon.webp',
  'https://pub-8df5b6053ef34f3e81f0f266372c0ab2.r2.dev/videos/1796799749315-8c2f2832-6e05-4fbf-b2f6-d5d5460b8a4f.mp4': '/landing-media/mobile-fashion-video.mp4',
  'https://pub-8df5b6053ef34f3e81f0f266372c0ab2.r2.dev/images/1796800436469-cccb48d6-893a-44cf-8253-1ffe6fd4234c.png': '/landing-media/mobile-beauty-product.webp',
  'https://pub-8df5b6053ef34f3e81f0f266372c0ab2.r2.dev/videos/1796803416052-78ef259f-ac56-4c78-a9f2-257002cb7095.mp4': '/landing-media/mobile-beauty-tryon.mp4',
  'https://pub-8df5b6053ef34f3e81f0f266372c0ab2.r2.dev/videos/1796800448583-b2073d03-4a3a-4a3c-a821-d44ec4633de6.mp4': '/landing-media/mobile-beauty-video.mp4',
  'https://pub-8df5b6053ef34f3e81f0f266372c0ab2.r2.dev/images/1796796875092-4cd577c8-10d5-4885-9423-f22de503ab14.png': '/landing-media/spotlight-portrait.webp',
  'https://pub-8df5b6053ef34f3e81f0f266372c0ab2.r2.dev/videos/1796796773460-4134be59-03cc-4034-bc3e-119c00b4c668.mp4': '/landing-media/video-studio-demo.mp4',
  'https://pub-8df5b6053ef34f3e81f0f266372c0ab2.r2.dev/images/1796800511941-d3b3c4e3-28f0-47a5-9501-c19faa123408.png': '/landing-media/persona-main.webp',
  'https://pub-8df5b6053ef34f3e81f0f266372c0ab2.r2.dev/images/1796800524286-411e869b-fff2-4095-8f90-0906c9675366.png': '/landing-media/persona-01.webp',
  'https://pub-8df5b6053ef34f3e81f0f266372c0ab2.r2.dev/images/1796800527604-b89ea324-8fc0-4d6e-a99c-7a9370a51012.png': '/landing-media/persona-02.webp',
  'https://pub-8df5b6053ef34f3e81f0f266372c0ab2.r2.dev/images/1796800719714-6cbe8f20-be8c-48b9-bfd6-4da07d98a811.png': '/landing-media/persona-03.webp',
  'https://pub-8df5b6053ef34f3e81f0f266372c0ab2.r2.dev/images/1796800790406-2ac1badb-9da0-4602-b30a-bb7c97d91b50.png': '/landing-media/persona-04.webp',
};

const strOr = (val: unknown, fallback: string) => {
  if (typeof val !== 'string' || !val.trim()) return fallback;
  const trimmed = val.trim();
  // Prefer lightweight bundled local asset for already-migrated R2 URLs
  if (LOCAL_BUNDLED_R2_MAP[trimmed]) return LOCAL_BUNDLED_R2_MAP[trimmed];
  // Never let legacy tramsangtao.com defaults/posters override bundled local Audition AI media
  if (fallback.startsWith('/landing-media/') && trimmed.includes('tramsangtao.com')) {
    return fallback;
  }
  return trimmed;
};

export const normalizeLandingMediaConfig = (raw?: Partial<LandingMediaConfig> | null): LandingMediaConfig => {
  const src = raw && typeof raw === 'object' ? raw : {};
  const galleryRaw = Array.isArray(src.personaGallery) ? src.personaGallery : [];
  const beforeAfterRaw = Array.isArray(src.beforeAfter) ? src.beforeAfter : [];

  return {
    heroChar: strOr(src.heroChar, DEFAULT_LANDING_MEDIA.heroChar),
    heroTryon: strOr(src.heroTryon, DEFAULT_LANDING_MEDIA.heroTryon),
    heroProduct: strOr(src.heroProduct, DEFAULT_LANDING_MEDIA.heroProduct),
    heroMotionVideo: strOr(src.heroMotionVideo, DEFAULT_LANDING_MEDIA.heroMotionVideo),
    heroMotionPoster: strOr(src.heroMotionPoster, DEFAULT_LANDING_MEDIA.heroMotionPoster),
    heroInputVideo: strOr(src.heroInputVideo, DEFAULT_LANDING_MEDIA.heroInputVideo),
    heroInputVideoPoster: strOr(src.heroInputVideoPoster, DEFAULT_LANDING_MEDIA.heroInputVideoPoster),
    heroOutputVideo: strOr(src.heroOutputVideo, DEFAULT_LANDING_MEDIA.heroOutputVideo),
    heroOutputVideoPoster: strOr(src.heroOutputVideoPoster, DEFAULT_LANDING_MEDIA.heroOutputVideoPoster),

    mobileBrandFilmVideo: strOr(src.mobileBrandFilmVideo, DEFAULT_LANDING_MEDIA.mobileBrandFilmVideo),
    mobileBrandFilmPoster: strOr(src.mobileBrandFilmPoster, DEFAULT_LANDING_MEDIA.mobileBrandFilmPoster),
    mobileFashionProduct: strOr(src.mobileFashionProduct, DEFAULT_LANDING_MEDIA.mobileFashionProduct),
    mobileFashionTryon: strOr(src.mobileFashionTryon, DEFAULT_LANDING_MEDIA.mobileFashionTryon),
    mobileFashionVideo: strOr(src.mobileFashionVideo, DEFAULT_LANDING_MEDIA.mobileFashionVideo),
    mobileFashionVideoPoster: strOr(src.mobileFashionVideoPoster, DEFAULT_LANDING_MEDIA.mobileFashionVideoPoster),
    mobileBeautyProduct: strOr(src.mobileBeautyProduct, DEFAULT_LANDING_MEDIA.mobileBeautyProduct),
    mobileBeautyTryon: strOr(src.mobileBeautyTryon, DEFAULT_LANDING_MEDIA.mobileBeautyTryon),
    mobileBeautyVideo: strOr(src.mobileBeautyVideo, DEFAULT_LANDING_MEDIA.mobileBeautyVideo),
    mobileBeautyVideoPoster: strOr(src.mobileBeautyVideoPoster, DEFAULT_LANDING_MEDIA.mobileBeautyVideoPoster),

    spotlightPortrait: strOr(src.spotlightPortrait, DEFAULT_LANDING_MEDIA.spotlightPortrait),
    videoStudioDemoVideo: strOr(src.videoStudioDemoVideo, DEFAULT_LANDING_MEDIA.videoStudioDemoVideo),
    videoStudioDemoPoster: strOr(src.videoStudioDemoPoster, DEFAULT_LANDING_MEDIA.videoStudioDemoPoster),
    personaMain: strOr(src.personaMain, DEFAULT_LANDING_MEDIA.personaMain),
    personaGallery: [
      strOr(galleryRaw[0], DEFAULT_LANDING_MEDIA.personaGallery[0]),
      strOr(galleryRaw[1], DEFAULT_LANDING_MEDIA.personaGallery[1]),
      strOr(galleryRaw[2], DEFAULT_LANDING_MEDIA.personaGallery[2]),
      strOr(galleryRaw[3], DEFAULT_LANDING_MEDIA.personaGallery[3]),
    ],
    rewardsHero: strOr(src.rewardsHero, DEFAULT_LANDING_MEDIA.rewardsHero),
    beforeAfter: DEFAULT_LANDING_MEDIA.beforeAfter.map((def, idx) => {
      const item = beforeAfterRaw[idx];
      if (!item || typeof item !== 'object') return def;
      return {
        title: strOr(item.title, def.title),
        tag: strOr(item.tag, def.tag),
        type: item.type === 'image' || item.type === 'video' || item.type === 'video-after' ? item.type : def.type,
        before: item.before !== undefined ? strOr(item.before, def.before || '') : def.before,
        after: item.after !== undefined ? strOr(item.after, def.after || '') : def.after,
        beforeVideo: item.beforeVideo !== undefined ? strOr(item.beforeVideo, def.beforeVideo || '') : def.beforeVideo,
        afterVideo: item.afterVideo !== undefined ? strOr(item.afterVideo, def.afterVideo || '') : def.afterVideo,
      };
    }),
    frameStyles:
      src.frameStyles && typeof src.frameStyles === 'object'
        ? Object.fromEntries(
            Object.entries(src.frameStyles).map(([k, v]: [string, any]) => [
              k,
              {
                ...(v?.aspect === '9:16' || v?.aspect === '3:4' || v?.aspect === '1:1' || v?.aspect === '16:9'
                  ? { aspect: v.aspect as LandingMediaAspect }
                  : {}),
                ...(v?.fit === 'cover' || v?.fit === 'contain' ? { fit: v.fit as 'cover' | 'contain' } : {}),
                ...(typeof v?.posY === 'number' && Number.isFinite(v.posY)
                  ? { posY: Math.max(0, Math.min(100, Math.round(v.posY))) }
                  : {}),
              },
            ]),
          )
        : {},
    updatedAt: typeof src.updatedAt === 'string' ? src.updatedAt : undefined,
  };
};
