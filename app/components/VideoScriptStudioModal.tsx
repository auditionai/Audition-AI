import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useModalViewportLock } from '../../components/useModalViewportLock';
import { useNotification } from '../../components/NotificationSystem';
import { getSupabaseSession } from '../../services/supabaseClient';
import { PvIcon } from '../../preview/shared/PreviewIcons';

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

  const [useRefImages, setUseRefImages] = useState(true);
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

  const [mobileTab, setMobileTab] = useState<'config' | 'result'>('config');
  const [generating, setGenerating] = useState(false);
  const [result, setResult] = useState<GeneratedVideoScriptResult | null>(null);
  const [editedScenes, setEditedScenes] = useState<VideoScriptScene[]>([]);
  const [editedPrompt, setEditedPrompt] = useState<string>('');
  const [useCustomPrompt, setUseCustomPrompt] = useState(false);
  const [generationCount, setGenerationCount] = useState(0);

  useEffect(() => {
    if (!open) return;
    setDurationSeconds(Math.max(3, Math.min(15, Math.round(initialDurationSeconds || 10))));
  }, [initialDurationSeconds, open]);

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

  const toggleMulti = (list: string[], value: string, max: number, setter: (next: string[]) => void) => {
    if (list.includes(value)) {
      setter(list.filter((item) => item !== value));
    } else if (list.length < max) {
      setter([...list, value]);
    } else {
      notify(`Chỉ chọn tối đa ${max} mục để kịch bản tập trung và sắc nét.`, 'info');
    }
  };

  const insufficientBalance = userBalance !== null && userBalance < SCRIPT_COST;

  const handleGenerate = async (isRegenerate = false) => {
    if (generating) return;
    if (insufficientBalance) {
      notify(`Số dư hiện tại (${userBalance} VC) chưa đủ ${SCRIPT_COST} Vcoin để viết kịch bản.`, 'warning');
      return;
    }

    setGenerating(true);
    try {
      const session = await getSupabaseSession();
      const token = session?.access_token;
      if (!token) {
        throw new Error('Vui lòng đăng nhập để sử dụng Kịch bản AI.');
      }

      const previousScriptSummary =
        isRegenerate && result
          ? `${result.title} — ${editedScenes.map((s) => `[${s.timeRange}] ${s.action}`).join(' | ')}`
          : '';

      const resp = await fetch('/api/aellm-video-script', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          referenceImages: useRefImages ? validRefImages : [],
          durationSeconds,
          sceneMode: validRefImages.length > 0 && useRefImages ? sceneMode : 'new_scene',
          sceneCount,
          voiceLanguage,
          style,
          theme,
          cameraAngles,
          effects,
          musicGenre,
          userNotes: userNotes.trim(),
          previousScriptSummary,
          variationSeed: isRegenerate ? `${Date.now()}-${generationCount + 1}` : '',
        }),
      });

      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.success || !data?.script) {
        throw new Error(data?.error || 'Không thể tạo kịch bản video AI lúc này.');
      }

      const nextScript = data.script as GeneratedVideoScriptResult;
      setResult(nextScript);
      setEditedScenes(nextScript.scenes || []);
      setEditedPrompt(nextScript.videoPrompt || compileEditedScriptToPrompt(nextScript));
      setUseCustomPrompt(false);
      setGenerationCount((c) => c + 1);
      setMobileTab('result');
      window.dispatchEvent(new Event('balance_updated'));
      notify(
        isRegenerate
          ? `Đã tạo kịch bản mới khác biệt (-${SCRIPT_COST} Vcoin).`
          : `Đã tạo xong kịch bản video AI (-${SCRIPT_COST} Vcoin).`,
        'success',
      );
    } catch (err: any) {
      window.dispatchEvent(new Event('balance_updated'));
      notify(err?.message || 'Lỗi khi tạo kịch bản video AI.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleSceneFieldChange = (idx: number, field: keyof VideoScriptScene, value: string) => {
    setEditedScenes((prev) => {
      const next = prev.map((sc, i) => (i === idx ? { ...sc, [field]: value } : sc));
      if (result && !useCustomPrompt) {
        setEditedPrompt(compileEditedScriptToPrompt({ ...result, scenes: next }));
      }
      return next;
    });
  };

  const handleConfirmApply = () => {
    if (!result) return;
    const finalPrompt = (useCustomPrompt ? editedPrompt : compileEditedScriptToPrompt({ ...result, scenes: editedScenes })).trim();
    if (!finalPrompt) return;
    onApplyPrompt(finalPrompt);
    notify('Đã chuyển kịch bản vào ô Mô tả video!', 'success');
    onClose();
  };

  if (!open) return null;

  const isLight = getCurrentPvMode() === 'light';

  const pillCls = (active: boolean) =>
    `px-2.5 py-1.5 rounded-xl text-[11.5px] font-semibold border transition cursor-pointer ${
      active
        ? isLight
          ? 'bg-[#d6f0f3] border-[#0ea5ad] text-[#076f77]'
          : 'bg-[#22d3ee]/18 border-[#22d3ee]/70 text-[#67e8f9]'
        : isLight
          ? 'bg-white border-[#cfd9e2] text-[#475569] hover:border-[#0ea5ad]/50'
          : 'bg-white/[0.04] border-white/10 text-[#cbd5e1] hover:border-white/25'
    }`;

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
        className={`pv-root pv-theme-10 relative w-full h-[100dvh] lg:h-[90vh] lg:max-w-[1160px] lg:rounded-[28px] overflow-hidden flex flex-col border transition-colors ${
          isLight
            ? 'bg-[#f4f8fb] border-[#cfd9e2] text-[#0f172a] shadow-[0_30px_90px_rgba(15,23,42,0.28)]'
            : 'bg-[#0e1523] border-white/12 text-white shadow-[0_32px_96px_rgba(2,8,20,0.92)]'
        }`}
      >
        {/* Sticky Top Header */}
        <div
          className={`shrink-0 px-4 sm:px-6 py-3.5 border-b flex items-center justify-between gap-3 ${
            isLight ? 'bg-white border-[#dce5ee]' : 'bg-[#121b2d] border-white/10'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              disabled={generating}
              className={`lg:hidden w-8 h-8 rounded-full flex items-center justify-center border cursor-pointer shrink-0 ${
                isLight ? 'bg-[#f1f5f9] border-[#cfd9e2] text-[#0f172a]' : 'bg-white/8 border-white/15 text-white'
              }`}
              aria-label="Quay lại"
            >
              ←
            </button>
            <span className="w-9 h-9 rounded-2xl bg-gradient-to-br from-[#0ea5ad] to-[#22d3ee] text-[#04212a] flex items-center justify-center shadow-md shrink-0">
              <PvIcon name="sparkles" previewId="preview10" size={18} />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="pv-display text-sm sm:text-base font-extrabold truncate">
                  Đạo Diễn Kịch Bản Video AI
                </h2>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold pv-mono shrink-0 ${
                    isLight
                      ? 'bg-[#d6f0f3] text-[#076f77] border border-[#0ea5ad]/30'
                      : 'bg-[#22d3ee]/15 text-[#67e8f9] border border-[#22d3ee]/30'
                  }`}
                >
                  {SCRIPT_COST} Vcoin / lần
                </span>
              </div>
              <p className={`text-[11px] truncate ${isLight ? 'text-[#64748b]' : 'text-[#94a3b8]'}`}>
                Phân tích trực tiếp ảnh nhân vật &amp; bối cảnh, tạo kịch bản phân cảnh theo giây chuẩn tạo video.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {userBalance !== null && (
              <span
                className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold pv-mono border ${
                  isLight ? 'bg-[#f8fbfd] border-[#cfd9e2] text-[#0f172a]' : 'bg-white/6 border-white/12 text-white'
                }`}
              >
                <span className="text-amber-500">●</span>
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

        {/* Mobile Full-Page Tab Switcher */}
        <div
          className={`lg:hidden shrink-0 px-4 py-2 border-b grid grid-cols-2 gap-2 ${
            isLight ? 'bg-white border-[#dce5ee]' : 'bg-[#101827] border-white/10'
          }`}
        >
          <button
            type="button"
            onClick={() => setMobileTab('config')}
            className={`h-9 rounded-xl text-xs font-extrabold transition cursor-pointer ${
              mobileTab === 'config'
                ? 'bg-[#22d3ee] text-[#04212a]'
                : isLight
                  ? 'bg-[#f1f5f9] text-[#475569]'
                  : 'bg-white/6 text-[#94a3b8]'
            }`}
          >
            1. Tùy chọn kịch bản
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('result')}
            className={`h-9 rounded-xl text-xs font-extrabold transition cursor-pointer flex items-center justify-center gap-1.5 ${
              mobileTab === 'result'
                ? 'bg-[#22d3ee] text-[#04212a]'
                : isLight
                  ? 'bg-[#f1f5f9] text-[#475569]'
                  : 'bg-white/6 text-[#94a3b8]'
            }`}
          >
            <span>2. Kịch bản kết quả</span>
            {result && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />}
          </button>
        </div>

        {/* Main 2-Column Body (Desktop) / Tabbed Full-Page Body (Mobile) */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[430px_minmax(0,1fr)]">
          {/* LEFT: Configuration Form */}
          <div
            className={`${
              mobileTab === 'config' ? 'flex' : 'hidden lg:flex'
            } flex-col min-h-0 border-r ${
              isLight ? 'bg-white border-[#dce5ee]' : 'bg-[#11192a] border-white/10'
            }`}
          >
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              {/* Reference Images Card */}
              <div
                className={`rounded-2xl p-3 border space-y-2.5 ${
                  isLight ? 'bg-[#f8fbfd] border-[#cfd9e2]' : 'bg-white/[0.03] border-white/10'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold">Ảnh tham chiếu từ mục Tạo Video</span>
                  {validRefImages.length > 0 && (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={useRefImages}
                      onClick={() => setUseRefImages((v) => !v)}
                      className="inline-flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer"
                    >
                      <span className={isLight ? 'text-[#475569]' : 'text-[#94a3b8]'}>
                        {useRefImages ? 'Đang dùng' : 'Đã tắt'}
                      </span>
                      <span
                        className={`relative inline-flex h-[18px] w-8 items-center rounded-full transition-colors ${
                          useRefImages ? 'bg-[#0ea5ad]' : 'bg-[#cbd5e1] dark:bg-slate-600'
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform ${
                            useRefImages ? 'translate-x-[15px]' : 'translate-x-[2px]'
                          }`}
                        />
                      </span>
                    </button>
                  )}
                </div>

                {validRefImages.length > 0 ? (
                  <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
                    {validRefImages.map((imgUrl, idx) => (
                      <div
                        key={idx}
                        className={`relative w-14 h-14 rounded-xl overflow-hidden border shrink-0 transition ${
                          useRefImages ? 'border-[#0ea5ad] opacity-100' : 'border-slate-500/30 opacity-40'
                        }`}
                      >
                        <img src={imgUrl} alt={`Ảnh ${idx + 1}`} className="w-full h-full object-cover" />
                        <span className="absolute bottom-0.5 left-0.5 px-1 rounded bg-black/75 text-[#67e8f9] text-[8.5px] font-extrabold pv-mono">
                          #{idx + 1}
                        </span>
                      </div>
                    ))}
                    <p className={`text-[11px] leading-snug ${isLight ? 'text-[#475569]' : 'text-[#94a3b8]'}`}>
                      AI sẽ nhìn trực tiếp {validRefImages.length} ảnh này để nhận diện đúng nhân vật 3D, trang phục và bối cảnh.
                    </p>
                  </div>
                ) : (
                  <p className={`text-[11px] leading-snug ${isLight ? 'text-[#64748b]' : 'text-[#94a3b8]'}`}>
                    Chưa có ảnh tham chiếu nào được tải lên ở bước 1. Bạn có thể đóng lại để tải ảnh nhân vật trước, hoặc vẫn tạo kịch bản theo mô tả bên dưới.
                  </p>
                )}
              </div>

              {/* Scene Mode: Animate Existing vs New Scene */}
              {validRefImages.length > 0 && useRefImages && (
                <div className="space-y-1.5">
                  <div className="text-xs font-extrabold">Hướng dựng bối cảnh &amp; chuyển động</div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setSceneMode('animate_existing')}
                      className={`p-2.5 rounded-2xl border text-left transition cursor-pointer ${
                        sceneMode === 'animate_existing'
                          ? isLight
                            ? 'bg-[#d6f0f3] border-[#0ea5ad] text-[#076f77]'
                            : 'bg-[#22d3ee]/16 border-[#22d3ee]/70 text-[#67e8f9]'
                          : isLight
                            ? 'bg-white border-[#cfd9e2] text-[#334155]'
                            : 'bg-white/[0.03] border-white/10 text-[#cbd5e1]'
                      }`}
                    >
                      <div className="text-[11.5px] font-extrabold">Giữ bối cảnh ảnh gốc</div>
                      <div className="text-[10px] opacity-80 leading-snug mt-0.5">
                        Chỉ tạo chuyển động, biểu cảm &amp; góc máy ngay trong ảnh tham chiếu
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSceneMode('new_scene')}
                      className={`p-2.5 rounded-2xl border text-left transition cursor-pointer ${
                        sceneMode === 'new_scene'
                          ? isLight
                            ? 'bg-[#d6f0f3] border-[#0ea5ad] text-[#076f77]'
                            : 'bg-[#22d3ee]/16 border-[#22d3ee]/70 text-[#67e8f9]'
                          : isLight
                            ? 'bg-white border-[#cfd9e2] text-[#334155]'
                            : 'bg-white/[0.03] border-white/10 text-[#cbd5e1]'
                      }`}
                    >
                      <div className="text-[11.5px] font-extrabold">Tạo bối cảnh mới</div>
                      <div className="text-[10px] opacity-80 leading-snug mt-0.5">
                        Giữ đúng nhân vật 3D từ ảnh, đưa sang không gian mới theo chủ đề
                      </div>
                    </button>
                  </div>
                </div>
              )}

              {/* Duration Slider (3s - 15s) & Scene Count */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div
                  className={`rounded-2xl p-3 border space-y-2 ${
                    isLight ? 'bg-[#f8fbfd] border-[#cfd9e2]' : 'bg-white/[0.03] border-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold">Độ dài video</span>
                    <span className="text-xs font-extrabold pv-mono text-[#0ea5ad]">{durationSeconds} giây</span>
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

                <div
                  className={`rounded-2xl p-3 border space-y-2 ${
                    isLight ? 'bg-[#f8fbfd] border-[#cfd9e2]' : 'bg-white/[0.03] border-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold">Số cảnh quay</span>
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
                            ? 'bg-[#22d3ee] border-[#22d3ee] text-[#04212a]'
                            : isLight
                              ? 'bg-white border-[#cfd9e2] text-[#475569]'
                              : 'bg-white/5 border-white/10 text-[#cbd5e1]'
                        }`}
                      >
                        {cnt}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Voice Language */}
              <div className="space-y-1.5">
                <div className="text-xs font-extrabold">Ngôn ngữ Voice / Lời thoại</div>
                <div className="flex flex-wrap gap-1.5">
                  {VOICE_OPTIONS.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setVoiceLanguage(v.id)}
                      className={pillCls(voiceLanguage === v.id)}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Style */}
              <div className="space-y-1.5">
                <div className="text-xs font-extrabold">Phong cách hình ảnh</div>
                <div className="flex flex-wrap gap-1.5">
                  {STYLE_OPTIONS.map((st) => (
                    <button key={st} type="button" onClick={() => setStyle(st)} className={pillCls(style === st)}>
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              {/* Theme */}
              <div className="space-y-1.5">
                <div className="text-xs font-extrabold">Chủ đề chính</div>
                <div className="flex flex-wrap gap-1.5">
                  {THEME_OPTIONS.map((th) => (
                    <button key={th} type="button" onClick={() => setTheme(th)} className={pillCls(theme === th)}>
                      {th}
                    </button>
                  ))}
                </div>
              </div>

              {/* Camera Angles (multi-select up to 3) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold">Góc máy &amp; Chuyển động camera</span>
                  <span className="text-[10.5px] opacity-60">Chọn tối đa 3</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {CAMERA_ANGLE_OPTIONS.map((cam) => (
                    <button
                      key={cam}
                      type="button"
                      onClick={() => toggleMulti(cameraAngles, cam, 3, setCameraAngles)}
                      className={pillCls(cameraAngles.includes(cam))}
                    >
                      {cam}
                    </button>
                  ))}
                </div>
              </div>

              {/* Effects (multi-select up to 3) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold">Hiệu ứng hình ảnh</span>
                  <span className="text-[10.5px] opacity-60">Chọn tối đa 3</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {EFFECT_OPTIONS.map((ef) => (
                    <button
                      key={ef}
                      type="button"
                      onClick={() => toggleMulti(effects, ef, 3, setEffects)}
                      className={pillCls(effects.includes(ef))}
                    >
                      {ef}
                    </button>
                  ))}
                </div>
              </div>

              {/* Background Music */}
              <div className="space-y-1.5">
                <div className="text-xs font-extrabold">Thể loại nhạc nền</div>
                <div className="flex flex-wrap gap-1.5">
                  {MUSIC_GENRE_OPTIONS.map((mg) => (
                    <button
                      key={mg}
                      type="button"
                      onClick={() => setMusicGenre(mg)}
                      className={pillCls(musicGenre === mg)}
                    >
                      {mg}
                    </button>
                  ))}
                </div>
              </div>

              {/* User Extra Notes */}
              <div className="space-y-1.5">
                <div className="text-xs font-extrabold">Chú thích thêm (tùy chọn)</div>
                <textarea
                  rows={3}
                  value={userNotes}
                  onChange={(e) => setUserNotes(e.target.value)}
                  maxLength={1000}
                  placeholder="VD: Nhân vật nháy mắt rồi xoay người thả tim, cuối video zoom nhẹ vào nụ cười..."
                  className={`w-full rounded-2xl p-3 text-xs leading-relaxed border outline-none resize-y ${
                    isLight
                      ? 'bg-white border-[#cfd9e2] focus:border-[#0ea5ad] text-[#0f172a] placeholder:text-[#94a3b8]'
                      : 'bg-[#0b111c] border-white/12 focus:border-[#22d3ee] text-white placeholder:text-[#64748b]'
                  }`}
                />
              </div>
            </div>

            {/* Sticky Bottom Generate Button */}
            <div
              className={`shrink-0 p-3.5 sm:p-4 border-t space-y-2 ${
                isLight ? 'bg-white border-[#dce5ee]' : 'bg-[#121b2d] border-white/10'
              }`}
            >
              {insufficientBalance && (
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-500/12 border border-amber-500/35 text-amber-600 dark:text-amber-300 text-[11.5px] font-bold">
                  <span>Số dư không đủ ({userBalance} VC / cần {SCRIPT_COST} VC)</span>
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
                className="w-full h-11 rounded-full bg-gradient-to-r from-[#0ea5ad] to-[#22d3ee] hover:brightness-105 text-[#04212a] text-xs sm:text-[13.5px] font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_10px_28px_-8px_rgba(34,211,238,0.55)] transition disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer"
              >
                <PvIcon name="sparkles" previewId="preview10" size={15} />
                <span>{generating ? 'Đang phân tích ảnh & viết kịch bản...' : 'Viết kịch bản ngay'}</span>
                {!generating && (
                  <span className="px-2 py-0.5 rounded-full bg-black/15 text-[11px] font-extrabold pv-mono">
                    {SCRIPT_COST} Vcoin
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* RIGHT: Structured Vietnamese Storyboard Result */}
          <div
            className={`${
              mobileTab === 'result' ? 'flex' : 'hidden lg:flex'
            } flex-col min-h-0`}
          >
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
              {generating ? (
                <div className="h-full min-h-[320px] flex flex-col items-center justify-center text-center space-y-4">
                  <div className="w-14 h-14 rounded-2xl bg-[#22d3ee]/15 border border-[#22d3ee]/40 flex items-center justify-center text-[#22d3ee] animate-pulse">
                    <PvIcon name="sparkles" previewId="preview10" size={26} />
                  </div>
                  <div className="space-y-1 max-w-sm">
                    <div className="pv-display text-base font-extrabold">
                      AI đang quan sát ảnh &amp; dàn dựng phân cảnh...
                    </div>
                    <p className={`text-xs ${isLight ? 'text-[#64748b]' : 'text-[#94a3b8]'}`}>
                      Hệ thống đang phân tích nhân vật 3D, trang phục, ánh sáng và chia kịch bản chi tiết theo từng giây ({durationSeconds}s · {sceneCount} cảnh).
                    </p>
                  </div>
                </div>
              ) : !result ? (
                <div className="h-full min-h-[320px] flex flex-col items-center justify-center text-center space-y-3 px-4">
                  <div
                    className={`w-14 h-14 rounded-2xl border flex items-center justify-center ${
                      isLight ? 'bg-white border-[#cfd9e2] text-[#0ea5ad]' : 'bg-white/5 border-white/10 text-[#22d3ee]'
                    }`}
                  >
                    <PvIcon name="video" previewId="preview10" size={24} />
                  </div>
                  <div className="space-y-1 max-w-md">
                    <h3 className="pv-display text-base font-extrabold">
                      Kịch bản phân cảnh theo giây sẽ hiển thị ở đây
                    </h3>
                    <p className={`text-xs leading-relaxed ${isLight ? 'text-[#64748b]' : 'text-[#94a3b8]'}`}>
                      Chọn độ dài, phong cách, góc máy, hiệu ứng và ngôn ngữ voice ở cột bên trái rồi nhấn <strong>Viết kịch bản ngay</strong>. Bạn có thể đọc, chỉnh sửa từng cảnh trực tiếp trước khi chuyển về ô Tạo Video.
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  {/* Script Title + Music Pill */}
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-500 text-[10.5px] font-extrabold">
                        ✓ Kịch bản #{generationCount} · {durationSeconds}s · {editedScenes.length} cảnh
                      </span>
                      <h3 className="pv-display text-lg sm:text-xl font-extrabold leading-snug">
                        {result.title}
                      </h3>
                    </div>
                    {result.musicSuggestion && (
                      <div
                        className={`px-3 py-1.5 rounded-xl border text-[11px] font-semibold max-w-xs ${
                          isLight
                            ? 'bg-white border-[#cfd9e2] text-[#334155]'
                            : 'bg-white/[0.04] border-white/10 text-[#cbd5e1]'
                        }`}
                      >
                        🎵 {result.musicSuggestion}
                      </div>
                    )}
                  </div>

                  {/* Character & Scene Vision Analysis */}
                  {(result.characterAnalysis?.subject || result.characterAnalysis?.atmosphere) && (
                    <div
                      className={`rounded-2xl p-3.5 border grid grid-cols-1 sm:grid-cols-2 gap-3 ${
                        isLight ? 'bg-white border-[#cfd9e2]' : 'bg-[#131d31] border-white/10'
                      }`}
                    >
                      {result.characterAnalysis?.subject && (
                        <div className="space-y-0.5">
                          <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#0ea5ad]">
                            Nhân vật nhận diện từ ảnh
                          </div>
                          <p className={`text-xs leading-relaxed ${isLight ? 'text-[#334155]' : 'text-[#cbd5e1]'}`}>
                            {result.characterAnalysis.subject}
                          </p>
                        </div>
                      )}
                      {result.characterAnalysis?.atmosphere && (
                        <div className="space-y-0.5">
                          <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-violet-400">
                            Bối cảnh &amp; Không khí
                          </div>
                          <p className={`text-xs leading-relaxed ${isLight ? 'text-[#334155]' : 'text-[#cbd5e1]'}`}>
                            {result.characterAnalysis.atmosphere}
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Timeline Scene Cards (Inline Editable!) */}
                  <div className="space-y-3">
                    {editedScenes.map((sc, idx) => (
                      <div
                        key={idx}
                        className={`rounded-2xl p-4 border space-y-2.5 ${
                          isLight ? 'bg-white border-[#cfd9e2] shadow-sm' : 'bg-[#131d31] border-white/10'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#0ea5ad] to-[#22d3ee] text-[#04212a] text-[11px] font-extrabold pv-mono">
                              Cảnh {idx + 1} · {sc.timeRange}
                            </span>
                            {sc.emotion && (
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold border ${
                                  isLight
                                    ? 'bg-rose-50 border-rose-200 text-rose-700'
                                    : 'bg-rose-500/12 border-rose-500/30 text-rose-300'
                                }`}
                              >
                                {sc.emotion}
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] opacity-50">Chạm ô để sửa trực tiếp</span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                          <div className="space-y-1">
                            <label className="text-[10.5px] font-bold opacity-70">Bối cảnh &amp; Ánh sáng</label>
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
                            <label className="text-[10.5px] font-bold opacity-70">Hành động &amp; Chuyển động</label>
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
                            <label className="text-[10.5px] font-bold opacity-70">Góc máy &amp; Bố cục</label>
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
                            <label className="text-[10.5px] font-bold opacity-70">Hiệu ứng</label>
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

                  {/* Final Compiled Prompt Preview (Optional direct edit) */}
                  <div
                    className={`rounded-2xl p-3.5 border space-y-1.5 ${
                      isLight ? 'bg-white border-[#cfd9e2]' : 'bg-[#131d31] border-white/10'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider opacity-75">
                        Nội dung sẽ chuyển vào ô Mô tả video
                      </span>
                      <span className="text-[10px] opacity-60">Tự động cập nhật theo các cảnh trên</span>
                    </div>
                    <textarea
                      rows={4}
                      value={useCustomPrompt ? editedPrompt : compileEditedScriptToPrompt({ ...result, scenes: editedScenes })}
                      onChange={(e) => {
                        setUseCustomPrompt(true);
                        setEditedPrompt(e.target.value);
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

            {/* Sticky Bottom Result Actions */}
            {result && (
              <div
                className={`shrink-0 p-3.5 sm:p-4 border-t flex flex-wrap items-center justify-between gap-2.5 ${
                  isLight ? 'bg-white border-[#dce5ee]' : 'bg-[#121b2d] border-white/10'
                }`}
              >
                <button
                  type="button"
                  disabled={generating || insufficientBalance}
                  onClick={() => void handleGenerate(true)}
                  className={`h-11 px-4 rounded-full text-xs font-extrabold border inline-flex items-center gap-1.5 transition disabled:opacity-50 cursor-pointer ${
                    isLight
                      ? 'bg-[#f1f5f9] hover:bg-[#e2e8f0] border-[#cfd9e2] text-[#0f172a]'
                      : 'bg-white/8 hover:bg-white/14 border-white/15 text-white'
                  }`}
                >
                  <span>↻ Tạo lại kịch bản mới</span>
                  <span className="opacity-75 pv-mono">({SCRIPT_COST} VC)</span>
                </button>

                <button
                  type="button"
                  onClick={handleConfirmApply}
                  className="flex-1 sm:flex-none h-11 px-6 rounded-full bg-gradient-to-r from-[#0ea5ad] to-[#22d3ee] hover:brightness-105 text-[#04212a] text-xs sm:text-[13.5px] font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_10px_28px_-8px_rgba(34,211,238,0.55)] transition cursor-pointer"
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
