import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Icons } from '../../components/Icons';
import { APP_CONFIG } from '../../constants';
import type { Feature } from '../../types';
import type { PreviewAppContextValue } from './usePreviewApp';
import type { PreviewPageKey } from './types';
import {
  ASPECT_RATIOS,
  IMAGE_MODELS,
  MAGIC_EDIT_CHIPS,
  VIDEO_MODELS,
  useImageStudioEngine,
  usePromptLibraryData,
} from './useStudioData';

interface StudioWorkspaceProps {
  app: PreviewAppContextValue;
  page: PreviewPageKey;
  activeFeature: Feature;
  onNavigate: (page: PreviewPageKey, opts?: { toolId?: string | null }) => void;
  onNavigateToFeature: (feature: Feature) => void;
  layoutVariant?: 'split' | 'stacked' | 'editorial' | 'cockpit';
}

export const PreviewStudioWorkspace: React.FC<StudioWorkspaceProps> = ({
  app,
  page,
  activeFeature,
  onNavigate,
  onNavigateToFeature,
  layoutVariant = 'split',
}) => {
  const engine = useImageStudioEngine(activeFeature);
  const promptLib = usePromptLibraryData();

  // Image & Prompt Image state
  const [charFiles, setCharFiles] = useState<Array<{ preview: string; url?: string; gender: 'female' | 'male'; assisting?: boolean }>>([
    { preview: '', gender: 'female' },
  ]);
  const [refImages, setRefImages] = useState<Array<{ preview: string; url?: string }>>([]);
  const [poseRef, setPoseRef] = useState<{ preview: string; url?: string } | null>(null);
  const [selectedStyleId, setSelectedStyleId] = useState<string>('');
  const [prompt, setPrompt] = useState(activeFeature.defaultPrompt || '');
  const [modelId, setModelId] = useState<string>('gpt_26_flare');
  const [aspectRatio, setAspectRatio] = useState<string>('3:4');
  const [resolution, setResolution] = useState<string>('2K');
  const [gptQuality, setGptQuality] = useState<'low' | 'medium' | 'high'>('medium');
  const [showSampleModal, setShowSampleModal] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState<'char' | 'pose' | null>(null);

  // Video & Motion state
  const [videoMode, setVideoMode] = useState<'video' | 'motion'>(page === 'motion' ? 'motion' : 'video');
  const [videoModelId, setVideoModelId] = useState<string>('kling-2.6');
  const [videoDuration, setVideoDuration] = useState<number>(5);
  const [videoAudio, setVideoAudio] = useState<boolean>(false);
  const [keyframe, setKeyframe] = useState<{ preview: string; url?: string } | null>(null);
  const [motionVideo, setMotionVideo] = useState<{ preview: string; url?: string; duration?: number } | null>(null);
  const [directorOpen, setDirectorOpen] = useState(false);
  const [directorTopic, setDirectorTopic] = useState('');
  const [directorStyle, setDirectorStyle] = useState('Audition 3D Dance');
  const [directorLoading, setDirectorLoading] = useState(false);

  // Edit state
  const [editSource, setEditSource] = useState<{ preview: string; url?: string } | null>(null);
  const [editResult, setEditResult] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setVideoMode(page === 'motion' ? 'motion' : 'video');
  }, [page]);

  useEffect(() => {
    const stashed = engine.consumeStashedPrompt();
    if (stashed?.prompt) {
      setPrompt(stashed.prompt);
      app.notify('Đã nạp prompt mẫu vào Studio.', 'info');
    }
  }, [activeFeature.id]);

  // Sync character slot count with activeFeature
  useEffect(() => {
    const count = engine.characterCount;
    setCharFiles((prev) => {
      if (prev.length === count) return prev;
      if (prev.length < count) {
        return [...prev, ...Array.from({ length: count - prev.length }, () => ({ preview: '', gender: 'female' as const }))];
      }
      return prev.slice(0, count);
    });
  }, [engine.characterCount]);

  const auditionImageModes = useMemo(
    () => engine.allFeatures.filter((f) => f.toolType === 'generation' && f.id !== 'ai_image_tool'),
    [engine.allFeatures],
  );
  const editModes = useMemo(
    () => engine.allFeatures.filter((f) => f.toolType === 'editing'),
    [engine.allFeatures],
  );

  const estimatedCost = useMemo(() => {
    try {
      const breakdown = engine.getCost({
        tier: modelId as any,
        resolution: resolution as any,
        quality: gptQuality,
        speed: 'fast',
        serverId: 'audition',
        pricingEntries: engine.tstPricing,
        pricingOverrides: engine.pricingRows,
      });
      return breakdown?.vcoin ?? 5;
    } catch {
      return page === 'edit' ? 3 : page === 'video' ? 15 : page === 'motion' ? 25 : 5;
    }
  }, [engine, modelId, resolution, gptQuality, page]);

  const discountedCost = useMemo(() => {
    if (!app.generationDiscount?.isActive || !app.generationDiscount.discountPercent) return estimatedCost;
    const pct = Math.min(90, Math.max(0, app.generationDiscount.discountPercent));
    return Math.max(1, Math.round(estimatedCost * (1 - pct / 100)));
  }, [estimatedCost, app.generationDiscount]);

  const readFileAsDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

  const handleCharacterUpload = async (idx: number, file: File) => {
    const preview = await readFileAsDataUrl(file);
    setCharFiles((prev) => prev.map((c, i) => (i === idx ? { ...c, preview } : c)));
    try {
      const uploaded = await engine.uploadFileToR2(file, 'inputs');
      setCharFiles((prev) => prev.map((c, i) => (i === idx ? { ...c, url: uploaded } : c)));
    } catch {
      // Fallback to data URL preview if offline/guest
    }
  };

  const handleCharacterAssist = async (idx: number, action: 'remove_bg_pro' | 'sharpen_upscale') => {
    const slot = charFiles[idx];
    if (!slot?.preview && !slot?.url) {
      app.notify('Vui lòng tải ảnh nhân vật trước khi dùng trợ lý.', 'warning');
      return;
    }
    if (!app.isAuthenticated) {
      app.notify('Vui lòng đăng nhập để sử dụng trợ lý AI.', 'warning');
      onNavigate('login');
      return;
    }
    setCharFiles((prev) => prev.map((c, i) => (i === idx ? { ...c, assisting: true } : c)));
    try {
      const res = await engine.runCharacterAssistantAction({
        toolId: action,
        sourceImage: slot.url || slot.preview,
        costVcoin: 3,
        storageFolder: 'inputs',
      });
      if (res?.imageUrl) {
        setCharFiles((prev) =>
          prev.map((c, i) => (i === idx ? { ...c, preview: res.imageUrl!, url: res.imageUrl!, assisting: false } : c)),
        );
        app.notify('Đã xử lý ảnh nhân vật thành công!', 'success');
      }
    } catch (err: any) {
      app.notify(err?.message || 'Không thể xử lý ảnh nhân vật.', 'error');
    } finally {
      setCharFiles((prev) => prev.map((c, i) => (i === idx ? { ...c, assisting: false } : c)));
    }
  };

  const handleGenerateDirectorScript = async () => {
    if (!directorTopic.trim()) {
      app.notify('Nhập ý tưởng hoặc chủ đề video để Claude đạo diễn kịch bản.', 'warning');
      return;
    }
    setDirectorLoading(true);
    try {
      const res = await engine.generateVideoScriptWithClaude({
        imageSource: keyframe?.url || keyframe?.preview || '',
        durationSeconds: videoDuration,
        userPrompt: directorTopic,
        scriptOptions: {
          style: directorStyle,
          targetModel: videoModelId as any,
        } as any,
      });
      if (res?.script) {
        setPrompt(res.script);
        app.notify('AI Script Director đã tạo kịch bản vào ô Prompt!', 'success');
        setDirectorOpen(false);
      }
    } catch (err: any) {
      app.notify(err?.message || 'Không thể tạo kịch bản lúc này.', 'error');
    } finally {
      setDirectorLoading(false);
    }
  };

  const handleSubmitGeneration = async () => {
    if (!app.isAuthenticated) {
      app.notify('Vui lòng đăng nhập để thực hiện render.', 'warning');
      onNavigate('login');
      return;
    }
    if (app.checkFeatureDisabled(activeFeature.id)) {
      app.notify('Tính năng này hiện đang tạm bảo trì.', 'warning');
      return;
    }

    setSubmitting(true);
    try {
      if (page === 'edit') {
        if (!editSource?.preview && !editSource?.url) {
          app.notify('Vui lòng tải ảnh nguồn cần chỉnh sửa.', 'warning');
          return;
        }
        const jobId = `edit-${Date.now()}`;
        const res = await engine.runDirectImageEdit({
          id: jobId,
          toolId: activeFeature.id,
          toolName: activeFeature.name.vi,
          engine: 'gpt-image-2',
          costVcoin: discountedCost,
          prompt: prompt.trim() || activeFeature.defaultPrompt || '',
          queuePayload: {
            recipeType: 'image_edit_recipe_v1',
            toolId: activeFeature.id as any,
            sourceImage: editSource.url || editSource.preview,
            prompt: prompt.trim() || activeFeature.defaultPrompt || '',
            resolution: resolution as any,
          } as any,
        });
        if (res?.imageUrl) {
          setEditResult(res.imageUrl);
          app.notify('Chỉnh sửa ảnh hoàn tất!', 'success');
          void app.refreshProfile();
        }
        return;
      }

      if (page === 'video' || page === 'motion') {
        const isMotion = videoMode === 'motion';
        if (isMotion && (!keyframe?.preview || !motionVideo?.preview)) {
          app.notify('Motion Control cần đủ Ảnh nhân vật và Video chuyển động mẫu (3s–30s).', 'warning');
          return;
        }
        await engine.enqueueServerJob({
          id: `vid-${Date.now()}`,
          queueKind: isMotion ? 'motion_generate' : 'video_generate',
          assetType: 'video',
          toolId: isMotion ? 'motion_control_gen' : 'video_ai_gen',
          toolName: isMotion ? 'Motion Control' : 'Tạo Video AI',
          engine: videoModelId,
          costVcoin: discountedCost,
          prompt: prompt.trim() || 'Cinematic Audition 3D dance performance',
          queuePayload: {
            modelId: videoModelId,
            aspectRatio,
            duration: videoDuration,
            withAudio: videoAudio,
            inputImages: keyframe ? [keyframe.url || keyframe.preview] : [],
            motionVideoUrl: motionVideo?.url || motionVideo?.preview,
          },
        });
        app.notify('Đã đưa tác vụ Video vào hàng đợi xử lý!', 'success');
        onNavigate('gallery');
        return;
      }

      const inputs =
        page === 'prompt_image'
          ? refImages.map((r) => r.url || r.preview).filter(Boolean)
          : charFiles.map((c) => c.url || c.preview).filter(Boolean);

      if (page === 'image' && inputs.length === 0) {
        app.notify('Vui lòng tải ít nhất 1 ảnh nhân vật.', 'warning');
        return;
      }

      await engine.enqueueServerJob({
        id: `img-${Date.now()}`,
        queueKind: 'image_generate',
        assetType: 'image',
        toolId: activeFeature.id,
        toolName: activeFeature.name.vi,
        engine: modelId,
        costVcoin: discountedCost,
        prompt: prompt.trim(),
        queuePayload: {
          modelId,
          aspectRatio,
          resolution,
          quality: gptQuality,
          stylePresetId: selectedStyleId || undefined,
          poseReferenceUrl: poseRef?.url || poseRef?.preview || undefined,
          inputImages: inputs,
          characterGenders: charFiles.map((c) => c.gender),
        },
      });

      app.notify('Đã gửi yêu cầu tạo ảnh! Chuyển sang Lịch sử tạo để theo dõi.', 'success');
      onNavigate('gallery');
    } catch (err: any) {
      app.notify(err?.message || 'Gửi yêu cầu thất bại, vui lòng thử lại.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={`pv-studio pv-studio-${layoutVariant}`} data-pv-anim="stagger">
      {/* Top Studio Mode Switcher */}
      <div className="pv-studio-modebar">
        {page === 'image' && (
          <div className="pv-pill-row" role="tablist" aria-label="Chế độ tạo ảnh">
            {auditionImageModes.map((f) => (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={activeFeature.id === f.id}
                className={`pv-pill ${activeFeature.id === f.id ? 'is-active' : ''}`}
                onClick={() => onNavigateToFeature(f)}
              >
                {f.name.vi}
              </button>
            ))}
            <button
              type="button"
              className="pv-pill"
              onClick={() => onNavigate('prompt_image')}
            >
              Tạo Ảnh Tự Do
            </button>
          </div>
        )}

        {page === 'prompt_image' && (
          <div className="pv-pill-row">
            <button type="button" className="pv-pill is-active">
              Tạo Ảnh AI Tự Do (Tối đa 5 ảnh)
            </button>
            <button type="button" className="pv-pill" onClick={() => onNavigate('image')}>
              Chuyển sang Audition 3D
            </button>
          </div>
        )}

        {(page === 'video' || page === 'motion') && (
          <div className="pv-pill-row" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={videoMode === 'video'}
              className={`pv-pill ${videoMode === 'video' ? 'is-active' : ''}`}
              onClick={() => {
                setVideoMode('video');
                onNavigate('video');
              }}
            >
              Tạo Video AI
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={videoMode === 'motion'}
              className={`pv-pill ${videoMode === 'motion' ? 'is-active' : ''}`}
              onClick={() => {
                setVideoMode('motion');
                onNavigate('motion');
              }}
            >
              Motion Control
            </button>
          </div>
        )}

        {page === 'edit' && (
          <div className="pv-pill-row" role="tablist">
            {editModes.map((f) => (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={activeFeature.id === f.id}
                className={`pv-pill ${activeFeature.id === f.id ? 'is-active' : ''}`}
                onClick={() => onNavigateToFeature(f)}
              >
                {f.name.vi}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Main 2-Column Studio Grid (responsive to 1-col on mobile) */}
      <div className="pv-studio-grid">
        {/* LEFT COLUMN: Inputs & Media */}
        <div className="pv-studio-col">
          <div className="pv-surface pv-panel">
            <div className="pv-panel-head">
              <div>
                <h2 className="pv-panel-title">{activeFeature.name.vi}</h2>
                <p className="pv-panel-sub">{activeFeature.description.vi}</p>
              </div>
              {page === 'image' && (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button type="button" className="pv-btn pv-btn-ghost pv-btn-sm" onClick={() => setShowGuideModal('char')}>
                    VD Ảnh NV
                  </button>
                  {activeFeature.id !== 'group_8_gen' && (
                    <button type="button" className="pv-btn pv-btn-ghost pv-btn-sm" onClick={() => setShowGuideModal('pose')}>
                      VD Ảnh Mẫu
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* IMAGE: 1..8 Character Slots + Assistant */}
            {page === 'image' && (
              <div className="pv-char-grid">
                {charFiles.map((slot, idx) => (
                  <div key={idx} className="pv-char-slot">
                    <div className="pv-char-slot-head">
                      <span>Nhân vật {idx + 1}</span>
                      <div className="pv-segmented">
                        <button
                          type="button"
                          className={slot.gender === 'female' ? 'is-active' : ''}
                          onClick={() =>
                            setCharFiles((prev) => prev.map((c, i) => (i === idx ? { ...c, gender: 'female' } : c)))
                          }
                        >
                          Nữ
                        </button>
                        <button
                          type="button"
                          className={slot.gender === 'male' ? 'is-active' : ''}
                          onClick={() =>
                            setCharFiles((prev) => prev.map((c, i) => (i === idx ? { ...c, gender: 'male' } : c)))
                          }
                        >
                          Nam
                        </button>
                      </div>
                    </div>

                    <label className="pv-upload-zone">
                      {slot.preview ? (
                        <img src={slot.preview} alt={`Nhân vật ${idx + 1}`} className="pv-upload-preview" />
                      ) : (
                        <div className="pv-upload-empty">
                          <Icons.Upload size={20} />
                          <span>Tải ảnh nhân vật</span>
                        </div>
                      )}
                      <input
                        type="file"
                        accept="image/*"
                        hidden
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleCharacterUpload(idx, f);
                        }}
                      />
                    </label>

                    <div className="pv-char-actions">
                      <button
                        type="button"
                        className="pv-btn pv-btn-ghost pv-btn-xs"
                        disabled={slot.assisting}
                        onClick={() => void handleCharacterAssist(idx, 'remove_bg_pro')}
                      >
                        {slot.assisting ? 'Đang xử lý...' : 'Tách nền'}
                      </button>
                      <button
                        type="button"
                        className="pv-btn pv-btn-ghost pv-btn-xs"
                        disabled={slot.assisting}
                        onClick={() => void handleCharacterAssist(idx, 'sharpen_upscale')}
                      >
                        Làm nét
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* IMAGE: Pose Reference + Style Presets */}
            {page === 'image' && activeFeature.id !== 'group_8_gen' && (
              <div className="pv-subblock">
                <div className="pv-subblock-label">Ảnh mẫu bố cục (tùy chọn)</div>
                <label className="pv-upload-zone pv-upload-zone-sm">
                  {poseRef?.preview ? (
                    <img src={poseRef.preview} alt="Ảnh mẫu bố cục" className="pv-upload-preview" />
                  ) : (
                    <div className="pv-upload-empty">
                      <Icons.Image size={18} />
                      <span>Tải ảnh mẫu bố cục / dáng đứng</span>
                    </div>
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const preview = await readFileAsDataUrl(f);
                      setPoseRef({ preview });
                      try {
                        const url = await engine.uploadFileToR2(f, 'inputs');
                        setPoseRef({ preview, url });
                      } catch {
                        // ignore
                      }
                    }}
                  />
                </label>

                {engine.stylePresets.length > 0 && (
                  <div style={{ marginTop: 14 }}>
                    <div className="pv-subblock-label">Style Audition Preset</div>
                    <div className="pv-pill-row">
                      <button
                        type="button"
                        className={`pv-pill ${selectedStyleId === '' ? 'is-active' : ''}`}
                        onClick={() => setSelectedStyleId('')}
                      >
                        Mặc định
                      </button>
                      {engine.stylePresets.slice(0, 8).map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          className={`pv-pill ${selectedStyleId === st.id ? 'is-active' : ''}`}
                          onClick={() => setSelectedStyleId(st.id)}
                        >
                          {st.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* PROMPT IMAGE: up to 5 reference images */}
            {page === 'prompt_image' && (
              <div className="pv-subblock">
                <div className="pv-subblock-label">Ảnh tham chiếu ({refImages.length}/5)</div>
                <div className="pv-ref-grid">
                  {refImages.map((img, i) => (
                    <div key={i} className="pv-ref-item">
                      <img src={img.preview} alt={`Ref ${i + 1}`} />
                      <button
                        type="button"
                        aria-label="Xóa ảnh"
                        onClick={() => setRefImages((prev) => prev.filter((_, idx) => idx !== i))}
                      >
                        <Icons.X size={12} />
                      </button>
                    </div>
                  ))}
                  {refImages.length < 5 && (
                    <label className="pv-upload-zone pv-upload-zone-sm">
                      <Icons.Plus size={18} />
                      <span>Thêm ảnh</span>
                      <input
                        type="file"
                        accept="image/*"
                        hidden
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          const preview = await readFileAsDataUrl(f);
                          setRefImages((prev) => [...prev, { preview }].slice(0, 5));
                        }}
                      />
                    </label>
                  )}
                </div>
              </div>
            )}

            {/* VIDEO / MOTION INPUTS */}
            {(page === 'video' || page === 'motion') && (
              <div className="pv-subblock">
                <div className="pv-char-grid">
                  <div className="pv-char-slot">
                    <div className="pv-char-slot-head">
                      <span>{videoMode === 'motion' ? 'Ảnh nhân vật' : 'Ảnh Keyframe đầu'}</span>
                    </div>
                    <label className="pv-upload-zone">
                      {keyframe?.preview ? (
                        <img src={keyframe.preview} alt="Keyframe" className="pv-upload-preview" />
                      ) : (
                        <div className="pv-upload-empty">
                          <Icons.Image size={20} />
                          <span>Tải ảnh đầu vào</span>
                        </div>
                      )}
                      <input
                        type="file"
                        accept="image/*"
                        hidden
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          const preview = await readFileAsDataUrl(f);
                          setKeyframe({ preview });
                          try {
                            const url = await engine.uploadFileToR2(f, 'inputs');
                            setKeyframe({ preview, url });
                          } catch {
                            // ignore
                          }
                        }}
                      />
                    </label>
                  </div>

                  {videoMode === 'motion' && (
                    <div className="pv-char-slot">
                      <div className="pv-char-slot-head">
                        <span>Video chuyển động mẫu (3s–30s)</span>
                      </div>
                      <label className="pv-upload-zone">
                        {motionVideo?.preview ? (
                          <video src={motionVideo.preview} className="pv-upload-preview" muted controls />
                        ) : (
                          <div className="pv-upload-empty">
                            <Icons.Video size={20} />
                            <span>Tải video Motion</span>
                          </div>
                        )}
                        <input
                          type="file"
                          accept="video/*"
                          hidden
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            const url = URL.createObjectURL(f);
                            const vid = document.createElement('video');
                            vid.preload = 'metadata';
                            vid.src = url;
                            vid.onloadedmetadata = () => {
                              if (vid.duration < 3 || vid.duration > 30) {
                                app.notify('Video Motion Control phải có thời lượng từ 3s đến 30s.', 'warning');
                              }
                              setMotionVideo({ preview: url, duration: vid.duration });
                            };
                          }}
                        />
                      </label>
                    </div>
                  )}
                </div>

                {videoMode === 'video' && (
                  <div style={{ marginTop: 12 }}>
                    <button
                      type="button"
                      className="pv-btn pv-btn-ghost"
                      onClick={() => setDirectorOpen((v) => !v)}
                    >
                      <Icons.Sparkles size={16} />
                      {directorOpen ? 'Ẩn AI Script Director' : 'Mở AI Script Director (Claude)'}
                    </button>

                    {directorOpen && (
                      <div className="pv-director-box">
                        <input
                          type="text"
                          className="pv-input"
                          placeholder="Ý tưởng video (VD: Nhân vật nhảy hiphop dưới ánh đèn neon)"
                          value={directorTopic}
                          onChange={(e) => setDirectorTopic(e.target.value)}
                        />
                        <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                          <input
                            type="text"
                            className="pv-input"
                            placeholder="Phong cách"
                            value={directorStyle}
                            onChange={(e) => setDirectorStyle(e.target.value)}
                          />
                          <button
                            type="button"
                            className="pv-btn pv-btn-primary"
                            disabled={directorLoading}
                            onClick={() => void handleGenerateDirectorScript()}
                          >
                            {directorLoading ? 'Đang viết...' : 'Tạo kịch bản'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* EDITING INPUTS */}
            {page === 'edit' && (
              <div className="pv-subblock">
                <label className="pv-upload-zone">
                  {editSource?.preview ? (
                    <img src={editSource.preview} alt="Ảnh gốc" className="pv-upload-preview" />
                  ) : (
                    <div className="pv-upload-empty">
                      <Icons.Upload size={22} />
                      <span>Tải ảnh cần {activeFeature.name.vi}</span>
                    </div>
                  )}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const preview = await readFileAsDataUrl(f);
                      setEditSource({ preview });
                      setEditResult(null);
                    }}
                  />
                </label>

                {activeFeature.id === 'magic_editor_pro' && (
                  <div style={{ marginTop: 12 }}>
                    <div className="pv-subblock-label">Gợi ý nhanh</div>
                    <div className="pv-pill-row">
                      {MAGIC_EDIT_CHIPS.map((chip) => (
                        <button key={chip} type="button" className="pv-pill" onClick={() => setPrompt(chip)}>
                          {chip}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {editResult && (
                  <div className="pv-edit-result">
                    <div className="pv-subblock-label">Kết quả sau xử lý</div>
                    <img src={editResult} alt="Kết quả chỉnh sửa" />
                    <a href={editResult} download="audition-edit.png" className="pv-btn pv-btn-primary" style={{ marginTop: 8 }}>
                      Tải ảnh kết quả
                    </a>
                  </div>
                )}
              </div>
            )}

            {/* PROMPT TEXTAREA (All except remove_bg_pro / sharpen_upscale) */}
            {!(page === 'edit' && (activeFeature.id === 'remove_bg_pro' || activeFeature.id === 'sharpen_upscale')) && (
              <div className="pv-subblock">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <span className="pv-subblock-label" style={{ margin: 0 }}>
                    Câu lệnh mô tả (Prompt)
                  </span>
                  <div style={{ display: 'flex', gap: 8 }}>
                    {page === 'image' && (
                      <button type="button" className="pv-btn pv-btn-ghost pv-btn-xs" onClick={() => setShowSampleModal(true)}>
                        Chọn Prompt Mẫu
                      </button>
                    )}
                    {prompt && (
                      <button type="button" className="pv-btn pv-btn-ghost pv-btn-xs" onClick={() => setPrompt('')}>
                        Xóa
                      </button>
                    )}
                  </div>
                </div>
                <textarea
                  className="pv-textarea"
                  rows={4}
                  placeholder="Mô tả trang phục, ánh sáng, bối cảnh, biểu cảm..."
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                />
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Engine, Parameters & Render CTA */}
        <div className="pv-studio-col">
          <div className="pv-surface pv-panel">
            <h3 className="pv-panel-title" style={{ marginBottom: 14 }}>
              Cấu hình thông số & Render
            </h3>

            {/* Models */}
            {(page === 'image' || page === 'prompt_image') && (
              <div className="pv-subblock">
                <div className="pv-subblock-label">Chọn Engine AI</div>
                <div className="pv-model-grid">
                  {IMAGE_MODELS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className={`pv-model-card ${modelId === m.id ? 'is-active' : ''}`}
                      onClick={() => setModelId(m.id)}
                    >
                      <div className="pv-model-head">
                        <span>{m.name}</span>
                        <span className="pv-badge">{m.badge}</span>
                      </div>
                      <small>{m.desc}</small>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {(page === 'video' || page === 'motion') && (
              <div className="pv-subblock">
                <div className="pv-subblock-label">Chọn Engine Video</div>
                <div className="pv-model-grid">
                  {VIDEO_MODELS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className={`pv-model-card ${videoModelId === m.id ? 'is-active' : ''}`}
                      onClick={() => setVideoModelId(m.id)}
                    >
                      <div className="pv-model-head">
                        <span>{m.name}</span>
                        <span className="pv-badge">{m.badge}</span>
                      </div>
                      <small>{m.desc}</small>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Aspect Ratio */}
            {page !== 'edit' && (
              <div className="pv-subblock">
                <div className="pv-subblock-label">Tỉ lệ khung hình</div>
                <div className="pv-ratio-grid">
                  {ASPECT_RATIOS.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      className={`pv-ratio-btn ${aspectRatio === r.id ? 'is-active' : ''}`}
                      onClick={() => setAspectRatio(r.id)}
                    >
                      <strong>{r.label}</strong>
                      <span>{r.orientation}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Resolution & Quality */}
            {(page === 'image' || page === 'prompt_image' || page === 'edit') && (
              <div className="pv-subblock" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <div className="pv-subblock-label">Độ phân giải</div>
                  <div className="pv-segmented" style={{ width: '100%' }}>
                    {['1K', '2K', '4K'].map((res) => (
                      <button
                        key={res}
                        type="button"
                        className={resolution === res ? 'is-active' : ''}
                        onClick={() => setResolution(res)}
                      >
                        {res}
                      </button>
                    ))}
                  </div>
                </div>
                {page !== 'edit' && (
                  <div>
                    <div className="pv-subblock-label">Chất lượng GPT</div>
                    <div className="pv-segmented" style={{ width: '100%' }}>
                      {(['low', 'medium', 'high'] as const).map((q) => (
                        <button
                          key={q}
                          type="button"
                          className={gptQuality === q ? 'is-active' : ''}
                          onClick={() => setGptQuality(q)}
                        >
                          {q === 'low' ? 'Nhanh' : q === 'medium' ? 'Chuẩn' : 'Cao'}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Video Duration & Audio */}
            {(page === 'video' || page === 'motion') && (
              <div className="pv-subblock" style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                <div>
                  <div className="pv-subblock-label">Thời lượng</div>
                  <div className="pv-segmented">
                    {[5, 10].map((d) => (
                      <button
                        key={d}
                        type="button"
                        className={videoDuration === d ? 'is-active' : ''}
                        onClick={() => setVideoDuration(d)}
                      >
                        {d}s
                      </button>
                    ))}
                  </div>
                </div>
                {videoMode === 'video' && (
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 13 }}>
                    <input type="checkbox" checked={videoAudio} onChange={(e) => setVideoAudio(e.target.checked)} />
                    <span>Tạo âm thanh đồng bộ</span>
                  </label>
                )}
              </div>
            )}

            {/* Cost & Submit */}
            <div className="pv-cost-box">
              <div>
                <div style={{ fontSize: 12, color: 'var(--pv-muted)' }}>Chi phí dự kiến • Server AUDITION AI</div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 4 }}>
                  <strong style={{ fontSize: 24 }}>{discountedCost} Vcoin</strong>
                  {discountedCost < estimatedCost && (
                    <span style={{ textDecoration: 'line-through', color: 'var(--pv-muted)', fontSize: 14 }}>
                      {estimatedCost} Vcoin
                    </span>
                  )}
                </div>
                <div style={{ fontSize: 12, color: 'var(--pv-muted)', marginTop: 4 }}>
                  Luồng đang chạy: Ảnh {app.queueStats.activeImages}/
                  {app.formatConcurrencyLimit(app.queueStats.limits.userImages)} • Số dư:{' '}
                  {(app.user?.vcoin_balance ?? 0).toLocaleString('vi-VN')} VC
                </div>
              </div>

              <button
                type="button"
                className="pv-btn pv-btn-primary pv-btn-lg"
                disabled={submitting}
                onClick={() => void handleSubmitGeneration()}
              >
                {submitting ? 'Đang xử lý...' : page === 'edit' ? 'Thực hiện ngay' : 'Bắt đầu Render AI'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Prompt Sample Modal */}
      {showSampleModal && (
        <div role="dialog" aria-modal="true" aria-label="Chọn Prompt Mẫu" className="pv-modal-backdrop">
          <div className="pv-modal-box" style={{ maxWidth: 680 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>Thư viện Prompt Mẫu</h3>
              <button type="button" className="pv-btn pv-btn-ghost" onClick={() => setShowSampleModal(false)}>
                <Icons.X size={16} />
              </button>
            </div>
            <div className="pv-sample-list">
              {promptLib.samples.slice(0, 12).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className="pv-sample-item"
                  onClick={() => {
                    setPrompt(s.prompt);
                    setShowSampleModal(false);
                    app.notify(`Đã áp dụng mẫu: ${s.category || s.id}`, 'success');
                  }}
                >
                  {s.image_url && <img src={s.image_url} alt={s.category} />}
                  <div>
                    <strong>{s.category || 'Mẫu Prompt'}</strong>
                    <p>{s.prompt.slice(0, 90)}...</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Guide Image Modal */}
      {showGuideModal && (
        <div role="dialog" aria-modal="true" aria-label="Ảnh hướng dẫn" className="pv-modal-backdrop">
          <div className="pv-modal-box" style={{ maxWidth: 460 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>{showGuideModal === 'char' ? 'Ví dụ Ảnh Nhân Vật chuẩn' : 'Ví dụ Ảnh Mẫu Bố Cục'}</h3>
              <button type="button" className="pv-btn pv-btn-ghost" onClick={() => setShowGuideModal(null)}>
                <Icons.X size={16} />
              </button>
            </div>
            {(showGuideModal === 'char' ? app.guideImages.characterUrl : app.guideImages.sampleUrl) ? (
              <img
                src={showGuideModal === 'char' ? app.guideImages.characterUrl : app.guideImages.sampleUrl}
                alt="Ảnh ví dụ"
                style={{ width: '100%', borderRadius: 'var(--pv-radius)', maxHeight: 360, objectFit: 'contain' }}
              />
            ) : (
              <p style={{ color: 'var(--pv-muted)' }}>Chụp rõ mặt, đủ ánh sáng, ít vật che khuất để AI giữ nét nhân vật tốt nhất.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
