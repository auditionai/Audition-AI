import { getSupabaseAuthHeader, getSupabaseUser, supabase } from './supabaseClient';
import { trackEvent } from './analyticsService';
import { UserProfile, CreditPackage, Giftcode, PromotionCampaign, Transaction, HistoryItem, VcoinLog, AdminQueueJob, AdminQueueSummary, AdminQueueJobDetail, AdminQueueHealthReport, AdminQueueRescueResult, GenerationDiscountConfig } from '../types';
import { shouldUseMobileShell } from '../shared/shellDetection';
import { canonicalGenerationModelId } from '../shared/providerRouting';
import {
  creditsToVcoin,
  fetchTstModels,
  fetchTstPricing,
  filterAdminManagedPricingEntries,
  getPerSecondPricingKey,
  getVertexEditPricingRows,
  isPerSecondBillingModel,
  isAdminManagedPricingModel,
  sanitizePricingEntriesWithRuntimeModels,
  type TstServerAvailabilityConfig,
  DEFAULT_TST_SERVER_AVAILABILITY_CONFIG,
} from './tstCatalog';

const processEnv = typeof process !== 'undefined' ? process.env : {};

const DEFAULT_GENERATION_PRICES = {
    flash_1k: 1,
    flash_2k: 2,
    flash_4k: 4,
    pro_1k: 5,
    pro_2k: 10,
    pro_4k: 15,
    couple: 2,
    group3: 4,
    group4: 6,
    group5: 8,
    group6: 10,
    group7: 12,
    group8: 14,
};

const USER_PROFILE_CACHE_TTL_MS = 2 * 60_000;
const PACKAGE_CACHE_TTL_MS = 5 * 60_000;
const PROMOTION_CACHE_TTL_MS = 5 * 60_000;
const CHECKIN_STATUS_CACHE_TTL_MS = 30_000;
const CHECKIN_STATUS_ATTENTION_THROTTLE_MS = 15_000;
const MODEL_PRICING_CACHE_TTL_MS = 60_000;
const TST_SERVER_AVAILABILITY_CACHE_TTL_MS = 60_000;
const TST_SUPABASE_READ_TIMEOUT_MS = 12_000;
const TST_SUPABASE_READ_RETRIES = 1;
const TST_SUPABASE_READ_RETRY_DELAY_MS = 500;
const USER_PROFILE_API_TIMEOUT_MS = 3_500;
const USER_PROFILE_STRICT_DB_TIMEOUT_MS = 4_000;
const USER_PROFILE_FALLBACK_CACHE_TTL_MS = 10_000;
const USER_PROFILE_FAILURE_BACKOFF_MS = 45_000;
const MAINTENANCE_MODE_CACHE_TTL_MS = 60_000;
const MAINTENANCE_MODE_POLL_MS = 300_000;
const VISIT_LOG_THROTTLE_MS = 30 * 60_000;
const LAST_ACTIVE_UPDATE_MIN_INTERVAL_MS = 5 * 60_000;
const LAST_ACTIVE_STORAGE_KEY = 'auditionai:last-active-update:v1';
const USER_HISTORY_FETCH_LIMIT = 200;
const USER_HISTORY_LOOKBACK_DAYS = 30;
const CHECKIN_HISTORY_LOOKBACK_DAYS = 30;
const ADMIN_STATS_TRANSACTION_LIMIT = 1000;
const ADMIN_STATS_USAGE_LOG_LIMIT = 3000;
const ADMIN_STATS_USER_PAGE_SIZE = 500;
const TOPUP_GIFTCODE_CACHE_KEY = 'auditionai:topup-giftcodes:v2';
const TOPUP_GIFTCODE_CACHE_TTL_MS = 10 * 60_000;
const FIRST_TOPUP_GIFTCODE_ELIGIBLE_FROM_MS = Date.parse('2026-06-01T00:00:00+07:00');
const USER_PROFILE_SELECT =
    'id, email, display_name, photo_url, vcoin_balance, is_admin, created_at, last_active, account_status, account_warning, account_warning_at, locked_at, lock_reason';
const USER_PROFILE_PERSIST_CACHE_KEY = 'auditionai:user-profile:v1';

type TimedCache<T> = {
    value: T;
    expiresAt: number;
};

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const withTimeout = async <T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> => {
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    try {
        return await Promise.race([
            promise,
            new Promise<T>((_, reject) => {
                timeoutId = setTimeout(() => {
                    reject(new Error(`${label} timed out after ${Math.round(timeoutMs / 1000)}s`));
                }, timeoutMs);
            }),
        ]);
    } finally {
        if (timeoutId) {
            clearTimeout(timeoutId);
        }
    }
};

const readWithRetry = async <T>(factory: () => Promise<T>, label: string): Promise<T> => {
    let lastError: unknown = null;

    for (let attempt = 0; attempt <= TST_SUPABASE_READ_RETRIES; attempt += 1) {
        try {
            return await withTimeout(factory(), TST_SUPABASE_READ_TIMEOUT_MS, label);
        } catch (error) {
            lastError = error;
            if (attempt >= TST_SUPABASE_READ_RETRIES) {
                break;
            }
            await delay(TST_SUPABASE_READ_RETRY_DELAY_MS);
        }
    }

    throw lastError instanceof Error ? lastError : new Error(`${label} failed`);
};

export type PaymentGateway = 'sepay';

export type CheckinStatusState = {
    isCheckedInToday: boolean;
    history: string[];
};

export type PaymentGatewayConfig = {
    gateway: PaymentGateway;
};

export type SystemAnnouncementConfig = {
    isActive: boolean;
    title: string;
    message: string;
    variant: 'info' | 'promo' | 'warning';
    imageUrl?: string;
    ctaLabel?: string;
    ctaTarget?: string;
    updatedAt?: string;
};

export type FeatureMaintenanceConfig = {
    disabledFeatureIds: string[];
    message?: string;
    updatedAt?: string;
};

export type GenerationProviderMode = 'tst' | 'gpti2' | 'maxh3';

export type GenerationProviderConfig = {
    provider: GenerationProviderMode;
    providerByModel: Record<string, GenerationProviderMode>;
    providerByFeature: Record<string, GenerationProviderMode>;
    allowedModelsByFeature: Record<string, string[]>;
    smartFallbackEnabled: boolean;
    providerPriorityByFeature?: Record<string, GenerationProviderMode[]>;
    providerPriorityByModel?: Record<string, GenerationProviderMode[]>;
  defaultModelByFeature?: Record<string, { desktop?: string; mobile?: string }>;
  visibleVideoInterfaces?: Array<'tst' | 'maxh3'>;
    updatedAt?: string;
};

export type MaintenanceModeState = {
    isActive: boolean;
    message: string;
};

export type StartupSettings = {
    maintenanceMode: MaintenanceModeState;
    featureMaintenance: FeatureMaintenanceConfig;
    systemAnnouncement: SystemAnnouncementConfig;
};

export type AppTourSurface = 'desktop' | 'mobile';
export type AppTourPlacement = 'auto' | 'top' | 'right' | 'bottom' | 'left';

export type AppTourStep = {
    id: string;
    targetId: string;
    title: string;
    description: string;
    placement?: AppTourPlacement;
    order?: number;
    isActive?: boolean;
};

export type AppTourDefinition = {
    id: string;
    title: string;
    surface: AppTourSurface;
    screen: string;
    featureId?: string;
    isActive: boolean;
    steps: AppTourStep[];
};

export type AppToursConfig = {
    isActive: boolean;
    showFrequency: 'daily' | 'once' | 'always';
    tours: AppTourDefinition[];
    updatedAt?: string;
    contentVersion?: number;
};

const DEFAULT_PAYMENT_GATEWAY_CONFIG: PaymentGatewayConfig = {
    gateway: 'sepay',
};

export const DEFAULT_SYSTEM_ANNOUNCEMENT_CONFIG: SystemAnnouncementConfig = {
    isActive: false,
    title: 'ThÃ´ng bÃ¡o tá»« AUDITION AI',
    message: 'ChÃ o má»«ng báº¡n quay láº¡i AUDITION AI.',
    variant: 'info',
};

export const DEFAULT_FEATURE_MAINTENANCE_CONFIG: FeatureMaintenanceConfig = {
    disabledFeatureIds: [],
    message: 'TÃ­nh nÄƒng Ä‘ang báº£o trÃ¬. Vui lÃ²ng quay láº¡i sau.',
};

export const DEFAULT_GENERATION_PROVIDER_CONFIG: GenerationProviderConfig = {
    provider: 'tst',
    providerByModel: {},
    providerByFeature: {},
    allowedModelsByFeature: {},
    smartFallbackEnabled: true,
  defaultModelByFeature: {},
  visibleVideoInterfaces: ['tst', 'maxh3'],
};

export const APP_TOUR_TARGETS: Array<{ id: string; label: string; surface: AppTourSurface; screen: string; featureId?: string; description?: string }> = [
    { id: 'desktop.layout.logo', label: 'Máy tính - Logo / Trang chủ', surface: 'desktop', screen: 'global', description: 'Logo Audition AI ở góc trên bên trái.' },
    { id: 'desktop.layout.sidebar', label: 'Máy tính - Thanh menu điều hướng', surface: 'desktop', screen: 'global', description: 'Thanh điều hướng các chức năng bên trái màn hình.' },
    { id: 'desktop.layout.topup', label: 'Máy tính - Nút Nạp Vcoin', surface: 'desktop', screen: 'global', description: 'Nút màu vàng Nạp Vcoin trên thanh header.' },
    { id: 'desktop.layout.checkin', label: 'Máy tính - Nút Điểm danh', surface: 'desktop', screen: 'global', description: 'Nút Điểm danh nhận Vcoin miễn phí trên header.' },
    { id: 'desktop.layout.vcoin', label: 'Máy tính - Số dư Vcoin', surface: 'desktop', screen: 'global', description: 'Ô hiển thị số dư Vcoin hiện tại trên header.' },
    { id: 'desktop.layout.profile', label: 'Máy tính - Tài khoản / Hồ sơ', surface: 'desktop', screen: 'global', description: 'Nút mở trang Hồ sơ, Lịch sử tạo & Cài đặt.' },

    { id: 'desktop.home.hero', label: 'Máy tính - Trang chủ: Banner chào mừng', surface: 'desktop', screen: 'home', description: 'Khung giới thiệu đầu trang chủ Studio.' },
    { id: 'desktop.home.features', label: 'Máy tính - Trang chủ: Danh sách công cụ', surface: 'desktop', screen: 'home', description: 'Lưới các công cụ Tạo ảnh, Video, Motion và Chỉnh sửa ảnh.' },

    { id: 'desktop.generation.modes', label: 'Máy tính - Tạo ảnh: Chọn chế độ (Đơn/Đôi/Nhóm)', surface: 'desktop', screen: 'tool_workspace', description: 'Thanh chuyển đổi Ảnh Đơn, Ảnh Đôi, Nhóm 3–8.' },
    { id: 'desktop.generation.characters', label: 'Máy tính - Tạo ảnh: Tải ảnh nhân vật & Pose', surface: 'desktop', screen: 'tool_workspace', description: 'Khung tải ảnh nhân vật tham chiếu và công tắc Pose mẫu.' },
    { id: 'desktop.generation.prompt', label: 'Máy tính - Tạo ảnh: Nhập mô tả (Prompt)', surface: 'desktop', screen: 'tool_workspace', description: 'Ô nhập mô tả ảnh và nút Đạo diễn Claude AI.' },
    { id: 'desktop.generation.settings', label: 'Máy tính - Tạo ảnh: Model AI & Cấu hình', surface: 'desktop', screen: 'tool_workspace', description: 'Chọn Model AI, tỷ lệ khung hình, độ phân giải.' },
    { id: 'desktop.generation.generate', label: 'Máy tính - Tạo ảnh: Nút Tạo ảnh', surface: 'desktop', screen: 'tool_workspace', description: 'Nút gửi lệnh tạo ảnh và xem chi phí Vcoin.' },

    { id: 'desktop.video.upload', label: 'Máy tính - Video / Motion: Tải ảnh & video mẫu', surface: 'desktop', screen: 'tool_workspace', featureId: 'video_ai_gen,motion_control_gen', description: 'Vùng tải ảnh khung hình đầu/cuối hoặc video chuyển động mẫu.' },
    { id: 'desktop.video.prompt', label: 'Máy tính - Video / Motion: Nhập mô tả', surface: 'desktop', screen: 'tool_workspace', featureId: 'video_ai_gen,motion_control_gen', description: 'Ô nhập kịch bản chuyển động và nút Đạo diễn Claude AI.' },
    { id: 'desktop.video.model', label: 'Máy tính - Video / Motion: Model & Cấu hình', surface: 'desktop', screen: 'tool_workspace', featureId: 'video_ai_gen,motion_control_gen', description: 'Chọn model (Seedance, Kling, Grok, Motion), thời lượng, độ phân giải.' },
    { id: 'desktop.video.generate', label: 'Máy tính - Video / Motion: Nút Tạo video', surface: 'desktop', screen: 'tool_workspace', featureId: 'video_ai_gen,motion_control_gen', description: 'Nút gửi yêu cầu render video.' },

    { id: 'desktop.topup.packages', label: 'Máy tính - Nạp Vcoin: Danh sách gói nạp', surface: 'desktop', screen: 'topup', description: 'Các gói nạp Vcoin và mã giảm giá khả dụng.' },
    { id: 'desktop.settings.profile', label: 'Máy tính - Hồ sơ: Thông tin & Điểm danh', surface: 'desktop', screen: 'settings', description: 'Khu vực thông tin tài khoản và điểm danh hằng ngày.' },
    { id: 'desktop.settings.history', label: 'Máy tính - Hồ sơ: Lịch sử tạo & Giao dịch', surface: 'desktop', screen: 'settings', description: 'Bảng lịch sử tạo ảnh/video và lịch sử giao dịch Vcoin.' },

    { id: 'mobile.layout.topbar', label: 'Điện thoại - Thanh tiêu đề trên', surface: 'mobile', screen: 'global', description: 'Thanh header phía trên trên màn hình điện thoại.' },
    { id: 'mobile.layout.vcoin', label: 'Điện thoại - Số dư Vcoin', surface: 'mobile', screen: 'global', description: 'Ô hiển thị số dư Vcoin trên điện thoại.' },
    { id: 'mobile.layout.bottomnav', label: 'Điện thoại - Thanh điều hướng dưới', surface: 'mobile', screen: 'global', description: 'Thanh menu cố định phía dưới cùng trên điện thoại.' },
    { id: 'mobile.home.hero', label: 'Điện thoại - Trang chủ: Banner chào mừng', surface: 'mobile', screen: 'home', description: 'Khung chào mừng đầu trang chủ trên điện thoại.' },
    { id: 'mobile.home.features', label: 'Điện thoại - Trang chủ: Danh sách công cụ', surface: 'mobile', screen: 'home', description: 'Danh sách công cụ AI trên điện thoại.' },
    { id: 'mobile.generation.characters', label: 'Điện thoại - Tạo ảnh: Tải ảnh nhân vật', surface: 'mobile', screen: 'tool_workspace', description: 'Ô tải ảnh nhân vật trên điện thoại.' },
    { id: 'mobile.generation.prompt', label: 'Điện thoại - Tạo ảnh: Nhập mô tả', surface: 'mobile', screen: 'tool_workspace', description: 'Ô nhập mô tả ảnh trên điện thoại.' },
    { id: 'mobile.generation.settings', label: 'Điện thoại - Tạo ảnh: Model & Cấu hình', surface: 'mobile', screen: 'tool_workspace', description: 'Khu vực chọn model và tỷ lệ khung hình.' },
    { id: 'mobile.generation.generate', label: 'Điện thoại - Tạo ảnh: Nút Tạo ảnh', surface: 'mobile', screen: 'tool_workspace', description: 'Nút gửi lệnh tạo ảnh trên điện thoại.' },
    { id: 'mobile.video.upload', label: 'Điện thoại - Video / Motion: Tải tư liệu', surface: 'mobile', screen: 'tool_workspace', featureId: 'video_ai_gen,motion_control_gen', description: 'Vùng tải ảnh/video mẫu trên điện thoại.' },
    { id: 'mobile.video.prompt', label: 'Điện thoại - Video / Motion: Nhập mô tả', surface: 'mobile', screen: 'tool_workspace', featureId: 'video_ai_gen,motion_control_gen', description: 'Ô nhập mô tả video trên điện thoại.' },
    { id: 'mobile.video.settings', label: 'Điện thoại - Video / Motion: Model & Cấu hình', surface: 'mobile', screen: 'tool_workspace', featureId: 'video_ai_gen,motion_control_gen', description: 'Khu vực chọn model và cấu hình video.' },
    { id: 'mobile.video.generate', label: 'Điện thoại - Video / Motion: Nút Tạo video', surface: 'mobile', screen: 'tool_workspace', featureId: 'video_ai_gen,motion_control_gen', description: 'Nút gửi lệnh tạo video trên điện thoại.' },
];

export const DEFAULT_APP_TOURS_CONFIG: AppToursConfig = {
    isActive: true,
    showFrequency: 'daily',
    contentVersion: 6,
    tours: [
        {
            id: 'desktop_home_intro',
            title: 'Hướng dẫn trang chủ máy tính',
            surface: 'desktop',
            screen: 'home',
            isActive: true,
            steps: [
                { id: 'desktop_home_intro_1', targetId: 'desktop.home.features', title: 'Chọn công cụ AI', description: 'Chọn công cụ tạo ảnh 3D, chỉnh sửa ảnh, tạo video AI hoặc Motion Control để bắt đầu.', placement: 'top', order: 1, isActive: true },
                { id: 'desktop_home_intro_2', targetId: 'desktop.layout.checkin', title: 'Điểm danh mỗi ngày', description: 'Nhấn Điểm danh hằng ngày để nhận Vcoin miễn phí và tích lũy chuỗi ngày.', placement: 'bottom', order: 2, isActive: true },
                { id: 'desktop_home_intro_3', targetId: 'desktop.layout.vcoin', title: 'Số dư & Nạp Vcoin', description: 'Theo dõi số dư Vcoin hiện có và nạp nhanh qua QR SePay 24/7.', placement: 'bottom', order: 3, isActive: true },
            ],
        },
        {
            id: 'desktop_generation_tool_intro',
            title: 'Hướng dẫn tạo ảnh Audition máy tính',
            surface: 'desktop',
            screen: 'tool_workspace',
            featureId: 'single_photo_gen,couple_photo_gen,group_3_gen,group_4_gen,group_5_gen,group_6_gen,group_7_gen,group_8_gen',
            isActive: true,
            steps: [
                { id: 'desktop_generation_tool_1', targetId: 'desktop.generation.modes', title: 'Chọn chế độ nhân vật', description: 'Chuyển nhanh giữa Ảnh Đơn, Ảnh Đôi hoặc Ảnh Nhóm 3–8 nhân vật.', placement: 'right', order: 1, isActive: true },
                { id: 'desktop_generation_tool_2', targetId: 'desktop.generation.characters', title: 'Tải ảnh nhân vật', description: 'Tải ảnh nhân vật rõ mặt, rõ trang phục để AI giữ đúng nét và đồ.', placement: 'right', order: 2, isActive: true },
                { id: 'desktop_generation_tool_3', targetId: 'desktop.generation.prompt', title: 'Nhập mô tả ảnh', description: 'Viết bối cảnh, trang phục, ánh sáng hoặc dùng Đạo diễn Claude AI gợi ý.', placement: 'right', order: 3, isActive: true },
                { id: 'desktop_generation_tool_4', targetId: 'desktop.generation.settings', title: 'Chọn Model & Cấu hình', description: 'Chọn model (GPT Image 2.6, Nano Banana...), tỷ lệ khung hình và độ phân giải.', placement: 'right', order: 4, isActive: true },
                { id: 'desktop_generation_tool_5', targetId: 'desktop.generation.generate', title: 'Tạo ảnh', description: 'Kiểm tra chi phí Vcoin rồi nhấn Tạo ảnh để đưa vào hàng đợi xử lý.', placement: 'top', order: 5, isActive: true },
            ],
        },
        {
            id: 'desktop_video_tool_intro',
            title: 'Hướng dẫn tạo video & Motion máy tính',
            surface: 'desktop',
            screen: 'tool_workspace',
            featureId: 'video_ai_gen,motion_control_gen',
            isActive: true,
            steps: [
                { id: 'desktop_video_tool_1', targetId: 'desktop.video.upload', title: 'Tải tư liệu đầu vào', description: 'Tải ảnh tham chiếu cho Video AI hoặc ảnh nhân vật & video chuyển động mẫu cho Motion Control.', placement: 'right', order: 1, isActive: true },
                { id: 'desktop_video_tool_2', targetId: 'desktop.video.prompt', title: 'Mô tả chuyển động', description: 'Nhập kịch bản chuyển động, bối cảnh hoặc nhờ Đạo diễn Claude AI viết giúp.', placement: 'right', order: 2, isActive: true },
                { id: 'desktop_video_tool_3', targetId: 'desktop.video.model', title: 'Chọn Model & Thời lượng', description: 'Chọn Seedance 2.0, Kling, Grok hoặc Motion 2.6/3.0 cùng độ phân giải mong muốn.', placement: 'right', order: 3, isActive: true },
                { id: 'desktop_video_tool_4', targetId: 'desktop.video.generate', title: 'Tạo video', description: 'Kiểm tra chi phí Vcoin và nhấn Tạo video để bắt đầu render.', placement: 'top', order: 4, isActive: true },
            ],
        },
        {
            id: 'mobile_home_intro',
            title: 'Hướng dẫn trang chủ điện thoại',
            surface: 'mobile',
            screen: 'home',
            isActive: true,
            steps: [
                { id: 'mobile_home_intro_1', targetId: 'mobile.layout.vcoin', title: 'Thanh tài khoản', description: 'Xem nhanh số dư Vcoin và bấm điểm danh mỗi ngày ngay tại góc phải.', placement: 'bottom', order: 1, isActive: true },
                { id: 'mobile_home_intro_2', targetId: 'mobile.home.features', title: 'Chọn công cụ', description: 'Chọn công cụ Tạo ảnh, Video hoặc Chỉnh sửa ảnh bạn muốn dùng.', placement: 'top', order: 2, isActive: true },
                { id: 'mobile_home_intro_3', targetId: 'mobile.layout.bottomnav', title: 'Điều hướng nhanh', description: 'Dùng thanh dưới để chuyển nhanh giữa Trang chủ, Tạo ảnh, Tạo video và Menu.', placement: 'top', order: 3, isActive: true },
            ],
        },
        {
            id: 'mobile_generation_tool_intro',
            title: 'Hướng dẫn tạo ảnh Audition điện thoại',
            surface: 'mobile',
            screen: 'tool_workspace',
            featureId: 'single_photo_gen,couple_photo_gen,group_3_gen,group_4_gen,group_5_gen,group_6_gen,group_7_gen,group_8_gen',
            isActive: true,
            steps: [
                { id: 'mobile_generation_tool_1', targetId: 'mobile.generation.characters', title: 'Tải ảnh nhân vật', description: 'Chọn ảnh rõ mặt, rõ trang phục để AI giữ đúng nét nhân vật.', placement: 'bottom', order: 1, isActive: true },
                { id: 'mobile_generation_tool_2', targetId: 'mobile.generation.prompt', title: 'Nhập mô tả', description: 'Mô tả bối cảnh, trang phục, ánh sáng hoặc phong cách bạn muốn.', placement: 'top', order: 2, isActive: true },
                { id: 'mobile_generation_tool_3', targetId: 'mobile.generation.generate', title: 'Tạo ảnh', description: 'Kiểm tra Vcoin và bấm Tạo ảnh để gửi yêu cầu xử lý.', placement: 'top', order: 3, isActive: true },
            ],
        },
        {
            id: 'mobile_video_tool_intro',
            title: 'Hướng dẫn tạo video điện thoại',
            surface: 'mobile',
            screen: 'tool_workspace',
            featureId: 'video_ai_gen,motion_control_gen',
            isActive: true,
            steps: [
                { id: 'mobile_video_tool_1', targetId: 'mobile.video.upload', title: 'Tải ảnh hoặc video mẫu', description: 'Chuẩn bị tư liệu đầu vào cho Video AI hoặc Motion Control.', placement: 'bottom', order: 1, isActive: true },
                { id: 'mobile_video_tool_2', targetId: 'mobile.video.prompt', title: 'Mô tả video', description: 'Viết chuyển động, bối cảnh và ý tưởng chính.', placement: 'top', order: 2, isActive: true },
                { id: 'mobile_video_tool_3', targetId: 'mobile.video.settings', title: 'Chọn cấu hình video', description: 'Chọn model, thời lượng và độ phân giải phù hợp.', placement: 'top', order: 3, isActive: true },
                { id: 'mobile_video_tool_4', targetId: 'mobile.video.generate', title: 'Tạo video', description: 'Bấm Tạo video để đưa vào hàng đợi xử lý.', placement: 'top', order: 4, isActive: true },
            ],
        },
    ],
};

let userProfileCache: (TimedCache<UserProfile> & { userId: string }) | null = null;
let userProfilePromise: Promise<UserProfile> | null = null;
let userProfileFailureCache: { userId: string; message: string; expiresAt: number } | null = null;
let packageCache: TimedCache<CreditPackage[]> | null = null;
let promotionCache: TimedCache<PromotionCampaign | null> | null = null;
let generationDiscountCache: TimedCache<GenerationDiscountConfig> | null = null;
const DEFAULT_CHECKIN_STATUS: CheckinStatusState = {
    isCheckedInToday: false,
    history: [],
};
let checkinStatusCache: (TimedCache<CheckinStatusState> & { userId: string }) | null = null;
let checkinStatusPromise: Promise<CheckinStatusState> | null = null;
const checkinStatusSubscribers = new Set<(value: CheckinStatusState) => void>();
let checkinStatusAttentionCleanup: (() => void) | null = null;
let lastCheckinStatusAttentionAt = 0;
let modelPricingCache: TimedCache<ModelPricing[]> | null = null;
let tstServerAvailabilityCache: TimedCache<TstServerAvailabilityConfig> | null = null;
let featureMaintenanceCache: TimedCache<FeatureMaintenanceConfig> | null = null;
let systemAnnouncementCache: TimedCache<SystemAnnouncementConfig> | null = null;
let startupSettingsPromise: Promise<StartupSettings> | null = null;
const DEFAULT_MAINTENANCE_MODE: MaintenanceModeState = {
    isActive: false,
    message: "Há»‡ thá»‘ng Ä‘ang báº£o trÃ¬, vui lÃ²ng quay láº¡i sau."
};
let maintenanceModeCache: TimedCache<MaintenanceModeState> | null = null;
let maintenanceModePromise: Promise<MaintenanceModeState> | null = null;
const maintenanceModeSubscribers = new Set<(value: MaintenanceModeState) => void>();
let maintenanceModePollTimer: ReturnType<typeof setInterval> | null = null;
let lastActiveUpdateAt = 0;

export const invalidateUserProfileCache = () => {
    userProfileCache = null;
    userProfilePromise = null;
    userProfileFailureCache = null;
};

if (typeof window !== 'undefined') {
    window.addEventListener('balance_updated', () => {
        invalidateUserProfileCache();
    }, true);
}

export const invalidatePackageCache = () => {
    packageCache = null;
};

export const invalidatePromotionCache = () => {
    promotionCache = null;
};

export const DEFAULT_GENERATION_DISCOUNT_CONFIG: GenerationDiscountConfig = {
    isActive: false, title: 'Ưu đãi tạo AI', discountPercent: 0, appliesTo: 'all',
    startTime: new Date().toISOString(), endTime: new Date().toISOString(),
};

const normalizeGenerationDiscountConfig = (value: any): GenerationDiscountConfig => ({
    isActive: value?.isActive === true,
    title: String(value?.title || DEFAULT_GENERATION_DISCOUNT_CONFIG.title).trim() || DEFAULT_GENERATION_DISCOUNT_CONFIG.title,
    discountPercent: Math.max(0, Math.min(90, Math.floor(Number(value?.discountPercent || 0)))),
    appliesTo: value?.appliesTo === 'image' || value?.appliesTo === 'video' ? value.appliesTo : 'all',
    startTime: typeof value?.startTime === 'string' ? value.startTime : DEFAULT_GENERATION_DISCOUNT_CONFIG.startTime,
    endTime: typeof value?.endTime === 'string' ? value.endTime : DEFAULT_GENERATION_DISCOUNT_CONFIG.endTime,
    updatedAt: typeof value?.updatedAt === 'string' ? value.updatedAt : undefined,
});

export const getGenerationDiscountConfig = async (force = false): Promise<GenerationDiscountConfig> => {
    if (!supabase) return DEFAULT_GENERATION_DISCOUNT_CONFIG;
    if (!force && generationDiscountCache && generationDiscountCache.expiresAt > Date.now()) return generationDiscountCache.value;
    try {
        const { data, error } = await supabase.from('system_settings').select('value').eq('key', 'generation_discount').maybeSingle();
        if (error) throw error;
        const value = normalizeGenerationDiscountConfig(data?.value);
        generationDiscountCache = { value, expiresAt: Date.now() + PROMOTION_CACHE_TTL_MS };
        return value;
    } catch { return DEFAULT_GENERATION_DISCOUNT_CONFIG; }
};

export const saveGenerationDiscountConfig = async (config: GenerationDiscountConfig) => {
    if (!supabase) return { success: false, error: 'No Database' };
    try {
        const value = { ...normalizeGenerationDiscountConfig(config), updatedAt: new Date().toISOString() };
        const { error } = await supabase.from('system_settings').upsert({ key: 'generation_discount', value }, { onConflict: 'key' });
        if (error) throw error;
        generationDiscountCache = null;
        return { success: true };
    } catch (error: any) { return { success: false, error: error?.message || String(error) }; }
};

let landingMediaCache: { value: Record<string, any> | null; expiresAt: number } | null = null;

export const getLandingMediaConfig = async (force = false): Promise<Record<string, any> | null> => {
    if (!supabase) return null;
    if (!force && landingMediaCache && landingMediaCache.expiresAt > Date.now()) return landingMediaCache.value;
    try {
        const { data, error } = await supabase.from('system_settings').select('value').eq('key', 'landing_media_config').maybeSingle();
        if (error) throw error;
        const value = (data?.value && typeof data.value === 'object') ? data.value : null;
        landingMediaCache = { value, expiresAt: Date.now() + PROMOTION_CACHE_TTL_MS };
        return value;
    } catch { return null; }
};

export const saveLandingMediaConfig = async (config: Record<string, any>) => {
    if (!supabase) return { success: false, error: 'No Database' };
    try {
        const value = { ...config, updatedAt: new Date().toISOString() };
        const { error } = await supabase.from('system_settings').upsert({ key: 'landing_media_config', value }, { onConflict: 'key' });
        if (error) throw error;
        landingMediaCache = { value, expiresAt: Date.now() + PROMOTION_CACHE_TTL_MS };
        return { success: true };
    } catch (error: any) { return { success: false, error: error?.message || String(error) }; }
};

let seasonalThemeCache: { value: Record<string, any> | null; expiresAt: number } | null = null;

export const getSeasonalThemeConfig = async (force = false): Promise<Record<string, any> | null> => {
    if (!supabase) return null;
    if (!force && seasonalThemeCache && seasonalThemeCache.expiresAt > Date.now()) return seasonalThemeCache.value;
    try {
        const { data, error } = await supabase.from('system_settings').select('value').eq('key', 'seasonal_theme_config').maybeSingle();
        if (error) throw error;
        const value = (data?.value && typeof data.value === 'object') ? data.value : null;
        seasonalThemeCache = { value, expiresAt: Date.now() + PROMOTION_CACHE_TTL_MS };
        return value;
    } catch { return null; }
};

export const saveSeasonalThemeConfig = async (config: Record<string, any>) => {
    if (!supabase) return { success: false, error: 'No Database' };
    try {
        const value = { ...config, updatedAt: new Date().toISOString() };
        const { error } = await supabase.from('system_settings').upsert({ key: 'seasonal_theme_config', value }, { onConflict: 'key' });
        if (error) throw error;
        seasonalThemeCache = { value, expiresAt: Date.now() + PROMOTION_CACHE_TTL_MS };
        return { success: true };
    } catch (error: any) { return { success: false, error: error?.message || String(error) }; }
};

export interface CheckinStreakMilestone {
    days: number;
    rewardVcoin: number;
}

export interface CheckinStreakConfig {
    dailyCheckinVcoin: number;
    streakEnabled: boolean;
    requiredImagesPerDay: number;
    requiredVideosPerDay: number;
    requiredVcoinSpentPerDay: number;
    milestones: CheckinStreakMilestone[];
    updatedAt?: string;
}

export const DEFAULT_CHECKIN_STREAK_CONFIG: CheckinStreakConfig = {
    dailyCheckinVcoin: 5,
    streakEnabled: true,
    requiredImagesPerDay: 2,
    requiredVideosPerDay: 1,
    requiredVcoinSpentPerDay: 20,
    milestones: [
        { days: 7, rewardVcoin: 35 },
        { days: 14, rewardVcoin: 70 },
        { days: 30, rewardVcoin: 150 },
        { days: 60, rewardVcoin: 300 },
        { days: 90, rewardVcoin: 450 },
        { days: 180, rewardVcoin: 900 },
    ],
};

let checkinStreakConfigCache: { value: CheckinStreakConfig; expiresAt: number } | null = null;

export const normalizeCheckinStreakConfig = (value: any): CheckinStreakConfig => {
    const rawMilestones = Array.isArray(value?.milestones) && value.milestones.length > 0
        ? value.milestones
        : DEFAULT_CHECKIN_STREAK_CONFIG.milestones;
    return {
        dailyCheckinVcoin: Math.max(1, Math.min(1000, Math.floor(Number(value?.dailyCheckinVcoin ?? DEFAULT_CHECKIN_STREAK_CONFIG.dailyCheckinVcoin)))),
        streakEnabled: value?.streakEnabled !== false,
        requiredImagesPerDay: Math.max(0, Math.min(50, Math.floor(Number(value?.requiredImagesPerDay ?? DEFAULT_CHECKIN_STREAK_CONFIG.requiredImagesPerDay)))),
        requiredVideosPerDay: Math.max(0, Math.min(50, Math.floor(Number(value?.requiredVideosPerDay ?? DEFAULT_CHECKIN_STREAK_CONFIG.requiredVideosPerDay)))),
        requiredVcoinSpentPerDay: Math.max(0, Math.min(100000, Math.floor(Number(value?.requiredVcoinSpentPerDay ?? DEFAULT_CHECKIN_STREAK_CONFIG.requiredVcoinSpentPerDay)))),
        milestones: rawMilestones
            .map((m: any) => ({
                days: Math.max(1, Math.floor(Number(m?.days || 7))),
                rewardVcoin: Math.max(1, Math.floor(Number(m?.rewardVcoin || 10))),
            }))
            .sort((a: CheckinStreakMilestone, b: CheckinStreakMilestone) => a.days - b.days),
        updatedAt: typeof value?.updatedAt === 'string' ? value.updatedAt : undefined,
    };
};

export const getCheckinStreakConfig = async (force = false): Promise<CheckinStreakConfig> => {
    if (!supabase) return DEFAULT_CHECKIN_STREAK_CONFIG;
    if (!force && checkinStreakConfigCache && checkinStreakConfigCache.expiresAt > Date.now()) {
        return checkinStreakConfigCache.value;
    }
    try {
        const { data, error } = await supabase.from('system_settings').select('value').eq('key', 'checkin_streak_config').maybeSingle();
        if (error) throw error;
        const value = normalizeCheckinStreakConfig(data?.value);
        checkinStreakConfigCache = { value, expiresAt: Date.now() + PROMOTION_CACHE_TTL_MS };
        return value;
    } catch {
        return DEFAULT_CHECKIN_STREAK_CONFIG;
    }
};

export const saveCheckinStreakConfig = async (config: CheckinStreakConfig) => {
    if (!supabase) return { success: false, error: 'No Database' };
    try {
        const value = { ...normalizeCheckinStreakConfig(config), updatedAt: new Date().toISOString() };
        const { error } = await supabase.from('system_settings').upsert({ key: 'checkin_streak_config', value }, { onConflict: 'key' });
        if (error) throw error;
        checkinStreakConfigCache = { value, expiresAt: Date.now() + PROMOTION_CACHE_TTL_MS };
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error?.message || String(error) };
    }
};

export interface UserStreakStatus {
    config: CheckinStreakConfig;
    checkedDailyToday: boolean;
    todayImages: number;
    todayVideos: number;
    todaySpentVcoin: number;
    streakDays: number;
    checkedStreakToday: boolean;
    claimedMilestones: number[];
}

const STREAK_STATUS_CACHE_KEY = 'audition_user_streak_status_cache_v1';
let memoryStreakStatusCache: { date: string; data: UserStreakStatus } | null = null;
let inFlightStreakStatusPromise: Promise<UserStreakStatus> | null = null;

export const getCachedUserStreakStatus = (): UserStreakStatus | null => {
    const today = getLocalTodayStr();
    if (memoryStreakStatusCache && memoryStreakStatusCache.date === today) {
        return memoryStreakStatusCache.data;
    }
    if (typeof window === 'undefined') return null;
    try {
        const raw = window.localStorage.getItem(STREAK_STATUS_CACHE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as { date?: string; data?: UserStreakStatus };
        if (parsed?.date === today && parsed.data) {
            memoryStreakStatusCache = { date: today, data: parsed.data };
            return parsed.data;
        }
    } catch {
        // ignore storage errors
    }
    return null;
};

const writeCachedUserStreakStatus = (data: UserStreakStatus) => {
    const today = getLocalTodayStr();
    memoryStreakStatusCache = { date: today, data };
    if (typeof window === 'undefined') return;
    try {
        window.localStorage.setItem(STREAK_STATUS_CACHE_KEY, JSON.stringify({ date: today, data }));
    } catch {
        // ignore quota errors
    }
};

export const getUserStreakStatus = async (): Promise<UserStreakStatus> => {
    if (inFlightStreakStatusPromise) {
        return inFlightStreakStatusPromise;
    }
    const run = async (): Promise<UserStreakStatus> => {
        const fallbackConfig = DEFAULT_CHECKIN_STREAK_CONFIG;
        if (!supabase) {
            return {
                config: fallbackConfig,
                checkedDailyToday: false,
                todayImages: 0,
                todayVideos: 0,
                todaySpentVcoin: 0,
                streakDays: 0,
                checkedStreakToday: false,
                claimedMilestones: [],
            };
        }
        try {
            const response = await fetch('/api/checkin-reward', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...(await getSessionAuthHeader()),
                },
                body: JSON.stringify({ action: 'streak_status' }),
            });
            const payload = await response.json().catch(() => ({}));
            if (!response.ok || !payload?.success) {
                throw new Error(payload?.message || 'Failed to load streak status');
            }
            const nextStatus: UserStreakStatus = {
                config: normalizeCheckinStreakConfig(payload.config || fallbackConfig),
                checkedDailyToday: Boolean(payload.checkedDailyToday),
                todayImages: Number(payload.todayImages || 0),
                todayVideos: Number(payload.todayVideos || 0),
                todaySpentVcoin: Number(payload.todaySpentVcoin || 0),
                streakDays: Number(payload.streakDays || 0),
                checkedStreakToday: Boolean(payload.checkedStreakToday),
                claimedMilestones: Array.isArray(payload.claimedMilestones) ? payload.claimedMilestones.map(Number) : [],
            };
            writeCachedUserStreakStatus(nextStatus);
            return nextStatus;
        } catch {
            return (
                getCachedUserStreakStatus() || {
                    config: fallbackConfig,
                    checkedDailyToday: false,
                    todayImages: 0,
                    todayVideos: 0,
                    todaySpentVcoin: 0,
                    streakDays: 0,
                    checkedStreakToday: false,
                    claimedMilestones: [],
                }
            );
        }
    };
    inFlightStreakStatusPromise = run().finally(() => {
        inFlightStreakStatusPromise = null;
    });
    return inFlightStreakStatusPromise;
};

export const performStreakCheckin = async (): Promise<{
    success: boolean;
    streakDays: number;
    milestoneReward: number;
    message?: string;
}> => {
    if (!supabase) return { success: false, streakDays: 0, milestoneReward: 0, message: 'No Database' };
    try {
        const response = await fetch('/api/checkin-reward', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                ...(await getSessionAuthHeader()),
            },
            body: JSON.stringify({ action: 'streak_checkin' }),
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) {
            throw new Error(payload?.message || payload?.error || 'Streak check-in failed');
        }
        if (payload?.success) {
            invalidateUserProfileCache();
            window.dispatchEvent(new Event('balance_updated'));
        }
        return {
            success: Boolean(payload?.success),
            streakDays: Number(payload?.streakDays || 0),
            milestoneReward: Number(payload?.milestoneReward || 0),
            message: payload?.message,
        };
    } catch (e: any) {
        return { success: false, streakDays: 0, milestoneReward: 0, message: e?.message || 'Lỗi điểm danh tích lũy' };
    }
};

export const invalidateCheckinStatusCache = () => {
    checkinStatusCache = null;
    checkinStatusPromise = null;
};

export const invalidateModelPricingCache = () => {
    modelPricingCache = null;
};

export const invalidateTstServerAvailabilityCache = () => {
    tstServerAvailabilityCache = null;
};

export const invalidateFeatureMaintenanceCache = () => {
    featureMaintenanceCache = null;
    startupSettingsPromise = null;
};

export const invalidateMaintenanceModeCache = () => {
    maintenanceModeCache = null;
    maintenanceModePromise = null;
    startupSettingsPromise = null;
};

const notifyMaintenanceModeSubscribers = (value: MaintenanceModeState) => {
    maintenanceModeSubscribers.forEach((subscriber) => subscriber(value));
};

const setSharedMaintenanceMode = (value: MaintenanceModeState) => {
    maintenanceModeCache = {
        value,
        expiresAt: Date.now() + MAINTENANCE_MODE_CACHE_TTL_MS,
    };
    notifyMaintenanceModeSubscribers(value);
    return value;
};

const stopMaintenanceModePolling = () => {
    if (maintenanceModePollTimer) {
        clearInterval(maintenanceModePollTimer);
        maintenanceModePollTimer = null;
    }
};

const ensureMaintenanceModePolling = () => {
    if (maintenanceModePollTimer || maintenanceModeSubscribers.size === 0) {
        return;
    }

    maintenanceModePollTimer = setInterval(() => {
        void getMaintenanceMode({ force: true });
    }, MAINTENANCE_MODE_POLL_MS);
};

const notifyCheckinStatusSubscribers = (value: CheckinStatusState) => {
    checkinStatusSubscribers.forEach((subscriber) => subscriber(value));
};

const setSharedCheckinStatus = (userId: string, value: CheckinStatusState) => {
    checkinStatusCache = {
        userId,
        value,
        expiresAt: Date.now() + CHECKIN_STATUS_CACHE_TTL_MS,
    };
    notifyCheckinStatusSubscribers(value);
    return value;
};

const stopCheckinStatusAttentionTracking = () => {
    if (checkinStatusAttentionCleanup) {
        checkinStatusAttentionCleanup();
        checkinStatusAttentionCleanup = null;
    }
};

const ensureCheckinStatusAttentionTracking = () => {
    if (
        checkinStatusAttentionCleanup ||
        checkinStatusSubscribers.size === 0 ||
        typeof window === 'undefined' ||
        typeof document === 'undefined'
    ) {
        return;
    }

    const refreshOnAttention = () => {
        const now = Date.now();
        if (now - lastCheckinStatusAttentionAt < CHECKIN_STATUS_ATTENTION_THROTTLE_MS) {
            return;
        }
        lastCheckinStatusAttentionAt = now;
        void getCheckinStatus({ force: true });
    };

    const handleVisibility = () => {
        if (document.visibilityState === 'visible') {
            refreshOnAttention();
        }
    };

    window.addEventListener('focus', refreshOnAttention);
    document.addEventListener('visibilitychange', handleVisibility);

    checkinStatusAttentionCleanup = () => {
        window.removeEventListener('focus', refreshOnAttention);
        document.removeEventListener('visibilitychange', handleVisibility);
    };
};

const getCurrentSessionUser = async () => {
    return getSupabaseUser();
};

const getSessionAuthHeader = async () => {
    if (!supabase) throw new Error("No Database");
    return getSupabaseAuthHeader();
};

const normalizeHistoryDescription = (entry: any): string => {
    const directDescription =
        entry?.description ||
        entry?.reason ||
        entry?.note ||
        entry?.action ||
        entry?.details;

    if (typeof directDescription === 'string' && directDescription.trim()) {
        return directDescription;
    }

    const metadata = entry?.metadata && typeof entry.metadata === 'object' ? entry.metadata : {};
    if (typeof metadata.tool_name === 'string' && metadata.tool_name.trim()) {
        return metadata.tool_name;
    }

    if (typeof metadata.tool_id === 'string' && metadata.tool_id.trim()) {
        return metadata.tool_id;
    }

    if (entry?.reference_type === 'generated_image_charge') {
        return 'Su dung AI';
    }

    if (entry?.reference_type === 'generated_image_refund') {
        return 'Hoan Vcoin';
    }

    return 'Giao dich he thong';
};

const normalizeHistoryType = (value: any): HistoryItem['type'] => {
    switch (value) {
        case 'topup':
        case 'usage':
        case 'reward':
        case 'giftcode':
        case 'refund':
        case 'pending_topup':
        case 'admin_adjustment':
            return value;
        default:
            return 'usage';
    }
};

const mapPaymentTransactionToHistoryItem = (tx: any): HistoryItem => ({
    id: tx.id,
    createdAt: tx.created_at,
    description: `Nap Vcoin (${tx.order_code})`,
    vcoinChange: Number(tx.vcoin_received || 0),
    amountVnd: Number(tx.amount_vnd || 0),
    type: tx.status === 'paid' ? 'topup' : 'pending_topup',
    status: tx.status === 'paid' ? 'success' : tx.status === 'pending' ? 'pending' : 'failed',
    code: tx.order_code,
    topupGiftcode: tx.topup_giftcode || tx.provider_payload?.topup_giftcode || null,
    discountAmount: Number(tx.discount_amount_vnd ?? tx.provider_payload?.discount_amount_vnd ?? 0),
    originalAmount: Number(tx.original_amount_vnd ?? tx.provider_payload?.original_amount_vnd ?? tx.amount_vnd ?? 0),
});

const mapVcoinTransactionToHistoryItem = (log: any): HistoryItem => ({
    id: log.id,
    createdAt: log.created_at,
    description: normalizeHistoryDescription(log),
    vcoinChange: Number(log.amount || 0),
    type: normalizeHistoryType(log.type),
    status: 'success'
});

// --- USER & PROFILE ---

const mapUserRowToProfile = (data: any): UserProfile => ({
    id: data.id,
    username: data.display_name || 'User',
    email: data.email || '',
    avatar: data.photo_url || 'https://picsum.photos/100/100',
    vcoin_balance: data.vcoin_balance || 0,
    role: data.is_admin ? 'admin' : 'user',
    isVip: false,
    usedGiftcodes: [],
    createdAt: data.created_at || null,
    lastActive: data.last_active || null,
    accountStatus: data.account_status || 'active',
    accountWarning: data.account_warning || null,
    accountWarningAt: data.account_warning_at || null,
    lockedAt: data.locked_at || null,
    lockReason: data.lock_reason || null
});

const readPersistedUserProfile = (userId: string): UserProfile | null => {
    if (typeof window === 'undefined') return null;
    try {
        const raw = window.localStorage.getItem(USER_PROFILE_PERSIST_CACHE_KEY);
        const parsed = raw ? JSON.parse(raw) : null;
        if (!parsed || parsed.userId !== userId || !parsed.profile) return null;

        // Persisted profile data is only a shell fallback. Financial and
        // authorization fields must never be trusted after a page reload.
        return {
            ...(parsed.profile as UserProfile),
            vcoin_balance: 0,
            role: 'user',
        };
    } catch {
        return null;
    }
};

const persistUserProfile = (userId: string, profile: UserProfile) => {
    if (typeof window === 'undefined') return;
    try {
        window.localStorage.setItem(
            USER_PROFILE_PERSIST_CACHE_KEY,
            JSON.stringify({
                userId,
                cachedAt: Date.now(),
                profile,
            }),
        );
    } catch {
        // Ignore storage failures.
    }
};

const buildSessionFallbackProfile = (user: any): UserProfile => {
    const metadata = user?.user_metadata || {};
    const displayName =
        metadata.display_name ||
        metadata.full_name ||
        metadata.name ||
        user?.email?.split('@')[0] ||
        'User';

    return {
        id: user.id,
        username: displayName,
        email: user.email || '',
        avatar: metadata.avatar_url || metadata.picture || '',
        vcoin_balance: 0,
        role: 'user',
        isVip: false,
        usedGiftcodes: [],
        createdAt: user.created_at || undefined,
        lastActive: undefined,
        accountStatus: 'active',
        accountWarning: null,
        accountWarningAt: null,
        lockedAt: null,
        lockReason: null,
    };
};

const ensureUserProfileViaApi = async (): Promise<any | null> => {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), USER_PROFILE_API_TIMEOUT_MS);
    try {
        const authHeader = await getSessionAuthHeader();
        const response = await fetch('/api/ensure-user-profile', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                ...authHeader,
            },
            signal: controller.signal,
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) {
            throw new Error(payload?.error || response.statusText || 'Failed to ensure user profile');
        }
        return payload?.profile || null;
    } catch (error) {
        console.warn('[Economy] Failed to ensure user profile via API', error);
        return null;
    } finally {
        window.clearTimeout(timeoutId);
    }
};

const readUserProfileFromDatabase = async (userId: string) => {
    if (!supabase) throw new Error("No Database");

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), USER_PROFILE_STRICT_DB_TIMEOUT_MS);
    try {
        return await supabase
            .from('users')
            .select(USER_PROFILE_SELECT)
            .eq('id', userId)
            .maybeSingle()
            .abortSignal(controller.signal);
    } finally {
        window.clearTimeout(timeoutId);
    }
};

export const getUserProfile = async (options?: { force?: boolean }): Promise<UserProfile> => {
    if (!supabase) throw new Error("No Database");

    const forceRefresh = options?.force === true;
    const user = await getCurrentSessionUser();
    if (!user) throw new Error("Not logged in");

    if (!forceRefresh && userProfileCache && userProfileCache.userId === user.id && userProfileCache.expiresAt > Date.now()) {
        return userProfileCache.value;
    }

    if (!forceRefresh && userProfileFailureCache && userProfileFailureCache.userId === user.id && userProfileFailureCache.expiresAt > Date.now()) {
        throw new Error(userProfileFailureCache.message);
    }

    if (!forceRefresh && userProfilePromise) {
        return userProfilePromise;
    }

    const rememberProfileFailure = (message: string) => {
        userProfileFailureCache = {
            userId: user.id,
            message,
            expiresAt: Date.now() + USER_PROFILE_FAILURE_BACKOFF_MS,
        };
    };

    userProfilePromise = (async () => {
        let data: any = null;
        let error: { message?: string } | null = null;

        try {
            const response = await readUserProfileFromDatabase(user.id);
            data = response.data;
            error = response.error;
        } catch (readError: any) {
            console.error("Error fetching user profile:", readError);
            error = { message: readError?.message || 'Network error' };
        }

        if (!error && data?.email && data?.display_name) {
            const profile = mapUserRowToProfile(data);
            userProfileFailureCache = null;
            userProfileCache = {
                userId: user.id,
                value: profile,
                expiresAt: Date.now() + USER_PROFILE_CACHE_TTL_MS,
            };
            persistUserProfile(user.id, profile);
            return profile;
        }

        // Repair only missing or incomplete rows. A normal profile read should
        // not invoke a Netlify Function and then perform the same database read.
        if (!error) {
            const repairedProfile = await ensureUserProfileViaApi();
            if (repairedProfile) {
                const profile = mapUserRowToProfile(repairedProfile);
                userProfileFailureCache = null;
                userProfileCache = {
                    userId: user.id,
                    value: profile,
                    expiresAt: Date.now() + USER_PROFILE_CACHE_TTL_MS,
                };
                persistUserProfile(user.id, profile);
                return profile;
            }

            // Even an incomplete row contains authoritative balance and role.
            if (data) {
                const profile = mapUserRowToProfile(data);
                userProfileCache = {
                    userId: user.id,
                    value: profile,
                    expiresAt: Date.now() + USER_PROFILE_FALLBACK_CACHE_TTL_MS,
                };
                return profile;
            }
        }

        if (!forceRefresh) {
            const profile = readPersistedUserProfile(user.id) || buildSessionFallbackProfile(user);
            userProfileCache = {
                userId: user.id,
                value: profile,
                expiresAt: Date.now() + USER_PROFILE_FALLBACK_CACHE_TTL_MS,
            };
            return profile;
        }

        const message = "Failed to fetch user profile: " + (error?.message || 'Profile unavailable');
        rememberProfileFailure(message);
        throw new Error(message);
    })();

    try {
        return await userProfilePromise;
    } finally {
        userProfilePromise = null;
    }
};

export interface ModelPricing {
  id: string;
  model_id: string;
  option_id: string;
  tst_price_credits: number;
  audition_price_vcoin: number;
  updated_at: string;
}

const parseSettingValue = <T,>(value: any, fallback: T): T => {
  if (value == null) return fallback;
  if (typeof value === 'string') {
    try {
      return JSON.parse(value) as T;
    } catch {
      return fallback;
    }
  }
  return value as T;
};

const getEdgeConfig = async <T,>(key: string): Promise<T | null> => {
  if (typeof window === 'undefined') return null;
  if (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost') return null;
  try {
    const response = await fetch(`/api/edge-config?key=${encodeURIComponent(key)}`, { headers: { Accept: 'application/json' } });
    if (!response.ok) return null;
    const body = await response.json();
    return (body?.value ?? null) as T | null;
  } catch {
    return null;
  }
};

export const getModelPricing = async (options?: { force?: boolean }): Promise<ModelPricing[]> => {
  if (!supabase) return [];
  if (!options?.force && modelPricingCache && modelPricingCache.expiresAt > Date.now()) {
    return modelPricingCache.value;
  }
  if (!options?.force) {
    const edgeValue = await getEdgeConfig<ModelPricing[]>('model_pricing');
    if (edgeValue) {
      modelPricingCache = { value: edgeValue, expiresAt: Date.now() + MODEL_PRICING_CACHE_TTL_MS };
      return edgeValue;
    }
  }
  let data: ModelPricing[] | null = null;
  let error: { message?: string } | null = null;
  try {
    const response = await readWithRetry<{ data: ModelPricing[] | null; error: { message?: string } | null }>(
      () => supabase.from('model_pricing').select('*'),
      'Fetching model pricing',
    );
    data = response.data;
    error = response.error;
  } catch (readError) {
    console.error('Error fetching model pricing:', readError);
    return [];
  }
  if (error) {
    console.error('Error fetching model pricing:', error);
    return [];
  }
  const value = data || [];
  modelPricingCache = {
    value,
    expiresAt: Date.now() + MODEL_PRICING_CACHE_TTL_MS,
  };
  return value;
};

export const saveModelPricingBatch = async (pricings: ModelPricing[]): Promise<{success: boolean, saved?: number, error?: string}> => {
  if (!supabase) return { success: false, error: 'No Database' };
  if (!pricings.length) return { success: false, error: 'Không có cấu hình giá cần lưu.' };

  try {
    const authHeader = await getSessionAuthHeader();
    const response = await fetch('/api/admin-model-pricing', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader,
      },
      body: JSON.stringify({
        rows: pricings.map((pricing) => ({
          model_id: pricing.model_id,
          option_id: pricing.option_id,
          tst_price_credits: pricing.tst_price_credits,
          audition_price_vcoin: pricing.audition_price_vcoin,
        })),
      }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result?.success) {
      return { success: false, error: result?.error || `Không thể lưu bảng giá (HTTP ${response.status}).` };
    }
    invalidateModelPricingCache();
    return { success: true, saved: Number(result.saved || pricings.length) };
  } catch (error: any) {
    return { success: false, error: error?.message || 'Không thể kết nối máy chủ lưu bảng giá.' };
  }
};

export const saveModelPricing = async (pricing: ModelPricing): Promise<{success: boolean, error?: string}> => {
  const result = await saveModelPricingBatch([pricing]);
  return result.success ? { success: true } : { success: false, error: result.error };
};

export const getTstServerAvailabilityConfig = async (options?: { force?: boolean }): Promise<TstServerAvailabilityConfig> => {
  if (!supabase) return DEFAULT_TST_SERVER_AVAILABILITY_CONFIG;
  if (!options?.force && tstServerAvailabilityCache && tstServerAvailabilityCache.expiresAt > Date.now()) {
    return tstServerAvailabilityCache.value;
  }
  let data: { value?: unknown } | null = null;
  let error: { message?: string } | null = null;
  try {
    const response = await readWithRetry<{ data: { value?: unknown } | null; error: { message?: string } | null }>(
      () =>
        supabase
          .from('system_settings')
          .select('value')
          .eq('key', 'tst_server_availability')
          .maybeSingle(),
      'Fetching TST server availability config',
    );
    data = response.data;
    error = response.error;
  } catch (readError) {
    console.error('Error fetching TST server availability config:', readError);
    return DEFAULT_TST_SERVER_AVAILABILITY_CONFIG;
  }

  if (error) {
    console.error('Error fetching TST server availability config:', error);
    return DEFAULT_TST_SERVER_AVAILABILITY_CONFIG;
  }

  const parsed = parseSettingValue<TstServerAvailabilityConfig>(data?.value, DEFAULT_TST_SERVER_AVAILABILITY_CONFIG);
  const value = {
    disabledByModel: parsed?.disabledByModel || {},
    disabledByProviderModel: parsed?.disabledByProviderModel || {},
    autoDisabledCombos: parsed?.autoDisabledCombos || {},
    manualReopenedCombos: parsed?.manualReopenedCombos || {},
    updatedAt: parsed?.updatedAt,
  };
  tstServerAvailabilityCache = {
    value,
    expiresAt: Date.now() + TST_SERVER_AVAILABILITY_CACHE_TTL_MS,
  };
  return value;
};

export const saveTstServerAvailabilityConfig = async (
  config: TstServerAvailabilityConfig,
): Promise<{ success: boolean; error?: string }> => {
  if (!supabase) return { success: false, error: 'No Database' };

  const payload: TstServerAvailabilityConfig = {
    disabledByModel: config?.disabledByModel || {},
    disabledByProviderModel: config?.disabledByProviderModel || {},
    autoDisabledCombos: config?.autoDisabledCombos || {},
    manualReopenedCombos: config?.manualReopenedCombos || {},
    updatedAt: new Date().toISOString(),
  };

  const { error } = await supabase.from('system_settings').upsert(
    {
      key: 'tst_server_availability',
      value: payload,
    },
    { onConflict: 'key' },
  );

  if (error) {
    return { success: false, error: error.message };
  }

  invalidateTstServerAvailabilityCache();
  return { success: true };
};

export const syncTSTPrices = async (): Promise<{success: boolean, error?: string, data?: any[]}> => {
  if (!supabase) return { success: false, error: "No Database" };

  try {
    const [rawPricing, runtimeModels] = await Promise.all([fetchTstPricing(true), fetchTstModels(true)]);
    const livePricing = filterAdminManagedPricingEntries(
      sanitizePricingEntriesWithRuntimeModels(rawPricing, runtimeModels),
    );
    const currentPricing = await getModelPricing({ force: true });
    const currentPricingMap = new Map(
      currentPricing.map((row) => [`${row.model_id}::${row.option_id}`, row]),
    );

    const runtimeTypeByModel = new Map(runtimeModels.map((model) => [model.model, model.type]));
    const rows = livePricing.map((entry) => {
      const type = runtimeTypeByModel.get(entry.model);
      const isPerSecond = isPerSecondBillingModel(entry.model, type === 'motion-control' ? 'motion-control' : type === 'video' ? 'video' : undefined);
      const optionId = isPerSecond
        ? getPerSecondPricingKey({
            modelId: entry.model,
            serverId: entry.server,
            resolution: entry.resolution,
            speed: entry.speed,
            audio: entry.audio,
          })
        : entry.config_key || [
            entry.server,
            entry.resolution,
            entry.duration,
            entry.speed,
            entry.audio ? 'audio' : ''
          ].filter(Boolean).join('|');

      return {
        model_id: entry.model,
        option_id: optionId,
        tst_price_credits: entry.credits,
        audition_price_vcoin:
          currentPricingMap.get(`${entry.model}::${optionId}`)?.audition_price_vcoin ??
          creditsToVcoin(entry.credits),
        updated_at: new Date().toISOString()
      };
    });

    const manualVertexRows = getVertexEditPricingRows().map((row) => ({
      model_id: row.modelId,
      option_id: row.configKey,
      tst_price_credits: row.credits,
      audition_price_vcoin:
        currentPricingMap.get(`${row.modelId}::${row.configKey}`)?.audition_price_vcoin ??
        row.defaultAuditionVcoin ??
        row.vcoin,
      updated_at: new Date().toISOString(),
    }));

    const allRows = [...rows, ...manualVertexRows];

    const validKeys = new Set(allRows.map((row) => row.model_id + '::' + row.option_id));
    const staleIds = currentPricing
      .filter((row) => !isAdminManagedPricingModel(row.model_id) || !validKeys.has(row.model_id + '::' + row.option_id))
      .map((row) => row.id)
      .filter(Boolean);

    if (staleIds.length > 0) {
      const { error: deleteError } = await supabase.from('model_pricing').delete().in('id', staleIds);
      if (deleteError) throw deleteError;
    }

    for (const row of allRows) {
      const { error } = await supabase.from('model_pricing').upsert(row, { onConflict: 'model_id, option_id' });
      if (error) throw error;
    }

    invalidateModelPricingCache();
    return { success: true, data: await getModelPricing({ force: true }) };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
};

export const updateLastActive = async () => {
    if (!supabase) return;
    if (Date.now() - lastActiveUpdateAt < LAST_ACTIVE_UPDATE_MIN_INTERVAL_MS) return;
    try {
        const user = await getCurrentSessionUser();
        if (user) {
            try {
                const persisted = JSON.parse(window.localStorage.getItem(LAST_ACTIVE_STORAGE_KEY) || '{}');
                if (persisted.userId === user.id && Date.now() - Number(persisted.updatedAt || 0) < LAST_ACTIVE_UPDATE_MIN_INTERVAL_MS) {
                    lastActiveUpdateAt = Number(persisted.updatedAt || Date.now());
                    return;
                }
            } catch {
                // In-memory throttling still applies when storage is unavailable.
            }

            lastActiveUpdateAt = Date.now();
            await supabase.from('users').update({ last_active: new Date().toISOString() }).eq('id', user.id);
            try {
                window.localStorage.setItem(LAST_ACTIVE_STORAGE_KEY, JSON.stringify({
                    userId: user.id,
                    updatedAt: lastActiveUpdateAt,
                }));
            } catch {
                // Private browsing can reject storage writes.
            }
            const cachedProfile = userProfileCache;
            if (cachedProfile && cachedProfile.userId === user.id) {
                userProfileCache = {
                    userId: cachedProfile.userId,
                    value: {
                        ...cachedProfile.value,
                        lastActive: new Date().toISOString(),
                    },
                    expiresAt: Date.now() + USER_PROFILE_CACHE_TTL_MS,
                };
            }
        }
    } catch (e) {
        console.warn("Failed to update last active", e);
    }
};

// Compatibility shim for legacy GenerationTool consumers.
// New pricing is sourced from TST pricing services, but the old UI still
// imports this function while the migration is in progress.
export const getAllPrices = async (): Promise<Record<string, number>> => {
    if (!supabase) {
        return DEFAULT_GENERATION_PRICES;
    }

    try {
        const { data, error } = await supabase.from('model_pricing').select('*');

        if (error) {
            throw error;
        }

        if (data && data.length > 0) {
            const prices: Record<string, number> = {};
            data.forEach((item: any) => {
                // Create a key like "gen_model_flash"
                const normalizedOption = item.option_id.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ /g, '_');
                const key = `${item.model_id}_${normalizedOption}`;
                prices[key] = item.audition_price_vcoin;
            });
            return {
                ...DEFAULT_GENERATION_PRICES,
                ...prices
            };
        }
    } catch (error) {
        console.warn('Failed to load prices, using defaults.', error);
    }

    return DEFAULT_GENERATION_PRICES;
};

export const updateMyProfile = async (profile: UserProfile): Promise<{success: boolean, error?: string}> => {
    if (!supabase) return { success: false, error: "No Database" };
    try {
        const { error } = await supabase
            .from('users')
            .update({
                display_name: profile.username,
                photo_url: profile.avatar
            })
            .eq('id', profile.id);
        
        if (error) throw error;
        invalidateUserProfileCache();
        return { success: true };
    } catch (e: any) {
        return { success: false, error: e.message };
    }
};

export const updateAdminUserProfile = async (
    profile: UserProfile,
    options: { adjustmentReason?: string } = {},
): Promise<{success: boolean, error?: string}> => {
    if (!supabase) return { success: false, error: "No Database" };
    try {
        const { data: currentProfile, error: currentProfileError } = await supabase
            .from('users')
            .select('vcoin_balance')
            .eq('id', profile.id)
            .maybeSingle();

        if (currentProfileError) throw currentProfileError;

        const currentBalance = Number(currentProfile?.vcoin_balance || 0);
        const nextBalance = Number(profile.vcoin_balance || 0);
        const balanceDelta = nextBalance - currentBalance;

        const { error } = await supabase
            .from('users')
            .update({
                display_name: profile.username,
                photo_url: profile.avatar
            })
            .eq('id', profile.id);
        
        if (error) throw error;

        if (Math.abs(balanceDelta) > 0.0001) {
            const adjustmentReason = options.adjustmentReason?.trim() || `Admin adjustment: ${currentBalance} -> ${nextBalance} VCoin`;
            const { error: balanceError } = await supabase.rpc('admin_adjust_user_balance', {
                p_target_user_id: profile.id,
                p_amount: balanceDelta,
                p_reason: adjustmentReason,
                p_metadata: {
                    previous_balance: currentBalance,
                    next_balance: nextBalance,
                    admin_note: adjustmentReason,
                    source: 'admin_user_profile',
                },
            });

            if (balanceError) throw balanceError;
        }

        invalidateUserProfileCache();
        return { success: true };
    } catch (e: any) {
        return { success: false, error: e.message };
    }
};

type UpdateUserBalanceOptions = {
    targetUserId?: string;
    referenceType?: string;
    referenceId?: string;
    metadata?: Record<string, any>;
};

const reconcileCurrentUserBalanceFromLedger = async () => {
    if (!supabase) return { repaired: false, delta: 0, ledgerBalance: 0, currentBalance: 0 };

    const sessionUser = await getCurrentSessionUser();
    if (!sessionUser?.id) {
        return { repaired: false, delta: 0, ledgerBalance: 0, currentBalance: 0 };
    }

    const pageSize = 1000;
    let from = 0;
    let ledgerBalance = 0;

    while (true) {
        const { data, error } = await supabase
            .from('vcoin_transactions')
            .select('amount')
            .eq('user_id', sessionUser.id)
            .range(from, from + pageSize - 1);

        if (error) {
            throw error;
        }

        const rows = data || [];
        ledgerBalance += rows.reduce((sum: number, row: any) => sum + Number(row?.amount || 0), 0);

        if (rows.length < pageSize) {
            break;
        }

        from += pageSize;
    }

    const { data: userRow, error: userError } = await supabase
        .from('users')
        .select('vcoin_balance')
        .eq('id', sessionUser.id)
        .maybeSingle();

    if (userError) {
        throw userError;
    }

    const currentBalance = Number(userRow?.vcoin_balance || 0);
    const delta = ledgerBalance - currentBalance;
    const repaired = delta > 0.0001;
    const effectiveBalance = repaired ? ledgerBalance : currentBalance;

    // Only top up when the ledger is ahead of the stored balance.
    // Do not lower a balance here, because admin/manual adjustments may not have
    // been backfilled into vcoin_transactions yet.
    if (repaired) {
        const { error: updateError } = await supabase
            .from('users')
            .update({ vcoin_balance: ledgerBalance })
            .eq('id', sessionUser.id);

        if (updateError) {
            throw updateError;
        }

        invalidateUserProfileCache();
        window.dispatchEvent(new Event('balance_updated'));

        return {
            repaired: true,
            delta,
            ledgerBalance,
            currentBalance,
            effectiveBalance,
        };
    }

    return {
        repaired: false,
        delta,
        ledgerBalance,
        currentBalance,
        effectiveBalance,
    };
};
export const updateUserBalance = async (
    amount: number,
    reason: string,
    type: string,
    targetUserIdOrOptions?: string | UpdateUserBalanceOptions
) => {
    if (!supabase) return;

    const options: UpdateUserBalanceOptions =
        typeof targetUserIdOrOptions === 'string'
            ? { targetUserId: targetUserIdOrOptions }
            : (targetUserIdOrOptions || {});

    let userId = options.targetUserId;
    if (!userId) {
        const user = await getUserProfile();
        userId = user.id;
    }

    const rpcName = options.targetUserId ? 'admin_adjust_user_balance' : 'apply_balance_transaction';

    try {
        const { data, error } = options.targetUserId
            ? await supabase.rpc('admin_adjust_user_balance', {
                p_target_user_id: userId,
                p_amount: amount,
                p_reason: reason,
                p_metadata: {
                    ...(options.metadata ?? {}),
                    reference_type: options.referenceType ?? null,
                    reference_id: options.referenceId ?? null,
                    log_type: type,
                    source: 'updateUserBalance',
                },
            })
            : await supabase.rpc('apply_balance_transaction', {
            p_target_user_id: userId,
            p_amount: amount,
            p_reason: reason,
            p_log_type: type,
            p_reference_type: options.referenceType ?? null,
            p_reference_id: options.referenceId ?? null,
            p_metadata: options.metadata ?? {},
        });

        if (!error) {
            const sessionUser = await getCurrentSessionUser().catch(() => null);
            if (!options.targetUserId || sessionUser?.id === userId) {
                await reconcileCurrentUserBalanceFromLedger().catch((reconcileError) => {
                    console.warn('[Economy] Failed to reconcile balance after RPC update', reconcileError);
                });
                invalidateUserProfileCache();
                window.dispatchEvent(new Event('balance_updated'));
            }
            return;
        }

        console.error(`[Economy] ${rpcName} RPC failed; direct client balance mutation is disabled`, error, data);
        throw error;
    } catch (rpcError) {
        console.error(`[Economy] ${rpcName} unavailable; direct client balance mutation is disabled`, rpcError);
        throw rpcError;
    }
};

export const logVisit = async () => {
    if (!supabase) return;
    try {
        const route = window.location.pathname + window.location.hash;
        const visitThrottleKey = `auditionai:last-visit:${route}`;
        const lastVisitAtRaw = window.localStorage.getItem(visitThrottleKey);
        const lastVisitAt = lastVisitAtRaw ? Number(lastVisitAtRaw) : 0;
        if (Number.isFinite(lastVisitAt) && lastVisitAt > 0 && Date.now() - lastVisitAt < VISIT_LOG_THROTTLE_MS) {
            return;
        }

        let userId: string | null = null;
        try {
            userId = (await getCurrentSessionUser())?.id || null;
        } catch {
            // A visit can still be recorded anonymously if session lookup is unavailable.
        }

        const visitData = {
            user_id: userId,
            visit_date: new Date().toISOString().slice(0, 10),
            route,
            user_agent: navigator.userAgent || null
        };
        let analyticsResponse: Response | null = null;
        try {
            analyticsResponse = await fetch('/api/analytics/visit', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    userId: visitData.user_id,
                    visitDate: visitData.visit_date,
                    route: visitData.route,
                    userAgent: visitData.user_agent,
                }),
                keepalive: true,
            });
        } catch {
            analyticsResponse = null;
        }

        let recorded = Boolean(analyticsResponse?.ok);
        if (!analyticsResponse || !analyticsResponse.ok) {
            const { error } = await supabase.from('app_visits').insert(visitData);
            if (error && error.message.includes('column "user_id" does not exist')) {
                await supabase.from('app_visits').insert({ uid: null });
            }
            recorded = !error;
        }

        if (recorded) {
            window.localStorage.setItem(visitThrottleKey, String(Date.now()));
        }
    } catch(e) {
        // Silent
    }
};

// --- PACKAGES & PROMOTIONS ---

export const getPackages = async (): Promise<CreditPackage[]> => {
    if (!supabase) return [];
    if (packageCache && packageCache.expiresAt > Date.now()) {
        return packageCache.value;
    }
    const edgePackages = await getEdgeConfig<any[]>('credit_packages');
    const { data } = edgePackages ? { data: edgePackages } : await supabase
        .from('credit_packages')
        .select('id, name, credits_amount, price_vnd, tag, bonus_credits, is_featured, is_active, display_order, transfer_syntax')
        .eq('is_active', true)
        .order('display_order', { ascending: true });
        
    if (!data) return [];
    
    const value = data.map((p: any) => ({
        id: p.id,
        name: p.name,
        vcoin: p.credits_amount,
        price: p.price_vnd,
        currency: 'VND',
        bonusText: p.tag || '',
        bonusPercent: p.bonus_credits || 0,
        isPopular: p.is_featured,
        isActive: p.is_active,
        displayOrder: p.display_order,
        colorTheme: 'border-slate-600',
        transferContent: p.transfer_syntax || ''
    }));
    packageCache = {
        value,
        expiresAt: Date.now() + PACKAGE_CACHE_TTL_MS,
    };
    return value;
};

export const savePackage = async (pkg: CreditPackage): Promise<{success: boolean, error?: string}> => {
    if (!supabase) return { success: false, error: "No Database" };
    try {
        const payload = {
            name: pkg.name,
            credits_amount: pkg.vcoin,
            price_vnd: pkg.price,
            tag: pkg.bonusText,
            bonus_credits: pkg.bonusPercent,
            is_featured: pkg.isPopular,
            is_active: pkg.isActive,
            display_order: pkg.displayOrder,
            transfer_syntax: pkg.transferContent
        };
        
        let error;
        if (pkg.id.startsWith('temp_')) {
            ({ error } = await supabase.from('credit_packages').insert(payload));
        } else {
            ({ error } = await supabase.from('credit_packages').update(payload).eq('id', pkg.id));
        }
        
        if (error) throw error;
        invalidatePackageCache();
        return { success: true };
    } catch (e: any) {
        return { success: false, error: e.message };
    }
};

export const deletePackage = async (id: string): Promise<{success: boolean, error?: string, action?: string}> => {
    if (!supabase) return { success: false, error: "No Database" };
    try {
        const { error } = await supabase.from('credit_packages').delete().eq('id', id);
        if (error) {
            // Soft delete if FK constraint fails
            await supabase.from('credit_packages').update({ is_active: false }).eq('id', id);
            invalidatePackageCache();
            return { success: true, action: 'hidden' };
        }
        invalidatePackageCache();
        return { success: true, action: 'deleted' };
    } catch (e: any) {
        return { success: false, error: e.message };
    }
};

export const updatePackageOrder = async (packages: CreditPackage[]): Promise<{success: boolean, error?: string}> => {
    if (!supabase) return { success: false, error: "No Database" };
    try {
        for (let i = 0; i < packages.length; i++) {
            await supabase.from('credit_packages').update({ display_order: i }).eq('id', packages[i].id);
        }
        invalidatePackageCache();
        return { success: true };
    } catch (e: any) {
        return { success: false, error: e.message };
    }
}

export const getActivePromotion = async (): Promise<PromotionCampaign | null> => {
    if (!supabase) return null;
    if (promotionCache && promotionCache.expiresAt > Date.now()) {
        return promotionCache.value;
    }
    const now = new Date().toISOString();
    try {
        const edgePromotions = await getEdgeConfig<any[]>('promotions');
        const { data, error } = edgePromotions
            ? { data: edgePromotions.find((item) => item.start_time < now && item.end_time > now) || null, error: null }
            : await supabase
                .from('promotions')
                .select('*')
                .eq('is_active', true)
                .lt('start_time', now)
                .gt('end_time', now)
                .maybeSingle();
            
        if (error || !data) {
            promotionCache = {
                value: null,
                expiresAt: Date.now() + PROMOTION_CACHE_TTL_MS,
            };
            return null;
        }

        const value = {
            id: data.id,
            name: data.title || 'Event',
            marqueeText: data.description || '',
            bonusPercent: data.bonus_percent || 0,
            startTime: data.start_time,
            endTime: data.end_time,
            isActive: data.is_active
        };
        promotionCache = {
            value,
            expiresAt: Date.now() + PROMOTION_CACHE_TTL_MS,
        };
        return value;
    } catch (e) {
        return null;
    }
};

export const savePromotion = async (promo: PromotionCampaign): Promise<{success: boolean, error?: string}> => {
    if (!supabase) return { success: false, error: "No Database" };
    try {
         const payload = {
            title: promo.name,
            description: promo.marqueeText,
            bonus_percent: promo.bonusPercent,
            start_time: promo.startTime,
            end_time: promo.endTime,
            is_active: promo.isActive
        };

        let error;
        if (promo.id.startsWith('temp_')) {
            ({ error } = await supabase.from('promotions').insert(payload));
        } else {
            ({ error } = await supabase.from('promotions').update(payload).eq('id', promo.id));
        }

        if (error) throw error;
        invalidatePromotionCache();
        return { success: true };
    } catch (e: any) {
        return { success: false, error: e.message };
    }
};

export const deletePromotion = async (id: string): Promise<{success: boolean, error?: string}> => {
    if (!supabase) return { success: false, error: "No Database" };
    try {
        const { error } = await supabase.from('promotions').delete().eq('id', id);
        if (error) throw error;
        invalidatePromotionCache();
        return { success: true };
    } catch (e: any) {
        return { success: false, error: e.message };
    }
};

// --- DAILY CHECK-IN ---

export const getLocalTodayStr = () => {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(new Date());
};

export const getCheckinStatus = async (options?: { force?: boolean }): Promise<CheckinStatusState> => {
    if (!supabase) return DEFAULT_CHECKIN_STATUS;
    const user = await getCurrentSessionUser();
    if (!user) return DEFAULT_CHECKIN_STATUS;

    const forceRefresh = options?.force === true;
    if (!forceRefresh && checkinStatusCache && checkinStatusCache.userId === user.id && checkinStatusCache.expiresAt > Date.now()) {
        return checkinStatusCache.value;
    }
    if (!forceRefresh && checkinStatusPromise) {
        return checkinStatusPromise;
    }

    checkinStatusPromise = (async () => {
        const today = getLocalTodayStr();
        const since = new Date(Date.now() - CHECKIN_HISTORY_LOOKBACK_DAYS * 24 * 60 * 60 * 1000)
            .toISOString()
            .slice(0, 10);
        const { data: checkins, error: checkinError } = await supabase
            .from('daily_check_ins')
            .select('check_in_date')
            .eq('user_id', user.id)
            .gte('check_in_date', since);

        if (checkinError) {
            throw new Error(checkinError.message);
        }

        const history = checkins?.map((row: any) => String(row.check_in_date)) || [];
        const value: CheckinStatusState = {
            isCheckedInToday: history.includes(today),
            history,
        };

        return setSharedCheckinStatus(user.id, value);
    })();

    try {
        return await checkinStatusPromise;
    } finally {
        checkinStatusPromise = null;
    }
};

export const subscribeCheckinStatus = (
    subscriber: (value: CheckinStatusState) => void,
    options?: { force?: boolean }
) => {
    checkinStatusSubscribers.add(subscriber);
    ensureCheckinStatusAttentionTracking();

    if (options?.force !== true && checkinStatusCache && checkinStatusCache.expiresAt > Date.now()) {
        subscriber(checkinStatusCache.value);
    } else {
        void getCheckinStatus(options).catch(() => subscriber(DEFAULT_CHECKIN_STATUS));
    }

    return () => {
        checkinStatusSubscribers.delete(subscriber);
        if (checkinStatusSubscribers.size === 0) {
            stopCheckinStatusAttentionTracking();
        }
    };
};

export const performCheckin = async (): Promise<{success: boolean, reward: number, message?: string}> => {
    if (!supabase) return { success: false, reward: 0, message: "No Database" };
    trackEvent('daily_checkin_start');

    try {
        const response = await fetch('/api/checkin-reward', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                ...(await getSessionAuthHeader()),
            },
            body: JSON.stringify({ action: 'daily' }),
        });

        const payload = await response.json().catch(() => ({}));
        if (!response.ok) {
            throw new Error(payload?.message || payload?.error || 'Check-in request failed');
        }

        invalidateCheckinStatusCache();
        invalidateUserProfileCache();
        await getCheckinStatus({ force: true }).catch(() => DEFAULT_CHECKIN_STATUS);
        window.dispatchEvent(new Event('balance_updated'));

        const result = {
            success: Boolean(payload?.success),
            reward: Number(payload?.reward || 0),
            message: payload?.message,
        };
        trackEvent(result.success ? 'daily_checkin_success' : 'daily_checkin_no_reward', {
            reward_vcoin: result.reward,
        });
        return result;
    } catch (e: any) {
        trackEvent('daily_checkin_error', {
            error_message: e?.message?.slice?.(0, 120) || 'unknown',
        });
        return { success: false, reward: 0, message: e.message };
    }
};

// --- API KEYS (WITH INTELLIGENT ROTATION) ---

// In-memory blacklist for the current session (to avoid hitting bad keys repeatedly in a loop)
const temporarilyDisabledKeys: Set<string> = new Set();
const KEY_COOLDOWN_MS = 60000; // 1 minute cooldown for bad keys
const MAX_REQ_PER_MIN = 4; // Safe limit (Google allows 5/min)

interface KeyStats {
    usageCount: number;
    resetAt: number;
}
const keyUsageStats = new Map<string, KeyStats>();
const SERVICE_ACCOUNT_SOFT_COOLDOWN_MS = 2 * 60 * 1000;

const isServiceAccountJson = (value: string) =>
    value.includes('project_id') && value.includes('private_key') && value.includes('client_email');

export const isKeyDisabled = (key: string): boolean => {
    return temporarilyDisabledKeys.has(key);
};

export const reportKeyFailure = (key: string) => {
    if (!key) return;
    const shortKey = key.substring(0, 4) + '...' + key.slice(-4);
    console.warn(`[System] Ã°Å¸â€Â´ API Key ${shortKey} failed (429/503). Temporarily disabling for 1 minute.`);
    temporarilyDisabledKeys.add(key);
    
    // Also max out its usage stats so it's deprioritized
    keyUsageStats.set(key, {
        usageCount: MAX_REQ_PER_MIN,
        resetAt: Date.now() + KEY_COOLDOWN_MS
    });

    setTimeout(() => {
        temporarilyDisabledKeys.delete(key);
        console.log(`[System] Ã°Å¸Å¸Â¢ API Key ${shortKey} is back in rotation.`);
    }, KEY_COOLDOWN_MS);
};

let lastUsedKey: string | null = null;

export const getApiKeyName = async (key: string): Promise<string> => {
    if (!supabase) return 'Unknown Key';
    try {
        const { data, error } = await supabase
            .from('api_keys')
            .select('name')
            .eq('key_value', key)
            .single();
        if (error || !data) return 'Unknown Key';
        return data.name || 'Unknown Key';
    } catch (e) {
        return 'Unknown Key';
    }
};

export const getSystemApiKey = async (tier: 'flash' | 'pro' | 'claude' = 'flash', excludedKeys: string[] = []): Promise<string | null> => {
    if (!supabase) return processEnv.API_KEY || null;
    try {
        // 1. Clean up expired stats
        const now = Date.now();
        for (const [k, v] of keyUsageStats.entries()) {
            if (now > v.resetAt) {
                keyUsageStats.delete(k);
            }
        }

        // 2. Get all active keys
        const { data: allKeys, error } = await supabase
            .from('api_keys')
            .select('id, key_value, last_used_at, name')
            .eq('status', 'active');
        
        if (error || !allKeys || allKeys.length === 0) {
            return processEnv.API_KEY || null;
        }

        const serviceAccountKeys = allKeys.filter((k: any) =>
            typeof k.key_value === 'string' &&
            isServiceAccountJson(k.key_value) &&
            !temporarilyDisabledKeys.has(k.key_value) &&
            !excludedKeys.includes(k.key_value)
        );

        if (serviceAccountKeys.length > 0) {
            const sortedServiceAccounts = [...serviceAccountKeys].sort((a: any, b: any) => {
                const aLastUsed = a.last_used_at ? new Date(a.last_used_at).getTime() : 0;
                const bLastUsed = b.last_used_at ? new Date(b.last_used_at).getTime() : 0;
                const aIsCoolingAfterFailure = aLastUsed > now;
                const bIsCoolingAfterFailure = bLastUsed > now;
                const aIsWarm = !aIsCoolingAfterFailure && aLastUsed > 0 && now - aLastUsed < SERVICE_ACCOUNT_SOFT_COOLDOWN_MS;
                const bIsWarm = !bIsCoolingAfterFailure && bLastUsed > 0 && now - bLastUsed < SERVICE_ACCOUNT_SOFT_COOLDOWN_MS;

                if (aIsCoolingAfterFailure !== bIsCoolingAfterFailure) {
                    return aIsCoolingAfterFailure ? 1 : -1;
                }

                if (aIsWarm !== bIsWarm) {
                    return aIsWarm ? 1 : -1;
                }

                return aLastUsed - bLastUsed;
            });

            const selectedServiceAccount = sortedServiceAccounts[0];
            lastUsedKey = selectedServiceAccount.key_value;
            supabase
                .from('api_keys')
                .update({ last_used_at: new Date().toISOString() })
                .eq('id', selectedServiceAccount.id)
                .then(() => {});

            return selectedServiceAccount.key_value;
        }

        // 3. Filter by tier
        let tierKeys = allKeys;
        if (tier === 'claude') {
            tierKeys = allKeys.filter((k: any) =>
                k.name && k.name.includes('[CLAUDE]'),
            );
        } else if (tier === 'pro') {
            tierKeys = allKeys.filter((k: any) => k.name && k.name.includes('[PRO]'));
        } else {
            tierKeys = allKeys.filter((k: any) => !k.name || !k.name.includes('[PRO]'));
        }

        if (tierKeys.length === 0) {
            if (tier === 'claude') {
                return null;
            }
            if (allKeys.length > 0) {
                tierKeys = allKeys; // Borrow from other tier if empty
            } else {
                return processEnv.API_KEY || null;
            }
        }

        // 4. Filter out disabled or excluded keys
        let validKeys = tierKeys.filter((k: any) => 
            !temporarilyDisabledKeys.has(k.key_value) && 
            !excludedKeys.includes(k.key_value)
        );

        // 5. Desperation mode: If all valid keys are exhausted, try borrowing from the other tier
        if (validKeys.length === 0) {
            console.warn(`[System] All ${tier.toUpperCase()} keys exhausted. Attempting to borrow from other tier...`);
            const otherTierKeys = allKeys.filter((k: any) => !tierKeys.includes(k));
            validKeys = otherTierKeys.filter((k: any) => 
                !temporarilyDisabledKeys.has(k.key_value) && 
                !excludedKeys.includes(k.key_value)
            );
        }

        // 6. Extreme desperation: clear temporary blacklist
        if (validKeys.length === 0) {
            console.warn("[System] ALL keys exhausted across all tiers. Resetting temporary blacklist.");
            temporarilyDisabledKeys.clear();
            validKeys = allKeys; // Use any key available
        }

        // 7. Sort by usage count (Least Recently/Frequently Used)
        validKeys.sort((a: any, b: any) => {
            const statA = keyUsageStats.get(a.key_value) || { usageCount: 0 };
            const statB = keyUsageStats.get(b.key_value) || { usageCount: 0 };
            return statA.usageCount - statB.usageCount;
        });

        // 8. Select the best key
        let selectedKey = validKeys[0];
        const bestStat = keyUsageStats.get(selectedKey.key_value) || { usageCount: 0, resetAt: now + 60000 };

        // 9. If even the best key is at max capacity, we should ideally queue, but here we just pick it and hope for the best (or the retry loop in geminiService will handle it)
        if (bestStat.usageCount >= MAX_REQ_PER_MIN) {
            console.warn(`[System] High Load Warning: Best available key is already at max capacity (${bestStat.usageCount}/${MAX_REQ_PER_MIN}).`);
        }

        // 10. Update stats
        keyUsageStats.set(selectedKey.key_value, {
            usageCount: bestStat.usageCount + 1,
            resetAt: bestStat.resetAt > now ? bestStat.resetAt : now + 60000
        });

        lastUsedKey = selectedKey.key_value;
        supabase.from('api_keys').update({ last_used_at: new Date().toISOString() }).eq('id', selectedKey.id).then(() => {});
        
        return selectedKey.key_value;
    } catch (e) {
        console.error("Key rotation error:", e);
        return processEnv.API_KEY || null;
    }
};

export const saveSystemApiKey = async (key: string, tier: 'flash' | 'pro' | 'claude' = 'claude'): Promise<{success: boolean, error?: string}> => {
    if (!supabase) return { success: false, error: "No Database" };
    try {
        const cleanKey = key.trim();
        const tierTag = tier === 'claude' ? '[CLAUDE]' : tier === 'pro' ? '[PRO]' : '[FLASH]';
        
        // Check if exists
        const { data: existing } = await supabase
            .from('api_keys')
            .select('id, name')
            .eq('key_value', cleanKey)
            .single();

        if (existing) {
             let newName = existing.name || `Claude API Key ${new Date().toISOString()}`;
             if (!newName.includes(tierTag)) {
                 newName = `${tierTag} ${newName.replace(/\[PRO\]|\[FLASH\]/g, '').trim()}`;
             }
             const { error } = await supabase.from('api_keys').update({ status: 'active', name: newName }).eq('id', existing.id);
             if (error) throw error;
        } else {
             const { error } = await supabase.from('api_keys').insert({
                 name: `${tierTag} ${tier === 'claude' ? 'Claude API Key' : 'Service Account'} ` + new Date().toISOString(),
                 key_value: cleanKey,
                 status: 'active'
             });
             if (error) throw error;
        }
        return { success: true };
    } catch (e: any) {
        return { success: false, error: e.message };
    }
};

export const deleteApiKey = async (id: string) => {
    if (!supabase) return;
    await supabase.from('api_keys').delete().eq('id', id);
};

export const getApiKeysList = async () => {
    if (!supabase) return [];
    const { data } = await supabase.from('api_keys').select('*').order('created_at', { ascending: false });
    return data || [];
}

// --- TRANSACTIONS ---

const PENDING_SEPAY_ORDERS_STORAGE_KEY = 'auditionai:pending-sepay-orders';

const buildPaymentReturnUrls = () => {
    const baseUrl = new URL('/topup', window.location.origin);
    const cancelUrl = new URL('/topup', window.location.origin);

    if (shouldUseMobileShell()) {
        baseUrl.searchParams.set('mobile', '1');
        cancelUrl.searchParams.set('mobile', '1');
    }

    return {
        returnUrl: baseUrl.toString(),
        cancelUrl: cancelUrl.toString(),
    };
};

export type TopupGiftcodeOffer = {
    id: string;
    code: string;
    discountPercent: number;
    totalLimit: number;
    usedCount: number;
    remainingCount: number;
    maxPerUser: number;
    userUsedCount?: number;
    remainingPerUser?: number;
    audience: 'all' | 'new_user_first_topup' | 'specific_user' | string;
    expiresAt?: string | null;
    status: 'available' | 'used' | 'reserved' | 'expired' | 'limit_reached' | 'unavailable' | string;
    lastUsedAt?: string | null;
};

const isFirstTopupGiftcodeEligibleProfile = (profile?: Pick<UserProfile, 'createdAt'> | null) => {
    if (!profile?.createdAt) return false;
    const createdAtMs = new Date(profile.createdAt).getTime();
    return Number.isFinite(createdAtMs) && createdAtMs >= FIRST_TOPUP_GIFTCODE_ELIGIBLE_FROM_MS;
};

const canShowTopupGiftcodeAudience = (audience: string, profile?: Pick<UserProfile, 'createdAt'> | null) => {
    if (audience === 'all') return true;
    if (audience === 'new_user_first_topup') return isFirstTopupGiftcodeEligibleProfile(profile);
    return false;
};

export const getCachedTopupGiftcodes = (): TopupGiftcodeOffer[] => {
    if (typeof window === 'undefined') return [];

    try {
        const raw = window.localStorage.getItem(TOPUP_GIFTCODE_CACHE_KEY);
        const parsed = raw ? JSON.parse(raw) : null;
        if (!parsed || !Array.isArray(parsed.rows)) return [];
        if (!Number.isFinite(Number(parsed.cachedAt)) || Date.now() - Number(parsed.cachedAt) > TOPUP_GIFTCODE_CACHE_TTL_MS) {
            return [];
        }

        const cachedProfile = userProfileCache?.expiresAt && userProfileCache.expiresAt > Date.now() ? userProfileCache.value : null;
        return parsed.rows.filter((row: TopupGiftcodeOffer) => {
            const remainingPerUser = Number(row.remainingPerUser ?? row.maxPerUser ?? 1);
            return row.status === 'available' && remainingPerUser > 0 && canShowTopupGiftcodeAudience(String(row.audience || 'all'), cachedProfile);
        });
    } catch {
        return [];
    }
};

const cacheTopupGiftcodes = (rows: TopupGiftcodeOffer[]) => {
    if (typeof window === 'undefined' || rows.length === 0) return;

    const cacheableRows = rows.filter((row) => ['all', 'new_user_first_topup'].includes(String(row.audience || 'all')));
    if (cacheableRows.length === 0) return;

    try {
        window.localStorage.setItem(
            TOPUP_GIFTCODE_CACHE_KEY,
            JSON.stringify({
                cachedAt: Date.now(),
                rows: cacheableRows,
            }),
        );
    } catch {
        // Ignore cache write failures.
    }
};

const removeCachedTopupGiftcode = (code?: string | null) => {
    if (typeof window === 'undefined' || !code) return;

    try {
        const normalizedCode = code.trim().toUpperCase();
        const raw = window.localStorage.getItem(TOPUP_GIFTCODE_CACHE_KEY);
        const parsed = raw ? JSON.parse(raw) : null;
        if (!parsed || !Array.isArray(parsed.rows)) return;

        const rows = parsed.rows.filter((row: TopupGiftcodeOffer) => {
            const rowCode = String(row.code || '').trim().toUpperCase();
            return rowCode !== normalizedCode && String(row.audience || 'all') !== 'new_user_first_topup';
        });

        if (rows.length === 0) {
            window.localStorage.removeItem(TOPUP_GIFTCODE_CACHE_KEY);
            return;
        }

        window.localStorage.setItem(
            TOPUP_GIFTCODE_CACHE_KEY,
            JSON.stringify({
                cachedAt: Date.now(),
                rows,
            }),
        );
    } catch {
        // Ignore cache cleanup failures.
    }
};

const buildRandomTopupGiftcodeSuffix = () => {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
        const bytes = new Uint8Array(8);
        window.crypto.getRandomValues(bytes);
        return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('');
    }
    return Array.from({ length: 8 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join('');
};

const isConcreteGeneratedTopupCode = (code: string) => /^.+-[A-Z0-9]{5,8}$/.test(code.trim().toUpperCase());

const getTopupCampaignKey = (row: any) => {
    const explicitCampaignKey = String(row?.campaign_key || '').trim().toUpperCase();
    if (explicitCampaignKey) return explicitCampaignKey;
    const code = String(row?.code || '').trim().toUpperCase();
    return isConcreteGeneratedTopupCode(code) ? code.replace(/-[A-Z0-9]{5,8}$/, '') : code;
};

const isGeneratedTopupChildRow = (row: any) => {
    const code = String(row?.code || '').trim().toUpperCase();
    return String(row?.code_type || '') === 'topup_discount'
        && row?.auto_generate_per_user !== true
        && isConcreteGeneratedTopupCode(code);
};

export const getTopupGiftcodePreviews = async (): Promise<TopupGiftcodeOffer[]> => {
    if (!supabase) return [];


    const { data, error } = await supabase
        .from('gift_codes')
        .select('id, code, campaign_key, discount_percent, total_limit, used_count, max_per_user, audience, expires_at, is_active, assigned_user_id, auto_generate_per_user, code_type')
        .eq('code_type', 'topup_discount')
        .eq('is_active', true)
        .is('assigned_user_id', null);

    if (error) {
        console.warn('[TopUp] Public giftcode template fallback failed', error);
        return [];
    }

    const now = Date.now();
    const previewRows = (data || [])
        .map((row: any): TopupGiftcodeOffer | null => {
            const prefix = String(row.code || '').trim().toUpperCase();
            const audience = String(row.audience || 'all');
            if (!prefix || audience !== 'all') return null;
            if (isConcreteGeneratedTopupCode(prefix) && row.auto_generate_per_user !== true) return null;

            const expiresAt = row.expires_at || null;
            if (expiresAt && new Date(expiresAt).getTime() < now) return null;

            const totalLimit = Number(row.total_limit || 0);
            const usedCount = Number(row.used_count || 0);
            if (totalLimit > 0 && usedCount >= totalLimit) return null;

            const maxPerUser = Math.max(1, Number(row.max_per_user || 1));
            return {
                id: `local-template:${row.id}:${Date.now()}:${Math.random().toString(36).slice(2)}`,
                code: `${prefix}-${buildRandomTopupGiftcodeSuffix()}`,
                discountPercent: Number(row.discount_percent || 0),
                totalLimit,
                usedCount,
                remainingCount: Math.max(0, totalLimit - usedCount),
                maxPerUser,
                userUsedCount: 0,
                remainingPerUser: maxPerUser,
                audience: row.audience || 'all',
                expiresAt,
                status: 'available',
                lastUsedAt: null,
            };
        })
        .filter(Boolean) as TopupGiftcodeOffer[];

    return previewRows;
};

export const getTopupGiftcodes = async (): Promise<TopupGiftcodeOffer[]> => {
    if (!supabase) return [];

    try {
        const authHeader = await getSessionAuthHeader();
        const response = await fetch('/api/topup-giftcodes', {
            method: 'GET',
            headers: {
                ...authHeader,
            },
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || !payload?.success) {
            throw new Error(payload?.error || 'Không thể tải giftcode nạp tiền.');
        }

        const rows = Array.isArray(payload.giftcodes) ? payload.giftcodes : [];
        if (rows.length > 0) {
            const availableRows = rows.filter((row: TopupGiftcodeOffer) => {
                const remainingPerUser = Number(row.remainingPerUser ?? row.maxPerUser ?? 1);
                return row.status === 'available' && remainingPerUser > 0 && ['all', 'new_user_first_topup'].includes(String(row.audience || 'all'));
            });
            cacheTopupGiftcodes(availableRows);
            return availableRows;
        }
    } catch (error) {
        console.warn('[TopUp] API giftcode list failed', error);
        if (typeof window !== 'undefined') {
            window.localStorage.removeItem(TOPUP_GIFTCODE_CACHE_KEY);
        }
        throw error;
    }

    return [];
};

export const createPaymentLink = async (packageId: string, topupGiftcode?: string): Promise<Transaction> => {
    if (!supabase) throw new Error("No Database");
    const user = await getUserProfile();
    const pkg = (await getPackages()).find(p => p.id === packageId);
    if (!pkg) throw new Error("Invalid package");

    const promo = await getActivePromotion();
    const activeBonusPercent = promo ? promo.bonusPercent : (pkg.bonusPercent || 0);
    const bonus = Math.floor(pkg.vcoin * activeBonusPercent / 100);
    const totalCoins = pkg.vcoin + bonus;

    const providerOrderCode = Date.now();
    const orderCode = `${providerOrderCode}`;
    const analyticsBase = {
        package_id: packageId,
        package_price_vnd: pkg.price,
        package_vcoin: pkg.vcoin,
        bonus_percent: activeBonusPercent,
        total_vcoin: totalCoins,
    };
    trackEvent('topup_checkout_start', analyticsBase);

    // Call Cloud Function to get SePay checkout URL.
    try {
        const { returnUrl, cancelUrl } = buildPaymentReturnUrls();
        const authHeader = await getSessionAuthHeader();
        const res = await fetch('/api/create-topup-payment', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                ...authHeader,
            },
            body: JSON.stringify({
                packageId,
                giftcode: String(topupGiftcode || '').trim().toUpperCase() || undefined,
                returnUrl,
                cancelUrl,
            })
        });
        const paymentData = await res.json();
        const tx = paymentData?.transaction;

        if (!res.ok || !paymentData?.success || !tx?.checkoutUrl) {
            removeCachedTopupGiftcode(topupGiftcode);
            throw new Error(paymentData?.desc || paymentData?.error || 'Failed to create payment checkout URL');
        }

        removeCachedTopupGiftcode(tx.topupGiftcode || topupGiftcode);

        if (typeof window !== 'undefined') {
            try {
                window.sessionStorage.setItem(
                    `auditionai:pending-payment:${tx.order_code || tx.code}`,
                    JSON.stringify({
                        orderCode: tx.order_code || tx.code,
                        amount: tx.amount,
                        originalAmount: tx.originalAmount,
                        discountAmount: tx.discountAmount,
                        topupGiftcode: tx.topupGiftcode,
                        vcoin: tx.vcoin_received,
                        packageName: pkg.name,
                        paymentMethod: tx.paymentMethod,
                    }),
                );
                const rawPendingOrders = window.localStorage.getItem(PENDING_SEPAY_ORDERS_STORAGE_KEY);
                const pendingOrders = rawPendingOrders ? JSON.parse(rawPendingOrders) : [];
                const nextPendingOrders = [
                    ...(Array.isArray(pendingOrders) ? pendingOrders : []),
                    {
                        orderCode: tx.order_code || tx.code,
                        transactionId: tx.id,
                        createdAt: Date.now(),
                        amount: tx.amount,
                        originalAmount: tx.originalAmount,
                        discountAmount: tx.discountAmount,
                        topupGiftcode: tx.topupGiftcode,
                        vcoin: tx.vcoin_received,
                        packageName: pkg.name,
                    },
                ].filter((item, index, all) =>
                    item?.orderCode &&
                    all.findIndex((candidate) => String(candidate?.orderCode) === String(item.orderCode)) === index
                ).slice(-12);
                window.localStorage.setItem(PENDING_SEPAY_ORDERS_STORAGE_KEY, JSON.stringify(nextPendingOrders));
            } catch (storageError) {
                console.warn('Failed to persist pending payment metadata', storageError);
            }
        }
        
        // Update transaction with checkoutUrl if needed, or just return it
        trackEvent('topup_checkout_created', {
            ...analyticsBase,
            payment_method: tx.paymentMethod,
            discount_amount_vnd: tx.discountAmount || 0,
            topup_giftcode: tx.topupGiftcode || null,
        });
        return tx;
    } catch (e) {
        console.warn("Payment gateway generation failed", e);
        trackEvent('topup_checkout_manual_fallback', {
            ...analyticsBase,
            error_message: e instanceof Error ? e.message.slice(0, 120) : 'unknown',
        });
        throw e;
    }
};

const isValidSePayCheckoutActionUrl = (url: string) =>
    /^https:\/\/pay(?:-sandbox)?\.sepay\.vn\//.test(url);

const extractSePayCheckoutFromUrl = (
    checkoutUrl?: string,
): { actionUrl: string; fields: Record<string, string | number> } | null => {
    if (!checkoutUrl) return null;
    try {
        const parsed = new URL(checkoutUrl, typeof window !== 'undefined' ? window.location.origin : 'https://auditionai.io.vn');
        const rawPayload = parsed.searchParams.get('payload');
        if (!rawPayload) return null;
        const base64 = rawPayload.replace(/-/g, '+').replace(/_/g, '/');
        const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
        const binary = atob(padded);
        const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
        const decoded = JSON.parse(new TextDecoder().decode(bytes));
        const actionUrl = String(decoded?.checkoutUrl || '');
        const fields = decoded?.fields;
        if (!isValidSePayCheckoutActionUrl(actionUrl) || !fields || typeof fields !== 'object') {
            return null;
        }
        return { actionUrl, fields };
    } catch {
        return null;
    }
};

export const submitSePayCheckoutDirect = (tx: Pick<Transaction, 'sepayCheckout' | 'checkoutUrl'>): boolean => {
    if (typeof document === 'undefined') return false;

    const directPayload =
        tx.sepayCheckout &&
        isValidSePayCheckoutActionUrl(String(tx.sepayCheckout.actionUrl || '')) &&
        tx.sepayCheckout.fields &&
        typeof tx.sepayCheckout.fields === 'object'
            ? tx.sepayCheckout
            : extractSePayCheckoutFromUrl(tx.checkoutUrl);

    if (!directPayload) return false;

    const form = document.createElement('form');
    form.method = 'POST';
    form.action = directPayload.actionUrl;
    form.style.display = 'none';

    for (const [key, value] of Object.entries(directPayload.fields)) {
        if (value === undefined || value === null) continue;
        const input = document.createElement('input');
        input.type = 'hidden';
        input.name = key;
        input.value = String(value);
        form.appendChild(input);
    }

    document.body.appendChild(form);
    form.submit();
    return true;
};

export const adminApproveTransaction = async (txId: string): Promise<{success: boolean, error?: string}> => {
    if (!supabase) return { success: false, error: "No Database" };
    try {
        const { error } = await supabase.rpc('settle_payment_transaction_by_id', {
            p_transaction_id: txId,
            p_provider_status: 'PAID',
            p_provider_payload: { source: 'admin_manual_approval' }
        });
        if (error) throw error;

        const { error: giftcodeError } = await supabase.rpc('mark_topup_giftcode_applied', {
            p_transaction_id: txId,
        });
        if (giftcodeError && !/mark_topup_giftcode_applied|function|schema|topup_gift_code/i.test(giftcodeError.message || '')) {
            throw giftcodeError;
        }
        
        return { success: true };
    } catch (e: any) {
        return { success: false, error: e.message };
    }
};

export const adminRejectTransaction = async (txId: string): Promise<{success: boolean, error?: string}> => {
     if (!supabase) return { success: false, error: "No Database" };
     try {
        const { error } = await supabase
            .from('payment_transactions')
            .update({ status: 'failed' })
            .eq('id', txId);
        if (error) throw error;

        const { error: giftcodeError } = await supabase.rpc('cancel_topup_giftcode_reservation', {
            p_transaction_id: txId,
        });
        if (giftcodeError && !/cancel_topup_giftcode_reservation|function|schema/i.test(giftcodeError.message || '')) {
            throw giftcodeError;
        }

        return { success: true };
    } catch (e: any) {
        return { success: false, error: e.message };
    }
};

export const adminBulkApproveTransactions = async (txIds: string[]): Promise<{success: boolean, error?: string, count?: number}> => {
    if (!supabase) return { success: false, error: "No Database" };
    try {
        let successCount = 0;
        for (const id of txIds) {
            const res = await adminApproveTransaction(id);
            if (res.success) successCount++;
        }
        return { success: true, count: successCount };
    } catch (e: any) {
        return { success: false, error: e.message };
    }
};

export const adminBulkRejectTransactions = async (txIds: string[]): Promise<{success: boolean, error?: string, count?: number}> => {
    if (!supabase) return { success: false, error: "No Database" };
    try {
        const { error, count } = await supabase
            .from('payment_transactions')
            .update({ status: 'failed' })
            .in('id', txIds);
            
        if (error) throw error;

        for (const id of txIds) {
            const { error: giftcodeError } = await supabase.rpc('cancel_topup_giftcode_reservation', {
                p_transaction_id: id,
            });
            if (giftcodeError && !/cancel_topup_giftcode_reservation|function|schema/i.test(giftcodeError.message || '')) {
                throw giftcodeError;
            }
        }

        return { success: true, count: count || txIds.length };
    } catch (e: any) {
        return { success: false, error: e.message };
    }
};

export const deleteTransaction = async (txId: string): Promise<{success: boolean, error?: string}> => {
    if (!supabase) return { success: false, error: "No Database" };
    try {
        const { error: giftcodeError } = await supabase.rpc('cancel_topup_giftcode_reservation', {
            p_transaction_id: txId,
        });
        if (giftcodeError && !/cancel_topup_giftcode_reservation|function|schema/i.test(giftcodeError.message || '')) {
            throw giftcodeError;
        }

        const { error } = await supabase.from('payment_transactions').delete().eq('id', txId);
        if (error) throw error;
        return { success: true };
    } catch (e: any) {
        return { success: false, error: e.message };
    }
};

export const getUnifiedHistory = async (targetUserId?: string): Promise<HistoryItem[]> => {
    if (!supabase) return [];
    let userId = targetUserId;
    if (!userId) {
        const user = await getUserProfile();
        userId = user.id;
    }
    const sinceIso = new Date(Date.now() - USER_HISTORY_LOOKBACK_DAYS * 24 * 60 * 60 * 1000).toISOString();
    
    // 1. Get Topup History
    const { data: txs } = await supabase
        .from('payment_transactions')
        .select('id, created_at, order_code, vcoin_received, amount_vnd, status, provider_payload')
        .eq('user_id', userId)
        .gte('created_at', sinceIso)
        .order('created_at', { ascending: false })
        .limit(USER_HISTORY_FETCH_LIMIT);

    // 2. Get Usage/Reward Logs
    const { data: logs } = await supabase
        .from('vcoin_transactions')
        .select('id, created_at, amount, type, description, metadata, reference_type, reference_id')
        .eq('user_id', userId)
        .gte('created_at', sinceIso)
        .order('created_at', { ascending: false })
        .limit(USER_HISTORY_FETCH_LIMIT);

    const history: HistoryItem[] = [];

    txs?.forEach((t: any) => {
        history.push({
            id: t.id,
            createdAt: t.created_at,
            description: `Nạp Vcoin (${t.order_code})`,
            vcoinChange: t.vcoin_received,
            amountVnd: t.amount_vnd,
            type: t.status === 'paid' ? 'topup' : 'pending_topup',
            status: t.status === 'paid' ? 'success' : t.status === 'pending' ? 'pending' : 'failed',
            code: t.order_code,
            referenceType: 'payment_transaction',
            referenceId: t.id,
            topupGiftcode: t.provider_payload?.topup_giftcode || null,
            discountAmount: Number(t.provider_payload?.discount_amount_vnd || 0),
            originalAmount: Number(t.provider_payload?.original_amount_vnd || t.amount_vnd || 0)
        });
    });

    logs?.forEach((l: any) => {
        // Top-up logs are already represented by payment_transactions.
        // Showing both creates duplicate successful top-up rows in the Vcoin history.
        if (String(l.type || '').toLowerCase() === 'topup') {
            return;
        }

        history.push({
            id: l.id,
            createdAt: l.created_at,
            description: l.description || l.reason || l.note || l.action || l.details || 'Giao dịch hệ thống',
            vcoinChange: l.amount, // Amount is already signed (negative for usage)
            type: l.type || 'usage', // Fallback to usage if type is missing (for legacy logs)
            status: 'success',
            referenceType: l.reference_type || null,
            referenceId: l.reference_id || l.metadata?.generated_image_id || null,
        });
    });

    return history.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
};

export const getUserTotalPaidTopupVnd = async (targetUserId?: string): Promise<number> => {
    if (!supabase) return 0;
    let userId = targetUserId;
    if (!userId) {
        const user = await getUserProfile();
        userId = user.id;
    }
    if (!userId) return 0;

    let total = 0;
    const pageSize = 1000;
    let from = 0;

    while (true) {
        const { data, error } = await supabase
            .from('payment_transactions')
            .select('amount_vnd')
            .eq('user_id', userId)
            .eq('status', 'paid')
            .range(from, from + pageSize - 1);

        if (error) {
            console.warn('[economyService] Failed to sum paid topup transactions:', error);
            break;
        }
        if (!data || data.length === 0) break;

        for (const row of data) {
            total += Number(row.amount_vnd || 0);
        }

        if (data.length < pageSize) break;
        from += pageSize;
    }

    return total;
};

export const getAdminUserHistory = async (targetUserId: string): Promise<HistoryItem[]> => {
    if (!targetUserId) return [];

    const authHeader = await getSessionAuthHeader();
    const response = await fetch(`/api/admin-user-history?userId=${encodeURIComponent(targetUserId)}`, {
        method: 'GET',
        headers: authHeader,
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw new Error(payload?.error || 'Khong the tai lich su nguoi dung');
    }

    return Array.isArray(payload?.history) ? payload.history : [];
};

const EMPTY_ADMIN_QUEUE_SUMMARY: AdminQueueSummary = {
    total: 0,
    queued: 0,
    processing: 0,
    completed: 0,
    failed: 0,
    overduePolls: 0,
    untouchedQueued: 0,
    stalledPreDispatch: 0,
};

const normalizeAdminQueueSummary = (value: Partial<AdminQueueSummary> | null | undefined): AdminQueueSummary => ({
    total: Number(value?.total || 0),
    queued: Number(value?.queued || 0),
    processing: Number(value?.processing || 0),
    completed: Number(value?.completed || 0),
    failed: Number(value?.failed || 0),
    overduePolls: Number(value?.overduePolls || 0),
    untouchedQueued: Number(value?.untouchedQueued || 0),
    stalledPreDispatch: Number(value?.stalledPreDispatch || 0),
});

export const getAdminQueueJobs = async (params?: {
    search?: string;
    email?: string;
    userId?: string;
    status?: 'all' | 'queued' | 'processing' | 'completed' | 'failed' | 'rescuing';
    assetType?: 'all' | 'image' | 'video';
    timeScope?: 'today' | 'all';
    stage?: string;
    stuckOnly?: boolean;
    limit?: number;
}): Promise<{ jobs: AdminQueueJob[]; summary: AdminQueueSummary }> => {
    const authHeader = await getSessionAuthHeader();
    const search = new URLSearchParams();

    if (params?.search) search.set('search', params.search);
    if (params?.email) search.set('email', params.email);
    if (params?.userId) search.set('userId', params.userId);
    if (params?.status) search.set('status', params.status);
    if (params?.assetType) search.set('assetType', params.assetType);
    if (params?.timeScope) search.set('timeScope', params.timeScope);
    if (params?.stage) search.set('stage', params.stage);
    if (typeof params?.stuckOnly === 'boolean') search.set('stuckOnly', String(params.stuckOnly));
    if (typeof params?.limit === 'number') search.set('limit', String(params.limit));

    const response = await fetch(`/api/admin-queue-jobs?${search.toString()}`, {
        method: 'GET',
        headers: authHeader,
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw new Error(payload?.error || 'Khong the tai queue jobs');
    }

    return {
        jobs: Array.isArray(payload?.jobs) ? payload.jobs : [],
        summary: normalizeAdminQueueSummary(payload?.summary || EMPTY_ADMIN_QUEUE_SUMMARY),
    };
};

export const getAdminQueueHealthReport = async (): Promise<AdminQueueHealthReport> => {
    const authHeader = await getSessionAuthHeader();
    const response = await fetch('/api/admin-queue-health-report', {
        method: 'GET',
        headers: authHeader,
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw new Error(payload?.error || 'Khong the tai queue health report');
    }

    return payload as AdminQueueHealthReport;
};

export const runAdminQueueReconcile = async () => {
    const authHeader = await getSessionAuthHeader();
    const response = await fetch('/api/queue-reconcile', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            ...authHeader,
        },
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw new Error(payload?.error || 'Khong the reconcile queue');
    }

    return payload;
};

export const forceRescueFailedQueueJobs = async (params?: {
    server?: string;
    assetType?: 'image' | 'video' | 'all';
    lookbackHours?: number;
    limit?: number;
    jobId?: string;
    idPrefix?: string;
}): Promise<AdminQueueRescueResult> => {
    const authHeader = await getSessionAuthHeader();
    const response = await fetch('/api/force-rescue-failed-jobs', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            ...authHeader,
        },
        body: JSON.stringify({
            lookbackHours: params?.lookbackHours ?? 168,
            limit: params?.limit ?? 50,
            server: params?.server,
            assetType: params?.assetType ?? 'all',
            jobId: params?.jobId,
            idPrefix: params?.idPrefix,
        }),
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw new Error(payload?.error || 'Khong the rescue failed queue jobs');
    }

    return payload as AdminQueueRescueResult;
};

export const getAdminQueueJobDetail = async (jobId: string): Promise<AdminQueueJobDetail> => {
    const authHeader = await getSessionAuthHeader();
    const response = await fetch(`/api/admin-queue-job-detail?jobId=${encodeURIComponent(jobId)}`, {
        method: 'GET',
        headers: authHeader,
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw new Error(payload?.error || 'Khong the tai chi tiet queue job');
    }

    return payload as AdminQueueJobDetail;
};

export const updateAdminQueueJobNote = async (jobId: string, customNote: string) => {
    const authHeader = await getSessionAuthHeader();
    const response = await fetch('/api/admin-update-queue-job-note', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            ...authHeader,
        },
        body: JSON.stringify({ jobId, customNote }),
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw new Error(payload?.error || 'Không thể cập nhật ghi chú queue job');
    }

    return payload as { success: boolean; jobId: string; customNote: string; errorMessage: string };
};

export const stopAdminQueueJob = async (jobId: string) => {
    const authHeader = await getSessionAuthHeader();
    const response = await fetch('/api/admin-stop-queue-job', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            ...authHeader,
        },
        body: JSON.stringify({ jobId }),
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw new Error(payload?.error || 'Khong the dung queue job');
    }

    return payload as { success: boolean; refunded?: boolean; jobId?: string; providerJobId?: string | null; providerCancelRequested?: boolean };
};

export type AdminQueueRetryProvider = 'tst' | 'gpti2';

export type AdminQueueRetryResult = {
    success: boolean;
    reused: boolean;
    sourceJobId: string;
    retryJobId: string;
    status: string;
    queuePosition?: number;
    provider: AdminQueueRetryProvider;
    costVcoin: number;
};

export const retryAdminQueueJob = async (
    jobId: string,
    provider: AdminQueueRetryProvider,
): Promise<AdminQueueRetryResult> => {
    const authHeader = await getSessionAuthHeader();
    const response = await fetch('/api/admin-retry-queue-job', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            ...authHeader,
        },
        body: JSON.stringify({ jobId, provider }),
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw new Error(payload?.error || 'Không thể chạy lại queue job');
    }

    return payload as AdminQueueRetryResult;
};

export type AdminR2CleanupResult = {
    success: boolean;
    dryRun: boolean;
    range: {
        startDate?: string;
        endDate?: string;
        startIso?: string;
        endExclusiveIso?: string;
    };
    options: {
        includePublic: boolean;
        includeOrphanR2: boolean;
        prefix: string;
    };
    limits: {
        maxDbRows: number;
        maxR2Objects: number;
    };
    matched: {
        dbRows: number;
        dbR2Objects: number;
        orphanR2Objects: number;
        totalR2Objects: number;
        r2Scanned: number;
    };
    deleted: {
        dbRows: number;
        r2Objects: number;
    };
    samples?: {
        dbRows?: Array<{
            id: string;
            createdAt?: string;
            isPublic?: boolean;
            status?: string;
            assetType?: string;
            toolName?: string;
            r2Key?: string | null;
        }>;
        r2Objects?: Array<{
            key: string;
            lastModified?: string;
            size?: number;
        }>;
    };
};

export const runAdminR2Cleanup = async (params: {
    startDate: string;
    endDate: string;
    dryRun?: boolean;
    includePublic?: boolean;
    includeOrphanR2?: boolean;
    prefix?: string;
}): Promise<AdminR2CleanupResult> => {
    const authHeader = await getSessionAuthHeader();
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 20_000);
    let response: Response;

    try {
        response = await fetch('/api/admin-r2-cleanup', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                ...authHeader,
            },
            signal: controller.signal,
            body: JSON.stringify({
                startDate: params.startDate,
                endDate: params.endDate,
                dryRun: params.dryRun !== false,
                includePublic: params.includePublic === true,
                includeOrphanR2: params.includeOrphanR2 === true,
                prefix: params.prefix || '',
            }),
        });
    } catch (error: any) {
        if (error?.name === 'AbortError') {
            throw new Error('Preview/xoa R2 qua lau. Hay tat quet file mo coi hoac nhap prefix nho hon.');
        }
        throw error;
    } finally {
        window.clearTimeout(timeoutId);
    }

    const responseText = await response.text();
    const payload = responseText
        ? (() => {
            try {
                return JSON.parse(responseText);
            } catch {
                return { error: responseText.slice(0, 180) };
            }
        })()
        : {};
    if (!response.ok) {
        throw new Error(payload?.error || `Khong the don R2 theo khoang ngay (${response.status})`);
    }

    return payload as AdminR2CleanupResult;
};

// --- MAINTENANCE MODE ---

export const getMaintenanceMode = async (options?: { force?: boolean }) => {
    if (!supabase) return DEFAULT_MAINTENANCE_MODE;

    if (!options?.force && maintenanceModeCache && maintenanceModeCache.expiresAt > Date.now()) {
        return maintenanceModeCache.value;
    }

    if (!options?.force && maintenanceModePromise) {
        return maintenanceModePromise;
    }

    maintenanceModePromise = (async () => {
        try {
            const { data, error } = await supabase.from('system_settings').select('value').eq('key', 'maintenance_mode').maybeSingle();
            if (error) throw error;

            if (data?.value) {
                const parsedValue = parseSettingValue(data.value, DEFAULT_MAINTENANCE_MODE);
                return setSharedMaintenanceMode({
                    isActive: !!parsedValue.isActive,
                    message: parsedValue.message || DEFAULT_MAINTENANCE_MODE.message
                });
            }

            return setSharedMaintenanceMode(DEFAULT_MAINTENANCE_MODE);
        } catch (e) {
            console.error("Get Maintenance Mode Error", e);
            return setSharedMaintenanceMode(DEFAULT_MAINTENANCE_MODE);
        }
    })();

    try {
        return await maintenanceModePromise;
    } finally {
        maintenanceModePromise = null;
    }
};

export const subscribeMaintenanceMode = (
    subscriber: (value: MaintenanceModeState) => void,
    options?: { immediate?: boolean; fetchImmediately?: boolean }
) => {
    maintenanceModeSubscribers.add(subscriber);

    if (options?.immediate !== false) {
        subscriber(maintenanceModeCache?.value || DEFAULT_MAINTENANCE_MODE);
    }

    ensureMaintenanceModePolling();
    if (options?.fetchImmediately !== false) {
        void getMaintenanceMode();
    }

    return () => {
        maintenanceModeSubscribers.delete(subscriber);
        if (maintenanceModeSubscribers.size === 0) {
            stopMaintenanceModePolling();
        }
    };
};

export const saveMaintenanceMode = async (isActive: boolean, message: string) => {
    if (!supabase) return { success: false, error: "No Database" };
    try {
        const { data, error } = await supabase.from('system_settings').upsert(
            { key: 'maintenance_mode', value: { isActive, message } },
            { onConflict: 'key' }
        ).select();

        if (error) throw error;
        setSharedMaintenanceMode({ isActive, message: message || DEFAULT_MAINTENANCE_MODE.message });
        return { success: true };
    } catch (e) {
        console.error("Save Maintenance Mode Error", e);
        return { success: false, error: e };
    }
};

// --- FEATURE MAINTENANCE ---

const normalizeFeatureMaintenanceConfig = (value: any): FeatureMaintenanceConfig => {
    const disabledFeatureIds = Array.isArray(value?.disabledFeatureIds)
        ? value.disabledFeatureIds
            .map((entry: any) => String(entry || '').trim())
            .filter(Boolean)
        : [];

    return {
        disabledFeatureIds: Array.from(new Set(disabledFeatureIds)),
        message: String(value?.message || DEFAULT_FEATURE_MAINTENANCE_CONFIG.message || '').trim() || DEFAULT_FEATURE_MAINTENANCE_CONFIG.message,
        updatedAt: typeof value?.updatedAt === 'string' ? value.updatedAt : undefined,
    };
};

export const getFeatureMaintenanceConfig = async (options?: { force?: boolean }): Promise<FeatureMaintenanceConfig> => {
    if (!supabase) return DEFAULT_FEATURE_MAINTENANCE_CONFIG;
    if (!options?.force && featureMaintenanceCache && featureMaintenanceCache.expiresAt > Date.now()) {
        return featureMaintenanceCache.value;
    }

    try {
        const { data, error } = await supabase
            .from('system_settings')
            .select('value')
            .eq('key', 'feature_maintenance')
            .maybeSingle();
        if (error) throw error;

        const normalized = normalizeFeatureMaintenanceConfig(data?.value);
        featureMaintenanceCache = {
            value: normalized,
            expiresAt: Date.now() + MAINTENANCE_MODE_CACHE_TTL_MS,
        };
        return normalized;
    } catch (e) {
        console.error("Get Feature Maintenance Config Error", e);
        return DEFAULT_FEATURE_MAINTENANCE_CONFIG;
    }
};

export const saveFeatureMaintenanceConfig = async (config: FeatureMaintenanceConfig) => {
    if (!supabase) return { success: false, error: "No Database" };
    try {
        const normalized = normalizeFeatureMaintenanceConfig(config);
        const payload: FeatureMaintenanceConfig = {
            ...normalized,
            updatedAt: new Date().toISOString(),
        };
        const { error } = await supabase.from('system_settings').upsert(
            { key: 'feature_maintenance', value: payload },
            { onConflict: 'key' }
        );

        if (error) throw error;
        featureMaintenanceCache = {
            value: payload,
            expiresAt: Date.now() + MAINTENANCE_MODE_CACHE_TTL_MS,
        };
        return { success: true };
    } catch (e: any) {
        console.error("Save Feature Maintenance Config Error", e);
        return { success: false, error: e?.message || e };
    }
};

export const getGenerationProviderConfig = async (): Promise<GenerationProviderConfig> => {
    if (!supabase) return DEFAULT_GENERATION_PROVIDER_CONFIG;
    try {
        const { data, error } = await supabase
            .from('system_settings')
            .select('value')
            .eq('key', 'generation_provider_mode')
            .maybeSingle();
        if (error) throw error;
        const providerByModel = Object.fromEntries(
            Object.entries(data?.value?.providerByModel || {})
                .map(([modelId, provider]) => [
                    String(modelId || '').trim().toLowerCase(),
                    provider === 'gpti2' ? 'gpti2' : provider === 'maxh3' ? 'maxh3' : provider === 'tst' ? 'tst' : null,
                ])
                .filter(([modelId, provider]) => Boolean(modelId && provider)),
        ) as Record<string, GenerationProviderMode>;
        const providerByFeature = Object.fromEntries(
            Object.entries(data?.value?.providerByFeature || {})
                .map(([featureKey, provider]) => [
                    String(featureKey || '').trim().toLowerCase(),
                    provider === 'gpti2' ? 'gpti2' : provider === 'maxh3' ? 'maxh3' : provider === 'tst' ? 'tst' : null,
                ])
                .filter(([featureKey, provider]) => Boolean(featureKey && provider)),
        ) as Record<string, GenerationProviderMode>;
        const allowedModelsByFeature = Object.fromEntries(
            Object.entries(data?.value?.allowedModelsByFeature || {})
                .map(([featureKey, modelIds]) => [
                    String(featureKey || '').trim().toLowerCase(),
                    Array.from(new Set(
                        (Array.isArray(modelIds) ? modelIds : [])
                            .map((modelId) => String(modelId || '').trim().toLowerCase())
                            .filter(Boolean),
                    )),
                ])
                .filter(([featureKey]) => Boolean(featureKey)),
        ) as Record<string, string[]>;
        const normalizePriority = (value: unknown) => Array.from(new Set((Array.isArray(value) ? value : []).map((provider) => provider === 'gpti2' || provider === 'tst' || provider === 'maxh3' ? provider : null).filter(Boolean))) as GenerationProviderMode[];
        const providerPriorityByFeature = Object.fromEntries(Object.entries(data?.value?.providerPriorityByFeature || {}).map(([key, value]) => [String(key).trim().toLowerCase(), normalizePriority(value)]).filter(([, value]) => (value as GenerationProviderMode[]).length)) as Record<string, GenerationProviderMode[]>;
        const providerPriorityByModel = Object.fromEntries(Object.entries(data?.value?.providerPriorityByModel || {}).map(([key, value]) => [String(key).trim().toLowerCase(), normalizePriority(value)]).filter(([, value]) => (value as GenerationProviderMode[]).length)) as Record<string, GenerationProviderMode[]>;
        const normalizeDefaultModelId = canonicalGenerationModelId;
        const defaultModelByFeature = Object.fromEntries(Object.entries(data?.value?.defaultModelByFeature || {}).map(([key, value]) => {
            const item = value && typeof value === 'object' ? value as Record<string, unknown> : {};
            return [String(key).trim().toLowerCase(), {
                desktop: normalizeDefaultModelId(item.desktop) || undefined,
                mobile: normalizeDefaultModelId(item.mobile) || undefined,
            }];
        })) as Record<string, { desktop?: string; mobile?: string }>;
        const visibleVideoInterfaces = Array.isArray(data?.value?.visibleVideoInterfaces)
            ? (data.value.visibleVideoInterfaces as unknown[]).filter((v): v is 'tst' | 'maxh3' => v === 'tst' || v === 'maxh3')
            : [];
        return {
            provider: data?.value?.provider === 'gpti2' ? 'gpti2' : 'tst',
            providerByModel,
            providerByFeature,
            allowedModelsByFeature,
            smartFallbackEnabled: data?.value?.smartFallbackEnabled !== false,
            providerPriorityByFeature,
            providerPriorityByModel,
            defaultModelByFeature,
            visibleVideoInterfaces: visibleVideoInterfaces.length > 0 ? Array.from(new Set(visibleVideoInterfaces)) : ['tst', 'maxh3'],
            updatedAt: typeof data?.value?.updatedAt === 'string' ? data.value.updatedAt : undefined,
        };
    } catch (e) {
        console.error('Get Generation Provider Config Error', e);
        return DEFAULT_GENERATION_PROVIDER_CONFIG;
    }
};

export const saveGenerationProviderConfig = async (
    config: GenerationProviderConfig | GenerationProviderMode,
) => {
    if (!supabase) return { success: false, error: 'No Database' };
    try {
        const input = typeof config === 'string'
            ? { provider: config, providerByModel: {}, providerByFeature: {}, allowedModelsByFeature: {}, smartFallbackEnabled: true }
            : config;
        const providerByModel = Object.fromEntries(
            Object.entries(input.providerByModel || {})
                .map(([modelId, provider]) => [
                    String(modelId || '').trim().toLowerCase(),
                    provider === 'gpti2' ? 'gpti2' : provider === 'maxh3' ? 'maxh3' : provider === 'tst' ? 'tst' : null,
                ])
                .filter(([modelId, provider]) => Boolean(modelId && provider)),
        ) as Record<string, GenerationProviderMode>;
        const providerByFeature = Object.fromEntries(
            Object.entries(input.providerByFeature || {})
                .map(([featureKey, provider]) => [
                    String(featureKey || '').trim().toLowerCase(),
                    provider === 'gpti2' ? 'gpti2' : provider === 'maxh3' ? 'maxh3' : provider === 'tst' ? 'tst' : null,
                ])
                .filter(([featureKey, provider]) => Boolean(featureKey && provider)),
        ) as Record<string, GenerationProviderMode>;
        const allowedModelsByFeature = Object.fromEntries(
            Object.entries(input.allowedModelsByFeature || {})
                .map(([featureKey, modelIds]) => [
                    String(featureKey || '').trim().toLowerCase(),
                    Array.from(new Set(
                        (Array.isArray(modelIds) ? modelIds : [])
                            .map((modelId) => String(modelId || '').trim().toLowerCase())
                            .filter(Boolean),
                    )),
                ])
                .filter(([featureKey]) => Boolean(featureKey)),
        ) as Record<string, string[]>;
        const normalizeDefaultModelId = canonicalGenerationModelId;
        const defaultModelByFeature = Object.fromEntries(Object.entries(input.defaultModelByFeature || {}).map(([key, value]) => [
            String(key).trim().toLowerCase(),
            {
                desktop: normalizeDefaultModelId(value?.desktop) || undefined,
                mobile: normalizeDefaultModelId(value?.mobile) || undefined,
            },
        ]));
        const visibleVideoInterfaces = Array.isArray((input as GenerationProviderConfig).visibleVideoInterfaces)
            ? ((input as GenerationProviderConfig).visibleVideoInterfaces || []).filter((v): v is 'tst' | 'maxh3' => v === 'tst' || v === 'maxh3')
            : [];
        const payload: GenerationProviderConfig = {
            provider: input.provider === 'gpti2' ? 'gpti2' : 'tst',
            providerByModel,
            providerByFeature,
            allowedModelsByFeature,
            smartFallbackEnabled: input.smartFallbackEnabled !== false,
            providerPriorityByFeature: input.providerPriorityByFeature || {},
            providerPriorityByModel: input.providerPriorityByModel || {},
            defaultModelByFeature,
            visibleVideoInterfaces: visibleVideoInterfaces.length > 0 ? Array.from(new Set(visibleVideoInterfaces)) : ['tst', 'maxh3'],
            updatedAt: new Date().toISOString(),
        };
        const { error } = await supabase.from('system_settings').upsert(
            { key: 'generation_provider_mode', value: payload },
            { onConflict: 'key' },
        );
        if (error) throw error;
        return { success: true, config: payload };
    } catch (e: any) {
        console.error('Save Generation Provider Config Error', e);
        return { success: false, error: e?.message || e };
    }
};

export const isFeatureInMaintenance = (config: FeatureMaintenanceConfig | null | undefined, featureId?: string | null) => {
    if (!featureId) return false;
    return !!config?.disabledFeatureIds?.includes(featureId);
};

// --- PAYMENT GATEWAY ---

const normalizePaymentGateway = (value: any): PaymentGateway => {
    return 'sepay';
};

export const getPaymentGatewayConfig = async (): Promise<PaymentGatewayConfig> => {
    if (!supabase) return DEFAULT_PAYMENT_GATEWAY_CONFIG;
    try {
        const { data, error } = await supabase
            .from('system_settings')
            .select('value')
            .eq('key', 'payment_gateway')
            .maybeSingle();
        if (error) throw error;

        return {
            gateway: normalizePaymentGateway(data?.value),
        };
    } catch (e) {
        console.error("Get Payment Gateway Config Error", e);
        return DEFAULT_PAYMENT_GATEWAY_CONFIG;
    }
};

export const savePaymentGatewayConfig = async (gateway: PaymentGateway) => {
    if (!supabase) return { success: false, error: "No Database" };
    try {
        const { error } = await supabase.from('system_settings').upsert(
            {
                key: 'payment_gateway',
                value: {
                    gateway: 'sepay',
                    updatedAt: new Date().toISOString(),
                },
            },
            { onConflict: 'key' },
        );

        if (error) throw error;
        return { success: true };
    } catch (e: any) {
        console.error("Save Payment Gateway Config Error", e);
        return { success: false, error: e?.message || e };
    }
};

// --- SYSTEM ANNOUNCEMENT ---

const normalizeSystemAnnouncement = (value: any): SystemAnnouncementConfig => {
    const variant = String(value?.variant || '').toLowerCase();
    return {
        isActive: !!value?.isActive,
        title: String(value?.title || DEFAULT_SYSTEM_ANNOUNCEMENT_CONFIG.title).trim() || DEFAULT_SYSTEM_ANNOUNCEMENT_CONFIG.title,
        message: String(value?.message || DEFAULT_SYSTEM_ANNOUNCEMENT_CONFIG.message).trim() || DEFAULT_SYSTEM_ANNOUNCEMENT_CONFIG.message,
        variant: variant === 'promo' || variant === 'warning' ? variant : 'info',
        imageUrl: typeof value?.imageUrl === 'string' && value.imageUrl.trim() ? value.imageUrl.trim() : undefined,
        ctaLabel: typeof value?.ctaLabel === 'string' && value.ctaLabel.trim() ? value.ctaLabel.trim() : undefined,
        ctaTarget: typeof value?.ctaTarget === 'string' && value.ctaTarget.trim() ? value.ctaTarget.trim() : undefined,
        updatedAt: typeof value?.updatedAt === 'string' ? value.updatedAt : undefined,
    };
};

export const getSystemAnnouncementConfig = async (options?: { force?: boolean }): Promise<SystemAnnouncementConfig> => {
    if (!supabase) return DEFAULT_SYSTEM_ANNOUNCEMENT_CONFIG;
    if (!options?.force && systemAnnouncementCache && systemAnnouncementCache.expiresAt > Date.now()) {
        return systemAnnouncementCache.value;
    }

    try {
        const { data, error } = await supabase
            .from('system_settings')
            .select('value')
            .eq('key', 'system_announcement')
            .maybeSingle();
        if (error) throw error;

        const normalized = normalizeSystemAnnouncement(data?.value);
        systemAnnouncementCache = {
            value: normalized,
            expiresAt: Date.now() + MAINTENANCE_MODE_CACHE_TTL_MS,
        };
        return normalized;
    } catch (e) {
        console.error("Get System Announcement Config Error", e);
        return DEFAULT_SYSTEM_ANNOUNCEMENT_CONFIG;
    }
};

export const getStartupSettings = async (options?: { force?: boolean }): Promise<StartupSettings> => {
    const now = Date.now();
    const hasFreshCaches = (
        (maintenanceModeCache?.expiresAt || 0) > now
        && (featureMaintenanceCache?.expiresAt || 0) > now
        && (systemAnnouncementCache?.expiresAt || 0) > now
    );

    if (!options?.force && hasFreshCaches) {
        return {
            maintenanceMode: maintenanceModeCache!.value,
            featureMaintenance: featureMaintenanceCache!.value,
            systemAnnouncement: systemAnnouncementCache!.value,
        };
    }

    if (!supabase) {
        return {
            maintenanceMode: DEFAULT_MAINTENANCE_MODE,
            featureMaintenance: DEFAULT_FEATURE_MAINTENANCE_CONFIG,
            systemAnnouncement: DEFAULT_SYSTEM_ANNOUNCEMENT_CONFIG,
        };
    }

    if (!options?.force && startupSettingsPromise) {
        return startupSettingsPromise;
    }

    startupSettingsPromise = (async () => {
        try {
            const { data, error } = await supabase
                .from('system_settings')
                .select('key,value')
                .in('key', ['maintenance_mode', 'feature_maintenance', 'system_announcement']);
            if (error) throw error;

            const settings = new Map((data || []).map((row: any) => [String(row.key), row.value]));
            const maintenanceValue = parseSettingValue(settings.get('maintenance_mode'), DEFAULT_MAINTENANCE_MODE);
            const maintenanceMode = setSharedMaintenanceMode({
                isActive: !!maintenanceValue?.isActive,
                message: maintenanceValue?.message || DEFAULT_MAINTENANCE_MODE.message,
            });
            const featureMaintenance = normalizeFeatureMaintenanceConfig(settings.get('feature_maintenance'));
            const systemAnnouncement = normalizeSystemAnnouncement(settings.get('system_announcement'));
            const expiresAt = Date.now() + MAINTENANCE_MODE_CACHE_TTL_MS;

            featureMaintenanceCache = { value: featureMaintenance, expiresAt };
            systemAnnouncementCache = { value: systemAnnouncement, expiresAt };

            return { maintenanceMode, featureMaintenance, systemAnnouncement };
        } catch (e) {
            console.error("Get Startup Settings Error", e);
            const maintenanceMode = setSharedMaintenanceMode(DEFAULT_MAINTENANCE_MODE);
            featureMaintenanceCache = {
                value: DEFAULT_FEATURE_MAINTENANCE_CONFIG,
                expiresAt: Date.now() + MAINTENANCE_MODE_CACHE_TTL_MS,
            };
            systemAnnouncementCache = {
                value: DEFAULT_SYSTEM_ANNOUNCEMENT_CONFIG,
                expiresAt: Date.now() + MAINTENANCE_MODE_CACHE_TTL_MS,
            };
            return {
                maintenanceMode,
                featureMaintenance: DEFAULT_FEATURE_MAINTENANCE_CONFIG,
                systemAnnouncement: DEFAULT_SYSTEM_ANNOUNCEMENT_CONFIG,
            };
        }
    })();

    try {
        return await startupSettingsPromise;
    } finally {
        startupSettingsPromise = null;
    }
};

export const saveSystemAnnouncementConfig = async (config: SystemAnnouncementConfig) => {
    if (!supabase) return { success: false, error: "No Database" };
    try {
        const normalizedConfig = normalizeSystemAnnouncement(config);
        const payload: SystemAnnouncementConfig = {
            ...normalizedConfig,
            updatedAt: new Date().toISOString(),
        };
        const { error } = await supabase.from('system_settings').upsert(
            {
                key: 'system_announcement',
                value: payload,
            },
            { onConflict: 'key' },
        );

        if (error) throw error;
        systemAnnouncementCache = {
            value: payload,
            expiresAt: Date.now() + MAINTENANCE_MODE_CACHE_TTL_MS,
        };
        return { success: true };
    } catch (e: any) {
        console.error("Save System Announcement Config Error", e);
        return { success: false, error: e?.message || e };
    }
};

// --- APP TOURS ---

const normalizeTourPlacement = (value: any): AppTourPlacement => {
    const placement = String(value || '').toLowerCase();
    return placement === 'top' || placement === 'right' || placement === 'bottom' || placement === 'left' ? placement : 'auto';
};

const normalizeAppTourStep = (value: any, index: number): AppTourStep => ({
    id: String(value?.id || `step_${Date.now()}_${index}`).trim(),
    targetId: String(value?.targetId || '').trim(),
    title: String(value?.title || 'HÆ°á»›ng dáº«n').trim() || 'HÆ°á»›ng dáº«n',
    description: String(value?.description || '').trim(),
    placement: normalizeTourPlacement(value?.placement),
    order: Number.isFinite(Number(value?.order)) ? Number(value.order) : index + 1,
    isActive: value?.isActive !== false,
});

const normalizeAppTour = (value: any, index: number): AppTourDefinition => {
    const surface = String(value?.surface || '').toLowerCase() === 'mobile' ? 'mobile' : 'desktop';
    const steps = Array.isArray(value?.steps)
        ? value.steps
            .map(normalizeAppTourStep)
            .filter((step: AppTourStep) => step.targetId && step.title)
            .sort((left: AppTourStep, right: AppTourStep) => (left.order || 0) - (right.order || 0))
        : [];

    return {
        id: String(value?.id || `tour_${surface}_${index + 1}`).trim(),
        title: String(value?.title || 'HÆ°á»›ng dáº«n á»©ng dá»¥ng').trim() || 'HÆ°á»›ng dáº«n á»©ng dá»¥ng',
        surface,
        screen: String(value?.screen || 'global').trim() || 'global',
        featureId: String(value?.featureId || '').trim() || undefined,
        isActive: value?.isActive !== false,
        steps,
    };
};

const normalizeAppToursConfig = (value: any): AppToursConfig => {
    const frequency = String(value?.showFrequency || '').toLowerCase();
    const showFrequency = frequency === 'once' || frequency === 'always' ? frequency : 'daily';
    const sourceTours = Array.isArray(value?.tours) ? value.tours : DEFAULT_APP_TOURS_CONFIG.tours;
    const tours = sourceTours
        .map(normalizeAppTour)
        .filter((tour: AppTourDefinition) => tour.id && tour.steps.length > 0);

    return {
        isActive: value?.isActive !== false,
        showFrequency,
        tours,
        updatedAt: typeof value?.updatedAt === 'string' ? value.updatedAt : undefined,
        contentVersion: Number(value?.contentVersion) || undefined,
    };
};

export const getAppToursConfig = async (): Promise<AppToursConfig> => {
    if (!supabase) return DEFAULT_APP_TOURS_CONFIG;
    try {
        const { data, error } = await supabase
            .from('system_settings')
            .select('value')
            .eq('key', 'app_tours')
            .maybeSingle();
        if (error) throw error;

        const storedValue = data?.value;
        if (!storedValue || Number(storedValue?.contentVersion) < DEFAULT_APP_TOURS_CONFIG.contentVersion!) {
            return DEFAULT_APP_TOURS_CONFIG;
        }

        return normalizeAppToursConfig(storedValue);
    } catch (e) {
        console.error("Get App Tours Config Error", e);
        return DEFAULT_APP_TOURS_CONFIG;
    }
};

export const saveAppToursConfig = async (config: AppToursConfig) => {
    if (!supabase) return { success: false, error: "No Database" };
    try {
        const normalizedConfig = normalizeAppToursConfig(config);
        const payload = {
            ...normalizedConfig,
            contentVersion: DEFAULT_APP_TOURS_CONFIG.contentVersion,
            updatedAt: new Date().toISOString(),
        };

        const { data: existing, error: readError } = await supabase
            .from('system_settings')
            .select('key')
            .eq('key', 'app_tours')
            .maybeSingle();
        if (readError) throw readError;

        if (existing?.key) {
            const { error: updateError } = await supabase
                .from('system_settings')
                .update({ value: payload })
                .eq('key', 'app_tours');
            if (updateError) throw updateError;
        } else {
            const { error: insertError } = await supabase
                .from('system_settings')
                .insert({ key: 'app_tours', value: payload });

            if (insertError) {
                if (insertError.code === '23505') {
                    const { error: retryUpdateError } = await supabase
                        .from('system_settings')
                        .update({ value: payload })
                        .eq('key', 'app_tours');
                    if (retryUpdateError) throw retryUpdateError;
                } else {
                    throw insertError;
                }
            }
        }

        const { data: savedRow, error: verifyError } = await supabase
            .from('system_settings')
            .select('value')
            .eq('key', 'app_tours')
            .maybeSingle();
        if (verifyError) throw verifyError;

        const savedVersion = Number(savedRow?.value?.contentVersion || 0);
        const savedUpdatedAt = String(savedRow?.value?.updatedAt || '');
        if (!savedRow?.value || savedVersion !== DEFAULT_APP_TOURS_CONFIG.contentVersion || savedUpdatedAt !== payload.updatedAt) {
            throw new Error('KhÃ´ng xÃ¡c nháº­n Ä‘Æ°á»£c dá»¯ liá»‡u hÆ°á»›ng dáº«n sau khi ghi vÃ o database.');
        }

        return { success: true };
    } catch (e: any) {
        console.error("Save App Tours Config Error", e);
        return { success: false, error: e?.message || e };
    }
};

// --- GIFTCODES ---

export type TutorialVideoFeatureKey = 'image' | 'video' | 'motion' | 'edit';

export interface TutorialVideoSlot {
    desktopUrl?: string;
    mobileUrl?: string;
}

export interface TutorialVideoConfig {
    url: string;
    isActive: boolean;
    byFeature?: Partial<Record<TutorialVideoFeatureKey, TutorialVideoSlot>>;
}

const normalizeTutorialByFeature = (
    raw: unknown,
): Partial<Record<TutorialVideoFeatureKey, TutorialVideoSlot>> => {
    const out: Partial<Record<TutorialVideoFeatureKey, TutorialVideoSlot>> = {};
    if (!raw || typeof raw !== 'object') return out;
    const keys: TutorialVideoFeatureKey[] = ['image', 'video', 'motion', 'edit'];
    for (const k of keys) {
        const entry = (raw as Record<string, any>)[k];
        if (entry && typeof entry === 'object') {
            out[k] = {
                desktopUrl: typeof entry.desktopUrl === 'string' ? entry.desktopUrl.trim() : '',
                mobileUrl: typeof entry.mobileUrl === 'string' ? entry.mobileUrl.trim() : '',
            };
        }
    }
    return out;
};

export const getTutorialVideo = async (): Promise<TutorialVideoConfig> => {
    const fallback: TutorialVideoConfig = {
        url: "https://www.youtube.com/watch?v=ba2WR8txe_c",
        isActive: true,
        byFeature: {},
    };
    if (!supabase) return fallback;
    try {
        const { data, error } = await supabase.from('system_settings').select('value').eq('key', 'tutorial_video').maybeSingle();
        if (error) throw error;

        if (data?.value) {
            const parsedValue = parseSettingValue(data.value, fallback);
            return {
                url: parsedValue.url || fallback.url,
                isActive: parsedValue.isActive !== undefined ? parsedValue.isActive : true,
                byFeature: normalizeTutorialByFeature(parsedValue.byFeature),
            };
        }

        return fallback;
    } catch (e) {
        return fallback;
    }
};

export const saveTutorialVideo = async (
    url: string,
    isActive: boolean,
    byFeature?: Partial<Record<TutorialVideoFeatureKey, TutorialVideoSlot>>,
) => {
    if (!supabase) return { success: false, error: "No Database" };
    try {
        const value: TutorialVideoConfig = {
            url: String(url || '').trim(),
            isActive: Boolean(isActive),
            byFeature: normalizeTutorialByFeature(byFeature),
        };
        const { error } = await supabase
            .from('system_settings')
            .upsert({ key: 'tutorial_video', value }, { onConflict: 'key' });

        if (error) throw error;
        if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('auditionai:tutorial-video-updated', { detail: value }));
        }
        return { success: true };
    } catch (e: any) {
        return { success: false, error: e.message };
    }
};

export type GenerationGuideImagesConfig = {
    characterUrl: string;
    sampleUrl: string;
};

const DEFAULT_GENERATION_GUIDE_IMAGES: GenerationGuideImagesConfig = {
    characterUrl: '',
    sampleUrl: '',
};

export const getGenerationGuideImages = async (): Promise<GenerationGuideImagesConfig> => {
    if (!supabase) return DEFAULT_GENERATION_GUIDE_IMAGES;
    try {
        const { data, error } = await supabase.from('system_settings').select('value').eq('key', 'generation_guide_images').maybeSingle();
        if (error) throw error;

        if (data?.value) {
            const parsedValue = parseSettingValue(data.value, DEFAULT_GENERATION_GUIDE_IMAGES);
            return {
                characterUrl: String(parsedValue.characterUrl || '').trim(),
                sampleUrl: String(parsedValue.sampleUrl || '').trim(),
            };
        }

        return DEFAULT_GENERATION_GUIDE_IMAGES;
    } catch (e) {
        return DEFAULT_GENERATION_GUIDE_IMAGES;
    }
};

export const saveGenerationGuideImages = async (characterUrl: string, sampleUrl: string) => {
    if (!supabase) return { success: false, error: "No Database" };
    try {
        const payload = {
            characterUrl: characterUrl.trim(),
            sampleUrl: sampleUrl.trim(),
        };

        const { data: existing } = await supabase.from('system_settings').select('key').eq('key', 'generation_guide_images').maybeSingle();

        let error;
        if (existing) {
            const res = await supabase.from('system_settings').update({ value: payload }).eq('key', 'generation_guide_images');
            error = res.error;
        } else {
            const res = await supabase.from('system_settings').insert({ key: 'generation_guide_images', value: payload });
            error = res.error;
        }

        if (error) throw error;
        return { success: true };
    } catch (e: any) {
        return { success: false, error: e.message };
    }
};

export const getGiftcodePromoConfig = async () => {
    if (!supabase) return { text: "Nháº­p CODE \"HELLO2026\" Ä‘á»ƒ nháº­n 20 Vcoin miá»…n phÃ­ !!!", isActive: true };
    try {
        const { data, error } = await supabase.from('system_settings').select('value').eq('key', 'giftcode_promo').maybeSingle();
        if (error) throw error;

        if (data?.value) {
            const parsedValue = parseSettingValue(data.value, {
                text: "Nháº­p CODE \"HELLO2026\" Ä‘á»ƒ nháº­n 20 Vcoin miá»…n phÃ­ !!!",
                isActive: true
            });
            return {
                text: parsedValue.text || "Nháº­p CODE \"HELLO2026\" Ä‘á»ƒ nháº­n 20 Vcoin miá»…n phÃ­ !!!",
                isActive: parsedValue.isActive !== undefined ? parsedValue.isActive : true
            };
        }

        return {
            text: "Nháº­p CODE \"HELLO2026\" Ä‘á»ƒ nháº­n 20 Vcoin miá»…n phÃ­ !!!",
            isActive: true
        };
    } catch (e) {
        return {
            text: "Nháº­p CODE \"HELLO2026\" Ä‘á»ƒ nháº­n 20 Vcoin miá»…n phÃ­ !!!",
            isActive: true
        };
    }
};

export const saveGiftcodePromoConfig = async (text: string, isActive: boolean) => {
    if (!supabase) return { success: false, error: "No Database" };
    try {
        const { data: existing } = await supabase.from('system_settings').select('key').eq('key', 'giftcode_promo').maybeSingle();
        
        let error;
        if (existing) {
            const res = await supabase.from('system_settings').update({ value: { text, isActive } }).eq('key', 'giftcode_promo');
            error = res.error;
        } else {
            const res = await supabase.from('system_settings').insert({ key: 'giftcode_promo', value: { text, isActive } });
            error = res.error;
        }
        
        if (error) throw error;
        return { success: true };
    } catch (e: any) {
        return { success: false, error: e.message };
    }
};

export const saveGiftcode = async (code: Giftcode): Promise<{success: boolean, error?: string}> => {
    if (!supabase) return { success: false, error: "No Database" };
    try {
        const normalizedCode = String(code.code || '').trim().toUpperCase();
        const normalizedCampaignKey = String(code.campaignKey || normalizedCode).trim().toUpperCase();
        const payload = {
            code: normalizedCode,
            campaign_key: normalizedCampaignKey,
            code_type: code.codeType || 'reward',
            reward: code.reward,
            discount_percent: code.discountPercent || 0,
            audience: code.audience || 'all',
            assigned_user_id: code.assignedUserId || null,
            auto_generate_per_user: code.autoGeneratePerUser || false,
            total_limit: code.totalLimit,
            max_per_user: code.maxPerUser,
            is_active: code.isActive
        };
        
        let error;
        if (code.id.startsWith('temp_')) {
            ({ error } = await supabase.from('gift_codes').insert(payload));
        } else {
            ({ error } = await supabase.from('gift_codes').update(payload).eq('id', code.id));
        }

        if (error) throw error;
        return { success: true };
    } catch (e: any) {
        return { success: false, error: e.message };
    }
};

export const deleteGiftcode = async (id: string) => {
    if (!supabase) return;
    await supabase.from('gift_codes').delete().eq('id', id);
};

export const redeemGiftcode = async (codeStr: string): Promise<{success: boolean, reward: number, message: string}> => {
    if (!supabase) return { success: false, reward: 0, message: "No Database" };
    const cleanCode = codeStr.trim().toUpperCase();
    if (!cleanCode) return { success: false, reward: 0, message: "Vui lÃ²ng nháº­p giftcode." };
    trackEvent('giftcode_redeem_start');

    try {
        const authHeader = await getSessionAuthHeader();
        const response = await fetch('/api/redeem-giftcode', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                ...authHeader,
            },
            body: JSON.stringify({ code: cleanCode }),
        });

        const payload = await response.json().catch(() => ({}));
        if (!response.ok || !payload?.success) {
            trackEvent('giftcode_redeem_failed', {
                reason: payload?.message || 'request_failed',
            });
            return {
                success: false,
                reward: 0,
                message: payload?.message || 'KhÃ´ng thá»ƒ sá»­ dá»¥ng giftcode.',
            };
        }

        invalidateUserProfileCache();
        window.dispatchEvent(new Event('balance_updated'));
        const reward = Number(payload?.reward || 0);
        trackEvent('giftcode_redeem_success', { reward_vcoin: reward });
        return { success: true, reward, message: payload?.message || 'Success' };
    } catch (e: any) {
        trackEvent('giftcode_redeem_error', {
            error_message: e?.message?.slice?.(0, 120) || 'unknown',
        });
        return { success: false, reward: 0, message: e.message };
    }
};

export const getGiftcodeUsages = async (codeId: string) => {
    if (!supabase) return [];

    const { data: codeRow, error: codeError } = await supabase
        .from('gift_codes')
        .select('id, code, code_type, campaign_key, assigned_user_id, auto_generate_per_user')
        .eq('id', codeId)
        .maybeSingle();

    if (codeError) throw codeError;

    if (codeRow?.code_type === 'topup_discount') {
        const campaignKey = getTopupCampaignKey(codeRow);
        const { data: campaignCodes, error: campaignCodesError } = await supabase
            .from('gift_codes')
            .select('id, code, campaign_key')
            .eq('code_type', 'topup_discount');

        if (campaignCodesError) throw campaignCodesError;

        const campaignCodeIds = (campaignCodes || [])
            .filter((row: any) => {
                const rowCode = String(row?.code || '').trim().toUpperCase();
                return row.id === codeId
                    || getTopupCampaignKey(row) === campaignKey
                    || (campaignKey && rowCode.startsWith(`${campaignKey}-`));
            })
            .map((row: any) => row.id)
            .filter(Boolean);

        if (campaignCodeIds.length === 0) return [];

        const { data: topupUsages, error: topupError } = await supabase
            .from('topup_gift_code_usages')
            .select('id, user_id, gift_code_id, status, original_amount_vnd, discount_amount_vnd, final_amount_vnd, created_at, applied_at, gift_codes(code), users(display_name, email, photo_url, account_status, account_warning, account_warning_at, locked_at, lock_reason)')
            .in('gift_code_id', campaignCodeIds)
            .eq('status', 'applied')
            .order('applied_at', { ascending: false });

        if (topupError) throw topupError;

        return (topupUsages || []).map((u: any) => {
            const userObj = Array.isArray(u.users) ? u.users[0] : u.users;
            const giftCodeObj = Array.isArray(u.gift_codes) ? u.gift_codes[0] : u.gift_codes;
            return {
                usageId: u.id,
                userId: u.user_id,
                usedAt: u.applied_at || u.created_at,
                ipAddress: null,
                browserKeyHash: null,
                userName: userObj?.display_name || userObj?.email?.split('@')[0] || 'Unknown',
                userEmail: userObj?.email || 'No Email',
                userAvatar: userObj?.photo_url || 'https://picsum.photos/50/50',
                accountStatus: userObj?.account_status || 'active',
                accountWarning: userObj?.account_warning || null,
                accountWarningAt: userObj?.account_warning_at || null,
                lockedAt: userObj?.locked_at || null,
                lockReason: userObj?.lock_reason || null,
                rewardStatus: 'applied',
                riskScore: 0,
                riskFlags: [],
                abuseStatus: 'ok',
                isTopupUsage: true,
                topupCode: giftCodeObj?.code || null,
                originalAmount: Number(u.original_amount_vnd || 0),
                discountAmount: Number(u.discount_amount_vnd || 0),
                finalAmount: Number(u.final_amount_vnd || 0)
            };
        });
    }

    const { data, error } = await supabase
        .from('gift_code_usages')
        .select('id, user_id, created_at, ip_address, browser_key_hash, reward_status, risk_score, risk_flags, abuse_status, users(display_name, email, photo_url, account_status, account_warning, account_warning_at, locked_at, lock_reason)')
        .eq('gift_code_id', codeId)
        .order('created_at', { ascending: false });
        
    if (error) throw error;
    
    return data.map((u: any) => {
        const userObj = Array.isArray(u.users) ? u.users[0] : u.users;
        return {
            usageId: u.id,
            userId: u.user_id,
            usedAt: u.created_at,
            ipAddress: u.ip_address || null,
            browserKeyHash: u.browser_key_hash || null,
            userName: userObj?.display_name || userObj?.email?.split('@')[0] || 'Unknown',
            userEmail: userObj?.email || 'No Email',
            userAvatar: userObj?.photo_url || 'https://picsum.photos/50/50',
            accountStatus: userObj?.account_status || 'active',
            accountWarning: userObj?.account_warning || null,
            accountWarningAt: userObj?.account_warning_at || null,
            lockedAt: userObj?.locked_at || null,
            lockReason: userObj?.lock_reason || null,
            rewardStatus: u.reward_status || 'granted',
            riskScore: Number(u.risk_score || 0),
            riskFlags: Array.isArray(u.risk_flags) ? u.risk_flags : [],
            abuseStatus: u.abuse_status || 'ok'
        };
    });
};

export type GiftcodeAbuseCase = {
    usageId: string;
    userId: string;
    userName: string;
    userEmail: string;
    userAvatar: string;
    accountStatus: string;
    accountWarning?: string | null;
    accountWarningAt?: string | null;
    lockedAt?: string | null;
    lockReason?: string | null;
    userBalance: number;
    userCreatedAt?: string | null;
    userLastActive?: string | null;
    giftCode: string;
    giftCodeId: string;
    campaignKey: string;
    reward: number;
    usedAt: string;
    ipAddress: string | null;
    ipHash: string | null;
    browserKeyHash: string | null;
    emailFingerprint: string | null;
    userAgentHash: string | null;
    rewardStatus: string;
    abuseStatus: string;
    riskScore: number;
    riskFlags: string[];
    evidence: string[];
    clusterCounts: {
        userCampaign: number;
        email: number;
        ip: number;
        browser: number;
    };
    severity: number;
};

const groupCount = (rows: any[], keyFactory: (row: any) => string) => {
    const counts: Record<string, number> = {};
    rows.forEach((row) => {
        const key = keyFactory(row);
        if (key) counts[key] = (counts[key] || 0) + 1;
    });
    return counts;
};

export const getGiftcodeAbuseCases = async (limit = 1000): Promise<GiftcodeAbuseCase[]> => {
    if (!supabase) return [];
    const { data, error } = await supabase
        .from('gift_code_usages')
        .select('id, user_id, gift_code_id, created_at, campaign_key, email_fingerprint, ip_address, ip_hash, browser_key_hash, user_agent_hash, reward_status, risk_score, risk_flags, abuse_status, gift_codes(code, reward, campaign_key), users(display_name, email, photo_url, account_status, account_warning, account_warning_at, locked_at, lock_reason, vcoin_balance, created_at, last_active)')
        .order('created_at', { ascending: false })
        .limit(limit);

    if (error) throw error;

    const rows = data || [];
    const userCampaignCounts = groupCount(rows, (row: any) => `${row.campaign_key || row.gift_codes?.campaign_key || ''}|${row.user_id || ''}`);
    const emailCounts = groupCount(rows, (row: any) => row.email_fingerprint ? `${row.campaign_key || row.gift_codes?.campaign_key || ''}|${row.email_fingerprint}` : '');
    const ipCounts = groupCount(rows, (row: any) => row.ip_hash ? `${row.campaign_key || row.gift_codes?.campaign_key || ''}|${row.ip_hash}` : '');
    const browserCounts = groupCount(rows, (row: any) => row.browser_key_hash ? `${row.campaign_key || row.gift_codes?.campaign_key || ''}|${row.browser_key_hash}` : '');

    return rows.map((row: any) => {
        const userObj = Array.isArray(row.users) ? row.users[0] : row.users;
        const codeObj = Array.isArray(row.gift_codes) ? row.gift_codes[0] : row.gift_codes;
        const campaignKey = String(row.campaign_key || codeObj?.campaign_key || codeObj?.code || '').trim().toUpperCase();
        const userCampaignCount = userCampaignCounts[`${campaignKey}|${row.user_id || ''}`] || 0;
        const emailCount = row.email_fingerprint ? (emailCounts[`${campaignKey}|${row.email_fingerprint}`] || 0) : 0;
        const ipCount = row.ip_hash ? (ipCounts[`${campaignKey}|${row.ip_hash}`] || 0) : 0;
        const browserCount = row.browser_key_hash ? (browserCounts[`${campaignKey}|${row.browser_key_hash}`] || 0) : 0;
        const riskFlags = Array.isArray(row.risk_flags) ? row.risk_flags : [];
        const abuseStatus = row.abuse_status || 'ok';
        const evidence = [
            abuseStatus !== 'ok' ? `Trạng thái abuse: ${abuseStatus}` : '',
            userCampaignCount > 1 ? `${userCampaignCount} lượt cùng user/campaign` : '',
            emailCount > 1 ? `${emailCount} tài khoản/lượt cùng cụm email` : '',
            ipCount > 1 ? `${ipCount} tài khoản/lượt cùng IP/network` : '',
            browserCount > 1 ? `${browserCount} tài khoản/lượt cùng browser key` : '',
            ...riskFlags.map((flag: string) => `Risk flag: ${flag}`),
        ].filter(Boolean);
        const severity = Number(row.risk_score || 0)
            + (abuseStatus !== 'ok' ? 80 : 0)
            + (emailCount > 1 ? 35 : 0)
            + (ipCount > 1 ? 35 : 0)
            + (browserCount > 1 ? 45 : 0)
            + (userCampaignCount > 1 ? 30 : 0);

        return {
            usageId: row.id,
            userId: row.user_id,
            userName: userObj?.display_name || userObj?.email?.split('@')[0] || 'Unknown',
            userEmail: userObj?.email || 'No Email',
            userAvatar: userObj?.photo_url || 'https://picsum.photos/50/50',
            accountStatus: userObj?.account_status || 'active',
            accountWarning: userObj?.account_warning || null,
            accountWarningAt: userObj?.account_warning_at || null,
            lockedAt: userObj?.locked_at || null,
            lockReason: userObj?.lock_reason || null,
            userBalance: Number(userObj?.vcoin_balance || 0),
            userCreatedAt: userObj?.created_at || null,
            userLastActive: userObj?.last_active || null,
            giftCode: codeObj?.code || 'Unknown',
            giftCodeId: row.gift_code_id,
            campaignKey,
            reward: Number(codeObj?.reward || 0),
            usedAt: row.created_at,
            ipAddress: row.ip_address || null,
            ipHash: row.ip_hash || null,
            browserKeyHash: row.browser_key_hash || null,
            emailFingerprint: row.email_fingerprint || null,
            userAgentHash: row.user_agent_hash || null,
            rewardStatus: row.reward_status || 'granted',
            abuseStatus,
            riskScore: Number(row.risk_score || 0),
            riskFlags,
            evidence,
            clusterCounts: {
                userCampaign: userCampaignCount,
                email: emailCount,
                ip: ipCount,
                browser: browserCount,
            },
            severity,
        };
    })
    .filter((row: GiftcodeAbuseCase) => row.abuseStatus !== 'ok' || row.riskScore >= 30 || row.evidence.length > 0)
    .sort((a: GiftcodeAbuseCase, b: GiftcodeAbuseCase) => b.severity - a.severity || new Date(b.usedAt).getTime() - new Date(a.usedAt).getTime());
};

export const adminGiftcodeAction = async (
    action: 'revoke' | 'warn' | 'lock' | 'unlock',
    payload: { userId?: string; usageId?: string; reason?: string }
) => {
    const authHeader = await getSessionAuthHeader();
    const response = await fetch('/api/admin-giftcode-action', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            ...authHeader,
        },
        body: JSON.stringify({ action, ...payload }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result?.success) {
        throw new Error(result?.error || 'KhÃ´ng thá»ƒ xá»­ lÃ½ thao tÃ¡c giftcode.');
    }
    return result;
};

// --- STYLE PRESETS ---

export const getStylePresets = async () => {
    if (!supabase) return [];
    const edgeValue = await getEdgeConfig<any[]>('style_presets');
    if (edgeValue) return edgeValue;
    const { data } = await supabase.from('style_presets').select('*').eq('is_active', true);
    return data || [];
};

export const saveStylePreset = async (style: any) => {
    if (!supabase) return { success: false, error: "No Database" };
    try {
        if (style.is_default) {
            // Unset other defaults
            await supabase.from('style_presets').update({ is_default: false }).neq('id', style.id);
        }
        
        const payload = {
            name: style.name,
            image_url: style.image_url,
            trigger_prompt: style.trigger_prompt,
            is_active: style.is_active,
            is_default: style.is_default
        };

        let error;
        if (style.id.startsWith('temp_')) {
            ({ error } = await supabase.from('style_presets').insert(payload));
        } else {
            ({ error } = await supabase.from('style_presets').update(payload).eq('id', style.id));
        }
        if (error) throw error;
        return { success: true };
    } catch (e: any) {
        return { success: false, error: e.message };
    }
};

export const deleteStylePreset = async (id: string) => {
    if (!supabase) return;
    await supabase.from('style_presets').delete().eq('id', id);
};

// --- ADMIN STATS ---

const normalizeAdminVietnameseText = (value: string) => {
    const replacements: Array<[string, string]> = [
        ['KhÃƒÂ¡c', 'KhÃ¡c'],
        ['nÃƒÂ¢ng cÃ¡ÂºÂ¥p', 'nÃ¢ng cáº¥p'],
        ['lÃƒÂ m nÃƒÂ©t', 'lÃ m nÃ©t'],
        ['tÃƒÂ¡ch nÃ¡Â»Ân', 'tÃ¡ch ná»n'],
        ['ngÃ†Â°Ã¡Â»Âi', 'ngÆ°á»i'],
        ['Ã„â€˜ÃƒÂ´i', 'Ä‘Ã´i'],
        ['tÃ¡ÂºÂ¡o Ã¡ÂºÂ£nh', 'táº¡o áº£nh'],
        ['chÃƒÂ¢n dung', 'chÃ¢n dung'],
        ['Ã¡ÂºÂ£nh', 'áº£nh'],
        ['xÃ¡Â»Â­ lÃƒÂ½', 'xá»­ lÃ½'],
        ['LÃƒÂ m NÃƒÂ©t Ã¡ÂºÂ¢nh', 'LÃ m NÃ©t áº¢nh'],
        ['TÃƒÂ¡ch NÃ¡Â»Ân', 'TÃ¡ch Ná»n'],
        ['TÃ¡ÂºÂ¡o Ã¡ÂºÂ¢nh', 'Táº¡o áº¢nh'],
        ['TÃ¡ÂºÂ¡o Ã¡ÂºÂ£nh', 'Táº¡o áº£nh'],
        ['NgÃ†Â°Ã¡Â»Âi', 'NgÆ°á»i'],
        ['Ã„ÂÃƒÂ´i', 'ÄÃ´i'],
        ['Ã„ÂÃ†Â¡n', 'ÄÆ¡n'],
        ['ChÃ¡Â»â€°nh SÃ¡Â»Â­a', 'Chá»‰nh Sá»­a'],
        ['ChÃ¡Â»â€°nh sÃ¡Â»Â­a Ã¡ÂºÂ£nh', 'Chá»‰nh sá»­a áº£nh'],
        ['XÃ¡Â»Â­ LÃƒÂ½ Ã¡ÂºÂ¢nh', 'Xá»­ LÃ½ áº¢nh'],
    ];

    return replacements.reduce((text, [bad, good]) => text.split(bad).join(good), value);
};

const getAdminStatsLegacy = async () => {
    if (!supabase) return {
        dashboard: { visitsToday: 0, visitsTotal: 0, newUsersToday: 0, usersTotal: 0, imagesToday: 0, imagesTotal: 0, aiUsage: [] },
        usersList: [], packages: [], promotions: [], giftcodes: [], transactions: []
    };
    // Fetch Users (Handling > 1000 rows limit)
    let users: any[] = [];
    let userError = null;
    let page = 0;
    const pageSize = ADMIN_STATS_USER_PAGE_SIZE;
    
    while (true) {
        const { data, error } = await supabase
            .from('users')
            .select('id, email, display_name, photo_url, vcoin_balance, is_admin, created_at, last_active, account_status, account_warning, account_warning_at, locked_at, lock_reason')
            .range(page * pageSize, (page + 1) * pageSize - 1);
            
        if (error) {
            userError = error;
            break;
        }
        
        if (data && data.length > 0) {
            users = [...users, ...data];
            if (data.length < pageSize) break;
            page++;
        } else {
            break;
        }
    }
    if (userError) {
        console.error("Error fetching users for Admin Stats:", userError);
    }
    const { data: pkgs } = await supabase
        .from('credit_packages')
        .select('id, name, credits_amount, price_vnd, tag, bonus_credits, is_featured, is_active, display_order, transfer_syntax')
        .order('display_order');
    
    let promos = [];
    try {
        const { data } = await supabase
            .from('promotions')
            .select('id, title, description, bonus_percent, start_time, end_time, is_active');
        promos = data || [];
    } catch (e) {
        // Silent
    }
    
    // Fetch giftcodes with accurate usage count from relation
    const { data: codes } = await supabase
        .from('gift_codes')
        .select('id, code, code_type, campaign_key, reward, discount_percent, audience, assigned_user_id, auto_generate_per_user, total_limit, used_count, max_per_user, is_active, gift_code_usages(count)');

    const { data: txs, error: txError } = await supabase
        .from('payment_transactions')
        .select('id, user_id, package_id, amount_vnd, vcoin_received, status, created_at, order_code, payment_method, provider_payload')
        .order('created_at', { ascending: false })
        .limit(ADMIN_STATS_TRANSACTION_LIMIT);
    if (txError) {
        console.error('Error fetching payment transactions for Admin Stats:', txError);
    }
    
    // Try to fetch logs from both potential table names
    let usageLogs: any[] = [];
    
    // Attempt 1: vcoin_transactions (Fetch up to 10000)
    const { data: logs1 } = await supabase
        .from('vcoin_transactions')
        .select('id, user_id, amount, type, description, metadata, reference_type, created_at')
        .order('created_at', { ascending: false })
        .limit(ADMIN_STATS_USAGE_LOG_LIMIT);
    if (logs1) usageLogs = [...usageLogs, ...logs1];

    // Filter for usage: type 'usage' OR negative amount
    usageLogs = usageLogs.filter((l: any) => l.type === 'usage' || (l.amount && Number(l.amount) < 0));
    
    // Calculate dashboard
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfTodayISO = startOfToday.toISOString();
    
    // 1. Users
    const newUsersToday = users?.filter((u: any) => u.created_at && new Date(u.created_at) >= startOfToday).length || 0;
    
    const countRows = async (tableName: string, since?: string): Promise<number> => {
        try {
            let query = supabase.from(tableName).select('id', { count: 'exact', head: true });
            if (since) {
                query = query.gte('created_at', since);
            }

            const { count, error } = await query;
            if (error) {
                console.warn(`[Admin Stats] Count failed for ${tableName}:`, error.message);
                return 0;
            }

            return count || 0;
        } catch (error) {
            console.warn(`[Admin Stats] Count failed for ${tableName}:`, error);
            return 0;
        }
    };

    // 2. Images (Use count for performance and to bypass limit)
    const imagesTotal = await countRows('generated_images');
    const imagesToday = await countRows('generated_images', startOfTodayISO);

    // 3. Visits (Degrade gracefully if the table is missing in the current schema)
    const visitsTotal = await countRows('app_visits');
    const visitsToday = await countRows('app_visits', startOfTodayISO);

    // Calculate AI Usage Stats
    const usageStats: Record<string, { count: number, vcoins: number }> = {};
    const userUsageCounts: Record<string, number> = {}; // New: Track usage per user

    usageLogs?.forEach((log: any) => {
        // Track per user
        if (log.user_id) {
            userUsageCounts[log.user_id] = (userUsageCounts[log.user_id] || 0) + 1;
        }

        // Try to find the reason field from various potential column names
        let rawFeature = normalizeAdminVietnameseText(log.reason || log.description || log.note || log.action || log.activity || log.details || 'KhÃ¡c');
        
        // If still 'KhÃ¡c', try to find any property that looks like a feature name
        if (rawFeature === 'KhÃ¡c') {
            for (const key in log) {
                if (typeof log[key] === 'string' && (log[key].startsWith('Gen') || log[key].startsWith('Edit') || log[key].includes(':'))) {
                    rawFeature = normalizeAdminVietnameseText(log[key]);
                    break;
                }
            }
        }

        // Grouping Logic
        let feature = 'KhÃ¡c';
        const lower = rawFeature.toLowerCase();

        if (lower.includes('nÃ¢ng cáº¥p') || lower.includes('upscale') || lower.includes('lÃ m nÃ©t') || lower.includes('hd')) {
            feature = 'LÃ m NÃ©t áº¢nh (Upscale)';
        } else if (lower.includes('tÃ¡ch ná»n') || lower.includes('remove background') || lower.includes('background')) {
            feature = 'TÃ¡ch Ná»n (Remove BG)';
        } else if (lower.includes('5 ngÆ°á»i') || lower.includes('group of 5') || lower.includes('squad of 5')) {
            feature = 'Táº¡o áº¢nh 5 NgÆ°á»i';
        } else if (lower.includes('4 ngÆ°á»i') || lower.includes('group of 4') || lower.includes('squad of 4')) {
            feature = 'Táº¡o áº¢nh 4 NgÆ°á»i';
        } else if (lower.includes('3 ngÆ°á»i') || lower.includes('group of 3') || lower.includes('squad of 3')) {
            feature = 'Táº¡o áº¢nh 3 NgÆ°á»i';
        } else if (lower.includes('2 ngÆ°á»i') || lower.includes('couple') || lower.includes('Ä‘Ã´i') || lower.includes('song ca')) {
            feature = 'Táº¡o áº¢nh ÄÃ´i (Couple)';
        } else if (lower.includes('táº¡o áº£nh') || lower.includes('gen:') || lower.includes('generate') || lower.includes('chÃ¢n dung') || lower.includes('1 áº£nh') || lower.includes('single')) {
            feature = 'Táº¡o áº¢nh ÄÆ¡n (Single)';
        } else if (lower.includes('xá»­ lÃ½') || lower.includes('edit') || lower.includes('face')) {
             feature = 'Chá»‰nh Sá»­a / Xá»­ LÃ½ áº¢nh';
        } else {
            feature = rawFeature.length > 50 ? rawFeature.substring(0, 50) + '...' : rawFeature;
        }
        
        if (!usageStats[feature]) {
            usageStats[feature] = { count: 0, vcoins: 0 };
        }
        usageStats[feature].count += 1;
        // Ensure amount is positive for display
        usageStats[feature].vcoins += Math.abs(Number(log.amount) || 0);
    });

    const aiUsage = Object.keys(usageStats).map(key => ({
        feature: key,
        count: usageStats[key].count,
        vcoins: usageStats[key].vcoins,
        revenue: usageStats[key].vcoins * 1000 // Estimate 1 Vcoin = 1000 VND (example)
    }));
    
    const transactions = txs?.map((t: any) => {
         let coins = Number(t.vcoin_received) || 0;

         if (coins === 0 && t.package_id) {
             const pkg = pkgs?.find((p: any) => p.id === t.package_id);
             if (pkg) {
                 coins = Number(pkg.credits_amount) || 0;
                 if (pkg.bonus_credits) {
                     coins += Math.floor(coins * Number(pkg.bonus_credits) / 100);
                 }
             }
         }

         if (coins === 0 && t.amount_vnd) {
             coins = Math.floor(Number(t.amount_vnd) / 1000);
         }

         const txUserId = t.user_id || t.userId;
         const txUser = users?.find((u: any) => u.id === txUserId);
         
         return {
             id: t.id,
             userId: txUserId,
             userName: txUser?.display_name || txUser?.email?.split('@')[0] || 'Unknown',
             userEmail: txUser?.email || 'No Email',
             userAvatar: txUser?.photo_url,
             packageId: t.package_id,
             amount: Number(t.amount_vnd) || 0,
             vcoin_received: coins,
             status: t.status,
             createdAt: t.created_at,
             code: t.order_code,
             order_code: t.order_code,
             topupGiftcode: t.topup_giftcode || t.provider_payload?.topup_giftcode || null,
             discountAmount: Number(t.discount_amount_vnd ?? t.provider_payload?.discount_amount_vnd ?? 0),
             originalAmount: Number(t.original_amount_vnd ?? t.provider_payload?.original_amount_vnd ?? t.amount_vnd ?? 0),
             paymentMethod: t.payment_method || 'sepay'
         };
    }) || [];

    const userList = users?.map((u: any) => ({
        id: u.id,
        username: u.display_name,
        email: u.email,
        avatar: u.photo_url,
        vcoin_balance: u.vcoin_balance,
        role: u.is_admin ? 'admin' : 'user',
        created_at: u.created_at,
        isVip: false,
        lastActive: u.last_active,
        usageCount: userUsageCounts[u.id] || 0, // New: Include usage count
        accountStatus: u.account_status || 'active',
        accountWarning: u.account_warning || null,
        accountWarningAt: u.account_warning_at || null,
        lockedAt: u.locked_at || null,
        lockReason: u.lock_reason || null
    })) || [];

    return {
        dashboard: {
            visitsToday: visitsToday || 0,
            visitsTotal: visitsTotal || 0,
            newUsersToday,
            usersTotal: users?.length || 0,
            imagesToday: imagesToday || 0,
            imagesTotal: imagesTotal || 0,
            aiUsage
        },
        usersList: userList,
        packages: pkgs?.map((p:any) => ({
            id: p.id,
            name: p.name,
            vcoin: p.credits_amount,
            price: p.price_vnd,
            currency: 'VND',
            bonusText: p.tag,
            bonusPercent: p.bonus_credits,
            isPopular: p.is_featured,
            isActive: p.is_active,
            displayOrder: p.display_order,
            colorTheme: 'border-white',
            transferContent: p.transfer_syntax
        })) || [],
        promotions: promos?.map((p: any) => ({
             id: p.id,
             name: p.title,
             marqueeText: p.description,
             bonusPercent: p.bonus_percent,
             startTime: p.start_time,
             endTime: p.end_time,
             isActive: p.is_active
        })) || [],
        giftcodes: (() => {
            const allCodes = codes || [];
            const topupAppliedCountByCampaign = new Map<string, number>();

            allCodes
                .filter((c: any) => isGeneratedTopupChildRow(c))
                .forEach((c: any) => {
                    const campaignKey = getTopupCampaignKey(c);
                    if (!campaignKey) return;
                    topupAppliedCountByCampaign.set(
                        campaignKey,
                        (topupAppliedCountByCampaign.get(campaignKey) || 0) + Number(c.used_count || 0)
                    );
                });

            return allCodes
                .filter((c: any) => !isGeneratedTopupChildRow(c))
                .map((c: any) => {
             // Use count from relation if available, otherwise fallback to column
             const campaignTopupUsedCount = topupAppliedCountByCampaign.get(getTopupCampaignKey(c)) || 0;
             const realCount = c.code_type === 'topup_discount'
                 ? Math.max(Number(c.used_count || 0), campaignTopupUsedCount)
                 : (c.gift_code_usages && c.gift_code_usages[0] ? c.gift_code_usages[0].count : (c.used_count || 0));
             
             return {
                 id: c.id,
                 code: c.code,
                 codeType: c.code_type || 'reward',
                 campaignKey: c.campaign_key || c.code,
                 reward: c.reward,
                 discountPercent: c.discount_percent || 0,
                 audience: c.audience || 'all',
                 assignedUserId: c.assigned_user_id || null,
                 autoGeneratePerUser: Boolean(c.auto_generate_per_user),
                 totalLimit: c.total_limit,
                 usedCount: realCount,
                 maxPerUser: c.max_per_user,
                 isActive: c.is_active
             };
        });
        })(),
        transactions
    };
};

const ADMIN_OVERVIEW_LOOKBACK_DAYS = 30;
const ADMIN_LIST_LIMIT = 200;

const getAdminLookbackIso = (days = ADMIN_OVERVIEW_LOOKBACK_DAYS) =>
    new Date(Date.now() - Math.max(1, days) * 24 * 60 * 60 * 1000).toISOString();

const mapAdminUser = (user: any, usageCount = 0) => ({
    id: user.id,
    username: user.display_name,
    email: user.email,
    avatar: user.photo_url,
    vcoin_balance: user.vcoin_balance,
    role: user.is_admin ? 'admin' : 'user',
    created_at: user.created_at,
    isVip: false,
    lastActive: user.last_active,
    usageCount,
    accountStatus: user.account_status || 'active',
    accountWarning: user.account_warning || null,
    accountWarningAt: user.account_warning_at || null,
    lockedAt: user.locked_at || null,
    lockReason: user.lock_reason || null,
});

const buildAdminUsageRows = (logs: any[]) => {
    const grouped: Record<string, { count: number; vcoins: number }> = {};

    for (const log of logs || []) {
        const metadata = log.metadata && typeof log.metadata === 'object' ? log.metadata : {};
        const rawFeature = normalizeAdminVietnameseText(
            metadata.toolName || metadata.tool_name || metadata.feature || log.description || log.reference_type || 'Khac'
        );
        const feature = rawFeature.length > 70 ? `${rawFeature.slice(0, 70)}...` : rawFeature;
        if (!grouped[feature]) grouped[feature] = { count: 0, vcoins: 0 };
        grouped[feature].count += 1;
        grouped[feature].vcoins += Math.abs(Number(log.amount) || 0);
    }

    return Object.entries(grouped)
        .map(([feature, values]) => ({
            feature,
            count: values.count,
            vcoins: values.vcoins,
            revenue: values.vcoins * 1000,
        }))
        .sort((left, right) => right.count - left.count);
};

const countAdminRows = async (tableName: string, since?: string) => {
    if (!supabase) return 0;
    let query = supabase.from(tableName).select('id', { count: 'exact', head: true });
    if (since) query = query.gte('created_at', since);
    const { count, error } = await query;
    if (error) {
        console.warn(`[Admin] Count failed for ${tableName}:`, error.message);
        return 0;
    }
    return count || 0;
};

export const resetAdminUserPassword = async (
    targetUserId: string,
    password: string,
): Promise<{ success: boolean; error?: string }> => {
    try {
        const response = await fetch('/api/admin-reset-user-password', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...(await getSupabaseAuthHeader()) },
            body: JSON.stringify({ userId: targetUserId, password }),
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || payload?.success === false) throw new Error(payload?.error || 'Không thể đặt lại mật khẩu.');
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error?.message || 'Không thể đặt lại mật khẩu.' };
    }
};

export type AdminAccountLockDetails = {
    user?: { id: string; account_status: string; locked_at?: string | null; lock_reason?: string | null };
    bindings: Array<{ browser_key_hash: string; account_index: number; is_checkin_allowed: boolean; first_seen_at: string; last_seen_at: string }>;
    relatedAccounts: Array<{
        browser_key_hash: string;
        account_index: number;
        is_checkin_allowed: boolean;
        first_seen_at: string;
        last_seen_at: string;
        users?: { id: string; email: string; display_name: string; account_status: string };
    }>;
    events: Array<{ id: string; event_type: 'locked' | 'unlocked'; reason_code: string; reason: string; evidence: Record<string, unknown>; actor_user_id?: string | null; created_at: string }>;
};

export const getAdminAccountLockDetails = async (targetUserId: string): Promise<AdminAccountLockDetails> => {
    const response = await fetch(`/api/admin-account-lock?userId=${encodeURIComponent(targetUserId)}`, {
        headers: await getSupabaseAuthHeader(),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result?.success === false) {
        throw new Error(result?.error || 'Khong the tai chi tiet khoa tai khoan.');
    }
    return result as AdminAccountLockDetails;
};

export const unlockAdminAccount = async (targetUserId: string, reason: string) => {
    const response = await fetch('/api/admin-account-lock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await getSupabaseAuthHeader()) },
        body: JSON.stringify({ userId: targetUserId, reason }),
    });
    const result = await response.json().catch(() => ({}));
    // Older deployments may have the UI before the dedicated audit endpoint.
    // Reuse the existing protected admin action so manual unlocking is not blocked.
    if (response.status === 404) {
        return adminGiftcodeAction('unlock', { userId: targetUserId, reason });
    }
    if (!response.ok || result?.success === false) {
        throw new Error(result?.error || 'Khong the mo khoa tai khoan.');
    }
    return result;
};

const getD1VisitSummary = async () => {
    if (typeof window !== 'undefined' && (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost')) {
        return null;
    }
    try {
        const headers = await getSupabaseAuthHeader();
        const response = await fetch('/api/analytics/summary', { headers });
        if (!response.ok) return null;
        return await response.json() as { total: number; today: number };
    } catch {
        return null;
    }
};

const readAdminRollupSetting = async (key: string) => {
    if (!supabase) return null;
    try {
        const { data } = await supabase
            .from('system_settings')
            .select('value')
            .eq('key', key)
            .maybeSingle();
        return data?.value || null;
    } catch {
        return null;
    }
};

const writeAdminRollupSetting = async (key: string, value: any) => {
    if (!supabase) return;
    try {
        await supabase
            .from('system_settings')
            .upsert({ key, value }, { onConflict: 'key' });
    } catch (err: any) {
        console.warn(`[Admin] Failed to save rollup ${key}:`, err?.message || err);
    }
};

const getIncrementalAiUsageRows = async (): Promise<Array<{ feature: string; count: number; vcoins: number; revenue: number }>> => {
    if (!supabase) return [];
    const ROLLUP_KEY = 'admin_ai_usage_rollup_v1';
    const cached = await readAdminRollupSetting(ROLLUP_KEY);

    if (!cached || cached.version !== 1 || !Array.isArray(cached.rows) || !cached.lastCursorCreatedAt) {
        // Initial one-time baseline scan across all usage logs
        const pageSize = 1000;
        let from = 0;
        const allLogs: any[] = [];
        while (true) {
            const { data, error } = await supabase
                .from('vcoin_transactions')
                .select('amount, description, metadata, reference_type, created_at')
                .or('type.eq.usage,amount.lt.0')
                .order('created_at', { ascending: true })
                .range(from, from + pageSize - 1);
            if (error) throw error;
            const batch = data || [];
            allLogs.push(...batch);
            if (batch.length < pageSize) break;
            from += pageSize;
        }
        const rows = buildAdminUsageRows(allLogs);
        const lastCursorCreatedAt = allLogs.length > 0
            ? String(allLogs[allLogs.length - 1].created_at)
            : new Date().toISOString();
        await writeAdminRollupSetting(ROLLUP_KEY, {
            version: 1,
            lastCursorCreatedAt,
            updatedAt: new Date().toISOString(),
            rows,
        });
        return rows;
    }

    // Incremental delta query: only logs strictly newer than lastCursorCreatedAt
    const { data: deltaLogs, error: deltaErr } = await supabase
        .from('vcoin_transactions')
        .select('amount, description, metadata, reference_type, created_at')
        .or('type.eq.usage,amount.lt.0')
        .gt('created_at', cached.lastCursorCreatedAt)
        .order('created_at', { ascending: true })
        .limit(1000);

    if (deltaErr || !deltaLogs || deltaLogs.length === 0) {
        return cached.rows;
    }

    const merged = new Map<string, { count: number; vcoins: number }>();
    for (const r of cached.rows) {
        if (!r?.feature) continue;
        merged.set(r.feature, { count: Number(r.count || 0), vcoins: Number(r.vcoins || 0) });
    }
    for (const d of buildAdminUsageRows(deltaLogs)) {
        const prev = merged.get(d.feature) || { count: 0, vcoins: 0 };
        merged.set(d.feature, { count: prev.count + d.count, vcoins: prev.vcoins + d.vcoins });
    }

    const nextRows = Array.from(merged.entries())
        .map(([feature, values]) => ({
            feature,
            count: values.count,
            vcoins: values.vcoins,
            revenue: values.vcoins * 1000,
        }))
        .sort((a, b) => b.count - a.count);

    const lastCursorCreatedAt = String(deltaLogs[deltaLogs.length - 1].created_at || cached.lastCursorCreatedAt);
    await writeAdminRollupSetting(ROLLUP_KEY, {
        version: 1,
        lastCursorCreatedAt,
        updatedAt: new Date().toISOString(),
        rows: nextRows,
    });
    return nextRows;
};

export const getAdminOverviewStats = async () => {
    const emptyDashboard = {
        visitsToday: 0,
        visitsTotal: 0,
        newUsersToday: 0,
        usersTotal: 0,
        imagesToday: 0,
        imagesTotal: 0,
        aiUsage: [] as Array<{ feature: string; count: number; vcoins: number; revenue: number }>,
        lookbackDays: ADMIN_OVERVIEW_LOOKBACK_DAYS,
    };
    if (!supabase) return emptyDashboard;

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
    const lookbackIso = getAdminLookbackIso();

    const d1Visits = await getD1VisitSummary();
    const [
        usersTotal,
        newUsersToday,
        imagesRecent,
        imagesToday,
        visitsRecent,
        visitsToday,
        aiUsageRows,
    ] = await Promise.all([
        countAdminRows('users'),
        countAdminRows('users', startOfToday),
        countAdminRows('generated_images', lookbackIso),
        countAdminRows('generated_images', startOfToday),
        d1Visits ? Promise.resolve(d1Visits.total) : countAdminRows('app_visits', lookbackIso),
        d1Visits ? Promise.resolve(d1Visits.today) : countAdminRows('app_visits', startOfToday),
        getIncrementalAiUsageRows().catch(() => []),
    ]);

    return {
        visitsToday,
        visitsTotal: visitsRecent,
        newUsersToday,
        usersTotal,
        imagesToday,
        imagesTotal: imagesRecent,
        aiUsage: aiUsageRows,
        lookbackDays: ADMIN_OVERVIEW_LOOKBACK_DAYS,
    };
};

export const getAdminUsers = async (options?: { search?: string; limit?: number }) => {
    if (!supabase) return [];
    const limit = Math.max(1, Math.min(options?.limit || ADMIN_LIST_LIMIT, ADMIN_LIST_LIMIT));
    const search = String(options?.search || '').trim();
    let query = supabase
        .from('users')
        .select('id, email, display_name, photo_url, vcoin_balance, is_admin, created_at, last_active, account_status, account_warning, account_warning_at, locked_at, lock_reason')
        .order('last_active', { ascending: false, nullsFirst: false })
        .limit(limit);
    if (search) query = query.ilike('email', `%${search.replace(/[%_]/g, '\\$&')}%`);

    const { data: users, error } = await query;
    if (error) throw error;
    const userIds = (users || []).map((user: any) => user.id).filter(Boolean);
    if (userIds.length === 0) return [];

    const { data: usageLogs, error: usageError } = await supabase
        .from('vcoin_transactions')
        .select('user_id')
        .in('user_id', userIds)
        .gte('created_at', getAdminLookbackIso())
        .or('type.eq.usage,amount.lt.0')
        .limit(ADMIN_STATS_USAGE_LOG_LIMIT);
    if (usageError) console.warn('[Admin] User usage counts unavailable:', usageError.message);

    const usageCounts = new Map<string, number>();
    for (const row of usageLogs || []) {
        if (!row.user_id) continue;
        usageCounts.set(row.user_id, (usageCounts.get(row.user_id) || 0) + 1);
    }
    return (users || []).map((user: any) => mapAdminUser(user, usageCounts.get(user.id) || 0));
};

export const getAdminTransactions = async (options?: { limit?: number; days?: number }) => {
    if (!supabase) return [];
    const limit = Math.max(1, Math.min(options?.limit || ADMIN_LIST_LIMIT, ADMIN_LIST_LIMIT));
    const [{ data: recentTxs, error }, { data: pendingTxs }, { data: packages }] = await Promise.all([
        supabase
            .from('payment_transactions')
            .select('id, user_id, package_id, amount_vnd, original_amount_vnd, discount_amount_vnd, vcoin_received, status, created_at, order_code, payment_method, topup_giftcode, provider_payload')
            .gte('created_at', getAdminLookbackIso(options?.days || ADMIN_OVERVIEW_LOOKBACK_DAYS))
            .order('created_at', { ascending: false })
            .limit(limit),
        supabase
            .from('payment_transactions')
            .select('id, user_id, package_id, amount_vnd, original_amount_vnd, discount_amount_vnd, vcoin_received, status, created_at, order_code, payment_method, topup_giftcode, provider_payload')
            .eq('status', 'pending')
            .order('created_at', { ascending: false })
            .limit(200),
        supabase.from('credit_packages').select('id, name, credits_amount, bonus_credits'),
    ]);
    if (error) throw error;

    const seenTxIds = new Set<string>();
    const txs: any[] = [];
    for (const row of [...(pendingTxs || []), ...(recentTxs || [])]) {
        if (!row?.id || seenTxIds.has(row.id)) continue;
        seenTxIds.add(row.id);
        txs.push(row);
    }
    txs.sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());

    const userIds = Array.from(new Set((txs || []).map((tx: any) => tx.user_id).filter(Boolean)));
    const { data: users } = userIds.length > 0
        ? await supabase.from('users').select('id, email, display_name, photo_url').in('id', userIds)
        : { data: [] as any[] };
    const userById = new Map((users || []).map((user: any) => [user.id, user]));
    const packageById = new Map((packages || []).map((pkg: any) => [pkg.id, pkg]));

    return (txs || []).map((tx: any) => {
        const pkg: any = packageById.get(tx.package_id);
        const user: any = userById.get(tx.user_id);
        let coins = Number(tx.vcoin_received) || 0;
        if (!coins && pkg) coins = Number(pkg.credits_amount || 0) + Math.floor(Number(pkg.credits_amount || 0) * Number(pkg.bonus_credits || 0) / 100);
        if (!coins && tx.amount_vnd) coins = Math.floor(Number(tx.amount_vnd) / 1000);
        return {
            id: tx.id,
            userId: tx.user_id,
            userName: user?.display_name || user?.email?.split('@')[0] || 'Unknown',
            userEmail: user?.email || 'No Email',
            userAvatar: user?.photo_url,
            packageId: tx.package_id,
            amount: Number(tx.amount_vnd) || 0,
            vcoin_received: coins,
            status: tx.status,
            createdAt: tx.created_at,
            code: tx.order_code,
            order_code: tx.order_code,
            topupGiftcode: tx.topup_giftcode || tx.provider_payload?.topup_giftcode || null,
            discountAmount: Number(tx.discount_amount_vnd ?? tx.provider_payload?.discount_amount_vnd ?? 0),
            originalAmount: Number(tx.original_amount_vnd ?? tx.provider_payload?.original_amount_vnd ?? tx.amount_vnd ?? 0),
            paymentMethod: tx.payment_method || 'sepay',
        };
    });
};

export interface AdminTransactionsSummary {
    totalOrders: number;
    completedOrders: number;
    pendingOrders: number;
    todayPaidOrders: number;
    totalRevenueVnd: number;
    todayRevenueVnd: number;
    totalVcoinIssued: number;
    uniquePayingUsers: number;
}

export const getAdminTransactionsSummary = async (): Promise<AdminTransactionsSummary> => {
    const empty: AdminTransactionsSummary = {
        totalOrders: 0,
        completedOrders: 0,
        pendingOrders: 0,
        todayPaidOrders: 0,
        totalRevenueVnd: 0,
        todayRevenueVnd: 0,
        totalVcoinIssued: 0,
        uniquePayingUsers: 0,
    };
    if (!supabase) return empty;

    const ROLLUP_KEY = 'admin_tx_rollup_v1';
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayStartIso = todayStart.toISOString();
    const isCompleted = (st?: string) => ['paid', 'completed', 'success', 'approved'].includes((st || '').toLowerCase());

    const cached = await readAdminRollupSetting(ROLLUP_KEY);

    if (!cached || cached.version !== 1 || !cached.lastCursorCreatedAt) {
        // Initial one-time baseline scan across all payment_transactions
        const pageSize = 1000;
        let from = 0;
        const allRows: any[] = [];
        while (true) {
            const { data, error } = await supabase
                .from('payment_transactions')
                .select('id, user_id, amount_vnd, vcoin_received, status, created_at')
                .order('created_at', { ascending: true })
                .range(from, from + pageSize - 1);
            if (error) throw error;
            const batch = data || [];
            allRows.push(...batch);
            if (batch.length < pageSize) break;
            from += pageSize;
        }

        const payingUsers = new Set<string>();
        const pendingIds: string[] = [];
        let completedOrders = 0;
        let todayPaidOrders = 0;
        let totalRevenueVnd = 0;
        let todayRevenueVnd = 0;
        let totalVcoinIssued = 0;
        const todayStartMs = todayStart.getTime();

        for (const row of allRows) {
            const status = (row.status || '').toLowerCase();
            if (status === 'pending' && row.id) pendingIds.push(String(row.id));
            if (isCompleted(status)) {
                completedOrders += 1;
                const amount = Number(row.amount_vnd || 0);
                totalRevenueVnd += amount;
                totalVcoinIssued += Number(row.vcoin_received || 0);
                if (row.user_id) payingUsers.add(String(row.user_id));
                if (row.created_at && new Date(row.created_at).getTime() >= todayStartMs) {
                    todayPaidOrders += 1;
                    todayRevenueVnd += amount;
                }
            }
        }

        const lastCursorCreatedAt = allRows.length > 0
            ? String(allRows[allRows.length - 1].created_at)
            : new Date().toISOString();

        await writeAdminRollupSetting(ROLLUP_KEY, {
            version: 1,
            lastCursorCreatedAt,
            updatedAt: new Date().toISOString(),
            totalOrders: allRows.length,
            completedOrders,
            totalRevenueVnd,
            totalVcoinIssued,
            payingUserIds: Array.from(payingUsers),
            pendingIds,
        });

        return {
            totalOrders: allRows.length,
            completedOrders,
            pendingOrders: pendingIds.length,
            todayPaidOrders,
            totalRevenueVnd,
            todayRevenueVnd,
            totalVcoinIssued,
            uniquePayingUsers: payingUsers.size,
        };
    }

    // Incremental delta queries: new transactions + previously pending transactions + today's paid
    const prevPendingIds: string[] = Array.isArray(cached.pendingIds) ? cached.pendingIds : [];
    const [newTxRes, pendingCheckRes, todayTxRes] = await Promise.all([
        supabase
            .from('payment_transactions')
            .select('id, user_id, amount_vnd, vcoin_received, status, created_at')
            .gt('created_at', cached.lastCursorCreatedAt)
            .order('created_at', { ascending: true })
            .limit(1000),
        prevPendingIds.length > 0
            ? supabase
                .from('payment_transactions')
                .select('id, user_id, amount_vnd, vcoin_received, status')
                .in('id', prevPendingIds)
            : Promise.resolve({ data: [] as any[], error: null }),
        supabase
            .from('payment_transactions')
            .select('amount_vnd, status')
            .gte('created_at', todayStartIso),
    ]);

    const newTxs = newTxRes.data || [];
    const resolvedPending = pendingCheckRes.data || [];
    const todayTxs = todayTxRes.data || [];

    let totalOrders = Number(cached.totalOrders || 0);
    let completedOrders = Number(cached.completedOrders || 0);
    let totalRevenueVnd = Number(cached.totalRevenueVnd || 0);
    let totalVcoinIssued = Number(cached.totalVcoinIssued || 0);
    const payingUsers = new Set<string>(Array.isArray(cached.payingUserIds) ? cached.payingUserIds : []);
    const pendingSet = new Set<string>(prevPendingIds);
    let dirty = false;

    for (const row of resolvedPending) {
        const status = (row.status || '').toLowerCase();
        if (status !== 'pending' && pendingSet.has(row.id)) {
            pendingSet.delete(row.id);
            dirty = true;
            if (isCompleted(status)) {
                completedOrders += 1;
                totalRevenueVnd += Number(row.amount_vnd || 0);
                totalVcoinIssued += Number(row.vcoin_received || 0);
                if (row.user_id) payingUsers.add(String(row.user_id));
            }
        }
    }

    for (const row of newTxs) {
        dirty = true;
        totalOrders += 1;
        const status = (row.status || '').toLowerCase();
        if (status === 'pending' && row.id) {
            pendingSet.add(String(row.id));
        } else if (isCompleted(status)) {
            completedOrders += 1;
            totalRevenueVnd += Number(row.amount_vnd || 0);
            totalVcoinIssued += Number(row.vcoin_received || 0);
            if (row.user_id) payingUsers.add(String(row.user_id));
        }
    }

    const lastCursorCreatedAt = newTxs.length > 0
        ? String(newTxs[newTxs.length - 1].created_at || cached.lastCursorCreatedAt)
        : cached.lastCursorCreatedAt;

    if (dirty) {
        await writeAdminRollupSetting(ROLLUP_KEY, {
            version: 1,
            lastCursorCreatedAt,
            updatedAt: new Date().toISOString(),
            totalOrders,
            completedOrders,
            totalRevenueVnd,
            totalVcoinIssued,
            payingUserIds: Array.from(payingUsers),
            pendingIds: Array.from(pendingSet),
        });
    }

    let todayPaidOrders = 0;
    let todayRevenueVnd = 0;
    for (const row of todayTxs) {
        if (isCompleted(row.status)) {
            todayPaidOrders += 1;
            todayRevenueVnd += Number(row.amount_vnd || 0);
        }
    }

    return {
        totalOrders,
        completedOrders,
        pendingOrders: pendingSet.size,
        todayPaidOrders,
        totalRevenueVnd,
        todayRevenueVnd,
        totalVcoinIssued,
        uniquePayingUsers: payingUsers.size,
    };
};

export const getAdminCommerceCatalog = async () => {
    if (!supabase) return { packages: [], promotions: [], giftcodes: [] };
    const [{ data: pkgs }, { data: promos }, { data: codes }] = await Promise.all([
        supabase.from('credit_packages').select('id, name, credits_amount, price_vnd, tag, bonus_credits, is_featured, is_active, display_order, transfer_syntax').order('display_order'),
        supabase.from('promotions').select('id, title, description, bonus_percent, start_time, end_time, is_active'),
        supabase.from('gift_codes').select('id, code, code_type, campaign_key, reward, discount_percent, audience, assigned_user_id, auto_generate_per_user, total_limit, used_count, max_per_user, is_active, gift_code_usages(count)'),
    ]);

    const allCodes = codes || [];
    const topupAppliedCountByCampaign = new Map<string, number>();
    allCodes.filter(isGeneratedTopupChildRow).forEach((code: any) => {
        const campaignKey = getTopupCampaignKey(code);
        if (campaignKey) topupAppliedCountByCampaign.set(campaignKey, (topupAppliedCountByCampaign.get(campaignKey) || 0) + Number(code.used_count || 0));
    });

    return {
        packages: (pkgs || []).map((pkg: any) => ({
            id: pkg.id, name: pkg.name, vcoin: pkg.credits_amount, price: pkg.price_vnd, currency: 'VND', bonusText: pkg.tag,
            bonusPercent: pkg.bonus_credits, isPopular: pkg.is_featured, isActive: pkg.is_active,
            displayOrder: pkg.display_order, colorTheme: 'border-white', transferContent: pkg.transfer_syntax,
        })),
        promotions: (promos || []).map((promo: any) => ({
            id: promo.id, name: promo.title, marqueeText: promo.description, bonusPercent: promo.bonus_percent,
            startTime: promo.start_time, endTime: promo.end_time, isActive: promo.is_active,
        })),
        giftcodes: allCodes.filter((code: any) => !isGeneratedTopupChildRow(code)).map((code: any) => ({
            id: code.id,
            code: code.code,
            codeType: code.code_type || 'reward',
            campaignKey: code.campaign_key || code.code,
            reward: code.reward,
            discountPercent: code.discount_percent || 0,
            audience: code.audience || 'all',
            assignedUserId: code.assigned_user_id || null,
            autoGeneratePerUser: Boolean(code.auto_generate_per_user),
            totalLimit: code.total_limit,
            usedCount: code.code_type === 'topup_discount'
                ? Math.max(Number(code.used_count || 0), topupAppliedCountByCampaign.get(getTopupCampaignKey(code)) || 0)
                : (code.gift_code_usages?.[0]?.count || code.used_count || 0),
            maxPerUser: code.max_per_user,
            isActive: code.is_active,
        })),
    };
};

export const getAdminStats = async () => {
    const [dashboard, usersList, transactions, commerce] = await Promise.all([
        getAdminOverviewStats(),
        getAdminUsers(),
        getAdminTransactions(),
        getAdminCommerceCatalog(),
    ]);
    return { dashboard, usersList, transactions, ...commerce };
};
