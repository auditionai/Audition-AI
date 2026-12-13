import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Feature, GeneratedImage, GenerationDiscountConfig, ViewId } from '../../../types';
import { PvIcon } from '../../../preview/shared/PreviewIcons';
import { PromptMentionEditor, type PromptMentionItem } from '../../components/PromptMentionEditor';
import { useNotification } from '../../../components/NotificationSystem';
import {
  getGenerationDiscountConfig,
  getGenerationProviderConfig,
  getModelPricing,
  getTstServerAvailabilityConfig,
  getUserProfile,
  type GenerationProviderConfig,
  type ModelPricing,
} from '../../../services/economyService';
import {
  getProviderConcurrencyLimits,
  getProviderQueueStats,
  useConcurrency,
} from '../../../services/concurrencyService';
import {
  cancelGenerationJob,
  deleteImageFromStorage,
  getAllImagesFromStorage,
  saveImageToLocalCache,
  uploadFileToR2,
} from '../../../services/storageService';
import { enqueueServerJob, QUEUE_SUBMITTED_EVENT } from '../../../services/serverQueueService';
import {
  applyServerAvailabilityToRuntimeModels,
  fetchTstModels,
  fetchTstPricing,
  getMotionCostBreakdown,
  sanitizePricingEntriesWithRuntimeModels,
  uiServerToTst,
  uiSpeedToTst,
  type AuditionPricingOverride,
  type TstPricingEntry,
  type TstRuntimeModel,
} from '../../../services/tstCatalog';
import {
  buildMaxH3PricingOptionId,
  getMaxH3ModelSpec,
  isMaxH3VideoModel,
} from '../../../shared/maxh3Models';
import { buildAuditionVideoLockedPrompt } from '../../../shared/imagePromptDefaults';
import { getAllowedModelsForFeature } from '../../../shared/providerRouting';
import type { MotionGenerateRecipePayload, VideoGenerateRecipePayload } from '../../../shared/queueRecipes';
import { Preview10AssetPickerModal, type PickerAssetItem } from '../../components/AssetPickerModal';
import {
  getLocalUploadHistory,
  LOCAL_UPLOAD_HISTORY_EVENT,
} from '../../../services/localUploadHistoryService';
import { Preview10ModelSelector, type Preview10ModelOption } from '../../components/ModelSelector';
import { Preview10ResultDetailModal } from '../../components/ResultDetailModal';
import { Preview10Select } from '../../components/Select';
import {
  formatFeatureDiscountTitle,
  Preview10DiscountSummaryCard,
  Preview10ProcessingJobCard,
  Preview10ResilientMedia,
  Preview10UploadedAssetsGrid,
  groupItemsByDate,
} from '../../components/StudioWidgets';

export interface Preview10MotionStudioProps {
  feature: Feature;
  onNavigateToFeature?: (featureId: string) => void;
  onNavigateView?: (view: ViewId) => void;
}

export type ReferenceMediaItem = {
  id: string;
  kind: 'image' | 'video' | 'audio';
  url: string;
  name: string;
  durationSec?: number;
  uploading?: boolean;
  uploadProgress?: number;
};

export const MINIMAX_H3_MAX_SPEC = getMaxH3ModelSpec('minimax-h3-motion');

export const MOTION_QUICK_PROMPTS = [
  'Bối cảnh bãi biển lúc hoàng hôn',
  'Bối cảnh sân khấu có đèn neon',
  'Bối cảnh phố đêm có đèn lồng',
  'Nhân vật đeo kính đen',
  'Thay người bên trái',
] as const;

export const ASPECT_RATIO_META: Record<string, { label: string; hint: string; box: string }> = {
  '16:9': { label: '16:9', hint: 'Khung ngang', box: 'w-4 h-2.5' },
  '9:16': { label: '9:16', hint: 'Khung dọc', box: 'w-2.5 h-4' },
  '1:1': { label: '1:1', hint: 'Khung vuông', box: 'w-3.5 h-3.5' },
  '4:3': { label: '4:3', hint: 'Khung 4:3', box: 'w-3.5 h-3' },
  '3:4': { label: '3:4', hint: 'Khung 3:4', box: 'w-3 h-3.5' },
  '21:9': { label: '21:9', hint: 'Siêu rộng', box: 'w-4 h-2' },
};

export const PROMPT_EXPANSION_LABELS: Record<'disabled' | 'balanced' | 'quality', string> = {
  disabled: 'Giữ nguyên',
  balanced: 'Cân bằng',
  quality: 'Kỹ lưỡng',
};

export const buildUniversalMotionPrompt = (
  imageTokens: string[],
  videoTokens: string[],
  audioTokens: string[] = [],
  extraSceneHint?: string,
) => {
  const imgTag = imageTokens.length > 0 ? imageTokens.join(', ') : '@image1';
  const vidTag = videoTokens.length > 0 ? videoTokens.join(', ') : '@video1';
  const audioLine =
    audioTokens.length > 0
      ? `\n\nĐỒNG BỘ ÂM THANH: Đồng bộ chính xác nhịp chuyển động và khẩu hình theo ${audioTokens.join(', ')}.`
      : '';
  const extraLine = extraSceneHint?.trim() ? `\n\nBỔ SUNG PHONG CÁCH & BỐI CẢNH: ${extraSceneHint.trim()}` : '';

  return `I. NHIỆM VỤ CHÍNH – CHARACTER REPLACEMENT & MOTION CONTROL

Thay thế hoàn toàn nhân vật chính xuất hiện trong ${vidTag} bằng nhân vật từ ${imgTag}

Tái tạo chính xác toàn bộ chuyển động, hành động, tư thế, biểu cảm, nhịp độ, diễn biến, bố cục và chuyển động camera của ${vidTag}, nhưng sử dụng nhân vật có nhận diện và phong cách đồ họa nguyên bản từ ${imgTag}.

Đây là nhiệm vụ thay thế nhân vật và chuyển giao chuyển động (Character Replacement & Motion Transfer), không phải nhiệm vụ thiết kế lại, sáng tạo lại hoặc cải biên nhân vật.

II. PHÂN ĐỊNH NGUỒN THAM CHIẾU

${imgTag} là nguồn tham chiếu duy nhất và có mức ưu tiên cao nhất đối với toàn bộ đặc điểm ngoại hình, nhận diện, tỷ lệ cơ thể, trang phục, phụ kiện, chất liệu và phong cách đồ họa của nhân vật đầu ra.

${vidTag} là nguồn tham chiếu cho chuyển động, hành động, tư thế, biểu cảm động, hướng nhìn, nhịp độ, thời gian, vị trí, bố cục, bối cảnh, ánh sáng và chuyển động camera.

Tuyệt đối không sử dụng ngoại hình, khuôn mặt, hình thể, kiểu tóc, trang phục hoặc phong cách tạo hình của nhân vật trong ${vidTag} để thay đổi nhân vật từ ${imgTag}.

Không trộn lẫn đặc điểm nhận diện giữa hai nguồn tham chiếu.

III. KHÓA NHẬN DIỆN NHÂN VẬT – STRICT CHARACTER IDENTITY LOCK

Bảo toàn tối đa và nhất quán toàn bộ nhận diện nhân vật từ ${imgTag} trong tất cả các khung hình, bao gồm:
- Cấu trúc khuôn mặt và hình dáng đầu.
- Đường nét, tỷ lệ và vị trí của các ngũ quan.
- Hình dáng mắt, kích thước mắt và màu mắt.
- Lông mày, mũi, môi, má, cằm và đường viền hàm.
- Màu da, đặc điểm bề mặt da và lớp trang điểm.
- Tóc, kiểu tóc, màu tóc, độ dài tóc và cấu trúc mái tóc.
- Độ tuổi biểu kiến và đặc điểm nhận diện nguyên bản.
- Tỷ lệ đầu so với cơ thể.
- Chiều cao tương đối và vóc dáng.
- Tỷ lệ vai, thân người, eo, hông, tay và chân.
- Toàn bộ các đặc điểm nhận diện riêng biệt.

Không tái thiết kế khuôn mặt. Không làm đẹp hoặc chỉnh sửa ngũ quan. Không tự động chuẩn hóa tỷ lệ cơ thể theo người thật. Không thay đổi chiều dài tay, chân hoặc kích thước đầu. Không thay đổi độ tuổi biểu kiến. Không biến nhân vật thành một phiên bản khác.

Nhân vật phải duy trì cùng một nhận diện ổn định từ khung hình đầu tiên đến khung hình cuối cùng, kể cả khi xoay đầu, thay đổi biểu cảm, thay đổi góc nhìn hoặc thực hiện chuyển động nhanh.

IV. BẢO TOÀN PHONG CÁCH ĐỒ HỌA NGUYÊN BẢN

Bảo toàn tuyệt đối phong cách tạo hình nguyên bản của nhân vật trong ${imgTag}.
Nếu ${imgTag} là nhân vật 3D Game cách điệu, nhân vật trong video đầu ra phải tiếp tục mang đúng phong cách 3D Game cách điệu đó.
Duy trì nhất quán: phong cách thiết kế nhân vật, hình khối và cấu trúc mô hình 3D, tỷ lệ cách điệu nguyên bản, chất liệu bề mặt da, chất liệu tóc, chất liệu trang phục, đặc điểm kết cấu bề mặt, phong cách đổ bóng và phản xạ ánh sáng, bản chất đồ họa của nhân vật.
Không chuyển đổi nhân vật 3D Game thành người thật, người bán hiện thực, anime 2D, hoạt hình Disney, Pixar hoặc bất kỳ phong cách đồ họa nào khác.

V. KHÓA TRANG PHỤC VÀ PHỤ KIỆN – OUTFIT LOCK

Giữ nguyên toàn bộ trang phục và phụ kiện của nhân vật từ ${imgTag}.
Bảo toàn chính xác thiết kế, kiểu dáng, màu sắc, họa tiết, kích thước, vị trí và chất liệu của từng thành phần trang phục. Giữ nguyên giày dép, trang sức, phụ kiện tóc, phụ kiện cơ thể và các chi tiết trang trí đặc trưng.
Không sử dụng trang phục của nhân vật trong ${vidTag}. Không tự động thay đổi trang phục để phù hợp với bối cảnh video. Không thêm, bớt, thay thế hoặc làm biến mất bất kỳ chi tiết trang phục và phụ kiện nào.
Trang phục và phụ kiện chỉ được chuyển động vật lý tự nhiên theo chuyển động cơ thể, đồng thời phải bảo toàn thiết kế gốc.

VI. CHUYỂN GIAO CHUYỂN ĐỘNG – PRECISE MOTION TRANSFER

Sử dụng toàn bộ chuỗi chuyển động của nhân vật chính trong ${vidTag} làm nguồn điều khiển chuyển động cho nhân vật từ ${imgTag}.
Tái tạo chuyển động sát nhất có thể theo từng khung hình: tư thế toàn thân, vị trí và hướng chuyển động của cơ thể, góc nghiêng và hướng xoay đầu, chuyển động cổ và vai, thân trên và thân dưới, cánh tay và khuỷu tay, cổ tay, bàn tay và ngón tay, hông, đầu gối, chân và bàn chân, hướng nhìn và chuyển động mắt, chớp mắt và biểu cảm khuôn mặt, chuyển động môi và miệng khi có trong video, sự thay đổi trọng tâm cơ thể, điểm tiếp xúc với sàn và vật thể, trình tự hành động, tốc độ và biên độ chuyển động, nhịp điệu và các khoảng dừng.
Áp dụng chuyển động của ${vidTag} lên cấu trúc cơ thể nguyên bản của nhân vật ${imgTag} bằng phương pháp chuyển giao chuyển động thích ứng với tỷ lệ hình thể của nhân vật đích. Không kéo giãn hoặc thay đổi cấu trúc cơ thể của ${imgTag}. Chỉ sao chép chuyển động, không sao chép ngoại hình. Không tự sáng tạo thêm hành động, không đơn giản hóa chuyển động.

VII. BIỂU CẢM VÀ CHUYỂN ĐỘNG KHUÔN MẶT

Chuyển giao biểu cảm động của nhân vật trong ${vidTag} lên khuôn mặt nguyên bản của nhân vật ${imgTag}. Tái tạo trạng thái cảm xúc, hướng nhìn, chuyển động mắt, chớp mắt, chuyển động lông mày, môi và cơ mặt tương ứng với từng thời điểm trong video nguồn. Chỉ thay đổi trạng thái biểu cảm, không thay đổi cấu trúc khuôn mặt.

VIII. CAMERA VÀ BỐ CỤC

Tái tạo chính xác bố cục hình ảnh và ngôn ngữ camera từ ${vidTag}. Giữ nguyên tỷ lệ khung hình, vị trí camera, góc nhìn camera, khoảng cách camera, phối cảnh, cỡ cảnh, vị trí nhân vật trong khung hình, chuyển động tiến/lùi/xoay camera và độ sâu trường ảnh. Không tự động phóng to/thu nhỏ, không thay đổi góc quay, không thêm hiệu ứng không có trong video nguồn.

IX. BỐI CẢNH VÀ ÁNH SÁNG

Giữ nguyên môi trường, không gian, bố cục, vật thể, đạo cụ và các thành phần bối cảnh trong ${vidTag}. Chỉ thay thế nhân vật chính được chỉ định. Không sao chép nền ảnh tham chiếu ${imgTag} vào video đầu ra. Áp dụng ánh sáng từ môi trường ${vidTag} lên nhân vật ${imgTag} một cách hợp lý mà không làm biến đổi màu sắc gốc, cấu trúc, chất liệu hoặc phong cách đồ họa nguyên bản của nhân vật.

X. TÍNH NHẤT QUÁN THEO THỜI GIAN – TEMPORAL CONSISTENCY

Duy trì tính nhất quán cao giữa tất cả các khung hình. Nhân vật phải luôn là cùng một nhân vật, cùng một thiết kế, cùng một khuôn mặt, cùng một cấu trúc cơ thể và cùng một phong cách đồ họa xuyên suốt video. Chuyển động tóc, trang phục và phụ kiện mượt mà, ổn định. Không nhấp nháy kết cấu, không biến đổi hình thể giữa các khung hình, không tạo lại khuôn mặt ở từng khung hình.

XI. CHẤT LƯỢNG HÌNH ẢNH VÀ VIDEO

Xuất video với chất lượng hình ảnh cao nhất mà hệ thống hỗ trợ. Ưu tiên nhận diện nhân vật chính xác, chuyển động chính xác và ổn định, độ sắc nét cao, chi tiết khuôn mặt rõ ràng, kết cấu tóc và trang phục rõ nét, đường viền nhân vật sạch sẽ, ánh sáng và bóng đổ ổn định. Bảo toàn phong cách 3D Game nguyên bản thay vì tăng mức độ chân thực theo hướng người thật.

XII. THỨ TỰ ƯU TIÊN TUYỆT ĐỐI

1. Nhận diện nhân vật từ ${imgTag}.
2. Phong cách đồ họa nguyên bản từ ${imgTag}.
3. Cấu trúc và tỷ lệ cơ thể từ ${imgTag}.
4. Trang phục và phụ kiện từ ${imgTag}.
5. Chuyển động và hành động từ ${vidTag}.
6. Tư thế và biểu cảm động từ ${vidTag}.
7. Nhịp độ và trình tự hành động từ ${vidTag}.
8. Camera và bố cục từ ${vidTag}.
9. Bối cảnh và ánh sáng từ ${vidTag}.
10. Chất lượng kết xuất và độ ổn định video.
Tuyệt đối không hy sinh nhận diện hoặc thiết kế nhân vật để đạt được chuyển động tương tự video nguồn.

XIII. NEGATIVE PROMPT

Sai nhận diện nhân vật, trộn lẫn nhận diện, thay đổi khuôn mặt, khuôn mặt không nhất quán, biến dạng ngũ quan, thay đổi kích thước mắt, thay đổi màu mắt, thay đổi kiểu tóc, thay đổi màu tóc, thay đổi màu da, thay đổi độ tuổi, thay đổi trang điểm, thay đổi vóc dáng, thay đổi tỷ lệ đầu, kéo dài cơ thể, kéo dài chân, biến dạng tay chân, thay đổi cấu trúc cơ thể, thay đổi trang phục, mất phụ kiện, thêm phụ kiện, thay đổi chất liệu, tái thiết kế nhân vật, làm đẹp quá mức, chuẩn hóa khuôn mặt, chuyển đổi phong cách, biến nhân vật 3D Game thành người thật, da người thật, phong cách bán hiện thực không mong muốn, sai hành động, sai tư thế, sai nhịp độ, sai hướng chuyển động, sai biểu cảm, chuyển động tự phát, chuyển động cứng nhắc, trượt chân, xuyên vật thể, bàn tay biến dạng, thừa ngón tay, thiếu ngón tay, thừa chi, thiếu chi, biến dạng hình học, mất cân bằng cơ thể, thay đổi góc camera, sai phối cảnh, sai bố cục, tự động zoom, thay đổi bối cảnh, nền đen từ ảnh tham chiếu, nhấp nháy hình ảnh, nhấp nháy kết cấu, biến đổi khuôn mặt giữa các khung hình, bóng ma, giật hình, nhiễu hình, mất chi tiết, độ phân giải thấp, chữ, logo và watermark tự sinh.

KẾT QUẢ CUỐI CÙNG:
Tạo ra video trong đó nhân vật nguyên bản từ ${imgTag} thực hiện toàn bộ chuyển động và hành động của nhân vật chính trong ${vidTag}, với độ chính xác chuyển động cao nhất có thể, đồng thời giữ nguyên nhận diện, thiết kế, tỷ lệ cơ thể, trang phục, phụ kiện, chất liệu và phong cách đồ họa nguyên bản của ${imgTag} xuyên suốt toàn bộ video.
${imgTag} quyết định nhân vật là ai và trông như thế nào. ${vidTag} quyết định nhân vật chuyển động như thế nào. Không thiết kế lại nhân vật. Chỉ chuyển giao chuyển động.${audioLine}${extraLine}`;
};

export const MOTION_TEMPLATES = [
  {
    title: 'Motion Control Chuẩn (Đa dụng)',
    resolution: '768P',
    sceneHint: '',
    summary: 'Thay nhân vật chính bằng nhân vật ảnh mẫu, khóa chặt nhận diện, trang phục, phong cách 3D Game và sao chép sát 100% chuyển động + camera từ video mẫu.',
  },
  {
    title: 'Vũ đạo Trend TikTok',
    resolution: '1080P',
    sceneHint: 'Nhịp vũ đạo dứt khoát, động tác tay và ngón tay sắc nét, giữ biểu cảm tự nhiên cuốn hút theo từng beat nhạc.',
    summary: 'Tối ưu cho clip nhảy trend TikTok: khóa mặt & outfit nhân vật, bám sát từng nhịp động tác nhanh.',
  },
  {
    title: 'Sân khấu Audition Neon',
    resolution: '1080P',
    sceneHint: 'Ánh đèn sân khấu neon phản chiếu hài hòa lên trang phục và mái tóc mà vẫn bảo toàn nguyên màu gốc và chất liệu 3D Game của nhân vật.',
    summary: 'Phù hợp nhân vật Audition 3D biểu diễn trên sân khấu ánh sáng mạnh, giữ mượt tóc và phụ kiện.',
  },
];

export const MAX_MOTION_IMAGES = 1;

export const MAX_MOTION_VIDEOS = 1;

export const MAX_MOTION_FILES = MAX_MOTION_IMAGES + MAX_MOTION_VIDEOS;

export const MAX_MOTION_VIDEO_SECONDS = 15;

export const SUPPORTED_RATIO_VALUES: Array<{ id: string; value: number }> = [
  { id: '16:9', value: 16 / 9 },
  { id: '9:16', value: 9 / 16 },
  { id: '1:1', value: 1 },
  { id: '4:3', value: 4 / 3 },
  { id: '3:4', value: 3 / 4 },
  { id: '21:9', value: 21 / 9 },
];

export const detectClosestAspectRatio = (width: number, height: number): string => {
  if (!width || !height || !Number.isFinite(width / height)) return '9:16';
  const target = width / height;
  let best = SUPPORTED_RATIO_VALUES[0];
  let minDiff = Math.abs(target - best.value);
  for (const candidate of SUPPORTED_RATIO_VALUES.slice(1)) {
    const diff = Math.abs(target - candidate.value);
    if (diff < minDiff) {
      minDiff = diff;
      best = candidate;
    }
  }
  return best.id;
};

export const measureVideoMetadata = (src: string): Promise<{ duration: number; aspectRatio: string }> =>
  new Promise((resolve) => {
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.onloadedmetadata = () =>
      resolve({
        duration: Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 5,
        aspectRatio: detectClosestAspectRatio(v.videoWidth, v.videoHeight),
      });
    v.onerror = () => resolve({ duration: 5, aspectRatio: '9:16' });
    v.src = src;
  });

export function useMotionStudioController({
  feature,
  onNavigateView,
}: Preview10MotionStudioProps) {
const { notify } = useNotification();
  const { queueStats: rawQueueStats } = useConcurrency();
  const queueStats = getProviderQueueStats(rawQueueStats, 'tst');
  const queueLimits = getProviderConcurrencyLimits('tst');

  const [referenceItems, setReferenceItems] = useState<ReferenceMediaItem[]>([]);
  const [prompt, setPrompt] = useState('');
  const [motionModel, setMotionModel] = useState<string>('minimax-h3-motion');
  const [resolution, setResolution] = useState<string>('768P');
  const [aspectRatio, setAspectRatio] = useState<string>('9:16');
  const [promptExpansionMode, setPromptExpansionMode] = useState<'disabled' | 'balanced' | 'quality'>('disabled');
  const [speedUi, setSpeedUi] = useState<'Nhanh' | 'Tiết kiệm'>('Nhanh');
  const [serverUi, setServerUi] = useState('VIP 2');
  const [settingsOpen, setSettingsOpen] = useState(true);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [userBalance, setUserBalance] = useState<number | null>(null);
  const [userId, setUserId] = useState<string | undefined>(undefined);
  const [allJobs, setAllJobs] = useState<GeneratedImage[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'processing' | 'failed'>('all');
  const [gridCols, setGridCols] = useState<number>(() =>
    typeof window !== 'undefined' && window.innerWidth < 640 ? 2 : 6
  );
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [detailJob, setDetailJob] = useState<GeneratedImage | null>(null);
  const [workspaceTab, setWorkspaceTab] = useState<'templates' | 'results' | 'uploads'>('results');
  const [mobileSubTab, setMobileSubTab] = useState<'config' | 'results'>('config');
  const [panelCollapsed, setPanelCollapsed] = useState(false);

  const [uploadedHistoryAssets, setUploadedHistoryAssets] = useState<PickerAssetItem[]>(() => {
    try {
      const raw = window.localStorage.getItem('maxh3_uploaded_assets_default');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x: any) => x && typeof x.url === 'string' && x.url.startsWith('http')) : [];
    } catch {
      return [];
    }
  });

  const [runtimeModels, setRuntimeModels] = useState<TstRuntimeModel[]>([]);
  const [pricingEntries, setPricingEntries] = useState<TstPricingEntry[]>([]);
  const [auditionPricing, setAuditionPricing] = useState<ModelPricing[]>([]);
  const [overrides, setOverrides] = useState<AuditionPricingOverride[]>([]);
  const [providerConfig, setProviderConfig] = useState<GenerationProviderConfig | null>(null);
  const [discountConfig, setDiscountConfig] = useState<GenerationDiscountConfig | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const refVideoAudioInputRef = useRef<HTMLInputElement | null>(null);
  const lastAutoPromptRef = useRef<string>('');
  const defaultModelAppliedRef = useRef<boolean>(false);

  const isMaxH3Selected = isMaxH3VideoModel(motionModel);

  const refImages = useMemo(() => referenceItems.filter((item) => item.kind === 'image'), [referenceItems]);
  const refVideos = useMemo(() => referenceItems.filter((item) => item.kind === 'video'), [referenceItems]);
  const refAudios = useMemo(() => referenceItems.filter((item) => item.kind === 'audio'), [referenceItems]);

  const primaryVideoDurationSec = useMemo(() => {
    const firstVid = refVideos[0];
    return firstVid?.durationSec && firstVid.durationSec > 0 ? firstVid.durationSec : 5;
  }, [refVideos]);

  const referenceLabels = useMemo(() => {
    let i = 0;
    let v = 0;
    let a = 0;
    return referenceItems.map((item) => {
      if (item.kind === 'image') return `Image ${++i}`;
      if (item.kind === 'video') return `Video ${++v}`;
      return `Audio ${++a}`;
    });
  }, [referenceItems]);

  const promptMentions = useMemo<PromptMentionItem[]>(() => {
    let i = 0;
    let v = 0;
    let a = 0;
    return referenceItems.map((item) => {
      if (item.kind === 'image') {
        i += 1;
        return { token: `@image${i}`, label: `Image ${i}`, kind: 'image', url: item.url, fileName: item.name };
      }
      if (item.kind === 'video') {
        v += 1;
        return { token: `@video${v}`, label: `Video ${v}`, kind: 'video', url: item.url, fileName: item.name };
      }
      a += 1;
      return { token: `@audio${a}`, label: `Audio ${a}`, kind: 'audio', url: item.url, fileName: item.name };
    });
  }, [referenceItems]);

  const imageTokens = useMemo(
    () => promptMentions.filter((m) => m.kind === 'image').map((m) => m.token),
    [promptMentions],
  );
  const videoTokens = useMemo(
    () => promptMentions.filter((m) => m.kind === 'video').map((m) => m.token),
    [promptMentions],
  );
  const audioTokens = useMemo(
    () => promptMentions.filter((m) => m.kind === 'audio').map((m) => m.token),
    [promptMentions],
  );

  // For minimax-h3-motion, prompt is optional (max 1,500 chars) and MaxH3 docs explicitly advise
  // NOT auto-filling long motion instructions so the engine doesn't copy the original person.
  useEffect(() => {
    if (isMaxH3Selected) return;
    if (imageTokens.length === 0 && videoTokens.length === 0) return;
    const autoPrompt = buildUniversalMotionPrompt(imageTokens, videoTokens, audioTokens);
    setPrompt((prev) => {
      const trimmed = prev.trim();
      if (!trimmed || prev === lastAutoPromptRef.current) {
        lastAutoPromptRef.current = autoPrompt;
        return autoPrompt;
      }
      return prev;
    });
  }, [audioTokens, imageTokens, isMaxH3Selected, videoTokens]);

  // Sync resolution options cleanly when switching between MiniMax H3 Max and TST Motion Control
  useEffect(() => {
    if (isMaxH3Selected) {
      if (!MINIMAX_H3_MAX_SPEC.resolutions.includes(resolution)) {
        setResolution(MINIMAX_H3_MAX_SPEC.defaultResolution || '768P');
      }
    } else {
      if (resolution !== '720P' && resolution !== '1080P') {
        setResolution('1080P');
      }
    }
  }, [isMaxH3Selected, resolution]);

  const loadJobs = useCallback(async (forceRefresh = false) => {
    try {
      const all = await getAllImagesFromStorage({ forceRefresh });
      const fetched = all || [];
      setAllJobs((prev) => {
        const prevById = new Map<string, GeneratedImage>(prev.map((j) => [j.id, j]));
        const mergedFetched = fetched.map((f) => {
          const existing = prevById.get(f.id);
          if (existing && existing.status === 'completed' && existing.url && (f.status !== 'completed' || !f.url)) {
            return { ...f, status: 'completed' as const, progress: 100, url: existing.url };
          }
          return f;
        });
        const fetchedIds = new Set(mergedFetched.map((f) => f.id));
        const recentLocal = prev.filter(
          (item) =>
            !fetchedIds.has(item.id) &&
            Date.now() - (item.timestamp || 0) < 180_000 &&
            (item.status === 'queued' || item.status === 'processing' || (item.status === 'completed' && Boolean(item.url)))
        );
        return [...recentLocal, ...mergedFetched];
      });
    } catch {
      // ignore storage load error
    }
  }, []);

  const videoJobs = useMemo(
    () =>
      allJobs.filter(
        (item) =>
          item.assetType === 'video' &&
          (item.toolId === 'motion_control_gen' ||
            String(item.engine || '').toLowerCase().includes('motion') ||
            String(item.id || '').startsWith('mc-'))
      ),
    [allJobs],
  );

  const hasActiveJobs = useMemo(
    () => videoJobs.some((j) => j.status === 'queued' || j.status === 'processing'),
    [videoJobs],
  );

  useEffect(() => {
    if (!hasActiveJobs) return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
      void loadJobs();
    }, 4000);
    return () => window.clearInterval(timer);
  }, [hasActiveJobs, loadJobs]);

  useEffect(() => {
    let mounted = true;
    const loadProfile = () => {
      void getUserProfile()
        .then((p) => {
          if (mounted && p) {
            setUserBalance(Number(p.vcoin_balance || 0));
            setUserId(p.id);
          }
        })
        .catch(() => {});
    };
    loadProfile();
    void loadJobs();
    const onStorageUpdated = () => void loadJobs(true);
    window.addEventListener('balance_updated', loadProfile);
    window.addEventListener(QUEUE_SUBMITTED_EVENT, onStorageUpdated);
    window.addEventListener('storage_updated', onStorageUpdated);

    Promise.all([
      fetchTstModels(),
      fetchTstPricing(),
      getModelPricing(),
      getTstServerAvailabilityConfig(),
      getGenerationProviderConfig(),
      getGenerationDiscountConfig(),
    ])
      .then(([models, pricing, modelPrices, availability, provCfg, discCfg]) => {
        if (!mounted) return;
        const filteredModels: TstRuntimeModel[] = applyServerAvailabilityToRuntimeModels(models || [], availability);
        setRuntimeModels(filteredModels);
        setPricingEntries(sanitizePricingEntriesWithRuntimeModels(pricing || [], filteredModels));
        setAuditionPricing(modelPrices || []);
        setOverrides(
          (modelPrices || []).map((mp: ModelPricing) => ({
            modelId: mp.model_id,
            optionId: mp.option_id,
            auditionPriceVcoin: Number((mp as any).audition_price_vcoin ?? (mp as any).price_vcoin ?? 0),
          }))
        );
        if (provCfg) setProviderConfig(provCfg);
        if (discCfg) setDiscountConfig(discCfg);
      })
      .catch(() => {});

    const onTerminal = (ev: Event) => {
      const detail = (ev as CustomEvent).detail || {};
      if (detail.asset_type === 'video') {
        const targetId = String(detail.id || detail.generation_id || '');
        const nextUrl = String(detail.image_url || detail.result_url || '');
        const nextStatus = detail.status === 'failed' ? 'failed' : 'completed';
        if (targetId) {
          setAllJobs((prev) =>
            prev.map((j) =>
              j.id === targetId || j.jobId === targetId
                ? {
                    ...j,
                    status: nextStatus,
                    progress: nextStatus === 'completed' ? 100 : j.progress,
                    url: nextUrl || j.url,
                    error: detail.error_message || j.error,
                  }
                : j,
            ),
          );
          if (nextStatus === 'completed' && nextUrl) {
            void saveImageToLocalCache({
              id: targetId,
              jobId: targetId,
              url: nextUrl,
              prompt: String(detail.prompt || ''),
              timestamp: Date.now(),
              updatedAt: Date.now(),
              assetType: 'video',
              toolId: String(detail.tool_id || 'motion_control_gen'),
              toolName: String(detail.tool_name || 'Motion Control'),
              engine: String(detail.engine || 'MiniMax H3 Max'),
              status: 'completed',
              progress: 100,
            }).catch(() => {});
          }
        }
        void loadJobs(true);
      }
    };
    window.addEventListener('audition:generation-terminal', onTerminal);
    return () => {
      mounted = false;
      window.removeEventListener('balance_updated', loadProfile);
      window.removeEventListener(QUEUE_SUBMITTED_EVENT, onStorageUpdated);
      window.removeEventListener('storage_updated', onStorageUpdated);
      window.removeEventListener('audition:generation-terminal', onTerminal);
    };
  }, [loadJobs]);

  useEffect(() => {
    if (!discountConfig?.isActive) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [discountConfig?.isActive]);

  useEffect(() => {
    const storageKey = `maxh3_uploaded_assets_${userId || 'default'}`;
    try {
      const raw = window.localStorage.getItem(storageKey);
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed) && parsed.length > 0) {
        const valid = parsed.filter((x: any) => x && typeof x.url === 'string' && x.url.startsWith('http'));
        if (valid.length > 0) {
          setUploadedHistoryAssets((prev) => {
            const seen = new Set(prev.map((p) => p.url));
            return [...prev, ...valid.filter((v: PickerAssetItem) => !seen.has(v.url))].slice(0, 40);
          });
        }
      }
    } catch {
      // ignore storage read error
    }
    let active = true;
    const syncLocal = () => {
      void getLocalUploadHistory()
        .then((items) => {
          if (!active || items.length === 0) return;
          setUploadedHistoryAssets((prev) => {
            const seen = new Set(items.map((x) => x.url));
            return [
              ...items.map((it) => ({ id: it.id, url: it.url, label: it.label })),
              ...prev.filter((p) => !seen.has(p.url)),
            ].slice(0, 60);
          });
        })
        .catch(() => {});
    };
    syncLocal();
    window.addEventListener(LOCAL_UPLOAD_HISTORY_EVENT, syncLocal);
    return () => {
      active = false;
      window.removeEventListener(LOCAL_UPLOAD_HISTORY_EVENT, syncLocal);
    };
  }, [userId]);

  useEffect(() => {
    const persistable = uploadedHistoryAssets.filter((item) => item.url.startsWith('http')).slice(0, 40);
    try {
      const jsonStr = JSON.stringify(persistable);
      window.localStorage.setItem(`maxh3_uploaded_assets_${userId || 'default'}`, jsonStr);
      if (userId) {
        window.localStorage.setItem('maxh3_uploaded_assets_default', jsonStr);
      }
    } catch {
      // ignore quota error
    }
  }, [uploadedHistoryAssets, userId]);

  const getMaxH3Cost = useCallback(
    (res?: string) => {
      const optId = buildMaxH3PricingOptionId({ modelId: 'minimax-h3-motion', resolution: res }).toLowerCase();
      const norm = (v?: string) => String(v || '').trim().toLowerCase();
      const row =
        auditionPricing.find((p) => norm(p.model_id) === 'minimax-h3-motion' && norm(p.option_id) === optId) ||
        auditionPricing.find((p) => norm(p.model_id) === 'minimax-h3-max' && norm(p.option_id) === optId) ||
        auditionPricing.find(
          (p) =>
            (norm(p.model_id) === 'minimax-h3-motion' || norm(p.model_id) === 'minimax-h3-max') &&
            (norm(p.option_id) === 'maxh3-default' || norm(p.option_id) === 'default'),
        );
      return row && Number(row.audition_price_vcoin) > 0
        ? Math.ceil(Number(row.audition_price_vcoin))
        : MINIMAX_H3_MAX_SPEC.defaultVcoinPerVideo;
    },
    [auditionPricing],
  );

  const tstCostBreakdown = useMemo(
    () =>
      getMotionCostBreakdown({
        modelId: isMaxH3Selected ? 'motion-control-3.0' : motionModel,
        resolution: resolution.toLowerCase(),
        speed: uiSpeedToTst(speedUi) || 'fast',
        serverId: uiServerToTst(serverUi) || 'vip2',
        durationSeconds: primaryVideoDurationSec,
        pricingEntries,
        pricingOverrides: overrides,
      }),
    [isMaxH3Selected, motionModel, overrides, pricingEntries, primaryVideoDurationSec, resolution, serverUi, speedUi],
  );

  const originalCost = isMaxH3Selected
    ? getMaxH3Cost(resolution)
    : tstCostBreakdown.available
      ? tstCostBreakdown.vcoin
      : Math.max(15, primaryVideoDurationSec * 5);

  const discountActive = Boolean(
    discountConfig &&
      discountConfig.isActive &&
      discountConfig.discountPercent > 0 &&
      (discountConfig.appliesTo === 'all' || discountConfig.appliesTo === 'video') &&
      Date.parse(discountConfig.startTime) <= nowMs &&
      Date.parse(discountConfig.endTime) > nowMs
  );

  const estimatedCost =
    discountActive && discountConfig
      ? Math.max(1, Math.floor((originalCost * (100 - discountConfig.discountPercent)) / 100))
      : originalCost;

  const liveMotionModelOptions = useMemo<Preview10ModelOption[]>(() => {
    const allowed = getAllowedModelsForFeature(providerConfig, 'motion_control');
    const priority = providerConfig?.providerPriorityByFeature?.motion_control || ['maxh3', 'tst'];
    const minimaxBaseCost = getMaxH3Cost(isMaxH3Selected ? resolution : MINIMAX_H3_MAX_SPEC.defaultResolution);
    const minimaxFinalCost =
      discountActive && discountConfig
        ? Math.max(1, Math.floor((minimaxBaseCost * (100 - discountConfig.discountPercent)) / 100))
        : minimaxBaseCost;

    const minimaxOpt: Preview10ModelOption = {
      id: 'minimax-h3-motion',
      name: 'MiniMax H3 Motion Control',
      provider: 'minimax',
      providerLabel: 'MiniMax',
      tag: 'MOTION AI',
      costLabel: `${minimaxFinalCost} VC`,
      discountBadge: discountActive && discountConfig ? `-${discountConfig.discountPercent}%` : undefined,
      speedLabel: MINIMAX_H3_MAX_SPEC.etaLabel,
      resolutions: MINIMAX_H3_MAX_SPEC.resolutions,
      extraLabel: '2–15s · 1 ảnh + 1 video',
    };

    const buildTstOpt = (id: string, name: string, speedLabel: string, fallbackCost: string): Preview10ModelOption => {
      const bd = getMotionCostBreakdown({
        modelId: id,
        resolution: resolution === '720P' || resolution === '1080P' ? resolution.toLowerCase() : '1080p',
        speed: uiSpeedToTst(speedUi) || 'fast',
        serverId: uiServerToTst(serverUi) || 'vip2',
        durationSeconds: primaryVideoDurationSec,
        pricingEntries,
        pricingOverrides: overrides,
      });
      const discounted =
        bd.available && discountActive && discountConfig
          ? Math.max(1, Math.floor((bd.vcoin * (100 - discountConfig.discountPercent)) / 100))
          : bd.vcoin;
      return {
        id,
        name,
        provider: 'kling',
        providerLabel: 'Kling · TST',
        tag: 'DỰ PHÒNG',
        costLabel: bd.available ? `${discounted} VC` : fallbackCost,
        discountBadge: bd.available && discountActive && discountConfig ? `-${discountConfig.discountPercent}%` : undefined,
        speedLabel,
        resolutions: ['720P', '1080P'],
        extraLabel: '3–30s',
      };
    };

    const tstOpts: Preview10ModelOption[] = [
      buildTstOpt('motion-control-3.0', 'Motion Control 3.0', 'Mượt nhất', 'Từ 25 VC'),
      buildTstOpt('motion-control-2.6', 'Motion Control 2.6', 'Nhanh', 'Từ 20 VC'),
    ];

    const ordered = priority[0] === 'tst' ? [...tstOpts, minimaxOpt] : [minimaxOpt, ...tstOpts];
    const filtered = allowed ? ordered.filter((opt) => allowed.includes(opt.id)) : ordered;
    return filtered.length > 0 ? filtered : ordered;
  }, [
    discountActive,
    discountConfig,
    getMaxH3Cost,
    isMaxH3Selected,
    overrides,
    pricingEntries,
    primaryVideoDurationSec,
    providerConfig,
    resolution,
    serverUi,
    speedUi,
  ]);

  // Apply Admin default model for motion_control once config loads
  useEffect(() => {
    if (!providerConfig || defaultModelAppliedRef.current) return;
    defaultModelAppliedRef.current = true;
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 1024;
    const surface = isMobile ? 'mobile' : 'desktop';
    const configuredDefault = providerConfig.defaultModelByFeature?.motion_control?.[surface];
    if (configuredDefault && liveMotionModelOptions.some((opt) => opt.id === configuredDefault)) {
      setMotionModel(configuredDefault);
      return;
    }
    if (liveMotionModelOptions[0] && !liveMotionModelOptions.some((opt) => opt.id === motionModel)) {
      setMotionModel(liveMotionModelOptions[0].id);
    }
  }, [liveMotionModelOptions, motionModel, providerConfig]);

  const sessionOutputAssets = useMemo<PickerAssetItem[]>(() => {
    const seen = new Set<string>();
    const items: PickerAssetItem[] = [];
    for (const j of allJobs) {
      if (j.assetType === 'image' && j.url && (j.status === 'completed' || !j.status) && !seen.has(j.url)) {
        seen.add(j.url);
        items.push({ id: j.id, url: j.url, label: j.prompt || 'Ảnh AI' });
      }
    }
    return items.slice(0, 60);
  }, [allJobs]);

  const sessionHistoryAssets = useMemo<PickerAssetItem[]>(() => {
    const seen = new Set<string>();
    const merged: PickerAssetItem[] = [];
    for (const item of [...uploadedHistoryAssets, ...sessionOutputAssets]) {
      if (item.url && !seen.has(item.url)) {
        seen.add(item.url);
        merged.push(item);
      }
    }
    return merged;
  }, [sessionOutputAssets, uploadedHistoryAssets]);

  const ensureR2Url = useCallback(async (url: string, folder = 'inputs/motion-control', onProgress?: (percent: number) => void) => {
    const trimmed = String(url || '').trim();
    if (!trimmed.startsWith('data:')) {
      onProgress?.(100);
      return trimmed;
    }
    onProgress?.(5);
    const res = await fetch(trimmed);
    const blob = await res.blob();
    const ext = (blob.type.split('/')[1] || 'png').replace('jpeg', 'jpg');
    const file = new File([blob], `upload-${Date.now()}.${ext}`, { type: blob.type || 'image/png' });
    return uploadFileToR2(file, folder, onProgress);
  }, []);

  const handleUploadMotionVideo = async (files: FileList) => {
    const file = files[0];
    if (!file) return;
    const mime = String(file.type || '').toLowerCase();
    const ext = String(file.name.split('.').pop() || '').toLowerCase();
    const isVideo = mime.startsWith('video/') || ['mp4', 'mov', 'webm', 'mkv'].includes(ext);
    if (!isVideo) {
      notify('Chỉ hỗ trợ tải lên tệp video (MP4, MOV, WEBM). Không cần tải riêng audio vì video đã có sẵn âm thanh.', 'warning');
      return;
    }
    if (file.size > 100 * 1024 * 1024) {
      notify(`${file.name} vượt quá 100 MB.`, 'warning');
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const tempId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setUploadingMedia(true);
    try {
      const { duration: rawDuration, aspectRatio: detectedAspectRatio } = await measureVideoMetadata(objectUrl);

      if (rawDuration < 2 || rawDuration > MAX_MOTION_VIDEO_SECONDS) {
        URL.revokeObjectURL(objectUrl);
        notify(
          `Video mẫu dài ${rawDuration.toFixed(1)}s — MaxH3 yêu cầu video mẫu từ 2 đến ${MAX_MOTION_VIDEO_SECONDS} giây.`,
          'warning',
        );
        return;
      }

      const durationSec = Math.max(2, Math.min(MAX_MOTION_VIDEO_SECONDS, Math.round(rawDuration)));
      setAspectRatio(detectedAspectRatio);

      // Show instant thumbnail immediately with live % progress overlay
      const optimisticVideoItem: ReferenceMediaItem = {
        id: tempId,
        kind: 'video',
        url: objectUrl,
        name: file.name,
        durationSec,
        uploading: true,
        uploadProgress: 3,
      };
      setReferenceItems((prev) => [...prev.filter((item) => item.kind !== 'video'), optimisticVideoItem]);

      const fallbackMime =
        ext === 'mov' ? 'video/quicktime' : ext === 'webm' ? 'video/webm' : 'video/mp4';
      const uploadTarget = file.type ? file : new File([file], file.name, { type: fallbackMime });
      const url = await uploadFileToR2(uploadTarget, 'inputs/motion-control', (pct) => {
        setReferenceItems((prev) =>
          prev.map((item) => (item.id === tempId ? { ...item, uploadProgress: pct } : item)),
        );
      });

      setReferenceItems((prev) =>
        prev.map((item) =>
          item.id === tempId ? { ...item, url, uploading: false, uploadProgress: 100 } : item,
        ),
      );
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
      notify(`Đã tải video mẫu (${durationSec}s · ${detectedAspectRatio}).`, 'success');
    } catch (err: any) {
      setReferenceItems((prev) => prev.filter((item) => item.id !== tempId));
      URL.revokeObjectURL(objectUrl);
      notify(`Lỗi tải video mẫu: ${err?.message || err}`, 'error');
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleApplyStandardPrompt = useCallback(
    (sceneHint?: string) => {
      const generated = buildUniversalMotionPrompt(imageTokens, videoTokens, audioTokens, sceneHint);
      lastAutoPromptRef.current = generated;
      setPrompt(generated);
      notify(
        `Đã áp dụng mẫu Motion Control chuẩn (${imageTokens.join(', ') || '@image1'} + ${videoTokens.join(', ') || '@video1'}).`,
        'success',
      );
    },
    [audioTokens, imageTokens, notify, videoTokens],
  );

  const handleRender = async () => {
    if (isSubmitting || uploadingMedia) return;
    if (refImages.length === 0) {
      notify('Vui lòng tải lên ít nhất 1 Ảnh nhân vật trước khi tạo Motion Control.', 'warning');
      return;
    }
    if (refVideos.length === 0) {
      notify('Vui lòng tải lên ít nhất 1 Video mẫu chuyển động.', 'warning');
      return;
    }

    if (primaryVideoDurationSec < 2 || primaryVideoDurationSec > MAX_MOTION_VIDEO_SECONDS) {
      notify(`Video gốc dài ${primaryVideoDurationSec}s — cần từ 2 đến ${MAX_MOTION_VIDEO_SECONDS} giây theo chuẩn MaxH3.`, 'warning');
      return;
    }

    if (!isMaxH3Selected && (primaryVideoDurationSec < 3 || primaryVideoDurationSec > MAX_MOTION_VIDEO_SECONDS)) {
      notify(`Video gốc dài ${primaryVideoDurationSec}s — Motion Control TST chỉ hỗ trợ từ 3 đến ${MAX_MOTION_VIDEO_SECONDS} giây.`, 'warning');
      return;
    }

    setIsSubmitting(true);
    try {
      let freshBalance = Number(userBalance ?? 0);
      let freshProfileId = userId;
      if (freshBalance < estimatedCost) {
        const freshProfile = await getUserProfile({ force: true }).catch(() => null);
        freshBalance = Number(freshProfile?.vcoin_balance ?? freshBalance);
        freshProfileId = freshProfile?.id || userId;
        setUserBalance(freshBalance);
      }

      if (freshBalance < estimatedCost) {
        notify(`Số dư (${freshBalance} VC) chưa đủ ${estimatedCost} VC.`, 'warning');
        onNavigateView?.('topup');
        return;
      }

      if (!isMaxH3Selected) {
        if (queueStats.myVideoProcessing >= queueLimits.user.videoProcessing) {
          notify(`Bạn đang có ${queueStats.myVideoProcessing}/${queueLimits.user.videoProcessing} video đang xử lý. Vui lòng chờ hoàn tất.`, 'warning');
          return;
        }
        if (queueStats.myQueued >= queueLimits.user.queued) {
          notify(`Hàng chờ của bạn đã đạt tối đa ${queueLimits.user.queued} job.`, 'warning');
          return;
        }
      }

      const rawPrompt = isMaxH3Selected
        ? prompt.trim().slice(0, MINIMAX_H3_MAX_SPEC.promptMaxChars)
        : prompt.trim() || buildUniversalMotionPrompt(imageTokens, videoTokens, audioTokens);
      const maxH3NormalizedPrompt = rawPrompt
        .replace(/@image(\d+)\b/gi, 'Image $1')
        .replace(/@video(\d+)\b/gi, 'Video $1')
        .replace(/@audio(\d+)\b/gi, 'Audio $1');
      const finalPrompt = isMaxH3Selected ? maxH3NormalizedPrompt : rawPrompt;

      setWorkspaceTab('results');
      setMobileSubTab('results');

      if (isMaxH3Selected) {
        const uploadedImages = await Promise.all(refImages.slice(0, 1).map((r) => ensureR2Url(r.url, 'inputs/motion-control')));
        const uploadedVideos = await Promise.all(refVideos.slice(0, 1).map((r) => ensureR2Url(r.url, 'inputs/motion-control')));

        if (uploadedImages.some((u) => !u || u.startsWith('data:'))) {
          throw new Error('Không thể tải ảnh nhân vật lên R2. Vui lòng thử lại.');
        }
        if (uploadedVideos.some((u) => !u || u.startsWith('data:'))) {
          throw new Error('Không thể tải video mẫu lên R2. Vui lòng thử lại.');
        }

        const lockedMotionPrompt = buildAuditionVideoLockedPrompt(finalPrompt, {
          mode: 'motion',
          hasReferenceImage: true,
          maxChars: MINIMAX_H3_MAX_SPEC.promptMaxChars,
        });

        const recipePayload: VideoGenerateRecipePayload = {
          recipeType: 'video_generate_recipe_v1',
          provider: 'maxh3',
          mode: 'reference',
          modelId: 'minimax-h3-motion',
          prompt: lockedMotionPrompt,
          duration: String(Math.max(2, Math.min(MAX_MOTION_VIDEO_SECONDS, primaryVideoDurationSec))),
          resolution,
          promptExpansionMode,
          aspectRatio,
          pricingOptionId: buildMaxH3PricingOptionId({ modelId: 'minimax-h3-motion', resolution }),
          referenceImageUrls: uploadedImages,
          referenceVideoUrls: uploadedVideos,
        };

        const jobId =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `mc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const enqueueRes = await enqueueServerJob({
          id: jobId,
          engine: 'MiniMax H3 Motion Control',
          queueKind: 'video_generate',
          assetType: 'video',
          toolId: 'motion_control_gen',
          toolName: 'Motion Control · MiniMax H3 Motion',
          prompt: finalPrompt || 'Motion Control (tự thay nhân vật theo video)',
          queuePayload: {
            ...recipePayload,
            reference_image_urls: uploadedImages,
            reference_video_urls: uploadedVideos,
            prompt_expansion_mode: promptExpansionMode,
            __recipePayload: recipePayload,
          },
          costVcoin: estimatedCost,
        });

        const resolvedJobId = String(enqueueRes?.job?.id || jobId);
        const optimisticJob: GeneratedImage = {
          id: resolvedJobId,
          jobId: resolvedJobId,
          url: '',
          prompt: finalPrompt || 'Motion Control (tự thay nhân vật theo video)',
          timestamp: Date.now(),
          updatedAt: Date.now(),
          toolId: 'motion_control_gen',
          toolName: 'Motion Control · MiniMax H3 Motion',
          engine: 'MiniMax H3 Motion Control',
          assetType: 'video',
          status: 'queued',
          userId: freshProfileId,
          queueKind: 'video_generate',
        };
        await saveImageToLocalCache(optimisticJob).catch(() => {});
        notify(`Đã gửi lệnh MiniMax H3 Motion Control (${estimatedCost} Vcoin).`, 'success');
      } else {
        const stagedImg = await ensureR2Url(refImages[0].url, 'inputs/motion-control');
        const stagedVid = await ensureR2Url(refVideos[0].url, 'inputs/motion-control');
        if (!stagedImg || !stagedVid || stagedImg.startsWith('data:') || stagedVid.startsWith('data:')) {
          throw new Error('Không thể tải tệp lên Cloudflare R2. Vui lòng thử lại.');
        }

        const jobId =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `mc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const lockedTstMotionPrompt = buildAuditionVideoLockedPrompt(finalPrompt, {
          mode: 'motion',
          hasReferenceImage: true,
        });
        const queuePayload: MotionGenerateRecipePayload = {
          recipeType: 'motion_generate_recipe_v1',
          modelId: motionModel,
          prompt: lockedTstMotionPrompt,
          resolution: resolution.toLowerCase(),
          speed: uiSpeedToTst(speedUi),
          serverId: uiServerToTst(serverUi),
          backgroundSource: 'input_image',
          characterImage: stagedImg,
          motionVideoDataUrl: stagedVid,
          motionVideoDurationSeconds: primaryVideoDurationSec,
        };
        const enqueueRes = await enqueueServerJob({
          id: jobId,
          prompt: finalPrompt,
          toolId: feature.id,
          toolName: feature.name.en,
          engine: motionModel,
          assetType: 'video',
          costVcoin: estimatedCost,
          queueKind: 'motion_generate',
          clientPlatform: 'desktop',
          queuePayload,
        });

        const resolvedJobId = String(enqueueRes?.job?.id || jobId);
        const optimisticJob: GeneratedImage = {
          id: resolvedJobId,
          url: '',
          prompt: finalPrompt,
          timestamp: Date.now(),
          updatedAt: Date.now(),
          toolId: feature.id,
          toolName: feature.name.en,
          engine: motionModel,
          assetType: 'video',
          status: 'queued',
          userId: freshProfileId,
          queueKind: 'motion_generate',
        };
        await saveImageToLocalCache(optimisticJob).catch(() => {});
        notify(`Đã gửi lệnh Motion Control (${estimatedCost} Vcoin).`, 'success');
      }

      window.dispatchEvent(new Event('balance_updated'));
      window.dispatchEvent(new Event(QUEUE_SUBMITTED_EVENT));
      void loadJobs();
    } catch (err: any) {
      notify(err?.message || 'Không thể gửi lệnh Motion Control.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const activeResolutions = isMaxH3Selected ? MINIMAX_H3_MAX_SPEC.resolutions : ['720P', '1080P'];
  const promptMaxChars = isMaxH3Selected ? MINIMAX_H3_MAX_SPEC.promptMaxChars : 2500;

  
  return {
    feature,
    onNavigateView,
    notify,
    rawQueueStats,
    queueStats,
    queueLimits,
    referenceItems,
    setReferenceItems,
    prompt,
    setPrompt,
    motionModel,
    setMotionModel,
    resolution,
    setResolution,
    aspectRatio,
    setAspectRatio,
    promptExpansionMode,
    setPromptExpansionMode,
    speedUi,
    setSpeedUi,
    serverUi,
    setServerUi,
    settingsOpen,
    setSettingsOpen,
    isSubmitting,
    setIsSubmitting,
    uploadingMedia,
    setUploadingMedia,
    pickerOpen,
    setPickerOpen,
    userBalance,
    setUserBalance,
    userId,
    setUserId,
    allJobs,
    setAllJobs,
    statusFilter,
    setStatusFilter,
    gridCols,
    setGridCols,
    selectMode,
    setSelectMode,
    selectedIds,
    setSelectedIds,
    detailJob,
    setDetailJob,
    workspaceTab,
    setWorkspaceTab,
    mobileSubTab,
    setMobileSubTab,
    panelCollapsed,
    setPanelCollapsed,
    uploadedHistoryAssets,
    setUploadedHistoryAssets,
    runtimeModels,
    setRuntimeModels,
    pricingEntries,
    setPricingEntries,
    auditionPricing,
    setAuditionPricing,
    overrides,
    setOverrides,
    providerConfig,
    setProviderConfig,
    discountConfig,
    setDiscountConfig,
    nowMs,
    setNowMs,
    refVideoAudioInputRef,
    lastAutoPromptRef,
    defaultModelAppliedRef,
    isMaxH3Selected,
    refImages,
    refVideos,
    refAudios,
    primaryVideoDurationSec,
    referenceLabels,
    promptMentions,
    imageTokens,
    videoTokens,
    audioTokens,
    loadJobs,
    videoJobs,
    hasActiveJobs,
    getMaxH3Cost,
    tstCostBreakdown,
    originalCost,
    discountActive,
    estimatedCost,
    liveMotionModelOptions,
    sessionOutputAssets,
    sessionHistoryAssets,
    ensureR2Url,
    handleUploadMotionVideo,
    handleApplyStandardPrompt,
    handleRender,
    activeResolutions,
    promptMaxChars,
  };
}

export type MotionStudioController = ReturnType<typeof useMotionStudioController>;
