import React, { useCallback, useEffect, useState } from 'react';
import { useNotification } from '../../../components/NotificationSystem';
import { getLandingMediaConfig, saveLandingMediaConfig } from '../../../services/economyService';
import { uploadFileToR2 } from '../../../services/storageService';
import {
  DEFAULT_LANDING_MEDIA,
  getLandingMediaAspectClass,
  LandingBeforeAfterItem,
  LandingMediaAspect,
  LandingMediaConfig,
  LandingMediaFrameStyle,
  normalizeLandingMediaConfig,
} from '../../landingMediaConfig';

type SectionTab = 'hero_desktop' | 'hero_mobile' | 'spotlight_studio' | 'before_after' | 'persona_rewards';

interface MediaSlotProps {
  label: string;
  kind: 'image' | 'video';
  value: string;
  defaultValue: string;
  uploading: boolean;
  onChange: (next: string) => void;
  onUpload: (file: File) => void;
  defaultAspect?: LandingMediaAspect;
  frameStyle?: LandingMediaFrameStyle;
  onChangeFrameStyle?: (next: LandingMediaFrameStyle) => void;
}

const ASPECT_CHOICES: LandingMediaAspect[] = ['9:16', '3:4', '1:1', '16:9'];

const MediaSlotCard: React.FC<MediaSlotProps> = ({
  label,
  kind,
  value,
  defaultValue,
  uploading,
  onChange,
  onUpload,
  defaultAspect,
  frameStyle,
  onChangeFrameStyle,
}) => {
  const isCustom = value !== defaultValue;
  const effectiveAspect = frameStyle?.aspect || defaultAspect;
  const effectiveFit = frameStyle?.fit || 'cover';
  const effectivePosY = typeof frameStyle?.posY === 'number' ? frameStyle.posY : 20;

  return (
    <div className="rounded-xl border border-[var(--pv-border)] bg-[var(--pv-panel)] p-3.5 space-y-2.5 flex flex-col justify-between">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-extrabold text-[var(--pv-text)] truncate">{label}</span>
        <span
          className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold ${
            kind === 'video'
              ? 'bg-violet-500/15 text-violet-500'
              : 'bg-sky-500/15 text-sky-500'
          }`}
        >
          {kind === 'video' ? 'Video' : effectiveAspect ? `Ảnh · ${effectiveAspect}` : 'Ảnh'}
        </span>
      </div>

      <div className="rounded-lg overflow-hidden border border-[var(--pv-border)] bg-black/20 h-44 flex items-center justify-center p-2">
        {value ? (
          kind === 'video' ? (
            <video src={value} controls muted playsInline className="w-full h-full object-contain bg-black rounded" />
          ) : effectiveAspect ? (
            <div
              className={`h-full max-w-full overflow-hidden rounded-lg border border-white/15 bg-black/40 ${getLandingMediaAspectClass(effectiveAspect)}`}
            >
              <img
                src={value}
                alt={label}
                className={`w-full h-full ${effectiveFit === 'contain' ? 'object-contain' : 'object-cover'}`}
                style={effectiveFit === 'cover' ? { objectPosition: `50% ${effectivePosY}%` } : undefined}
              />
            </div>
          ) : (
            <img src={value} alt={label} className="w-full h-full object-contain" />
          )
        ) : (
          <span className="text-[11px] text-[var(--pv-muted)]">Chưa có media</span>
        )}
      </div>

      {kind === 'image' && onChangeFrameStyle && (
        <div className="rounded-lg border border-[var(--pv-border)] bg-[var(--pv-surface)] p-2 space-y-2">
          <div className="flex items-center justify-between gap-1.5 flex-wrap">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--pv-muted)]">
              Khung hiển thị
            </span>
            <div className="flex items-center gap-1">
              {ASPECT_CHOICES.map((ar) => {
                const active = effectiveAspect === ar;
                return (
                  <button
                    key={ar}
                    type="button"
                    onClick={() => onChangeFrameStyle({ ...frameStyle, aspect: ar })}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer transition ${
                      active
                        ? 'bg-[#22d3ee] text-[#041d24]'
                        : 'bg-[var(--pv-panel)] text-[var(--pv-muted)] hover:text-[var(--pv-text)]'
                    }`}
                  >
                    {ar}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex rounded-md border border-[var(--pv-border)] bg-[var(--pv-panel)] p-0.5 text-[10px] font-bold">
              <button
                type="button"
                onClick={() => onChangeFrameStyle({ ...frameStyle, fit: 'cover' })}
                className={`px-2 py-0.5 rounded cursor-pointer ${
                  effectiveFit === 'cover' ? 'bg-[var(--pv-surface)] text-[var(--pv-text)] shadow-xs' : 'text-[var(--pv-muted)]'
                }`}
              >
                Lấp đầy
              </button>
              <button
                type="button"
                onClick={() => onChangeFrameStyle({ ...frameStyle, fit: 'contain' })}
                className={`px-2 py-0.5 rounded cursor-pointer ${
                  effectiveFit === 'contain' ? 'bg-[var(--pv-surface)] text-[var(--pv-text)] shadow-xs' : 'text-[var(--pv-muted)]'
                }`}
              >
                Nguyên ảnh
              </button>
            </div>

            {effectiveFit === 'cover' && (
              <label className="flex-1 flex items-center gap-1.5 text-[10px] text-[var(--pv-muted)]">
                <span className="shrink-0">Cắt dọc</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={effectivePosY}
                  onChange={(e) => onChangeFrameStyle({ ...frameStyle, posY: Number(e.target.value) })}
                  className="w-full h-1 accent-[#22d3ee] cursor-pointer"
                />
                <span className="pv-mono w-7 text-right shrink-0">{effectivePosY}%</span>
              </label>
            )}
          </div>
        </div>
      )}

      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Dán URL hoặc tải file lên..."
        className="w-full h-8 px-2.5 rounded-lg bg-[var(--pv-surface)] border border-[var(--pv-border)] text-[11px] pv-mono text-[var(--pv-text)] outline-none"
      />

      <div className="flex items-center gap-2">
        <label
          className={`flex-1 h-8 rounded-lg bg-[var(--pv-accent)] text-[#04212a] text-[11px] font-extrabold flex items-center justify-center cursor-pointer transition-opacity ${
            uploading ? 'opacity-60 pointer-events-none' : 'hover:opacity-90'
          }`}
        >
          <input
            type="file"
            accept={kind === 'video' ? 'video/*' : 'image/*'}
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onUpload(file);
              e.target.value = '';
            }}
          />
          {uploading ? 'Đang tải lên R2...' : `Tải ${kind === 'video' ? 'video' : 'ảnh'} lên`}
        </label>

        {isCustom && (
          <button
            type="button"
            onClick={() => onChange(defaultValue)}
            className="h-8 px-2.5 rounded-lg border border-[var(--pv-border)] bg-[var(--pv-surface)] text-[11px] font-bold text-[var(--pv-muted)] hover:text-[var(--pv-text)] cursor-pointer"
          >
            Mặc định
          </button>
        )}
      </div>
    </div>
  );
};

export const LandingMediaPanel: React.FC = () => {
  const { notify, confirm } = useNotification();
  const [section, setSection] = useState<SectionTab>('hero_desktop');
  const [config, setConfig] = useState<LandingMediaConfig>(DEFAULT_LANDING_MEDIA);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);

  const loadConfig = useCallback(async () => {
    setLoading(true);
    try {
      const raw = await getLandingMediaConfig(true);
      setConfig(normalizeLandingMediaConfig(raw));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  const handleUploadSlot = async (slotKey: string, file: File, onUploaded: (url: string) => void) => {
    setUploadingSlot(slotKey);
    try {
      const url = await uploadFileToR2(file, 'landing-media');
      onUploaded(url);
      notify('Đã tải media lên R2! Nhấn "Lưu cấu hình Landing" để áp dụng.', 'success');
    } catch (err: any) {
      notify(err?.message || 'Tải media lên thất bại.', 'error');
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await saveLandingMediaConfig(config);
      if (!res.success) {
        notify(res.error || 'Không thể lưu cấu hình Landing.', 'error');
        return;
      }
      notify('Đã lưu toàn bộ ảnh & video Landing Page!', 'success');
    } finally {
      setSaving(false);
    }
  };

  const handleResetAll = () => {
    confirm({
      title: 'Khôi phục mặc định',
      message: 'Đưa toàn bộ ảnh và video trên Landing Page về mặc định ban đầu?',
      confirmText: 'Khôi phục',
      isDanger: true,
      onConfirm: async () => {
        setConfig(DEFAULT_LANDING_MEDIA);
        const res = await saveLandingMediaConfig(DEFAULT_LANDING_MEDIA);
        if (res.success) notify('Đã khôi phục mặc định Landing Page.', 'success');
        else notify(res.error || 'Khôi phục thất bại.', 'error');
      },
    });
  };

  const setField = <K extends keyof LandingMediaConfig>(key: K, value: LandingMediaConfig[K]) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
  };

  const updateBeforeAfter = (index: number, patch: Partial<LandingBeforeAfterItem>) => {
    setConfig((prev) => ({
      ...prev,
      beforeAfter: prev.beforeAfter.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
    }));
  };

  const updatePersonaGallery = (index: number, url: string) => {
    setConfig((prev) => {
      const next: [string, string, string, string] = [...prev.personaGallery] as [string, string, string, string];
      next[index] = url;
      return { ...prev, personaGallery: next };
    });
  };

  return (
    <div className="space-y-5">
      <div className="tst-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="pv-display text-base font-extrabold text-[var(--pv-text)]">
              Ảnh & Video Landing Page
            </h3>
            <p className="text-xs text-[var(--pv-muted)] mt-1">
              Tải ảnh hoặc video trực tiếp lên R2 (hoặc dán URL) để thay thế từng khu vực trên trang chủ Landing Page.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleResetAll}
              disabled={saving || loading}
              className="px-3.5 py-2 rounded-xl border border-[var(--pv-border)] bg-[var(--pv-panel)] text-xs font-bold text-[var(--pv-muted)] hover:text-rose-500 cursor-pointer disabled:opacity-50"
            >
              Khôi phục mặc định
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving || loading}
              className="tst-btn-cyan px-4 py-2 text-xs font-extrabold cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Đang lưu...' : 'Lưu cấu hình Landing'}
            </button>
          </div>
        </div>

        <div className="inline-flex flex-wrap p-1 gap-1 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)]">
          {[
            { id: 'hero_desktop' as const, label: 'Hero Desktop (6 thẻ)' },
            { id: 'hero_mobile' as const, label: 'Hero Mobile' },
            { id: 'spotlight_studio' as const, label: 'Model mới & Video Studio' },
            { id: 'before_after' as const, label: 'Before / After (8 thẻ)' },
            { id: 'persona_rewards' as const, label: 'Phong cách & Thưởng' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSection(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                section === t.id ? 'bg-[var(--pv-accent)] text-[#04212a]' : 'text-[var(--pv-muted)] hover:text-[var(--pv-text)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="py-12 text-center text-xs text-[var(--pv-muted)]">Đang tải cấu hình media...</div>
        ) : (
          <>
            {section === 'hero_desktop' && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <MediaSlotCard
                  label="Thẻ 1: Nhân vật (Nano Banana)"
                  kind="image"
                  value={config.heroChar}
                  defaultValue={DEFAULT_LANDING_MEDIA.heroChar}
                  uploading={uploadingSlot === 'heroChar'}
                  onChange={(v) => setField('heroChar', v)}
                  onUpload={(f) => void handleUploadSlot('heroChar', f, (u) => setField('heroChar', u))}
                />
                <MediaSlotCard
                  label="Thẻ 2: Ảnh 3D (GPT Image 2.6)"
                  kind="image"
                  value={config.heroTryon}
                  defaultValue={DEFAULT_LANDING_MEDIA.heroTryon}
                  uploading={uploadingSlot === 'heroTryon'}
                  onChange={(v) => setField('heroTryon', v)}
                  onUpload={(f) => void handleUploadSlot('heroTryon', f, (u) => setField('heroTryon', u))}
                />
                <MediaSlotCard
                  label="Thẻ 3: Ảnh tham chiếu (Upload)"
                  kind="image"
                  value={config.heroProduct}
                  defaultValue={DEFAULT_LANDING_MEDIA.heroProduct}
                  uploading={uploadingSlot === 'heroProduct'}
                  onChange={(v) => setField('heroProduct', v)}
                  onUpload={(f) => void handleUploadSlot('heroProduct', f, (u) => setField('heroProduct', u))}
                />
                <MediaSlotCard
                  label="Thẻ 4: Motion Control (Video)"
                  kind="video"
                  value={config.heroMotionVideo}
                  defaultValue={DEFAULT_LANDING_MEDIA.heroMotionVideo}
                  uploading={uploadingSlot === 'heroMotionVideo'}
                  onChange={(v) => setField('heroMotionVideo', v)}
                  onUpload={(f) => void handleUploadSlot('heroMotionVideo', f, (u) => setField('heroMotionVideo', u))}
                />
                <MediaSlotCard
                  label="Thẻ 5: Video mẫu (Upload)"
                  kind="video"
                  value={config.heroInputVideo}
                  defaultValue={DEFAULT_LANDING_MEDIA.heroInputVideo}
                  uploading={uploadingSlot === 'heroInputVideo'}
                  onChange={(v) => setField('heroInputVideo', v)}
                  onUpload={(f) => void handleUploadSlot('heroInputVideo', f, (u) => setField('heroInputVideo', u))}
                />
                <MediaSlotCard
                  label="Thẻ 6: Tạo video đầu ra (Seedance 2.0)"
                  kind="video"
                  value={config.heroOutputVideo}
                  defaultValue={DEFAULT_LANDING_MEDIA.heroOutputVideo}
                  uploading={uploadingSlot === 'heroOutputVideo'}
                  onChange={(v) => setField('heroOutputVideo', v)}
                  onUpload={(f) => void handleUploadSlot('heroOutputVideo', f, (u) => setField('heroOutputVideo', u))}
                />
              </div>
            )}

            {section === 'hero_mobile' && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <MediaSlotCard
                  label="Video giới thiệu đầu trang Mobile"
                  kind="video"
                  value={config.mobileBrandFilmVideo}
                  defaultValue={DEFAULT_LANDING_MEDIA.mobileBrandFilmVideo}
                  uploading={uploadingSlot === 'mobileBrandFilmVideo'}
                  onChange={(v) => setField('mobileBrandFilmVideo', v)}
                  onUpload={(f) => void handleUploadSlot('mobileBrandFilmVideo', f, (u) => setField('mobileBrandFilmVideo', u))}
                />
                <MediaSlotCard
                  label="Tab Ảnh 3D — Ảnh gốc"
                  kind="image"
                  value={config.mobileFashionProduct}
                  defaultValue={DEFAULT_LANDING_MEDIA.mobileFashionProduct}
                  uploading={uploadingSlot === 'mobileFashionProduct'}
                  onChange={(v) => setField('mobileFashionProduct', v)}
                  onUpload={(f) => void handleUploadSlot('mobileFashionProduct', f, (u) => setField('mobileFashionProduct', u))}
                />
                <MediaSlotCard
                  label="Tab Ảnh 3D — Ảnh kết quả"
                  kind="image"
                  value={config.mobileFashionTryon}
                  defaultValue={DEFAULT_LANDING_MEDIA.mobileFashionTryon}
                  uploading={uploadingSlot === 'mobileFashionTryon'}
                  onChange={(v) => setField('mobileFashionTryon', v)}
                  onUpload={(f) => void handleUploadSlot('mobileFashionTryon', f, (u) => setField('mobileFashionTryon', u))}
                />
                <MediaSlotCard
                  label="Tab Ảnh 3D — Video"
                  kind="video"
                  value={config.mobileFashionVideo}
                  defaultValue={DEFAULT_LANDING_MEDIA.mobileFashionVideo}
                  uploading={uploadingSlot === 'mobileFashionVideo'}
                  onChange={(v) => setField('mobileFashionVideo', v)}
                  onUpload={(f) => void handleUploadSlot('mobileFashionVideo', f, (u) => setField('mobileFashionVideo', u))}
                />
                <MediaSlotCard
                  label="Tab Video & Motion — Ảnh gốc"
                  kind="image"
                  value={config.mobileBeautyProduct}
                  defaultValue={DEFAULT_LANDING_MEDIA.mobileBeautyProduct}
                  uploading={uploadingSlot === 'mobileBeautyProduct'}
                  onChange={(v) => setField('mobileBeautyProduct', v)}
                  onUpload={(f) => void handleUploadSlot('mobileBeautyProduct', f, (u) => setField('mobileBeautyProduct', u))}
                />
                <MediaSlotCard
                  label="Tab Video & Motion — Video Motion Control mẫu"
                  kind="video"
                  value={config.mobileBeautyTryon}
                  defaultValue={DEFAULT_LANDING_MEDIA.mobileBeautyTryon}
                  uploading={uploadingSlot === 'mobileBeautyTryon'}
                  onChange={(v) => setField('mobileBeautyTryon', v)}
                  onUpload={(f) => void handleUploadSlot('mobileBeautyTryon', f, (u) => setField('mobileBeautyTryon', u))}
                />
                <MediaSlotCard
                  label="Tab Video & Motion — Video"
                  kind="video"
                  value={config.mobileBeautyVideo}
                  defaultValue={DEFAULT_LANDING_MEDIA.mobileBeautyVideo}
                  uploading={uploadingSlot === 'mobileBeautyVideo'}
                  onChange={(v) => setField('mobileBeautyVideo', v)}
                  onUpload={(f) => void handleUploadSlot('mobileBeautyVideo', f, (u) => setField('mobileBeautyVideo', u))}
                />
              </div>
            )}

            {section === 'spotlight_studio' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <MediaSlotCard
                  label="Ảnh chân dung khối Model mới (9:16)"
                  kind="image"
                  value={config.spotlightPortrait}
                  defaultValue={DEFAULT_LANDING_MEDIA.spotlightPortrait}
                  uploading={uploadingSlot === 'spotlightPortrait'}
                  onChange={(v) => setField('spotlightPortrait', v)}
                  onUpload={(f) => void handleUploadSlot('spotlightPortrait', f, (u) => setField('spotlightPortrait', u))}
                />
                <MediaSlotCard
                  label="Video Demo khối Video AI Studio (16:9)"
                  kind="video"
                  value={config.videoStudioDemoVideo}
                  defaultValue={DEFAULT_LANDING_MEDIA.videoStudioDemoVideo}
                  uploading={uploadingSlot === 'videoStudioDemoVideo'}
                  onChange={(v) => setField('videoStudioDemoVideo', v)}
                  onUpload={(f) => void handleUploadSlot('videoStudioDemoVideo', f, (u) => setField('videoStudioDemoVideo', u))}
                />
              </div>
            )}

            {section === 'before_after' && (
              <div className="space-y-4">
                {config.beforeAfter.map((item, idx) => {
                  const def = DEFAULT_LANDING_MEDIA.beforeAfter[idx];
                  const beforeIsVideo = item.type === 'video';
                  const afterIsVideo = item.type === 'video' || item.type === 'video-after';
                  return (
                    <div key={idx} className="rounded-xl border border-[var(--pv-border)] bg-[var(--pv-panel)]/50 p-4 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <input
                          type="text"
                          value={item.title}
                          onChange={(e) => updateBeforeAfter(idx, { title: e.target.value })}
                          placeholder="Tiêu đề thẻ"
                          className="h-8 px-2.5 rounded-lg bg-[var(--pv-surface)] border border-[var(--pv-border)] text-xs font-bold text-[var(--pv-text)]"
                        />
                        <input
                          type="text"
                          value={item.tag}
                          onChange={(e) => updateBeforeAfter(idx, { tag: e.target.value })}
                          placeholder="Nhãn (vd: AI Tool)"
                          className="h-8 px-2.5 rounded-lg bg-[var(--pv-surface)] border border-[var(--pv-border)] text-xs text-[var(--pv-text)]"
                        />
                        <select
                          value={item.type}
                          onChange={(e) => updateBeforeAfter(idx, { type: e.target.value as LandingBeforeAfterItem['type'] })}
                          className="h-8 px-2.5 rounded-lg bg-[var(--pv-surface)] border border-[var(--pv-border)] text-xs font-semibold text-[var(--pv-text)]"
                        >
                          <option value="image">Before Ảnh · After Ảnh</option>
                          <option value="video">Before Video · After Video</option>
                          <option value="video-after">Before Ảnh · After Video</option>
                        </select>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <MediaSlotCard
                          label={`Thẻ #${idx + 1} — Before`}
                          kind={beforeIsVideo ? 'video' : 'image'}
                          value={(beforeIsVideo ? item.beforeVideo : item.before) || ''}
                          defaultValue={(beforeIsVideo ? def?.beforeVideo : def?.before) || ''}
                          uploading={uploadingSlot === `ba-before-${idx}`}
                          onChange={(v) =>
                            updateBeforeAfter(idx, beforeIsVideo ? { beforeVideo: v } : { before: v })
                          }
                          onUpload={(f) =>
                            void handleUploadSlot(`ba-before-${idx}`, f, (u) =>
                              updateBeforeAfter(idx, beforeIsVideo ? { beforeVideo: u } : { before: u })
                            )
                          }
                        />
                        <MediaSlotCard
                          label={`Thẻ #${idx + 1} — After`}
                          kind={afterIsVideo ? 'video' : 'image'}
                          value={(afterIsVideo ? item.afterVideo : item.after) || ''}
                          defaultValue={(afterIsVideo ? def?.afterVideo : def?.after) || ''}
                          uploading={uploadingSlot === `ba-after-${idx}`}
                          onChange={(v) =>
                            updateBeforeAfter(idx, afterIsVideo ? { afterVideo: v } : { after: v })
                          }
                          onUpload={(f) =>
                            void handleUploadSlot(`ba-after-${idx}`, f, (u) =>
                              updateBeforeAfter(idx, afterIsVideo ? { afterVideo: u } : { after: u })
                            )
                          }
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {section === 'persona_rewards' && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <MediaSlotCard
                  label="Khối Phong cách — Ảnh gốc chính"
                  kind="image"
                  value={config.personaMain}
                  defaultValue={DEFAULT_LANDING_MEDIA.personaMain}
                  uploading={uploadingSlot === 'personaMain'}
                  onChange={(v) => setField('personaMain', v)}
                  onUpload={(f) => void handleUploadSlot('personaMain', f, (u) => setField('personaMain', u))}
                  defaultAspect="9:16"
                  frameStyle={config.frameStyles?.personaMain}
                  onChangeFrameStyle={(next) =>
                    setConfig((prev) => ({
                      ...prev,
                      frameStyles: { ...(prev.frameStyles || {}), personaMain: next },
                    }))
                  }
                />
                {config.personaGallery.map((url, idx) => (
                  <MediaSlotCard
                    key={idx}
                    label={`Khối Phong cách — Biến thể #${idx + 1}`}
                    kind="image"
                    value={url}
                    defaultValue={DEFAULT_LANDING_MEDIA.personaGallery[idx]}
                    uploading={uploadingSlot === `personaGallery-${idx}`}
                    onChange={(v) => updatePersonaGallery(idx, v)}
                    onUpload={(f) =>
                      void handleUploadSlot(`personaGallery-${idx}`, f, (u) => updatePersonaGallery(idx, u))
                    }
                    defaultAspect="3:4"
                    frameStyle={config.frameStyles?.[`personaGallery-${idx}`]}
                    onChangeFrameStyle={(next) =>
                      setConfig((prev) => ({
                        ...prev,
                        frameStyles: { ...(prev.frameStyles || {}), [`personaGallery-${idx}`]: next },
                      }))
                    }
                  />
                ))}
                <MediaSlotCard
                  label="Banner Chương trình thưởng Vcoin"
                  kind="image"
                  value={config.rewardsHero}
                  defaultValue={DEFAULT_LANDING_MEDIA.rewardsHero}
                  uploading={uploadingSlot === 'rewardsHero'}
                  onChange={(v) => setField('rewardsHero', v)}
                  onUpload={(f) => void handleUploadSlot('rewardsHero', f, (u) => setField('rewardsHero', u))}
                  defaultAspect="16:9"
                  frameStyle={config.frameStyles?.rewardsHero}
                  onChangeFrameStyle={(next) =>
                    setConfig((prev) => ({
                      ...prev,
                      frameStyles: { ...(prev.frameStyles || {}), rewardsHero: next },
                    }))
                  }
                />
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
