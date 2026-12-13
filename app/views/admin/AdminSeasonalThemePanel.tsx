import React, { useEffect, useState } from 'react';
import { useNotification } from '../../../components/NotificationSystem';
import { extractYouTubeVideoId, SeasonalThemeIcon } from '../../../components/SeasonalThemeOverlay';
import { getSeasonalThemeConfig, saveSeasonalThemeConfig } from '../../../services/economyService';
import { uploadFileToR2 } from '../../../services/storageService';
import {
  broadcastSeasonalThemeUpdate,
  DEFAULT_SEASONAL_THEME_CONFIG,
  normalizeSeasonalThemeConfig,
  SEASONAL_THEMES,
  type SeasonalEffectIntensity,
  type SeasonalThemeConfig,
  type SeasonalThemeId,
} from '../../../shared/seasonalTheme';

export const AdminSeasonalThemePanel: React.FC = () => {
  const { notify } = useNotification();
  const [config, setConfig] = useState<SeasonalThemeConfig>(() => ({ ...DEFAULT_SEASONAL_THEME_CONFIG }));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingThemeId, setUploadingThemeId] = useState<SeasonalThemeId | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void getSeasonalThemeConfig(true)
      .then((remote) => {
        if (!active) return;
        setConfig(remote ? normalizeSeasonalThemeConfig(remote) : { ...DEFAULT_SEASONAL_THEME_CONFIG });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const updateDraft = (updater: (prev: SeasonalThemeConfig) => SeasonalThemeConfig) => {
    setConfig((prev) => {
      const next = updater(prev);
      // Instant live preview for Admin while configuring
      broadcastSeasonalThemeUpdate(next);
      return next;
    });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await saveSeasonalThemeConfig(config);
      if (!res.success) {
        notify(res.error || 'Không thể lưu cấu hình chủ đề.', 'error');
        return;
      }
      broadcastSeasonalThemeUpdate(config);
      notify('Đã lưu & áp dụng chủ đề lễ hội cho toàn bộ hệ thống!', 'success');
    } catch (err: any) {
      notify(err?.message || 'Lỗi khi lưu chủ đề.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadAudio = async (themeId: SeasonalThemeId, file: File) => {
    if (!file) return;
    if (!file.type.startsWith('audio/') && !/\.(mp3|wav|ogg|m4a|aac)$/i.test(file.name)) {
      notify('Vui lòng chọn tệp âm thanh (.mp3, .ogg, .wav, .m4a).', 'warning');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      notify('File nhạc nền tối đa 15MB để tải nhanh trên điện thoại.', 'warning');
      return;
    }
    setUploadingThemeId(themeId);
    try {
      const url = await uploadFileToR2(file, `seasonal-audio/${themeId}`);
      updateDraft((prev) => ({
        ...prev,
        musicByTheme: {
          ...prev.musicByTheme,
          [themeId]: url,
        },
      }));
      notify(`Đã tải nhạc nền lên R2 cho chủ đề ${themeId}. Hãy bấm Lưu để áp dụng!`, 'success');
    } catch (err: any) {
      notify(err?.message || 'Tải lên file nhạc nền thất bại.', 'error');
    } finally {
      setUploadingThemeId(null);
    }
  };

  if (loading) {
    return (
      <div className="tst-card rounded-2xl p-8 text-center text-xs text-[var(--pv-muted)]">
        Đang tải cấu hình chủ đề lễ hội...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header & Save Bar */}
      <div className="tst-card rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h3 className="pv-display text-base font-extrabold text-[var(--pv-text)]">
            Hệ thống Chủ đề Lễ hội &amp; Giao diện theo mùa
          </h3>
          <p className="text-xs text-[var(--pv-muted)] max-w-2xl">
            Áp dụng đồng bộ cho toàn bộ trang chủ Landing, Đăng nhập, Ứng dụng Desktop &amp; Mobile (giữ nguyên bố cục gốc, bổ sung hiệu ứng nền động, dải tuyết/viền khung, icon đặc trưng và nhạc nền).
          </p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="tst-btn-teal h-10 px-5 text-xs font-extrabold cursor-pointer disabled:opacity-55 shrink-0"
        >
          {saving ? 'Đang lưu...' : '✓ Lưu & Áp dụng toàn hệ thống'}
        </button>
      </div>

      {/* 1. Theme Selector Grid */}
      <div className="tst-card rounded-2xl p-5 space-y-3.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--pv-muted)]">
            1. Chọn chủ đề đang hoạt động
          </span>
          <span className="text-[11px] font-semibold text-[#0ea5ad]">
            Xem trước trực tiếp ngay khi chọn
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {SEASONAL_THEMES.map((theme) => {
            const selected = config.activeTheme === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => updateDraft((prev) => ({ ...prev, activeTheme: theme.id }))}
                className={`text-left rounded-2xl p-3.5 border transition-all cursor-pointer flex flex-col justify-between gap-2.5 ${
                  selected
                    ? 'border-[#0ea5ad] ring-2 ring-[#22d3ee]/35 bg-[var(--pv-accent-soft)]'
                    : 'border-[var(--pv-border)] bg-[var(--pv-surface)] hover:border-[#0ea5ad]/60'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="w-9 h-9 rounded-xl text-white flex items-center justify-center shadow-sm shrink-0"
                      style={{ background: theme.previewGradient }}
                    >
                      <SeasonalThemeIcon theme={theme.id} size={18} />
                    </span>
                    {selected && (
                      <span className="px-2 py-0.5 rounded-full bg-[#0ea5ad] text-white text-[10px] font-extrabold">
                        Đang chọn
                      </span>
                    )}
                  </div>
                  <div>
                    <div className="text-xs font-extrabold text-[var(--pv-text)]">{theme.name}</div>
                    <div className="text-[10.5px] font-semibold text-[#0ea5ad] mt-0.5">{theme.tagline}</div>
                  </div>
                  <p className="text-[11px] text-[var(--pv-muted)] leading-relaxed">{theme.description}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Global Default Toggles & Intensity */}
      <div className="tst-card rounded-2xl p-5 space-y-4">
        <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--pv-muted)] block">
          2. Tùy chỉnh hiệu ứng &amp; hiển thị mặc định
        </span>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {[
            {
              key: 'effectsEnabledByDefault' as const,
              title: 'Bật mặc định hiệu ứng nền động',
              desc: 'Tuyết rơi 3D, hoa mai đào, pháo hoa, trái tim bay... (tự tăng tương phản trên nền sáng).',
            },
            {
              key: 'showCardCaps' as const,
              title: 'Trang trí 3D: Dải tuyết bo góc, Ông già Noel & Mũ Noel',
              desc: 'Phủ dải tuyết 3D ôm sát viền bo góc thẻ, nhân vật 3D trên thẻ lớn & icon 3D trên mọi nút bấm chức năng.',
            },
            {
              key: 'musicEnabledByDefault' as const,
              title: 'Bật mặc định nhạc nền lễ hội',
              desc: 'Tự bật công tắc nhạc cho khách mới (trình duyệt sẽ phát sau lần chạm đầu tiên).',
            },
          ].map((item) => {
            const checked = Boolean(config[item.key]);
            return (
              <div
                key={item.key}
                className="rounded-xl border border-[var(--pv-border)] bg-[var(--pv-panel)] p-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-[var(--pv-text)]">{item.title}</div>
                  <div className="text-[11px] text-[var(--pv-muted)] mt-0.5 leading-snug">{item.desc}</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={checked}
                  onClick={() => updateDraft((prev) => ({ ...prev, [item.key]: !prev[item.key] }))}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer shrink-0 ${
                    checked ? 'bg-[#0ea5ad]' : 'bg-slate-400/50'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                      checked ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--pv-border)] bg-[var(--pv-panel)] p-3.5">
            <div>
              <div className="text-xs font-extrabold text-[var(--pv-text)]">Mật độ hiệu ứng</div>
              <div className="text-[11px] text-[var(--pv-muted)]">
                Tự giảm nhẹ trên mobile để luôn mượt 60fps.
              </div>
            </div>
            <div className="inline-flex p-1 gap-1 rounded-full bg-[var(--pv-surface)] border border-[var(--pv-border)]">
              {(
                [
                  { id: 'light', label: 'Nhẹ' },
                  { id: 'medium', label: 'Vừa' },
                  { id: 'festive', label: 'Rực rỡ' },
                ] as Array<{ id: SeasonalEffectIntensity; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateDraft((prev) => ({ ...prev, intensity: opt.id }))}
                  className={`h-7 px-3 rounded-full text-xs font-bold transition cursor-pointer ${
                    config.intensity === opt.id
                      ? 'bg-[#0ea5ad] text-white shadow-sm'
                      : 'text-[var(--pv-muted)] hover:text-[var(--pv-text)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-[var(--pv-border)] bg-[var(--pv-panel)] p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-extrabold text-[var(--pv-text)]">Tốc độ rơi / bay hiệu ứng</div>
                <div className="text-[11px] text-[var(--pv-muted)]">
                  Chỉnh chậm dịu (0.4x) đến sôi động (2.0x) cho mọi chủ đề.
                </div>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-[#0ea5ad]/15 text-[#076f77] dark:text-[#67e8f9] text-xs font-extrabold pv-mono">
                {config.speed.toFixed(1)}x
              </span>
            </div>
            <input
              type="range"
              min={4}
              max={20}
              step={1}
              value={Math.round(config.speed * 10)}
              onChange={(e) => updateDraft((prev) => ({ ...prev, speed: Number(e.target.value) / 10 }))}
              className="w-full accent-[#0ea5ad] cursor-pointer"
            />
          </div>
        </div>
      </div>

      {/* 3. Background Music Upload or YouTube Link per Theme */}
      <div className="tst-card rounded-2xl p-5 space-y-3.5">
        <div>
          <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--pv-muted)] block">
            3. Nhạc nền theo từng chủ đề (Dán link YouTube hoặc Upload MP3 lên R2)
          </span>
          <p className="text-[11px] text-[var(--pv-muted)] mt-1">
            Hỗ trợ <strong>dán trực tiếp link YouTube</strong> (youtube.com / youtu.be) hoặc <strong>tải file MP3 lên R2</strong> (stream từng đoạn qua CDN nên phát gần như tức thì ~0.2s, lần sau chạy từ cache 0ms). Nếu để trống, hệ thống dùng nhạc hộp nhạc dịu nhẹ tích hợp sẵn.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {SEASONAL_THEMES.filter((t) => t.id !== 'none').map((theme) => {
            const currentUrl = config.musicByTheme?.[theme.id] || '';
            const ytId = extractYouTubeVideoId(currentUrl);
            const isUploading = uploadingThemeId === theme.id;
            return (
              <div
                key={theme.id}
                className="rounded-xl border border-[var(--pv-border)] bg-[var(--pv-panel)] p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-7 h-7 rounded-lg text-white flex items-center justify-center shrink-0"
                      style={{ background: theme.previewGradient }}
                    >
                      <SeasonalThemeIcon theme={theme.id} size={14} />
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-[var(--pv-text)] truncate">{theme.name}</div>
                      <div className="text-[10px] text-[var(--pv-muted)] truncate">{theme.musicHint}</div>
                    </div>
                  </div>
                  <label className="px-3 py-1.5 rounded-full bg-[#0ea5ad]/15 hover:bg-[#0ea5ad]/25 border border-[#0ea5ad]/40 text-[#076f77] dark:text-[#67e8f9] text-[11px] font-extrabold cursor-pointer shrink-0">
                    {isUploading ? 'Đang tải...' : '↑ Tải nhạc MP3'}
                    <input
                      type="file"
                      accept="audio/*,.mp3,.ogg,.wav,.m4a"
                      disabled={isUploading}
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.currentTarget.value = '';
                        if (f) void handleUploadAudio(theme.id, f);
                      }}
                    />
                  </label>
                </div>

                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={currentUrl}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        musicByTheme: {
                          ...prev.musicByTheme,
                          [theme.id]: e.target.value,
                        },
                      }))
                    }
                    placeholder="Dán link YouTube (youtu.be/...) hoặc link .mp3 trực tiếp..."
                    className="flex-1 h-8 rounded-lg px-2.5 text-[11px] bg-[var(--pv-surface)] border border-[var(--pv-border)] text-[var(--pv-text)] outline-none focus:border-[#0ea5ad]"
                  />
                  {currentUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        updateDraft((prev) => {
                          const nextMusic = { ...prev.musicByTheme };
                          delete nextMusic[theme.id];
                          return { ...prev, musicByTheme: nextMusic };
                        })
                      }
                      className="h-8 px-2.5 rounded-lg bg-rose-500/12 border border-rose-500/30 text-rose-500 text-[11px] font-bold cursor-pointer"
                    >
                      Xóa
                    </button>
                  )}
                </div>

                {currentUrl && (
                  ytId ? (
                    <div className="rounded-lg overflow-hidden border border-[var(--pv-border)] bg-black">
                      <iframe
                        src={`https://www.youtube.com/embed/${ytId}?rel=0`}
                        title={`Nghe thử nhạc ${theme.name}`}
                        className="w-full h-[130px]"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      />
                    </div>
                  ) : (
                    <audio src={currentUrl} controls className="w-full h-8" preload="none" />
                  )
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
