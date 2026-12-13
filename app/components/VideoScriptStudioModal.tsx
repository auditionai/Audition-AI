import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useModalViewportLock } from '../../components/useModalViewportLock';
import { useNotification } from '../../components/NotificationSystem';
import { getSupabaseSession } from '../../services/supabaseClient';
import { PvIcon } from '../../preview/shared/PreviewIcons';
import {
  buildReferenceImagesKey,
  deleteSavedVideoScript,
  loadSavedVideoScripts,
  prepareThumbnailsForStorage,
  upsertSavedVideoScript,
  type SavedVideoScriptItem,
} from '../../services/videoScriptHistoryService';

export interface VideoScriptScene {
  index: number;
  timeRange: string;
  setting: string;
  action: string;
  emotion: string;
  camera: string;
  effects: string;
  dialogue: string;
}

export interface GeneratedVideoScriptResult {
  title: string;
  characterAnalysis: {
    subject: string;
    atmosphere: string;
  };
  musicSuggestion: string;
  scenes: VideoScriptScene[];
  videoPrompt: string;
}

export interface VideoScriptStudioModalProps {
  open: boolean;
  onClose: () => void;
  onApplyPrompt: (compiledPrompt: string) => void;
  referenceImages: string[];
  initialDurationSeconds?: number;
  userBalance: number | null;
  onTopUp?: () => void;
}

const SCRIPT_COST = 2;
const CF_WORKER_FALLBACK_ORIGIN = 'https://auditionai-api-worker.kaunaxi758.workers.dev';

const resolveScriptApiUrl = () => {
  if (typeof window === 'undefined') return '/api/aellm-video-script';
  const host = window.location.hostname.toLowerCase();
  if (host === 'auditionai.io.vn' || host === 'www.auditionai.io.vn') {
    return '/api/aellm-video-script';
  }
  return `${CF_WORKER_FALLBACK_ORIGIN}/api/aellm-video-script`;
};

const compressImageForScriptVision = (src: string, maxDim = 640): Promise<string> =>
  new Promise((resolve) => {
    if (typeof window === 'undefined' || !src) return resolve(src);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => resolve(src), 4000);
    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (!w || !h) return resolve(src);
        const scale = Math.min(1, maxDim / Math.max(w, h));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(src);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
        resolve(dataUrl.startsWith('data:image/') ? dataUrl : src);
      } catch {
        resolve(src);
      }
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(src);
    };
    img.src = src;
  });

const VOICE_OPTIONS = [
  { id: 'none', label: 'Không có voice' },
  { id: 'Tiếng Việt', label: 'Tiếng Việt' },
  { id: 'Tiếng Anh', label: 'Tiếng Anh' },
  { id: 'Tiếng Trung', label: 'Tiếng Trung' },
  { id: 'Tiếng Nhật', label: 'Tiếng Nhật' },
  { id: 'Tiếng Hàn', label: 'Tiếng Hàn' },
];

const STYLE_OPTIONS = [
  'Cinematic điện ảnh',
  'MV K-Pop / Audition',
  'Cyberpunk Neon',
  'Ngọt ngào Romantic',
  'Y2K Streetwear',
  '3D Fantasy huyền ảo',
  'Đời thường Aesthetic',
];

const THEME_OPTIONS = [
  'Vũ đạo & Sân khấu',
  'Thời trang & Thần thái',
  'Tình yêu Couple',
  'Hành động ngầu',
  'Chill & Lãng mạn',
  'Biến hình TikTok',
];

const CAMERA_ANGLE_OPTIONS = [
  'Cận mặt (Close-up)',
  'Trung cảnh (Medium)',
  'Toàn cảnh (Wide)',
  'Xoay 360° Orbit',
  'Góc thấp ngầu',
  'Theo chân mượt',
  'Zoom chậm tiến vào',
  'Góc cao toàn sân khấu',
];

const EFFECT_OPTIONS = [
  'Ánh sáng sân khấu',
  'Hạt sáng lấp lánh',
  'Slow-motion mượt',
  'Chuyển cảnh điện ảnh',
  'Tuyết / Hoa bay',
  'Đèn Neon phản chiếu',
  'Xóa phông chiều sâu',
];

const MUSIC_GENRE_OPTIONS = [
  'Không chọn',
  'K-Pop Dance',
  'EDM / Vinahouse',
  'Lo-fi Chill',
  'Ballad nhẹ nhàng',
  'Hip-Hop / Trap',
  'Epic điện ảnh',
];

const PROCESSING_STAGES = [
  { minPct: 0, label: 'Đang xác thực & kết nối máy chủ kịch bản AI' },
  { minPct: 22, label: 'Đang quan sát ảnh tham chiếu (nhân vật 3D, trang phục, bối cảnh)' },
  { minPct: 55, label: 'Đang dàn dựng phân cảnh, góc máy & nhịp chuyển động theo giây' },
  { minPct: 82, label: 'Đang hoàn thiện kịch bản tiếng Việt & tổng hợp prompt video' },
];

const getCurrentPvMode = (): 'light' | 'dark' => {
  if (typeof document === 'undefined') return 'light';
  const el = document.querySelector('.pv-theme-10[data-pv-mode]');
  return el?.getAttribute('data-pv-mode') === 'dark' ? 'dark' : 'light';
};

const compileEditedScriptToPrompt = (script: GeneratedVideoScriptResult): string => {
  const lines: string[] = [];
  if (script.characterAnalysis?.subject) {
    lines.push(`Nhân vật: ${script.characterAnalysis.subject}.`);
  }
  if (script.characterAnalysis?.atmosphere) {
    lines.push(`Không khí & bối cảnh: ${script.characterAnalysis.atmosphere}.`);
  }
  for (const sc of script.scenes) {
    const parts = [
      `[${sc.timeRange}]`,
      sc.setting ? `Bối cảnh: ${sc.setting}.` : '',
      sc.action ? `Hành động: ${sc.action}.` : '',
      sc.emotion ? `Biểu cảm: ${sc.emotion}.` : '',
      sc.camera ? `Góc máy: ${sc.camera}.` : '',
      sc.effects ? `Hiệu ứng: ${sc.effects}.` : '',
      sc.dialogue ? `Thoại: "${sc.dialogue}".` : '',
    ].filter(Boolean);
    lines.push(parts.join(' '));
  }
  if (script.musicSuggestion) {
    lines.push(`Âm nhạc: ${script.musicSuggestion}.`);
  }
  return lines.join('\n').trim();
};

export const VideoScriptStudioModal: React.FC<VideoScriptStudioModalProps> = ({
  open,
  onClose,
  onApplyPrompt,
  referenceImages,
  initialDurationSeconds = 10,
  userBalance,
  onTopUp,
}) => {
  useModalViewportLock(open);
  const { notify } = useNotification();

  const [sceneMode, setSceneMode] = useState<'animate_existing' | 'new_scene'>('animate_existing');
  const [durationSeconds, setDurationSeconds] = useState<number>(() =>
    Math.max(3, Math.min(15, Math.round(initialDurationSeconds || 10))),
  );
  const [sceneCount, setSceneCount] = useState<number>(3);
  const [voiceLanguage, setVoiceLanguage] = useState<string>('none');
  const [style, setStyle] = useState<string>(STYLE_OPTIONS[0]);
  const [theme, setTheme] = useState<string>(THEME_OPTIONS[0]);
  const [cameraAngles, setCameraAngles] = useState<string[]>(['Trung cảnh (Medium)', 'Cận mặt (Close-up)']);
  const [effects, setEffects] = useState<string[]>(['Ánh sáng sân khấu']);
  const [musicGenre, setMusicGenre] = useState<string>('K-Pop Dance');
  const [userNotes, setUserNotes] = useState<string>('');

  const [desktopTab, setDesktopTab] = useState<'studio' | 'saved'>('studio');
  const [mobileTab, setMobileTab] = useState<'config' | 'result' | 'saved'>('config');
  const [generating, setGenerating] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<GeneratedVideoScriptResult | null>(null);
  const [editedScenes, setEditedScenes] = useState<VideoScriptScene[]>([]);
  const [editedPrompt, setEditedPrompt] = useState<string>('');
  const [useCustomPrompt, setUseCustomPrompt] = useState(false);
  const [generationCount, setGenerationCount] = useState(0);

  const [historyUserId, setHistoryUserId] = useState<string | null>(null);
  const [savedScripts, setSavedScripts] = useState<SavedVideoScriptItem[]>([]);
  const [activeSavedId, setActiveSavedId] = useState<string | null>(null);
  const [hasUnsavedEdits, setHasUnsavedEdits] = useState(false);
  const [savedFilter, setSavedFilter] = useState<'all' | 'current_ref'>('all');
  const [savedSearch, setSavedSearch] = useState('');

  useEffect(() => {
    if (!open) return;
    setDurationSeconds(Math.max(3, Math.min(15, Math.round(initialDurationSeconds || 10))));
    let cancelled = false;
    void getSupabaseSession().then((session) => {
      if (cancelled) return;
      const uid = session?.user?.id || null;
      setHistoryUserId(uid);
      setSavedScripts(loadSavedVideoScripts(uid));
    });
    return () => {
      cancelled = true;
    };
  }, [initialDurationSeconds, open]);

  // Keep cameraAngles strictly <= sceneCount whenever sceneCount is lowered
  useEffect(() => {
    setCameraAngles((prev) => (prev.length > sceneCount ? prev.slice(0, sceneCount) : prev));
  }, [sceneCount]);

  // Live animated progress bar while AI writes script
  useEffect(() => {
    if (!generating) return;
    setProgressPct(8);
    setElapsedSec(0);
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      const sec = Math.floor((Date.now() - startedAt) / 1000);
      setElapsedSec(sec);
      setProgressPct((prev) => {
        if (prev >= 95) return 95;
        // Smoothly pace over ~60-120s instead of stalling early at 94%
        const target =
          sec <= 15
            ? 8 + Math.round((sec / 15) * 20)
            : sec <= 45
              ? 28 + Math.round(((sec - 15) / 30) * 32)
              : sec <= 90
                ? 60 + Math.round(((sec - 45) / 45) * 26)
                : 86 + Math.min(9, Math.floor((sec - 90) / 10));
        return Math.min(95, Math.max(prev, target));
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [generating]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !generating) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [generating, onClose, open]);

  const validRefImages = useMemo(
    () =>
      referenceImages
        .filter((u) => typeof u === 'string' && (u.startsWith('https://') || u.startsWith('data:image/')))
        .slice(0, 4),
    [referenceImages],
  );

  const hasReferenceImages = validRefImages.length > 0;
  const currentReferenceKey = useMemo(() => buildReferenceImagesKey(validRefImages), [validRefImages]);

  const matchingCurrentRefCount = useMemo(() => {
    if (!currentReferenceKey) return 0;
    return savedScripts.filter((item) => item.referenceKey && item.referenceKey === currentReferenceKey).length;
  }, [currentReferenceKey, savedScripts]);

  const filteredSavedScripts = useMemo(() => {
    const q = savedSearch.trim().toLowerCase();
    return savedScripts.filter((item) => {
      if (savedFilter === 'current_ref' && currentReferenceKey) {
        if (item.referenceKey !== currentReferenceKey) return false;
      }
      if (!q) return true;
      const hay = [
        item.script.title,
        item.config.style,
        item.config.theme,
        item.script.characterAnalysis?.subject,
        item.editedPrompt,
        ...(item.editedScenes || []).map((s) => `${s.setting} ${s.action}`),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [currentReferenceKey, savedFilter, savedScripts, savedSearch]);

  const toggleCameraAngle = (angle: string) => {
    if (cameraAngles.includes(angle)) {
      setCameraAngles(cameraAngles.filter((item) => item !== angle));
    } else if (cameraAngles.length < sceneCount) {
      setCameraAngles([...cameraAngles, angle]);
    } else {
      notify(`Bạn đang chọn ${sceneCount} cảnh quay — tối đa ${sceneCount} góc máy (mỗi cảnh 1 góc máy riêng).`, 'info');
    }
  };

  const toggleEffect = (ef: string) => {
    if (effects.includes(ef)) {
      setEffects(effects.filter((item) => item !== ef));
    } else if (effects.length < 3) {
      setEffects([...effects, ef]);
    } else {
      notify('Chỉ nên chọn tối đa 3 hiệu ứng để video mượt và không bị rối.', 'info');
    }
  };

  const insufficientBalance = userBalance !== null && userBalance < SCRIPT_COST;

  const handleGenerate = async (isRegenerate = false) => {
    if (generating) return;
    if (!hasReferenceImages) {
      const missingMsg =
        'Thiếu ảnh tham chiếu! Vui lòng tải lên ít nhất 1 ảnh nhân vật ở giao diện Tạo Video trước khi tạo kịch bản AI.';
      setErrorMsg(missingMsg);
      setDesktopTab('studio');
      setMobileTab('config');
      notify(missingMsg, 'error');
      return;
    }
    if (insufficientBalance) {
      notify(`Số dư hiện tại (${userBalance} VC) chưa đủ ${SCRIPT_COST} Vcoin để viết kịch bản.`, 'warning');
      return;
    }

    setErrorMsg(null);
    setGenerating(true);
    setDesktopTab('studio');
    setMobileTab('result'); // Immediately show live progress on Mobile!

    try {
      const session = await getSupabaseSession();
      const token = session?.access_token;
      const uid = session?.user?.id || historyUserId;
      if (!token) {
        throw new Error('Vui lòng đăng nhập để sử dụng Kịch bản AI.');
      }

      const previousScriptSummary =
        isRegenerate && result
          ? `${result.title} — ${editedScenes.map((s) => `[${s.timeRange}] ${s.action}`).join(' | ')}`
          : '';

      const preparedImages = await Promise.all(
        validRefImages.map((u) => compressImageForScriptVision(u, 640)),
      );

      const resp = await fetch(resolveScriptApiUrl(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          referenceImages: preparedImages,
          durationSeconds,
          sceneMode,
          sceneCount,
          voiceLanguage,
          style,
          theme,
          cameraAngles: cameraAngles.slice(0, sceneCount),
          effects,
          musicGenre,
          userNotes: userNotes.trim(),
          previousScriptSummary,
          variationSeed: isRegenerate ? `${Date.now()}-${generationCount + 1}` : '',
        }),
      });

      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.success || !data?.script) {
        throw new Error(data?.error || `Không thể tạo kịch bản lúc này (mã ${resp.status}).`);
      }

      setProgressPct(100);
      const nextScript = data.script as GeneratedVideoScriptResult;
      const nextScenes = nextScript.scenes || [];
      const compiled = nextScript.videoPrompt || compileEditedScriptToPrompt(nextScript);
      setResult(nextScript);
      setEditedScenes(nextScenes);
      setEditedPrompt(compiled);
      setUseCustomPrompt(false);
      setGenerationCount((c) => c + 1);

      // Auto-save to "Kịch bản đã tạo" bound to the uploaded reference image(s)
      const now = Date.now();
      const newId = `vs_${now}_${Math.random().toString(36).slice(2, 8)}`;
      const thumbs = await prepareThumbnailsForStorage(validRefImages);
      const savedItem: SavedVideoScriptItem = {
        id: newId,
        createdAt: now,
        updatedAt: now,
        referenceThumbnails: thumbs,
        referenceKey: buildReferenceImagesKey(validRefImages),
        config: {
          durationSeconds,
          sceneCount,
          sceneMode,
          voiceLanguage,
          style,
          theme,
          cameraAngles: cameraAngles.slice(0, sceneCount),
          effects: [...effects],
          musicGenre,
          userNotes: userNotes.trim(),
        },
        script: nextScript,
        editedScenes: nextScenes,
        editedPrompt: compiled,
        useCustomPrompt: false,
      };
      const updatedList = upsertSavedVideoScript(savedItem, uid);
      setHistoryUserId(uid);
      setSavedScripts(updatedList);
      setActiveSavedId(newId);
      setHasUnsavedEdits(false);

      window.dispatchEvent(new Event('balance_updated'));
      notify(
        isRegenerate
          ? `Đã tạo kịch bản mới & lưu vào Kịch bản đã tạo (-${SCRIPT_COST} Vcoin).`
          : `Đã tạo xong & lưu vào tab Kịch bản đã tạo (-${SCRIPT_COST} Vcoin).`,
        'success',
      );
    } catch (err: any) {
      const msg = err?.message || 'Lỗi khi tạo kịch bản video AI.';
      setErrorMsg(msg);
      window.dispatchEvent(new Event('balance_updated'));
      notify(msg, 'error');
    } finally {
      setGenerating(false);
    }
  };

  const persistCurrentEdits = (silent = false) => {
    if (!result || !activeSavedId) return;
    const existing = savedScripts.find((item) => item.id === activeSavedId);
    if (!existing) return;
    const compiled = (
      useCustomPrompt ? editedPrompt : compileEditedScriptToPrompt({ ...result, scenes: editedScenes })
    ).trim();
    const updatedItem: SavedVideoScriptItem = {
      ...existing,
      updatedAt: Date.now(),
      editedScenes,
      editedPrompt: compiled,
      useCustomPrompt,
    };
    const nextList = upsertSavedVideoScript(updatedItem, historyUserId);
    setSavedScripts(nextList);
    setHasUnsavedEdits(false);
    if (!silent) {
      notify('Đã lưu chỉnh sửa kịch bản thành công!', 'success');
    }
  };

  const handleLoadSavedForEdit = (item: SavedVideoScriptItem) => {
    setResult(item.script);
    setEditedScenes(item.editedScenes || item.script.scenes || []);
    setEditedPrompt(item.editedPrompt || compileEditedScriptToPrompt(item.script));
    setUseCustomPrompt(Boolean(item.useCustomPrompt));
    setDurationSeconds(item.config.durationSeconds || 10);
    setSceneCount(item.config.sceneCount || (item.editedScenes?.length || 3));
    setSceneMode(item.config.sceneMode || 'animate_existing');
    setVoiceLanguage(item.config.voiceLanguage || 'none');
    setStyle(item.config.style || STYLE_OPTIONS[0]);
    setTheme(item.config.theme || THEME_OPTIONS[0]);
    setCameraAngles(item.config.cameraAngles || []);
    setEffects(item.config.effects || []);
    setMusicGenre(item.config.musicGenre || 'Không chọn');
    setUserNotes(item.config.userNotes || '');
    setActiveSavedId(item.id);
    setHasUnsavedEdits(false);
    setErrorMsg(null);
    setDesktopTab('studio');
    setMobileTab('result');
    notify('Đã mở kịch bản để xem & chỉnh sửa (miễn phí).', 'info');
  };

  const handleApplySavedDirectly = (item: SavedVideoScriptItem) => {
    const finalPrompt = (
      item.useCustomPrompt
        ? item.editedPrompt
        : compileEditedScriptToPrompt({ ...item.script, scenes: item.editedScenes || item.script.scenes || [] })
    ).trim();
    if (!finalPrompt) return;
    onApplyPrompt(finalPrompt);
    notify('Đã áp dụng kịch bản đã lưu vào ô Mô tả video!', 'success');
    onClose();
  };

  const handleDeleteSaved = (id: string) => {
    const nextList = deleteSavedVideoScript(id, historyUserId);
    setSavedScripts(nextList);
    if (activeSavedId === id) {
      setActiveSavedId(null);
      setHasUnsavedEdits(false);
    }
    notify('Đã xóa kịch bản khỏi danh sách đã lưu.', 'info');
  };

  const handleSceneFieldChange = (idx: number, field: keyof VideoScriptScene, value: string) => {
    setEditedScenes((prev) => {
      const next = prev.map((sc, i) => (i === idx ? { ...sc, [field]: value } : sc));
      if (result && !useCustomPrompt) {
        setEditedPrompt(compileEditedScriptToPrompt({ ...result, scenes: next }));
      }
      return next;
    });
    if (activeSavedId) setHasUnsavedEdits(true);
  };

  const handleConfirmApply = () => {
    if (!result) return;
    if (activeSavedId && hasUnsavedEdits) {
      persistCurrentEdits(true);
    }
    const finalPrompt = (
      useCustomPrompt ? editedPrompt : compileEditedScriptToPrompt({ ...result, scenes: editedScenes })
    ).trim();
    if (!finalPrompt) return;
    onApplyPrompt(finalPrompt);
    notify('Đã chuyển kịch bản vào ô Mô tả video!', 'success');
    onClose();
  };

  if (!open) return null;

  const isLight = getCurrentPvMode() === 'light';
  const currentStageIndex = PROCESSING_STAGES.reduce(
    (acc, stage, idx) => (progressPct >= stage.minPct ? idx : acc),
    0,
  );

  const chipCls = (active: boolean) =>
    `px-2.5 py-1.5 rounded-xl text-[11.5px] font-semibold border transition-all cursor-pointer inline-flex items-center gap-1.5 ${
      active
        ? isLight
          ? 'bg-[#d6f0f3] border-[#0ea5ad] text-[#076f77] shadow-[0_2px_8px_-3px_rgba(14,165,173,0.45)]'
          : 'bg-[#22d3ee]/16 border-[#22d3ee]/70 text-[#67e8f9] shadow-[0_2px_10px_-3px_rgba(34,211,238,0.4)]'
        : isLight
          ? 'bg-[#fcfdfe] border-[#cfd9e2] text-[#475569] hover:border-[#0ea5ad]/60 hover:text-[#0f172a]'
          : 'bg-white/[0.03] border-white/10 text-[#cbd5e1] hover:border-white/25 hover:text-white'
    }`;

  const stepBadgeCls = isLight
    ? 'w-5 h-5 rounded-full border-[1.5px] border-[#0ea5ad]/50 bg-[#d6f0f3]/70 text-[#076f77] text-[10.5px] font-extrabold flex items-center justify-center shrink-0'
    : 'w-5 h-5 rounded-full border-[1.5px] border-[#22d3ee]/45 bg-[#22d3ee]/12 text-[#67e8f9] text-[10.5px] font-extrabold flex items-center justify-center shrink-0';

  const cardBgCls = isLight
    ? 'bg-[#f8fbfd] border-[#d6e0ea]'
    : 'bg-white/[0.03] border-white/10';

  return createPortal(
    <div
      className="fixed inset-0 z-[10050] flex items-center justify-center lg:p-5 bg-black/75 backdrop-blur-md animate-fade-in"
      onClick={() => {
        if (!generating) onClose();
      }}
    >
      <div
        data-pv-mode={isLight ? 'light' : 'dark'}
        onClick={(e) => e.stopPropagation()}
        className={`pv-root pv-theme-10 relative w-full h-[100dvh] lg:h-[90vh] lg:max-w-[1220px] lg:rounded-[28px] overflow-hidden flex flex-col border transition-colors ${
          isLight
            ? 'bg-[#eef4f8] border-[#cfd9e2] text-[#0f172a] shadow-[0_32px_96px_rgba(15,23,42,0.28)]'
            : 'bg-[#0b111c] border-white/12 text-white shadow-[0_32px_100px_rgba(2,8,20,0.92)]'
        }`}
      >
        {/* Top Studio Bar */}
        <div
          className={`shrink-0 px-4 sm:px-6 py-3.5 border-b flex items-center justify-between gap-3 ${
            isLight ? 'bg-white/95 border-[#dce5ee]' : 'bg-[#101827] border-white/10'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              disabled={generating}
              className={`lg:hidden w-8 h-8 rounded-full flex items-center justify-center border cursor-pointer shrink-0 font-bold ${
                isLight ? 'bg-[#f1f5f9] border-[#cfd9e2] text-[#0f172a]' : 'bg-white/8 border-white/15 text-white'
              }`}
              aria-label="Quay lại"
            >
              ←
            </button>
            <span className="w-9 h-9 rounded-2xl bg-gradient-to-br from-[#0ea5ad] to-[#22d3ee] text-[#04212a] flex items-center justify-center shadow-[0_8px_20px_-6px_rgba(34,211,238,0.6)] shrink-0">
              <PvIcon name="sparkles" previewId="preview10" size={18} />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="pv-display text-sm sm:text-base font-extrabold tracking-tight truncate">
                  Đạo Diễn Kịch Bản Video AI
                </h2>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold pv-mono shrink-0 border ${
                    isLight
                      ? 'bg-[#d6f0f3] text-[#076f77] border-[#0ea5ad]/30'
                      : 'bg-[#22d3ee]/15 text-[#67e8f9] border-[#22d3ee]/30'
                  }`}
                >
                  {SCRIPT_COST} Vcoin / lần
                </span>
              </div>
              <p className={`text-[11px] truncate ${isLight ? 'text-[#64748b]' : 'text-[#94a3b8]'}`}>
                Phân tích trực tiếp ảnh nhân vật 3D &amp; bối cảnh, dàn dựng phân cảnh rõ từng giây.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Desktop Studio / Saved Tabs */}
            <div
              className={`hidden lg:inline-flex items-center p-1 rounded-full border ${
                isLight ? 'bg-[#eef4f8] border-[#cfd9e2]' : 'bg-white/[0.04] border-white/12'
              }`}
            >
              <button
                type="button"
                onClick={() => setDesktopTab('studio')}
                className={`h-7 px-3.5 rounded-full text-[11.5px] font-extrabold transition cursor-pointer ${
                  desktopTab === 'studio'
                    ? isLight
                      ? 'bg-white text-[#076f77] shadow-sm'
                      : 'bg-[#22d3ee] text-[#04212a]'
                    : isLight
                      ? 'text-[#64748b] hover:text-[#0f172a]'
                      : 'text-[#94a3b8] hover:text-white'
                }`}
              >
                Viết kịch bản
              </button>
              <button
                type="button"
                onClick={() => setDesktopTab('saved')}
                className={`h-7 px-3.5 rounded-full text-[11.5px] font-extrabold transition cursor-pointer inline-flex items-center gap-1.5 ${
                  desktopTab === 'saved'
                    ? isLight
                      ? 'bg-white text-[#076f77] shadow-sm'
                      : 'bg-[#22d3ee] text-[#04212a]'
                    : isLight
                      ? 'text-[#64748b] hover:text-[#0f172a]'
                      : 'text-[#94a3b8] hover:text-white'
                }`}
              >
                <span>Kịch bản đã tạo</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] pv-mono ${
                    desktopTab === 'saved'
                      ? isLight
                        ? 'bg-[#d6f0f3] text-[#076f77]'
                        : 'bg-black/20 text-[#04212a]'
                      : isLight
                        ? 'bg-[#dce5ee] text-[#475569]'
                        : 'bg-white/10 text-[#cbd5e1]'
                  }`}
                >
                  {savedScripts.length}
                </span>
              </button>
            </div>

            {userBalance !== null && (
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold pv-mono border ${
                  isLight ? 'bg-[#f8fbfd] border-[#cfd9e2] text-[#0f172a]' : 'bg-white/6 border-white/12 text-white'
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-amber-400" />
                {userBalance.toLocaleString('vi-VN')} VC
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              disabled={generating}
              className={`hidden lg:flex w-8 h-8 rounded-full items-center justify-center border transition cursor-pointer ${
                isLight
                  ? 'bg-[#f1f5f9] hover:bg-[#e2e8f0] border-[#cfd9e2] text-[#475569]'
                  : 'bg-white/8 hover:bg-white/15 border-white/15 text-white/80'
              }`}
              aria-label="Đóng"
            >
              <PvIcon name="close" previewId="preview10" size={14} />
            </button>
          </div>
        </div>

        {/* Mobile Full-Page Segmented Switch */}
        <div
          className={`lg:hidden shrink-0 px-3 py-2 border-b ${
            isLight ? 'bg-white border-[#dce5ee]' : 'bg-[#0e1523] border-white/10'
          }`}
        >
          <div
            className={`grid grid-cols-3 p-1 rounded-2xl border gap-1 ${
              isLight ? 'bg-[#eef4f8] border-[#d6e0ea]' : 'bg-white/[0.04] border-white/10'
            }`}
          >
            <button
              type="button"
              onClick={() => setMobileTab('config')}
              className={`h-8 rounded-xl text-[11.5px] font-extrabold transition cursor-pointer ${
                mobileTab === 'config'
                  ? isLight
                    ? 'bg-white text-[#076f77] shadow-sm'
                    : 'bg-[#22d3ee] text-[#04212a]'
                  : isLight
                    ? 'text-[#64748b]'
                    : 'text-[#94a3b8]'
              }`}
            >
              Thiết lập
            </button>
            <button
              type="button"
              onClick={() => setMobileTab('result')}
              className={`h-8 rounded-xl text-[11.5px] font-extrabold transition cursor-pointer flex items-center justify-center gap-1 ${
                mobileTab === 'result'
                  ? isLight
                    ? 'bg-white text-[#076f77] shadow-sm'
                    : 'bg-[#22d3ee] text-[#04212a]'
                  : isLight
                    ? 'text-[#64748b]'
                    : 'text-[#94a3b8]'
              }`}
            >
              <span>Kết quả</span>
              {generating && <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping" />}
              {!generating && result && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />}
            </button>
            <button
              type="button"
              onClick={() => setMobileTab('saved')}
              className={`h-8 rounded-xl text-[11.5px] font-extrabold transition cursor-pointer flex items-center justify-center gap-1 ${
                mobileTab === 'saved'
                  ? isLight
                    ? 'bg-white text-[#076f77] shadow-sm'
                    : 'bg-[#22d3ee] text-[#04212a]'
                  : isLight
                    ? 'text-[#64748b]'
                    : 'text-[#94a3b8]'
              }`}
            >
              <span>Đã tạo</span>
              <span className="text-[10px] pv-mono opacity-80">({savedScripts.length})</span>
            </button>
          </div>
        </div>

        {/* SAVED SCRIPTS VIEW (Desktop tab === 'saved' OR Mobile tab === 'saved') */}
        <div
          className={`${
            mobileTab === 'saved' ? 'flex' : 'hidden'
          } ${
            desktopTab === 'saved' ? 'lg:flex' : 'lg:hidden'
          } flex-1 min-h-0 flex-col`}
        >
          <div
            className={`shrink-0 px-4 sm:px-6 py-3 border-b flex flex-wrap items-center justify-between gap-2.5 ${
              isLight ? 'bg-white/80 border-[#dce5ee]' : 'bg-[#0f1726] border-white/10'
            }`}
          >
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setSavedFilter('all')}
                className={chipCls(savedFilter === 'all')}
              >
                Tất cả ({savedScripts.length})
              </button>
              {hasReferenceImages && (
                <button
                  type="button"
                  onClick={() => setSavedFilter('current_ref')}
                  className={chipCls(savedFilter === 'current_ref')}
                >
                  Theo ảnh đang tải ({matchingCurrentRefCount})
                </button>
              )}
            </div>
            <div className="relative flex-1 min-w-[180px] max-w-xs">
              <input
                type="text"
                value={savedSearch}
                onChange={(e) => setSavedSearch(e.target.value)}
                placeholder="Tìm theo tiêu đề, chủ đề, nội dung..."
                className={`w-full h-8 rounded-full pl-3.5 pr-3 text-xs border outline-none transition-colors ${
                  isLight
                    ? 'bg-[#f8fbfd] border-[#cfd9e2] focus:border-[#0ea5ad] text-[#0f172a] placeholder:text-[#94a3b8]'
                    : 'bg-[#0b111c] border-white/12 focus:border-[#22d3ee] text-white placeholder:text-[#64748b]'
                }`}
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            {filteredSavedScripts.length === 0 ? (
              <div className="h-full min-h-[300px] flex flex-col items-center justify-center text-center space-y-3 px-4">
                <div
                  className={`w-14 h-14 rounded-3xl border flex items-center justify-center ${
                    isLight
                      ? 'bg-white border-[#cfd9e2] text-[#0ea5ad]'
                      : 'bg-[#111a2c] border-white/12 text-[#22d3ee]'
                  }`}
                >
                  <PvIcon name="sparkles" previewId="preview10" size={24} />
                </div>
                <div className="space-y-1 max-w-md">
                  <h3 className="pv-display text-sm sm:text-base font-extrabold">
                    {savedScripts.length === 0
                      ? 'Chưa có kịch bản nào được lưu'
                      : savedFilter === 'current_ref'
                        ? 'Chưa có kịch bản nào cho ảnh tham chiếu hiện tại'
                        : 'Không tìm thấy kịch bản phù hợp'}
                  </h3>
                  <p className={`text-xs leading-relaxed ${isLight ? 'text-[#64748b]' : 'text-[#94a3b8]'}`}>
                    Mỗi kịch bản AI bạn tạo sẽ tự động lưu tại đây kèm ảnh tham chiếu gốc để bạn mở lại chỉnh sửa miễn phí hoặc áp dụng cho ảnh khác bất cứ lúc nào.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setDesktopTab('studio');
                    setMobileTab('config');
                  }}
                  className="h-9 px-5 rounded-full bg-gradient-to-r from-[#0ea5ad] to-[#22d3ee] text-[#04212a] text-xs font-extrabold cursor-pointer shadow-sm"
                >
                  + Viết kịch bản mới
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                {filteredSavedScripts.map((item) => {
                  const isCurrentRefMatch = Boolean(
                    currentReferenceKey && item.referenceKey && item.referenceKey === currentReferenceKey,
                  );
                  const scenesPreview = (item.editedScenes || item.script.scenes || []).slice(0, 2);
                  const isEditingThis = activeSavedId === item.id;
                  return (
                    <div
                      key={item.id}
                      className={`rounded-2xl p-4 border flex flex-col justify-between gap-3 transition ${
                        isEditingThis
                          ? isLight
                            ? 'bg-white border-[#0ea5ad] ring-2 ring-[#22d3ee]/30 shadow-sm'
                            : 'bg-[#111a2c] border-[#22d3ee] ring-2 ring-[#22d3ee]/25'
                          : isLight
                            ? 'bg-white border-[#cfd9e2] hover:border-[#0ea5ad]/60 shadow-xs'
                            : 'bg-[#111a2c] border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div className="space-y-3">
                        <div className="flex items-start gap-3">
                          {/* Reference image thumbnail */}
                          <div className="relative w-14 h-14 rounded-xl overflow-hidden border border-[#0ea5ad]/40 bg-[#0f172a] shrink-0 flex items-center justify-center">
                            {item.referenceThumbnails?.[0] ? (
                              <img
                                src={item.referenceThumbnails[0]}
                                alt="Ảnh tham chiếu"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <PvIcon name="image" previewId="preview10" size={18} />
                            )}
                            {item.referenceThumbnails && item.referenceThumbnails.length > 1 && (
                              <span className="absolute bottom-0.5 right-0.5 px-1 rounded bg-black/80 text-[#67e8f9] text-[9px] font-extrabold pv-mono">
                                +{item.referenceThumbnails.length - 1}
                              </span>
                            )}
                          </div>

                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold pv-mono border ${
                                  isLight
                                    ? 'bg-[#d6f0f3] text-[#076f77] border-[#0ea5ad]/30'
                                    : 'bg-[#22d3ee]/15 text-[#67e8f9] border-[#22d3ee]/30'
                                }`}
                              >
                                {item.config.durationSeconds}s · {(item.editedScenes || item.script.scenes || []).length} cảnh
                              </span>
                              {isCurrentRefMatch && (
                                <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-500 text-[10px] font-extrabold">
                                  Cùng ảnh đang tải
                                </span>
                              )}
                              <span className={`text-[10px] pv-mono ${isLight ? 'text-[#64748b]' : 'text-[#94a3b8]'}`}>
                                {new Date(item.updatedAt || item.createdAt).toLocaleString('vi-VN', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                  day: '2-digit',
                                  month: '2-digit',
                                })}
                              </span>
                            </div>

                            <h4 className="pv-display text-sm font-extrabold leading-snug line-clamp-1">
                              {item.script.title || 'Kịch bản Video AI'}
                            </h4>

                            <div className="flex flex-wrap items-center gap-1 text-[10.5px]">
                              <span
                                className={`px-2 py-0.5 rounded-md ${
                                  isLight ? 'bg-[#eef4f8] text-[#475569]' : 'bg-white/[0.05] text-[#cbd5e1]'
                                }`}
                              >
                                {item.config.style}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-md ${
                                  isLight ? 'bg-[#eef4f8] text-[#475569]' : 'bg-white/[0.05] text-[#cbd5e1]'
                                }`}
                              >
                                {item.config.theme}
                              </span>
                            </div>
                          </div>
                        </div>

                        {scenesPreview.length > 0 && (
                          <div className={`rounded-xl p-2.5 border space-y-1.5 ${cardBgCls}`}>
                            {scenesPreview.map((sc, sIdx) => (
                              <div key={sIdx} className="text-[11px] leading-snug line-clamp-2">
                                <span className="font-extrabold pv-mono text-[#0ea5ad] mr-1.5">
                                  [{sc.timeRange}]
                                </span>
                                <span className={isLight ? 'text-[#334155]' : 'text-[#cbd5e1]'}>
                                  {sc.action || sc.setting}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleLoadSavedForEdit(item)}
                          className={`flex-1 h-9 px-3 rounded-full text-xs font-extrabold border transition cursor-pointer ${
                            isLight
                              ? 'bg-[#f1f5f9] hover:bg-[#e2e8f0] border-[#cfd9e2] text-[#0f172a]'
                              : 'bg-white/8 hover:bg-white/14 border-white/15 text-white'
                          }`}
                        >
                          ✎ Xem &amp; Chỉnh sửa
                        </button>
                        <button
                          type="button"
                          onClick={() => handleApplySavedDirectly(item)}
                          className="flex-1 h-9 px-3 rounded-full bg-gradient-to-r from-[#0ea5ad] to-[#22d3ee] hover:brightness-105 text-[#04212a] text-xs font-extrabold transition cursor-pointer shadow-xs"
                        >
                          Dùng ngay →
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSaved(item.id)}
                          title="Xóa kịch bản này"
                          className={`w-9 h-9 rounded-full border flex items-center justify-center shrink-0 transition cursor-pointer ${
                            isLight
                              ? 'bg-[#f8fbfd] hover:bg-rose-50 border-[#cfd9e2] hover:border-rose-300 text-[#64748b] hover:text-rose-600'
                              : 'bg-white/[0.04] hover:bg-rose-500/15 border-white/12 hover:border-rose-500/40 text-[#94a3b8] hover:text-rose-400'
                          }`}
                          aria-label="Xóa kịch bản"
                        >
                          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="3 6 5 6 21 6" />
                            <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                            <path d="M10 11v6" />
                            <path d="M14 11v6" />
                            <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Main 2-Column Studio Body */}
        <div
          className={`${
            mobileTab === 'saved' ? 'hidden' : 'grid'
          } ${
            desktopTab === 'saved' ? 'lg:hidden' : 'lg:grid'
          } flex-1 min-h-0 grid-cols-1 lg:grid-cols-[445px_minmax(0,1fr)]`}
        >
          {/* LEFT PANEL: Numbered Settings Rail */}
          <div
            className={`${
              mobileTab === 'config' ? 'flex' : 'hidden lg:flex'
            } flex-col min-h-0 border-r ${
              isLight ? 'bg-white border-[#dce5ee]' : 'bg-[#101827] border-white/10'
            }`}
          >
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              {/* STEP 1: Ảnh tham chiếu & Hướng bối cảnh (Bắt buộc) */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className={stepBadgeCls}>1</span>
                    <span className="text-xs font-extrabold uppercase tracking-wider opacity-80">
                      Ảnh tham chiếu &amp; Bối cảnh
                    </span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                      hasReferenceImages
                        ? isLight
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                          : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                        : isLight
                          ? 'bg-rose-50 border-rose-200 text-rose-600'
                          : 'bg-rose-500/15 border-rose-500/35 text-rose-300'
                    }`}
                  >
                    {hasReferenceImages ? `✓ Đã có ${validRefImages.length} ảnh` : 'Bắt buộc'}
                  </span>
                </div>

                <div
                  className={`rounded-2xl p-3 border space-y-2.5 ${
                    hasReferenceImages
                      ? cardBgCls
                      : isLight
                        ? 'bg-rose-50/75 border-rose-200'
                        : 'bg-rose-500/10 border-rose-500/35'
                  }`}
                >
                  {hasReferenceImages ? (
                    <div className="flex items-center gap-2.5 overflow-x-auto pb-0.5">
                      {validRefImages.map((imgUrl, idx) => (
                        <div
                          key={idx}
                          className="relative w-14 h-14 rounded-xl overflow-hidden border border-[#0ea5ad] shadow-sm shrink-0"
                        >
                          <img src={imgUrl} alt={`Ảnh ${idx + 1}`} className="w-full h-full object-cover" />
                          <span className="absolute bottom-0.5 left-0.5 px-1 rounded bg-black/80 text-[#67e8f9] text-[8.5px] font-extrabold pv-mono">
                            #{idx + 1}
                          </span>
                        </div>
                      ))}
                      <p className={`text-[11px] leading-snug ${isLight ? 'text-[#475569]' : 'text-[#94a3b8]'}`}>
                        AI tự động quan sát <strong>{validRefImages.length} ảnh</strong> này để khóa đúng nhân vật 3D, trang phục, biểu cảm và lưu kịch bản theo ảnh này.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex items-start gap-2">
                        <span className="w-5 h-5 rounded-full bg-rose-500/20 text-rose-500 text-[11px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                          !
                        </span>
                        <div className="space-y-0.5">
                          <div className={`text-xs font-extrabold ${isLight ? 'text-rose-700' : 'text-rose-300'}`}>
                            Bắt buộc tải lên ảnh tham chiếu trước
                          </div>
                          <p className={`text-[11px] leading-snug ${isLight ? 'text-rose-600/90' : 'text-rose-200/80'}`}>
                            Vui lòng quay lại màn Tạo Video tải lên ít nhất 1 ảnh nhân vật để AI phân tích chính xác &amp; tạo kịch bản. Hoặc dùng lại kịch bản cũ ở tab <strong>Kịch bản đã tạo</strong>.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={onClose}
                        className="w-full h-8 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-600 dark:text-rose-300 text-[11.5px] font-extrabold transition cursor-pointer"
                      >
                        ← Quay lại tải ảnh tham chiếu
                      </button>
                    </div>
                  )}

                  {hasReferenceImages && (
                    <div className="grid grid-cols-2 gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => setSceneMode('animate_existing')}
                        className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                          sceneMode === 'animate_existing'
                            ? isLight
                              ? 'bg-[#d6f0f3] border-[#0ea5ad] text-[#076f77]'
                              : 'bg-[#22d3ee]/16 border-[#22d3ee]/70 text-[#67e8f9]'
                            : isLight
                              ? 'bg-white border-[#cfd9e2] text-[#334155]'
                              : 'bg-[#0b111c]/60 border-white/10 text-[#cbd5e1]'
                        }`}
                      >
                        <div className="text-[11.5px] font-extrabold">Giữ bối cảnh ảnh gốc</div>
                        <div className="text-[10px] opacity-80 leading-snug mt-0.5">
                          Tạo chuyển động &amp; cảm xúc ngay trong bối cảnh ảnh
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSceneMode('new_scene')}
                        className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                          sceneMode === 'new_scene'
                            ? isLight
                              ? 'bg-[#d6f0f3] border-[#0ea5ad] text-[#076f77]'
                              : 'bg-[#22d3ee]/16 border-[#22d3ee]/70 text-[#67e8f9]'
                            : isLight
                              ? 'bg-white border-[#cfd9e2] text-[#334155]'
                              : 'bg-[#0b111c]/60 border-white/10 text-[#cbd5e1]'
                        }`}
                      >
                        <div className="text-[11.5px] font-extrabold">Tạo bối cảnh mới</div>
                        <div className="text-[10px] opacity-80 leading-snug mt-0.5">
                          Giữ nguyên nhân vật 3D, đưa sang không gian mới
                        </div>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* STEP 2: Thời lượng & Số cảnh quay */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <span className={stepBadgeCls}>2</span>
                  <span className="text-xs font-extrabold uppercase tracking-wider opacity-80">
                    Thời lượng &amp; Nhịp phân cảnh
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className={`rounded-2xl p-3 border space-y-2 ${cardBgCls}`}>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold">Độ dài video</span>
                      <span className="text-xs font-extrabold pv-mono text-[#0ea5ad]">{durationSeconds}s</span>
                    </div>
                    <input
                      type="range"
                      min={3}
                      max={15}
                      step={1}
                      value={durationSeconds}
                      onChange={(e) => setDurationSeconds(Number(e.target.value))}
                      className="w-full accent-[#0ea5ad] cursor-pointer"
                    />
                    <div className="flex justify-between text-[10px] opacity-60 pv-mono">
                      <span>3s</span>
                      <span>9s</span>
                      <span>15s</span>
                    </div>
                  </div>

                  <div className={`rounded-2xl p-3 border space-y-2 ${cardBgCls}`}>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold">Số cảnh quay</span>
                      <span className="text-xs font-extrabold pv-mono text-[#0ea5ad]">{sceneCount} cảnh</span>
                    </div>
                    <div className="grid grid-cols-5 gap-1">
                      {[1, 2, 3, 4, 5].map((cnt) => (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() => setSceneCount(cnt)}
                          className={`h-8 rounded-lg text-xs font-extrabold border transition cursor-pointer ${
                            sceneCount === cnt
                              ? 'bg-[#22d3ee] border-[#22d3ee] text-[#04212a] shadow-sm'
                              : isLight
                                ? 'bg-white border-[#cfd9e2] text-[#475569] hover:border-[#0ea5ad]'
                                : 'bg-white/5 border-white/10 text-[#cbd5e1] hover:border-white/30'
                          }`}
                        >
                          {cnt}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* STEP 3: Góc máy theo từng cảnh (tương tác trực tiếp với Số cảnh quay) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className={stepBadgeCls}>3</span>
                    <span className="text-xs font-extrabold uppercase tracking-wider opacity-80">
                      Góc máy &amp; Chuyển động
                    </span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold pv-mono border ${
                      isLight
                        ? 'bg-[#f1f5f9] border-[#cfd9e2] text-[#076f77]'
                        : 'bg-white/6 border-white/12 text-[#67e8f9]'
                    }`}
                  >
                    {cameraAngles.length}/{sceneCount} cảnh
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {CAMERA_ANGLE_OPTIONS.map((cam) => {
                    const orderIdx = cameraAngles.indexOf(cam);
                    const isActive = orderIdx !== -1;
                    return (
                      <button
                        key={cam}
                        type="button"
                        onClick={() => toggleCameraAngle(cam)}
                        className={chipCls(isActive)}
                      >
                        {isActive && (
                          <span className="px-1.5 py-0.2 rounded-md bg-[#0ea5ad] text-white text-[9.5px] font-extrabold pv-mono">
                            C{orderIdx + 1}
                          </span>
                        )}
                        <span>{cam}</span>
                      </button>
                    );
                  })}
                </div>
                <p className={`text-[10.5px] leading-snug ${isLight ? 'text-[#64748b]' : 'text-[#94a3b8]'}`}>
                  Chọn tối đa <strong>{sceneCount} góc máy</strong> (tương ứng {sceneCount} cảnh quay, mỗi cảnh 1 góc máy riêng — có thể chọn ít hơn để AI tự phối).
                </p>
              </div>

              {/* STEP 4: Phong cách, Chủ đề, Hiệu ứng, Voice & Nhạc */}
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <span className={stepBadgeCls}>4</span>
                  <span className="text-xs font-extrabold uppercase tracking-wider opacity-80">
                    Phong cách, Hiệu ứng &amp; Âm thanh
                  </span>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11.5px] font-bold opacity-80">Ngôn ngữ Voice / Lời thoại</div>
                  <div className="flex flex-wrap gap-1.5">
                    {VOICE_OPTIONS.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setVoiceLanguage(v.id)}
                        className={chipCls(voiceLanguage === v.id)}
                      >
                        {v.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11.5px] font-bold opacity-80">Phong cách hình ảnh</div>
                  <div className="flex flex-wrap gap-1.5">
                    {STYLE_OPTIONS.map((st) => (
                      <button key={st} type="button" onClick={() => setStyle(st)} className={chipCls(style === st)}>
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11.5px] font-bold opacity-80">Chủ đề chính</div>
                  <div className="flex flex-wrap gap-1.5">
                    {THEME_OPTIONS.map((th) => (
                      <button key={th} type="button" onClick={() => setTheme(th)} className={chipCls(theme === th)}>
                        {th}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11.5px] font-bold opacity-80">Hiệu ứng hình ảnh</span>
                    <span className="text-[10px] opacity-60">{effects.length}/3</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {EFFECT_OPTIONS.map((ef) => (
                      <button
                        key={ef}
                        type="button"
                        onClick={() => toggleEffect(ef)}
                        className={chipCls(effects.includes(ef))}
                      >
                        {ef}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11.5px] font-bold opacity-80">Thể loại nhạc nền</div>
                  <div className="flex flex-wrap gap-1.5">
                    {MUSIC_GENRE_OPTIONS.map((mg) => (
                      <button
                        key={mg}
                        type="button"
                        onClick={() => setMusicGenre(mg)}
                        className={chipCls(musicGenre === mg)}
                      >
                        {mg}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* STEP 5: Chú thích thêm */}
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className={stepBadgeCls}>5</span>
                  <span className="text-xs font-extrabold uppercase tracking-wider opacity-80">
                    Chú thích thêm (tùy chọn)
                  </span>
                </div>
                <textarea
                  rows={3}
                  value={userNotes}
                  onChange={(e) => setUserNotes(e.target.value)}
                  maxLength={1000}
                  placeholder="VD: Nhân vật nháy mắt rồi xoay người thả tim, cuối video zoom nhẹ vào nụ cười..."
                  className={`w-full rounded-2xl p-3 text-xs leading-relaxed border outline-none resize-y transition-colors ${
                    isLight
                      ? 'bg-[#fcfdfe] border-[#cfd9e2] focus:border-[#0ea5ad] text-[#0f172a] placeholder:text-[#94a3b8]'
                      : 'bg-[#0b111c] border-white/12 focus:border-[#22d3ee] text-white placeholder:text-[#64748b]'
                  }`}
                />
              </div>
            </div>

            {/* Sticky Bottom Action Bar (Left) */}
            <div
              className={`shrink-0 p-3.5 sm:p-4 border-t space-y-2 ${
                isLight ? 'bg-white border-[#dce5ee]' : 'bg-[#101827] border-white/10'
              }`}
            >
              {!hasReferenceImages && (
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-rose-500/12 border border-rose-500/35 text-rose-600 dark:text-rose-300 text-[11.5px] font-bold">
                  <span>Thiếu ảnh tham chiếu — cần tải ít nhất 1 ảnh trước</span>
                  <button
                    type="button"
                    onClick={onClose}
                    className="underline font-extrabold cursor-pointer shrink-0"
                  >
                    Tải ảnh →
                  </button>
                </div>
              )}

              {insufficientBalance && (
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-500/12 border border-amber-500/35 text-amber-600 dark:text-amber-300 text-[11.5px] font-bold">
                  <span>Số dư chưa đủ ({userBalance} VC / cần {SCRIPT_COST} VC)</span>
                  {onTopUp && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onTopUp();
                      }}
                      className="underline font-extrabold cursor-pointer shrink-0"
                    >
                      Nạp Vcoin →
                    </button>
                  )}
                </div>
              )}

              <button
                type="button"
                disabled={generating || insufficientBalance}
                onClick={() => void handleGenerate(false)}
                className="w-full h-11 rounded-full bg-gradient-to-r from-[#0ea5ad] to-[#22d3ee] hover:brightness-105 text-[#04212a] text-xs sm:text-[13.5px] font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_12px_28px_-10px_rgba(34,211,238,0.6)] transition disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer"
              >
                <PvIcon name="sparkles" previewId="preview10" size={15} />
                <span>{generating ? `Đang viết kịch bản (${progressPct}%)...` : 'Viết kịch bản ngay'}</span>
                {!generating && (
                  <span className="px-2 py-0.5 rounded-full bg-black/15 text-[11px] font-extrabold pv-mono">
                    {SCRIPT_COST} Vcoin
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* RIGHT PANEL: Live Progress Pipeline + Visual Storyboard Timeline */}
          <div className={`${mobileTab === 'result' ? 'flex' : 'hidden lg:flex'} flex-col min-h-0`}>
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
              {generating ? (
                <div className="h-full min-h-[380px] flex items-center justify-center">
                  <div
                    className={`w-full max-w-lg rounded-3xl p-6 border space-y-5 ${
                      isLight
                        ? 'bg-white border-[#cfd9e2] shadow-[0_20px_50px_-20px_rgba(15,23,42,0.16)]'
                        : 'bg-[#111a2c] border-white/12 shadow-2xl'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#0ea5ad] to-[#22d3ee] text-[#04212a] flex items-center justify-center shadow-lg">
                          <span className="w-5 h-5 rounded-full border-2 border-[#04212a] border-t-transparent animate-spin" />
                        </div>
                        <div>
                          <div className="pv-display text-sm sm:text-base font-extrabold">
                            AI đang đạo diễn kịch bản ({durationSeconds}s · {sceneCount} cảnh)
                          </div>
                          <div className={`text-[11px] pv-mono ${isLight ? 'text-[#64748b]' : 'text-[#94a3b8]'}`}>
                            Đã xử lý {elapsedSec}s · Thường hoàn tất trong 60s–120s
                          </div>
                        </div>
                      </div>
                      <span className="text-lg font-extrabold pv-mono text-[#0ea5ad]">{progressPct}%</span>
                    </div>

                    {/* Smooth animated progress bar */}
                    <div className={`w-full h-2.5 rounded-full overflow-hidden ${isLight ? 'bg-[#e2e8f0]' : 'bg-white/10'}`}>
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#0ea5ad] via-[#22d3ee] to-[#38bdf8] transition-all duration-500"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>

                    {/* 4-Step Live Checklist */}
                    <div className="space-y-2.5 pt-1">
                      {PROCESSING_STAGES.map((st, idx) => {
                        const isDone = idx < currentStageIndex;
                        const isActive = idx === currentStageIndex;
                        return (
                          <div
                            key={st.label}
                            className={`flex items-center gap-2.5 text-xs transition-opacity ${
                              isDone || isActive ? 'opacity-100' : 'opacity-45'
                            }`}
                          >
                            <span
                              className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-extrabold shrink-0 ${
                                isDone
                                  ? 'bg-emerald-500 text-white'
                                  : isActive
                                    ? 'bg-[#22d3ee] text-[#04212a] animate-pulse'
                                    : isLight
                                      ? 'bg-[#e2e8f0] text-[#64748b]'
                                      : 'bg-white/10 text-[#94a3b8]'
                              }`}
                            >
                              {isDone ? '✓' : idx + 1}
                            </span>
                            <span className={isActive ? 'font-bold' : 'font-medium'}>{st.label}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ) : errorMsg && !result ? (
                <div className="h-full min-h-[340px] flex items-center justify-center">
                  <div
                    className={`w-full max-w-md rounded-3xl p-6 border text-center space-y-3 ${
                      isLight ? 'bg-white border-rose-200' : 'bg-[#111a2c] border-rose-500/30'
                    }`}
                  >
                    <div className="w-12 h-12 rounded-2xl bg-rose-500/15 text-rose-500 flex items-center justify-center mx-auto text-xl font-extrabold">
                      !
                    </div>
                    <h3 className="pv-display text-base font-extrabold">Chưa thể tạo kịch bản</h3>
                    <p className={`text-xs leading-relaxed ${isLight ? 'text-[#475569]' : 'text-[#cbd5e1]'}`}>
                      {errorMsg}
                    </p>
                    <button
                      type="button"
                      onClick={() => void handleGenerate(false)}
                      className="h-10 px-5 rounded-full bg-[#22d3ee] text-[#04212a] text-xs font-extrabold cursor-pointer"
                    >
                      Thử lại ngay
                    </button>
                  </div>
                </div>
              ) : !result ? (
                <div className="h-full min-h-[340px] flex flex-col items-center justify-center text-center space-y-3.5 px-4">
                  <div
                    className={`w-16 h-16 rounded-3xl border flex items-center justify-center ${
                      isLight
                        ? 'bg-white border-[#cfd9e2] text-[#0ea5ad] shadow-sm'
                        : 'bg-[#111a2c] border-white/12 text-[#22d3ee]'
                    }`}
                  >
                    <PvIcon name="video" previewId="preview10" size={28} />
                  </div>
                  <div className="space-y-1.5 max-w-md">
                    <h3 className="pv-display text-base sm:text-lg font-extrabold">
                      Sẵn sàng dàn dựng kịch bản phân cảnh
                    </h3>
                    <p className={`text-xs leading-relaxed ${isLight ? 'text-[#64748b]' : 'text-[#94a3b8]'}`}>
                      Chọn thời lượng, số cảnh, góc máy theo từng cảnh, phong cách và hiệu ứng ở cột trái rồi bấm <strong>Viết kịch bản ngay</strong>. Kịch bản tiếng Việt trực quan theo từng giây sẽ xuất hiện tại đây để bạn đọc, chỉnh sửa và chuyển thẳng vào Tạo Video.
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  {/* Storyboard Header Card */}
                  <div
                    className={`rounded-3xl p-4 sm:p-5 border space-y-3 ${
                      isLight ? 'bg-white border-[#cfd9e2] shadow-sm' : 'bg-[#111a2c] border-white/10'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2.5">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-500 text-[10.5px] font-extrabold pv-mono">
                            ✓ Kịch bản #{generationCount}
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold pv-mono border ${
                              isLight
                                ? 'bg-[#eef4f8] border-[#cfd9e2] text-[#076f77]'
                                : 'bg-white/6 border-white/12 text-[#67e8f9]'
                            }`}
                          >
                            {durationSeconds}s · {editedScenes.length} cảnh
                          </span>
                        </div>
                        <h3 className="pv-display text-lg sm:text-xl font-extrabold leading-snug">
                          {result.title}
                        </h3>
                      </div>

                      {result.musicSuggestion && (
                        <div
                          className={`px-3 py-1.5 rounded-xl border text-[11px] font-semibold max-w-xs ${
                            isLight
                              ? 'bg-[#f8fbfd] border-[#d6e0ea] text-[#334155]'
                              : 'bg-white/[0.04] border-white/10 text-[#cbd5e1]'
                          }`}
                        >
                          🎵 {result.musicSuggestion}
                        </div>
                      )}
                    </div>

                    {(result.characterAnalysis?.subject || result.characterAnalysis?.atmosphere) && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                        {result.characterAnalysis?.subject && (
                          <div className={`rounded-2xl p-3 border ${cardBgCls}`}>
                            <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#0ea5ad] mb-1">
                              Nhân vật nhận diện từ ảnh
                            </div>
                            <p className={`text-xs leading-relaxed ${isLight ? 'text-[#334155]' : 'text-[#cbd5e1]'}`}>
                              {result.characterAnalysis.subject}
                            </p>
                          </div>
                        )}
                        {result.characterAnalysis?.atmosphere && (
                          <div className={`rounded-2xl p-3 border ${cardBgCls}`}>
                            <div className="text-[10px] font-extrabold uppercase tracking-wider text-violet-400 mb-1">
                              Bối cảnh &amp; Không khí
                            </div>
                            <p className={`text-xs leading-relaxed ${isLight ? 'text-[#334155]' : 'text-[#cbd5e1]'}`}>
                              {result.characterAnalysis.atmosphere}
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Visual Timeline Storyboard Cards */}
                  <div className="relative space-y-3 pl-3 sm:pl-4 before:content-[''] before:absolute before:left-[5px] sm:before:left-[7px] before:top-4 before:bottom-4 before:w-[2px] before:bg-gradient-to-b before:from-[#22d3ee] before:via-[#0ea5ad]/40 before:to-transparent">
                    {editedScenes.map((sc, idx) => (
                      <div
                        key={idx}
                        className={`relative rounded-2xl p-4 border space-y-3 ${
                          isLight ? 'bg-white border-[#cfd9e2] shadow-sm' : 'bg-[#111a2c] border-white/10'
                        }`}
                      >
                        {/* Timeline Node Dot */}
                        <span className="absolute -left-[15px] sm:-left-[17px] top-5 w-3 h-3 rounded-full bg-[#22d3ee] ring-4 ring-[#22d3ee]/20" />

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#0ea5ad] to-[#22d3ee] text-[#04212a] text-[11px] font-extrabold pv-mono">
                              Cảnh {idx + 1} · {sc.timeRange}
                            </span>
                            {sc.emotion && (
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold border ${
                                  isLight
                                    ? 'bg-rose-50 border-rose-200 text-rose-700'
                                    : 'bg-rose-500/12 border-rose-500/30 text-rose-300'
                                }`}
                              >
                                {sc.emotion}
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] opacity-55">Chạm vào từng ô để chỉnh sửa</span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                          <div className="space-y-1">
                            <label className="text-[10.5px] font-bold opacity-75">Bối cảnh &amp; Ánh sáng</label>
                            <textarea
                              rows={2}
                              value={sc.setting}
                              onChange={(e) => handleSceneFieldChange(idx, 'setting', e.target.value)}
                              className={`w-full rounded-xl px-2.5 py-1.5 text-xs leading-snug border outline-none resize-none ${
                                isLight
                                  ? 'bg-[#f8fbfd] border-[#dce5ee] focus:border-[#0ea5ad]'
                                  : 'bg-[#0b111c] border-white/10 focus:border-[#22d3ee]'
                              }`}
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10.5px] font-bold opacity-75">Hành động &amp; Chuyển động</label>
                            <textarea
                              rows={2}
                              value={sc.action}
                              onChange={(e) => handleSceneFieldChange(idx, 'action', e.target.value)}
                              className={`w-full rounded-xl px-2.5 py-1.5 text-xs leading-snug border outline-none resize-none ${
                                isLight
                                  ? 'bg-[#f8fbfd] border-[#dce5ee] focus:border-[#0ea5ad]'
                                  : 'bg-[#0b111c] border-white/10 focus:border-[#22d3ee]'
                              }`}
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10.5px] font-bold opacity-75">Góc máy &amp; Bố cục</label>
                            <input
                              type="text"
                              value={sc.camera}
                              onChange={(e) => handleSceneFieldChange(idx, 'camera', e.target.value)}
                              className={`w-full h-8 rounded-xl px-2.5 text-xs border outline-none ${
                                isLight
                                  ? 'bg-[#f8fbfd] border-[#dce5ee] focus:border-[#0ea5ad]'
                                  : 'bg-[#0b111c] border-white/10 focus:border-[#22d3ee]'
                              }`}
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10.5px] font-bold opacity-75">Hiệu ứng</label>
                            <input
                              type="text"
                              value={sc.effects}
                              onChange={(e) => handleSceneFieldChange(idx, 'effects', e.target.value)}
                              className={`w-full h-8 rounded-xl px-2.5 text-xs border outline-none ${
                                isLight
                                  ? 'bg-[#f8fbfd] border-[#dce5ee] focus:border-[#0ea5ad]'
                                  : 'bg-[#0b111c] border-white/10 focus:border-[#22d3ee]'
                              }`}
                            />
                          </div>
                          {(voiceLanguage !== 'none' || sc.dialogue) && (
                            <div className="sm:col-span-2 space-y-1">
                              <label className="text-[10.5px] font-bold text-[#0ea5ad]">
                                Lời thoại ({voiceLanguage === 'none' ? 'Tùy chọn' : voiceLanguage})
                              </label>
                              <input
                                type="text"
                                value={sc.dialogue}
                                onChange={(e) => handleSceneFieldChange(idx, 'dialogue', e.target.value)}
                                className={`w-full h-8 rounded-xl px-2.5 text-xs border outline-none ${
                                  isLight
                                    ? 'bg-[#f8fbfd] border-[#dce5ee] focus:border-[#0ea5ad]'
                                    : 'bg-[#0b111c] border-white/10 focus:border-[#22d3ee]'
                                }`}
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Final Compiled Prompt Preview */}
                  <div
                    className={`rounded-2xl p-4 border space-y-2 ${
                      isLight ? 'bg-white border-[#cfd9e2]' : 'bg-[#111a2c] border-white/10'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider opacity-80">
                        Prompt tổng hợp sẽ chuyển vào Tạo Video
                      </span>
                      <span className="text-[10px] opacity-60">Tự đồng bộ khi sửa phân cảnh</span>
                    </div>
                    <textarea
                      rows={4}
                      value={
                        useCustomPrompt
                          ? editedPrompt
                          : compileEditedScriptToPrompt({ ...result, scenes: editedScenes })
                      }
                      onChange={(e) => {
                        setUseCustomPrompt(true);
                        setEditedPrompt(e.target.value);
                        if (activeSavedId) setHasUnsavedEdits(true);
                      }}
                      className={`w-full rounded-xl p-2.5 text-xs leading-relaxed border outline-none resize-y ${
                        isLight
                          ? 'bg-[#f8fbfd] border-[#dce5ee] focus:border-[#0ea5ad]'
                          : 'bg-[#0b111c] border-white/10 focus:border-[#22d3ee]'
                      }`}
                    />
                  </div>
                </>
              )}
            </div>

            {/* Sticky Bottom Result Action Bar */}
            {result && !generating && (
              <div
                className={`shrink-0 p-3.5 sm:p-4 border-t flex flex-wrap items-center justify-between gap-2 ${
                  isLight ? 'bg-white border-[#dce5ee]' : 'bg-[#101827] border-white/10'
                }`}
              >
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    disabled={generating || insufficientBalance}
                    onClick={() => void handleGenerate(true)}
                    className={`h-10 px-3.5 rounded-full text-xs font-extrabold border inline-flex items-center gap-1.5 transition disabled:opacity-50 cursor-pointer ${
                      isLight
                        ? 'bg-[#f1f5f9] hover:bg-[#e2e8f0] border-[#cfd9e2] text-[#0f172a]'
                        : 'bg-white/8 hover:bg-white/14 border-white/15 text-white'
                    }`}
                  >
                    <span>↻ Tạo lại mới</span>
                    <span className="opacity-75 pv-mono">({SCRIPT_COST} VC)</span>
                  </button>

                  {activeSavedId && hasUnsavedEdits && (
                    <button
                      type="button"
                      onClick={() => persistCurrentEdits(false)}
                      className={`h-10 px-3.5 rounded-full text-xs font-extrabold border inline-flex items-center gap-1.5 transition cursor-pointer ${
                        isLight
                          ? 'bg-emerald-50 hover:bg-emerald-100 border-emerald-300 text-emerald-700'
                          : 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/40 text-emerald-300'
                      }`}
                    >
                      <span>✓ Lưu chỉnh sửa</span>
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleConfirmApply}
                  className="flex-1 sm:flex-none h-10 px-5 rounded-full bg-gradient-to-r from-[#0ea5ad] to-[#22d3ee] hover:brightness-105 text-[#04212a] text-xs sm:text-[13px] font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_12px_28px_-10px_rgba(34,211,238,0.6)] transition cursor-pointer"
                >
                  <span>Xác nhận &amp; Dùng kịch bản này</span>
                  <span>→</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
};
