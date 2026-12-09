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
  heroChar: 'https://tramsangtao.com/hero/hero-card-char.webp',
  heroTryon: 'https://tramsangtao.com/hero/hero-card-tryon.webp',
  heroProduct: 'https://tramsangtao.com/hero/hero-input-product.webp',
  heroMotionVideo: 'https://tramsangtao.com/hero/hero-card-i2v.mp4',
  heroMotionPoster: 'https://tramsangtao.com/hero/hero-card-i2v-poster.webp',
  heroInputVideo: 'https://tramsangtao.com/hero/hero-input-video.mp4',
  heroInputVideoPoster: 'https://tramsangtao.com/hero/hero-input-video-poster.webp',
  heroOutputVideo: 'https://tramsangtao.com/hero/hero-card-output.mp4',
  heroOutputVideoPoster: 'https://tramsangtao.com/hero/hero-card-output-poster.webp',

  mobileBrandFilmVideo: 'https://tramsangtao.com/landing-mobile/brand-film.mp4',
  mobileBrandFilmPoster: 'https://tramsangtao.com/landing-mobile/brand-film-poster.webp',
  mobileFashionProduct: 'https://tramsangtao.com/landing-mobile/product.webp',
  mobileFashionTryon: 'https://tramsangtao.com/landing-mobile/tryon.webp',
  mobileFashionVideo: 'https://tramsangtao.com/hero/hero-card-i2v.mp4',
  mobileFashionVideoPoster: 'https://tramsangtao.com/landing-mobile/video-poster.webp',
  mobileBeautyProduct: 'https://tramsangtao.com/landing-mobile/serum-phone.webp',
  mobileBeautyTryon: 'https://tramsangtao.com/hero/hero-input-video.mp4',
  mobileBeautyVideo: 'https://tramsangtao.com/landing-mobile/serum-ad.mp4',
  mobileBeautyVideoPoster: 'https://tramsangtao.com/landing-mobile/serum-ad-poster.webp',

  spotlightPortrait: 'https://tramsangtao.com/latest-model/nano-banana-2.1/hero-portrait.webp',
  videoStudioDemoVideo: 'https://tramsangtao.com/video-studio/seedance-demo.mp4',
  videoStudioDemoPoster: 'https://tramsangtao.com/video-studio/seedance-demo-poster.webp',
  personaMain: 'https://tramsangtao.com/personas/serum/main.webp',
  personaGallery: [
    'https://tramsangtao.com/personas/serum/01.webp',
    'https://tramsangtao.com/personas/serum/02.webp',
    'https://tramsangtao.com/personas/serum/03.webp',
    'https://tramsangtao.com/personas/serum/04.webp',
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

const strOr = (val: unknown, fallback: string) =>
  typeof val === 'string' && val.trim().length > 0 ? val.trim() : fallback;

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
