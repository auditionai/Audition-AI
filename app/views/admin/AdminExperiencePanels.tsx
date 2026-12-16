import React, { useCallback, useEffect, useState } from 'react';
import { APP_CONFIG } from '../../../constants';
import { Preview10ModalPortal } from '../../components/ModalPortal';
import {
  APP_TOUR_TARGETS,
  DEFAULT_APP_TOURS_CONFIG,
  DEFAULT_CHECKIN_STREAK_CONFIG,
  deleteApiKey,
  deleteStylePreset,
  getApiKeysList,
  getAppToursConfig,
  getCheckinStreakConfig,
  getFeatureMaintenanceConfig,
  getGenerationGuideImages,
  getMaintenanceMode,
  getPaymentGatewayConfig,
  getStylePresets,
  getSystemAnnouncementConfig,
  saveCheckinStreakConfig,
  type CheckinStreakConfig,
  getTutorialVideo,
  saveAppToursConfig,
  saveFeatureMaintenanceConfig,
  saveGenerationGuideImages,
  saveMaintenanceMode,
  savePaymentGatewayConfig,
  saveStylePreset,
  saveSystemAnnouncementConfig,
  saveSystemApiKey,
  saveTutorialVideo,
  type TutorialVideoFeatureKey,
  type TutorialVideoSlot,
} from '../../../services/economyService';
import { analyzeStyleImage } from '../../../services/geminiService';
import {
  cleanupExpiredImages,
  cleanupR2Directly,
  deleteImageFromStorage,
  getShowcaseImages,
  uploadFileToR2,
} from '../../../services/storageService';
import { supabase } from '../../../services/supabaseClient';
import {
  DEFAULT_REFERRAL_CONFIG,
  DEFAULT_TOPUP_MILESTONES_CONFIG,
  type ReferralConfig,
  type TopupMilestonesConfig,
} from '../../../shared/rewardsConfig';
import {
  getAdminReferralConfig,
  getAdminTopupMilestonesConfig,
  saveAdminReferralConfig,
  saveAdminTopupMilestonesConfig,
} from '../../../services/rewardsService';
import { useNotification } from '../../../components/NotificationSystem';
import type { GeneratedImage, StylePreset } from '../../../types';

/* -------------------------------------------------------------------------- */
/* 9. SHOWCASE PANEL                                                          */
/* -------------------------------------------------------------------------- */
export const ShowcasePanel: React.FC = () => {
  const { notify, confirm } = useNotification();
  const [images, setImages] = useState<GeneratedImage[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getShowcaseImages();
      setImages(Array.isArray(data) ? data : []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleUploadShowcase = async (file: File) => {
    setUploading(true);
    try {
      const id = `showcase-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const url = await uploadFileToR2(file, `published/admin/${id}`);
      if (supabase) {
        await supabase.from('generated_images').insert({
          id,
          image_url: url,
          prompt: file.name.replace(/\.[^.]+$/, ''),
          tool_id: 'admin_showcase',
          tool_name: 'Admin Showcase',
          engine: 'AUDITION AI',
          asset_type: 'image',
          is_public: true,
          status: 'completed',
        });
      }
      notify('Đã thêm ảnh lên Showcase!', 'success');
      void load();
    } catch {
      notify('Không thể upload ảnh Showcase.', 'error');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap justify-between items-center gap-2">
        <h3 className="pv-display text-base font-extrabold text-[var(--pv-text)]">
          Ảnh Publish Showcase ({images.length})
        </h3>
        <div className="flex items-center gap-2">
          <label className="px-3.5 py-2 rounded-xl bg-[var(--pv-accent)] text-[#08121b] text-xs font-bold cursor-pointer">
            {uploading ? 'Đang upload...' : '+ Thêm ảnh publish'}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              disabled={uploading}
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) void handleUploadShowcase(f);
              }}
            />
          </label>
          <button
            type="button"
            onClick={() => void load()}
            className="px-3 py-2 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs font-bold cursor-pointer"
          >
            Làm mới
          </button>
        </div>
      </div>

      {loading ? (
        <div className="tst-card rounded-2xl p-8 text-center text-xs text-[var(--pv-muted)]">Đang tải...</div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-3">
          {images.map((img) => (
            <div key={img.id} className="tst-card rounded-2xl overflow-hidden group relative">
              <img src={img.url} alt="" className="w-full aspect-[4/5] object-cover" />
              <button
                type="button"
                onClick={() =>
                  confirm({
                    title: 'Gỡ ảnh publish',
                    message: 'Xóa ảnh này khỏi thư viện cộng đồng & R2?',
                    isDanger: true,
                    onConfirm: async () => {
                      await deleteImageFromStorage(img.id, img.userId, img.url);
                      notify('Đã xóa ảnh.', 'success');
                      void load();
                    },
                  })
                }
                className="absolute top-2 right-2 px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-bold opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
              >
                Xóa
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 10. STYLE PRESETS PANEL                                                    */
/* -------------------------------------------------------------------------- */
export const StylesPanel: React.FC = () => {
  const { notify, confirm } = useNotification();
  const [styles, setStyles] = useState<StylePreset[]>([]);
  const [editing, setEditing] = useState<StylePreset | null>(null);
  const [analyzing, setAnalyzing] = useState(false);

  const load = useCallback(async () => {
    const data = await getStylePresets();
    setStyles(data || []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h3 className="pv-display text-base font-extrabold text-[var(--pv-text)]">
          Quản lý Style Mẫu ({styles.length})
        </h3>
        <button
          type="button"
          onClick={() =>
            setEditing({
              id: '',
              name: '',
              image_url: '',
              trigger_prompt: '',
              is_default: false,
              is_active: true,
            })
          }
          className="px-4 py-2 rounded-xl bg-[var(--pv-accent)] text-[#08121b] text-xs font-bold cursor-pointer"
        >
          + Thêm Style
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {styles.map((s) => (
          <div key={s.id} className="tst-card rounded-2xl overflow-hidden flex flex-col">
            {s.image_url && <img src={s.image_url} alt={s.name} className="w-full h-36 object-cover" />}
            <div className="p-4 space-y-2 flex-1 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <div className="font-bold text-sm text-[var(--pv-text)]">{s.name}</div>
                  {s.is_default && (
                    <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 text-[#076f77] text-[9.5px] font-bold">
                      DEFAULT
                    </span>
                  )}
                  {s.is_active === false && (
                    <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-500 text-[9.5px] font-bold">
                      ẨN
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-[var(--pv-muted)] line-clamp-2 mt-1">{s.trigger_prompt}</div>
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditing(s)}
                  className="flex-1 py-1.5 rounded-lg bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs font-bold cursor-pointer"
                >
                  Sửa
                </button>
                <button
                  type="button"
                  onClick={() =>
                    confirm({
                      title: 'Xóa Style',
                      message: `Xóa style ${s.name}?`,
                      isDanger: true,
                      onConfirm: async () => {
                        await deleteStylePreset(s.id);
                        void load();
                      },
                    })
                  }
                  className="px-3 py-1.5 rounded-lg bg-rose-500/10 text-rose-500 text-xs font-bold cursor-pointer"
                >
                  Xóa
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {editing && (
        <Preview10ModalPortal>
        <div className="fixed inset-0 z-[10000] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="tst-card rounded-2xl w-full max-w-md p-6 space-y-4">
            <h3 className="pv-display text-base font-extrabold text-[var(--pv-text)]">
              {editing.id ? 'Sửa Style Mẫu' : 'Tạo Style Mẫu'}
            </h3>
            <div className="space-y-3 text-xs">
              <input
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                placeholder="Tên style"
                className="w-full h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)]"
              />
              <div className="flex gap-2">
                <input
                  value={editing.image_url}
                  onChange={(e) => setEditing({ ...editing, image_url: e.target.value })}
                  placeholder="Link ảnh mẫu"
                  className="flex-1 h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)]"
                />
                <label className="px-3 h-9 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] flex items-center font-bold cursor-pointer">
                  Upload
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (!f) return;
                      try {
                        const url = await uploadFileToR2(f, 'styles');
                        setEditing((prev) => (prev ? { ...prev, image_url: url } : prev));
                        notify('Đã tải ảnh mẫu lên R2!', 'success');
                      } catch (err: any) {
                        notify(`Lỗi tải ảnh: ${err?.message || err}`, 'error');
                      }
                    }}
                  />
                </label>
              </div>
              <textarea
                rows={3}
                value={editing.trigger_prompt}
                onChange={(e) => setEditing({ ...editing, trigger_prompt: e.target.value })}
                placeholder="Trigger Prompt"
                className="w-full p-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)]"
              />
              <div className="flex items-center gap-4">
                <label className="flex items-center gap-2 font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editing.is_default)}
                    onChange={(e) => setEditing({ ...editing, is_default: e.target.checked })}
                  />
                  Mặc định (DEFAULT)
                </label>
                <label className="flex items-center gap-2 font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editing.is_active !== false}
                    onChange={(e) => setEditing({ ...editing, is_active: e.target.checked })}
                  />
                  Đang kích hoạt
                </label>
              </div>
              <button
                type="button"
                disabled={!editing.image_url || analyzing}
                onClick={async () => {
                  setAnalyzing(true);
                  try {
                    const prompt = await analyzeStyleImage(editing.image_url);
                    setEditing({ ...editing, trigger_prompt: prompt });
                  } finally {
                    setAnalyzing(false);
                  }
                }}
                className="w-full py-2 rounded-xl bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)] font-bold cursor-pointer"
              >
                {analyzing ? 'AI đang phân tích...' : 'AI Phân tích Style từ ảnh'}
              </button>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-xl bg-[var(--pv-panel)] text-xs font-bold cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={async () => {
                  await saveStylePreset(editing);
                  setEditing(null);
                  notify('Đã lưu Style!', 'success');
                  void load();
                }}
                className="px-4 py-2 rounded-xl bg-[var(--pv-accent)] text-[#08121b] text-xs font-bold cursor-pointer"
              >
                Lưu
              </button>
            </div>
          </div>
        </div>
        </Preview10ModalPortal>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 11. TOURS PANEL (FULL TOUR & STEP BUILDER)                                 */
/* -------------------------------------------------------------------------- */
export const ToursPanel: React.FC = () => {
  const { notify } = useNotification();
  const [config, setConfig] = useState<any>(DEFAULT_APP_TOURS_CONFIG);
  const [selectedTourIdx, setSelectedTourIdx] = useState(0);

  useEffect(() => {
    void getAppToursConfig().then((c) => c && setConfig(c));
  }, []);

  const tours: any[] = config?.tours || [];
  const activeTour = tours[selectedTourIdx] || null;

  const updateTour = (idx: number, patch: any) => {
    setConfig((prev: any) => ({
      ...prev,
      tours: prev.tours.map((t: any, i: number) => (i === idx ? { ...t, ...patch } : t)),
    }));
  };

  const addTour = () => {
    const newTour = {
      id: `tour_${Date.now()}`,
      title: 'Hướng dẫn mới',
      screen: 'home',
      surface: 'desktop',
      featureId: '',
      isActive: true,
      steps: [],
    };
    setConfig((prev: any) => ({ ...prev, tours: [...(prev.tours || []), newTour] }));
    setSelectedTourIdx(tours.length);
  };

  const addStep = (tourIdx: number) => {
    const t = tours[tourIdx];
    const matchingTarget =
      APP_TOUR_TARGETS.find((tg) => tg.surface === (t?.surface || 'desktop'))?.id ||
      APP_TOUR_TARGETS[0]?.id ||
      '';
    const nextSteps = [
      ...(t.steps || []),
      {
        id: `step_${Date.now()}`,
        targetId: matchingTarget,
        placement: 'auto',
        title: 'Bước mới',
        description: 'Mô tả hướng dẫn bước này...',
        order: (t.steps?.length || 0) + 1,
        isActive: true,
      },
    ];
    updateTour(tourIdx, { steps: nextSteps });
  };

  const resetSeenTours = () => {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith('audition_app_tour_seen:')) keysToRemove.push(k);
      }
      keysToRemove.forEach((k) => window.localStorage.removeItem(k));
      window.dispatchEvent(new Event('auditionai:app-tours-updated'));
      notify('Đã đặt lại trạng thái đã xem — Tour sẽ hiển thị lại khi bạn chuyển trang.', 'success');
    } catch {
      notify('Không thể đặt lại trạng thái đã xem.', 'error');
    }
  };

  return (
    <div className="space-y-4">
      <div className="tst-card rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <label className="flex items-center gap-2 font-bold text-[var(--pv-text)] cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(config.isActive)}
              onChange={(e) => setConfig({ ...config, isActive: e.target.checked })}
            />
            Bật App Tour toàn cục
          </label>
          <select
            value={config.showFrequency || 'daily'}
            onChange={(e) => setConfig({ ...config, showFrequency: e.target.value })}
            className="h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] font-bold"
          >
            <option value="daily">Mỗi ngày 1 lần</option>
            <option value="once">1 lần duy nhất</option>
            <option value="always">Luôn hiển thị mỗi lần vào</option>
          </select>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={resetSeenTours}
            className="px-3.5 py-2 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs font-bold text-[var(--pv-muted)] hover:text-[var(--pv-text)] cursor-pointer"
          >
            Xem lại Tour
          </button>
          <button
            type="button"
            onClick={() => {
              setConfig(DEFAULT_APP_TOURS_CONFIG);
              setSelectedTourIdx(0);
              notify('Đã nạp bộ Tour mặc định chuẩn Preview10 — nhấn Lưu App Tour để áp dụng.', 'info');
            }}
            className="px-3.5 py-2 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs font-bold text-[var(--pv-muted)] hover:text-[var(--pv-text)] cursor-pointer"
          >
            Nạp mặc định
          </button>
          <button
            type="button"
            onClick={addTour}
            className="px-3.5 py-2 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs font-bold cursor-pointer"
          >
            + Thêm Tour
          </button>
          <button
            type="button"
            onClick={async () => {
              await saveAppToursConfig(config);
              window.dispatchEvent(new Event('auditionai:app-tours-updated'));
              notify('Đã lưu cấu hình App Tour!', 'success');
            }}
            className="px-4 py-2 rounded-xl bg-[var(--pv-accent)] text-[#08121b] text-xs font-bold cursor-pointer"
          >
            Lưu App Tour
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left Tour List */}
        <div className="lg:col-span-4 tst-card rounded-2xl p-3 space-y-1.5">
          {tours.map((t, idx) => (
            <button
              key={t.id || idx}
              type="button"
              onClick={() => setSelectedTourIdx(idx)}
              className={`w-full p-3 rounded-xl text-left transition cursor-pointer ${
                selectedTourIdx === idx
                  ? 'tst-selected-soft'
                  : 'bg-[var(--pv-panel)] hover:bg-[var(--pv-sunken)]'
              }`}
            >
              <div className="flex justify-between items-center text-xs font-bold">
                <span className="truncate">{t.title || t.id}</span>
                <span className="text-[10px] pv-mono">{(t.steps || []).length} bước</span>
              </div>
              <div className="text-[10.5px] text-[var(--pv-muted)]">
                {t.screen} • {t.surface} • {t.isActive ? 'BẬT' : 'TẮT'}
              </div>
            </button>
          ))}
        </div>

        {/* Right Tour & Step Editor */}
        <div className="lg:col-span-8 tst-card rounded-2xl p-5 space-y-4">
          {!activeTour ? (
            <div className="text-xs text-[var(--pv-muted)]">Chọn một Tour bên trái để chỉnh sửa.</div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <input
                  value={activeTour.title || ''}
                  onChange={(e) => updateTour(selectedTourIdx, { title: e.target.value })}
                  placeholder="Tên Tour"
                  className="h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] font-bold"
                />
                <input
                  value={activeTour.screen || ''}
                  onChange={(e) => updateTour(selectedTourIdx, { screen: e.target.value })}
                  placeholder="Screen (home, tool_workspace...)"
                  className="h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] pv-mono"
                />
                <select
                  value={activeTour.surface || 'desktop'}
                  onChange={(e) => updateTour(selectedTourIdx, { surface: e.target.value })}
                  className="h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] font-bold"
                >
                  <option value="desktop">Desktop</option>
                  <option value="mobile">Mobile</option>
                </select>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[var(--pv-border)]">
                <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(activeTour.isActive)}
                    onChange={(e) => updateTour(selectedTourIdx, { isActive: e.target.checked })}
                  />
                  Kích hoạt Tour này
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => addStep(selectedTourIdx)}
                    className="px-3 py-1.5 rounded-lg tst-selected-soft text-xs font-bold cursor-pointer"
                  >
                    + Thêm bước
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nextTours = tours.filter((_, i) => i !== selectedTourIdx);
                      setConfig({ ...config, tours: nextTours });
                      setSelectedTourIdx(0);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-rose-500/10 text-rose-500 text-xs font-bold cursor-pointer"
                  >
                    Xóa Tour
                  </button>
                </div>
              </div>

              {/* Steps */}
              <div className="space-y-2.5">
                {(activeTour.steps || []).map((st: any, sIdx: number) => (
                  <div
                    key={st.id || sIdx}
                    className="p-3.5 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] space-y-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-extrabold text-[#076f77] pv-mono">Bước #{sIdx + 1}</span>
                      <div className="flex items-center gap-2">
                        <select
                          value={st.targetId || ''}
                          onChange={(e) => {
                            const nextSteps = activeTour.steps.map((x: any, i: number) =>
                              i === sIdx ? { ...x, targetId: e.target.value } : x
                            );
                            updateTour(selectedTourIdx, { steps: nextSteps });
                          }}
                          className="h-8 px-2 rounded-lg bg-[var(--pv-surface)] border border-[var(--pv-border)] text-[11px] font-bold max-w-[300px]"
                        >
                          {APP_TOUR_TARGETS.filter(
                            (tg) => tg.surface === (activeTour.surface || 'desktop') || tg.id === st.targetId
                          ).map((tg) => (
                            <option key={tg.id} value={tg.id}>
                              {tg.label}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            const nextSteps = activeTour.steps.filter((_: any, i: number) => i !== sIdx);
                            updateTour(selectedTourIdx, { steps: nextSteps });
                          }}
                          className="px-2 py-1 rounded bg-rose-500/10 text-rose-500 text-[11px] font-bold cursor-pointer"
                        >
                          Xóa
                        </button>
                      </div>
                    </div>
                    <input
                      value={st.title || ''}
                      onChange={(e) => {
                        const nextSteps = activeTour.steps.map((x: any, i: number) =>
                          i === sIdx ? { ...x, title: e.target.value } : x
                        );
                        updateTour(selectedTourIdx, { steps: nextSteps });
                      }}
                      placeholder="Tiêu đề bước"
                      className="w-full h-8 px-2.5 rounded-lg bg-[var(--pv-surface)] border border-[var(--pv-border)] font-bold"
                    />
                    <textarea
                      rows={2}
                      value={st.description || ''}
                      onChange={(e) => {
                        const nextSteps = activeTour.steps.map((x: any, i: number) =>
                          i === sIdx ? { ...x, description: e.target.value } : x
                        );
                        updateTour(selectedTourIdx, { steps: nextSteps });
                      }}
                      placeholder="Nội dung hướng dẫn"
                      className="w-full p-2 rounded-lg bg-[var(--pv-surface)] border border-[var(--pv-border)]"
                    />
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 12. SYSTEM SETTINGS PANEL                                                  */
/* -------------------------------------------------------------------------- */
export const SystemPanel: React.FC = () => {
  const { notify, confirm } = useNotification();
  const [maint, setMaint] = useState({ isActive: false, message: '' });
  const [featMaint, setFeatMaint] = useState<{ disabledFeatureIds: string[]; message: string }>({
    disabledFeatureIds: [],
    message: 'Tính năng đang tạm bảo trì.',
  });
  const [announce, setAnnounce] = useState<{
    isActive: boolean;
    title: string;
    message: string;
    variant: 'info' | 'promo' | 'warning';
    imageUrl?: string;
    ctaLabel?: string;
    ctaTarget?: string;
  }>({
    isActive: false,
    title: '',
    message: '',
    variant: 'info',
    imageUrl: '',
    ctaLabel: '',
    ctaTarget: '',
  });
  const [announceImageUploading, setAnnounceImageUploading] = useState(false);
  const [announceUploadPct, setAnnounceUploadPct] = useState(0);
  const [tutorial, setTutorial] = useState<{
    url: string;
    isActive: boolean;
    byFeature: Partial<Record<TutorialVideoFeatureKey, TutorialVideoSlot>>;
  }>({ url: '', isActive: true, byFeature: {} });
  const [tutorialActiveTab, setTutorialActiveTab] = useState<TutorialVideoFeatureKey>('image');
  const [tutorialUploadingSlot, setTutorialUploadingSlot] = useState<string | null>(null);
  const [tutorialUploadPct, setTutorialUploadPct] = useState<number>(0);
  const [tutorialSaveMsg, setTutorialSaveMsg] = useState<string>('');
  const [guides, setGuides] = useState({ characterUrl: '', sampleUrl: '' });
  const [paymentGateway, setPaymentGateway] = useState<any>({ isActive: true, bankName: '', accountNumber: '' });
  const [checkinCfg, setCheckinCfg] = useState<CheckinStreakConfig>(DEFAULT_CHECKIN_STREAK_CONFIG);
  const [savingCheckinCfg, setSavingCheckinCfg] = useState(false);
  const [topupMilestonesCfg, setTopupMilestonesCfg] = useState<TopupMilestonesConfig>(DEFAULT_TOPUP_MILESTONES_CONFIG);
  const [savingTopupMilestonesCfg, setSavingTopupMilestonesCfg] = useState(false);
  const [referralCfg, setReferralCfg] = useState<ReferralConfig>(DEFAULT_REFERRAL_CONFIG);
  const [savingReferralCfg, setSavingReferralCfg] = useState(false);
  const [keys, setKeys] = useState<any[]>([]);
  const [newKeyVal, setNewKeyVal] = useState('');
  const [newKeyTier, setNewKeyTier] = useState<'flash' | 'pro'>('flash');
  const [showKeyInput, setShowKeyInput] = useState(false);

  const load = useCallback(async () => {
    const [m, fm, an, tut, g, pg, k, ck, tmCfg, refCfg] = await Promise.all([
      getMaintenanceMode().catch(() => null),
      getFeatureMaintenanceConfig().catch(() => null),
      getSystemAnnouncementConfig({ force: true }).catch(() => null),
      getTutorialVideo().catch(() => null),
      getGenerationGuideImages().catch(() => null),
      getPaymentGatewayConfig().catch(() => null),
      getApiKeysList().catch(() => []),
      getCheckinStreakConfig(true).catch(() => null),
      getAdminTopupMilestonesConfig().catch(() => null),
      getAdminReferralConfig().catch(() => null),
    ]);
    if (m) setMaint(m as any);
    if (fm) setFeatMaint({ disabledFeatureIds: fm.disabledFeatureIds || [], message: fm.message || '' });
    if (an) {
      setAnnounce({
        isActive: an.isActive,
        title: an.title,
        message: an.message,
        variant: (an.variant as any) || 'info',
        imageUrl: an.imageUrl || '',
        ctaTarget: an.ctaTarget || '',
        ctaLabel: an.ctaLabel || '',
      });
    }
    if (tut) {
      setTutorial({
        url: tut.url || '',
        isActive: tut.isActive !== false,
        byFeature: tut.byFeature || {},
      });
    }
    if (g) setGuides({ characterUrl: g.characterUrl || '', sampleUrl: g.sampleUrl || '' });
    if (pg) setPaymentGateway(pg);
    if (ck) setCheckinCfg(ck);
    if (tmCfg) setTopupMilestonesCfg(tmCfg);
    if (refCfg) setReferralCfg(refCfg);
    setKeys(k || []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Global Maintenance & Announcement */}
        <div className="tst-card rounded-2xl p-5 space-y-3">
          <div className="flex justify-between items-center">
            <h4 className="text-sm font-extrabold text-[var(--pv-text)]">Bảo trì toàn hệ thống</h4>
            <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={maint.isActive}
                onChange={(e) => setMaint({ ...maint, isActive: e.target.checked })}
              />
              Kích hoạt
            </label>
          </div>
          <input
            value={maint.message}
            onChange={(e) => setMaint({ ...maint, message: e.target.value })}
            placeholder="Thông báo bảo trì..."
            className="w-full h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs"
          />
          <button
            type="button"
            onClick={async () => {
              await saveMaintenanceMode(maint.isActive, maint.message);
              notify('Đã lưu cấu hình bảo trì!', 'success');
            }}
            className="px-4 py-2 rounded-xl bg-[var(--pv-accent)] text-[#08121b] text-xs font-bold cursor-pointer"
          >
            Lưu Bảo trì
          </button>
        </div>

        <div className="tst-card rounded-2xl p-5 space-y-3">
          <div className="flex justify-between items-center">
            <h4 className="text-sm font-extrabold text-[var(--pv-text)]">Popup Thông báo hệ thống</h4>
            <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={announce.isActive}
                onChange={(e) => setAnnounce({ ...announce, isActive: e.target.checked })}
              />
              Hiển thị
            </label>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <input
              value={announce.title}
              onChange={(e) => setAnnounce({ ...announce, title: e.target.value })}
              placeholder="Tiêu đề popup"
              className="col-span-2 h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs"
            />
            <select
              value={announce.variant}
              onChange={(e) => setAnnounce({ ...announce, variant: e.target.value as any })}
              className="h-9 px-2.5 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs font-bold"
            >
              <option value="info">Info</option>
              <option value="promo">Promo (Ưu đãi)</option>
              <option value="warning">Warning</option>
            </select>
          </div>
          <textarea
            rows={2}
            value={announce.message}
            onChange={(e) => setAnnounce({ ...announce, message: e.target.value })}
            placeholder="Nội dung thông báo..."
            className="w-full p-2.5 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs"
          />

          {/* Ảnh thông báo */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-[var(--pv-muted)]">Ảnh banner thông báo (tùy chọn)</label>
            <div className="flex flex-wrap items-center gap-2">
              <input
                value={announce.imageUrl || ''}
                onChange={(e) => setAnnounce({ ...announce, imageUrl: e.target.value })}
                placeholder="Dán URL ảnh hoặc bấm Tải ảnh lên..."
                className="flex-1 min-w-[180px] h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs"
              />
              <label className="h-9 px-3 rounded-xl border border-[var(--pv-border)] bg-[var(--pv-surface)] hover:border-[var(--pv-accent)] text-xs font-bold inline-flex items-center cursor-pointer">
                {announceImageUploading ? `Đang tải ${announceUploadPct}%` : '+ Tải ảnh'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (!f) return;
                    setAnnounceImageUploading(true);
                    setAnnounceUploadPct(5);
                    try {
                      const url = await uploadFileToR2(f, 'announcements', (pct) =>
                        setAnnounceUploadPct(Math.max(5, Math.min(100, Math.round(pct)))),
                      );
                      setAnnounce((prev) => ({ ...prev, imageUrl: url }));
                      notify('Đã tải ảnh thông báo lên R2! Hãy bấm "Lưu Thông báo" để áp dụng.', 'success');
                    } catch (err: any) {
                      notify(`Lỗi tải ảnh: ${err?.message || err}`, 'error');
                    } finally {
                      setAnnounceImageUploading(false);
                      setAnnounceUploadPct(0);
                    }
                  }}
                />
              </label>
              {announce.imageUrl && (
                <button
                  type="button"
                  onClick={() => setAnnounce({ ...announce, imageUrl: '' })}
                  className="h-9 px-2.5 rounded-xl border border-rose-500/30 text-xs font-bold text-rose-500 cursor-pointer"
                >
                  Xóa ảnh
                </button>
              )}
            </div>
            {announce.imageUrl && (
              <img
                src={announce.imageUrl}
                alt="Preview thông báo"
                className="w-full max-h-28 object-cover rounded-xl border border-[var(--pv-border)]"
              />
            )}
          </div>

          {/* Nút tắt Trải nghiệm chức năng */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-[var(--pv-muted)]">Nút tắt &quot;Trải nghiệm&quot; chức năng</label>
              <select
                value={announce.ctaTarget || ''}
                onChange={(e) => setAnnounce({ ...announce, ctaTarget: e.target.value })}
                className="w-full h-9 px-2.5 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs font-bold"
              >
                <option value="">Không hiển thị nút trải nghiệm</option>
                {APP_CONFIG.main_features.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name.vi}
                  </option>
                ))}
                <option value="topup">Nạp Vcoin</option>
                <option value="prompt_library">Thư viện Prompt</option>
                <option value="dance_video_orders">Đặt làm Video Dance</option>
                <option value="guide">Hướng dẫn sử dụng</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-[var(--pv-muted)]">Nhãn nút (mặc định: Trải nghiệm ngay!)</label>
              <input
                value={announce.ctaLabel || ''}
                onChange={(e) => setAnnounce({ ...announce, ctaLabel: e.target.value })}
                placeholder="Trải nghiệm ngay!"
                disabled={!announce.ctaTarget}
                className="w-full h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs disabled:opacity-50"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={async () => {
              await saveSystemAnnouncementConfig(announce);
              notify('Đã lưu Popup thông báo!', 'success');
            }}
            className="px-4 py-2 rounded-xl bg-[var(--pv-accent)] text-[#08121b] text-xs font-bold cursor-pointer"
          >
            Lưu Thông báo
          </button>
        </div>
      </div>

      {/* Daily Check-in & Streak Mission Config */}
      <div className="tst-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <div>
            <h4 className="text-sm font-extrabold text-[var(--pv-text)]">
              Điểm danh hằng ngày &amp; Nhiệm vụ tích lũy
            </h4>
            <p className="text-xs text-[var(--pv-muted)] mt-0.5">
              Tùy chỉnh Vcoin điểm danh ngày, số lượng nhiệm vụ tạo ảnh/video mỗi ngày và thưởng mốc tích lũy (lưu Supabase).
            </p>
          </div>
          <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={checkinCfg.streakEnabled}
              onChange={(e) => setCheckinCfg({ ...checkinCfg, streakEnabled: e.target.checked })}
            />
            Bật nhiệm vụ tích lũy
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          <div className="space-y-1">
            <label className="font-bold text-[var(--pv-muted)]">Vcoin điểm danh hằng ngày</label>
            <input
              type="number"
              min={1}
              value={checkinCfg.dailyCheckinVcoin}
              onChange={(e) =>
                setCheckinCfg({ ...checkinCfg, dailyCheckinVcoin: Math.max(1, Number(e.target.value) || 1) })
              }
              className="w-full h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] pv-mono font-bold"
            />
          </div>
          <div className="space-y-1">
            <label className="font-bold text-[var(--pv-muted)]">Số ảnh nhiệm vụ / ngày</label>
            <input
              type="number"
              min={0}
              value={checkinCfg.requiredImagesPerDay}
              onChange={(e) =>
                setCheckinCfg({ ...checkinCfg, requiredImagesPerDay: Math.max(0, Number(e.target.value) || 0) })
              }
              className="w-full h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] pv-mono font-bold"
            />
          </div>
          <div className="space-y-1">
            <label className="font-bold text-[var(--pv-muted)]">Số video nhiệm vụ / ngày</label>
            <input
              type="number"
              min={0}
              value={checkinCfg.requiredVideosPerDay}
              onChange={(e) =>
                setCheckinCfg({ ...checkinCfg, requiredVideosPerDay: Math.max(0, Number(e.target.value) || 0) })
              }
              className="w-full h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] pv-mono font-bold"
            />
          </div>
          <div className="space-y-1">
            <label className="font-bold text-[var(--pv-muted)]">Tiêu phí Vcoin / ngày</label>
            <input
              type="number"
              min={0}
              value={checkinCfg.requiredVcoinSpentPerDay}
              onChange={(e) =>
                setCheckinCfg({ ...checkinCfg, requiredVcoinSpentPerDay: Math.max(0, Number(e.target.value) || 0) })
              }
              className="w-full h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] pv-mono font-bold"
            />
          </div>
        </div>
        <div className="text-[11px] text-[var(--pv-muted)]">
          Người dùng chỉ cần hoàn thành tối thiểu <strong>3/4</strong> nhiệm vụ trong ngày (điểm danh hằng ngày, tạo ảnh, tạo video, hoặc tiêu phí Vcoin) để đủ điều kiện điểm danh tích lũy.
        </div>

        <div className="space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--pv-muted)]">
            Các mốc thưởng tích lũy (Ngày liên tiếp → Vcoin thưởng)
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
            {checkinCfg.milestones.map((m, idx) => (
              <div
                key={idx}
                className="rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] p-2.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10.5px] font-bold text-[var(--pv-muted)]">Mốc ngày</span>
                  <input
                    type="number"
                    min={1}
                    value={m.days}
                    onChange={(e) => {
                      const next = checkinCfg.milestones.map((item, i) =>
                        i === idx ? { ...item, days: Math.max(1, Number(e.target.value) || 1) } : item
                      );
                      setCheckinCfg({ ...checkinCfg, milestones: next });
                    }}
                    className="w-14 h-7 px-1.5 rounded-lg bg-[var(--pv-surface)] border border-[var(--pv-border)] text-right pv-mono font-bold"
                  />
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10.5px] font-bold text-[var(--pv-muted)]">Thưởng VC</span>
                  <input
                    type="number"
                    min={1}
                    value={m.rewardVcoin}
                    onChange={(e) => {
                      const next = checkinCfg.milestones.map((item, i) =>
                        i === idx ? { ...item, rewardVcoin: Math.max(1, Number(e.target.value) || 1) } : item
                      );
                      setCheckinCfg({ ...checkinCfg, milestones: next });
                    }}
                    className="w-14 h-7 px-1.5 rounded-lg bg-[var(--pv-surface)] border border-[var(--pv-border)] text-right pv-mono font-bold text-[#076f77]"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <button
          type="button"
          disabled={savingCheckinCfg}
          onClick={async () => {
            setSavingCheckinCfg(true);
            try {
              const res = await saveCheckinStreakConfig(checkinCfg);
              if (res.success) notify('Đã lưu cấu hình Điểm danh & Tích lũy lên Supabase!', 'success');
              else notify(res.error || 'Lỗi lưu cấu hình.', 'error');
            } finally {
              setSavingCheckinCfg(false);
            }
          }}
          className="px-4 py-2 rounded-xl bg-[var(--pv-accent)] text-[#08121b] text-xs font-bold cursor-pointer disabled:opacity-50"
        >
          {savingCheckinCfg ? 'Đang lưu...' : 'Lưu Cấu hình Điểm danh'}
        </button>
      </div>

      {/* Topup Milestones Config */}
      <div className="tst-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-extrabold text-[var(--pv-text)]">Cấu hình Mốc thưởng nạp tiền</h4>
            <p className="text-[11.5px] text-[var(--pv-muted)]">
              Điều chỉnh các mốc tổng tiền nạp (VNĐ) và phần thưởng Vcoin hiển thị ở Hồ sơ → Nạp tiền.
            </p>
          </div>
          <label className="flex items-center gap-2 text-xs font-bold text-[var(--pv-text)]">
            <input
              type="checkbox"
              checked={topupMilestonesCfg.enabled}
              onChange={(e) => setTopupMilestonesCfg({ ...topupMilestonesCfg, enabled: e.target.checked })}
            />
            Bật mốc thưởng nạp
          </label>
        </div>

        <div className="space-y-2">
          {topupMilestonesCfg.milestones.map((m, idx) => (
            <div
              key={`${m.key}-${idx}`}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] p-2.5 text-xs items-center"
            >
              <input
                type="text"
                value={m.label}
                placeholder="Tên mốc"
                onChange={(e) => {
                  const next = topupMilestonesCfg.milestones.map((it, i) =>
                    i === idx ? { ...it, label: e.target.value } : it,
                  );
                  setTopupMilestonesCfg({ ...topupMilestonesCfg, milestones: next });
                }}
                className="sm:col-span-4 h-8 px-2.5 rounded-lg bg-[var(--pv-surface)] border border-[var(--pv-border)] font-semibold"
              />
              <div className="sm:col-span-3 flex items-center gap-1">
                <span className="text-[10.5px] text-[var(--pv-muted)] shrink-0">VNĐ</span>
                <input
                  type="number"
                  min={1000}
                  value={m.thresholdVnd}
                  onChange={(e) => {
                    const next = topupMilestonesCfg.milestones.map((it, i) =>
                      i === idx ? { ...it, thresholdVnd: Math.max(1000, Number(e.target.value) || 1000) } : it,
                    );
                    setTopupMilestonesCfg({ ...topupMilestonesCfg, milestones: next });
                  }}
                  className="w-full h-8 px-2 rounded-lg bg-[var(--pv-surface)] border border-[var(--pv-border)] text-right pv-mono font-bold"
                />
              </div>
              <div className="sm:col-span-2 flex items-center gap-1">
                <span className="text-[10.5px] text-[var(--pv-muted)] shrink-0">+VC</span>
                <input
                  type="number"
                  min={1}
                  value={m.rewardVcoin}
                  onChange={(e) => {
                    const next = topupMilestonesCfg.milestones.map((it, i) =>
                      i === idx ? { ...it, rewardVcoin: Math.max(1, Number(e.target.value) || 1) } : it,
                    );
                    setTopupMilestonesCfg({ ...topupMilestonesCfg, milestones: next });
                  }}
                  className="w-full h-8 px-2 rounded-lg bg-[var(--pv-surface)] border border-[var(--pv-border)] text-right pv-mono font-bold text-[#076f77]"
                />
              </div>
              <div className="sm:col-span-2 flex items-center gap-1">
                <span className="text-[10.5px] text-[var(--pv-muted)] shrink-0">Ngày</span>
                <input
                  type="number"
                  min={0}
                  value={m.periodDays}
                  title="0 = tích lũy toàn thời gian"
                  onChange={(e) => {
                    const next = topupMilestonesCfg.milestones.map((it, i) =>
                      i === idx ? { ...it, periodDays: Math.max(0, Number(e.target.value) || 0) } : it,
                    );
                    setTopupMilestonesCfg({ ...topupMilestonesCfg, milestones: next });
                  }}
                  className="w-full h-8 px-2 rounded-lg bg-[var(--pv-surface)] border border-[var(--pv-border)] text-right pv-mono"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  const next = topupMilestonesCfg.milestones.filter((_, i) => i !== idx);
                  setTopupMilestonesCfg({ ...topupMilestonesCfg, milestones: next });
                }}
                className="sm:col-span-1 h-8 rounded-lg bg-rose-500/10 text-rose-500 font-bold cursor-pointer"
              >
                Xóa
              </button>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setTopupMilestonesCfg({
                ...topupMilestonesCfg,
                milestones: [
                  ...topupMilestonesCfg.milestones,
                  {
                    key: `m_${Date.now().toString(36)}`,
                    label: `Mốc mới ${topupMilestonesCfg.milestones.length + 1}`,
                    thresholdVnd: 1000000,
                    rewardVcoin: 100,
                    periodDays: 0,
                  },
                ],
              })
            }
            className="px-3 py-2 rounded-xl border border-[var(--pv-border)] bg-[var(--pv-panel)] text-xs font-bold cursor-pointer"
          >
            + Thêm mốc nạp
          </button>
          <button
            type="button"
            disabled={savingTopupMilestonesCfg}
            onClick={async () => {
              setSavingTopupMilestonesCfg(true);
              try {
                const saved = await saveAdminTopupMilestonesConfig(topupMilestonesCfg);
                setTopupMilestonesCfg(saved);
                notify('Đã lưu cấu hình Mốc thưởng nạp tiền!', 'success');
              } catch (err: any) {
                notify(err?.message || 'Lỗi lưu mốc thưởng nạp.', 'error');
              } finally {
                setSavingTopupMilestonesCfg(false);
              }
            }}
            className="px-4 py-2 rounded-xl bg-[var(--pv-accent)] text-[#08121b] text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            {savingTopupMilestonesCfg ? 'Đang lưu...' : 'Lưu Mốc thưởng nạp'}
          </button>
        </div>
      </div>

      {/* Referral & Bookmark Config */}
      <div className="tst-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-extrabold text-[var(--pv-text)]">Cấu hình Giới thiệu, Hoa hồng &amp; Bookmark</h4>
            <p className="text-[11.5px] text-[var(--pv-muted)]">
              Điều chỉnh % hoa hồng trọn đời, thưởng tháng mời bạn, mốc mời bạn và thưởng Lưu Bookmark 1 lần.
            </p>
          </div>
          <label className="flex items-center gap-2 text-xs font-bold text-[var(--pv-text)]">
            <input
              type="checkbox"
              checked={referralCfg.enabled}
              onChange={(e) => setReferralCfg({ ...referralCfg, enabled: e.target.checked })}
            />
            Bật Giới thiệu
          </label>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-[var(--pv-muted)]">Hoa hồng (%)</label>
            <input
              type="number"
              min={0}
              max={50}
              value={referralCfg.commissionPercent}
              onChange={(e) => setReferralCfg({ ...referralCfg, commissionPercent: Math.max(0, Math.min(50, Number(e.target.value) || 0)) })}
              className="w-full h-9 px-2.5 rounded-lg bg-[var(--pv-panel)] border border-[var(--pv-border)] pv-mono font-bold"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-[var(--pv-muted)]">Mục tiêu bạn/tháng</label>
            <input
              type="number"
              min={1}
              value={referralCfg.monthlyTargetCount}
              onChange={(e) => setReferralCfg({ ...referralCfg, monthlyTargetCount: Math.max(1, Number(e.target.value) || 1) })}
              className="w-full h-9 px-2.5 rounded-lg bg-[var(--pv-panel)] border border-[var(--pv-border)] pv-mono font-bold"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-[var(--pv-muted)]">Thưởng tháng (VC)</label>
            <input
              type="number"
              min={0}
              value={referralCfg.monthlyBonusVcoin}
              onChange={(e) => setReferralCfg({ ...referralCfg, monthlyBonusVcoin: Math.max(0, Number(e.target.value) || 0) })}
              className="w-full h-9 px-2.5 rounded-lg bg-[var(--pv-panel)] border border-[var(--pv-border)] pv-mono font-bold"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-[var(--pv-muted)]">Thưởng Bookmark (VC)</label>
            <input
              type="number"
              min={1}
              value={referralCfg.bookmarkRewardVcoin}
              onChange={(e) => setReferralCfg({ ...referralCfg, bookmarkRewardVcoin: Math.max(1, Number(e.target.value) || 1) })}
              className="w-full h-9 px-2.5 rounded-lg bg-[var(--pv-panel)] border border-[var(--pv-border)] pv-mono font-bold"
            />
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--pv-muted)]">
            Các mốc thưởng giới thiệu
          </div>
          {referralCfg.milestones.map((m, idx) => (
            <div
              key={`${m.key}-${idx}`}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] p-2.5 text-xs items-center"
            >
              <input
                type="text"
                value={m.label}
                onChange={(e) => {
                  const next = referralCfg.milestones.map((it, i) => (i === idx ? { ...it, label: e.target.value } : it));
                  setReferralCfg({ ...referralCfg, milestones: next });
                }}
                className="sm:col-span-4 h-8 px-2.5 rounded-lg bg-[var(--pv-surface)] border border-[var(--pv-border)] font-semibold"
              />
              <div className="sm:col-span-3 flex items-center gap-1">
                <span className="text-[10.5px] text-[var(--pv-muted)] shrink-0">Mời</span>
                <input
                  type="number"
                  min={1}
                  value={m.requiredInvites}
                  onChange={(e) => {
                    const next = referralCfg.milestones.map((it, i) =>
                      i === idx ? { ...it, requiredInvites: Math.max(1, Number(e.target.value) || 1) } : it,
                    );
                    setReferralCfg({ ...referralCfg, milestones: next });
                  }}
                  className="w-full h-8 px-2 rounded-lg bg-[var(--pv-surface)] border border-[var(--pv-border)] text-right pv-mono font-bold"
                />
              </div>
              <div className="sm:col-span-2 flex items-center gap-1">
                <span className="text-[10.5px] text-[var(--pv-muted)] shrink-0">Nạp</span>
                <input
                  type="number"
                  min={0}
                  value={m.requiredPaidInvites}
                  onChange={(e) => {
                    const next = referralCfg.milestones.map((it, i) =>
                      i === idx ? { ...it, requiredPaidInvites: Math.max(0, Number(e.target.value) || 0) } : it,
                    );
                    setReferralCfg({ ...referralCfg, milestones: next });
                  }}
                  className="w-full h-8 px-2 rounded-lg bg-[var(--pv-surface)] border border-[var(--pv-border)] text-right pv-mono"
                />
              </div>
              <div className="sm:col-span-2 flex items-center gap-1">
                <span className="text-[10.5px] text-[var(--pv-muted)] shrink-0">+VC</span>
                <input
                  type="number"
                  min={1}
                  value={m.rewardVcoin}
                  onChange={(e) => {
                    const next = referralCfg.milestones.map((it, i) =>
                      i === idx ? { ...it, rewardVcoin: Math.max(1, Number(e.target.value) || 1) } : it,
                    );
                    setReferralCfg({ ...referralCfg, milestones: next });
                  }}
                  className="w-full h-8 px-2 rounded-lg bg-[var(--pv-surface)] border border-[var(--pv-border)] text-right pv-mono font-bold text-[#076f77]"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  const next = referralCfg.milestones.filter((_, i) => i !== idx);
                  setReferralCfg({ ...referralCfg, milestones: next });
                }}
                className="sm:col-span-1 h-8 rounded-lg bg-rose-500/10 text-rose-500 font-bold cursor-pointer"
              >
                Xóa
              </button>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setReferralCfg({
                ...referralCfg,
                milestones: [
                  ...referralCfg.milestones,
                  {
                    key: `ref_${Date.now().toString(36)}`,
                    label: `Mời ${referralCfg.milestones.length + 1} mốc`,
                    requiredInvites: 5,
                    requiredPaidInvites: 2,
                    rewardVcoin: 50,
                  },
                ],
              })
            }
            className="px-3 py-2 rounded-xl border border-[var(--pv-border)] bg-[var(--pv-panel)] text-xs font-bold cursor-pointer"
          >
            + Thêm mốc giới thiệu
          </button>
          <button
            type="button"
            disabled={savingReferralCfg}
            onClick={async () => {
              setSavingReferralCfg(true);
              try {
                const saved = await saveAdminReferralConfig(referralCfg);
                setReferralCfg(saved);
                notify('Đã lưu cấu hình Giới thiệu & Bookmark!', 'success');
              } catch (err: any) {
                notify(err?.message || 'Lỗi lưu cấu hình giới thiệu.', 'error');
              } finally {
                setSavingReferralCfg(false);
              }
            }}
            className="px-4 py-2 rounded-xl bg-[var(--pv-accent)] text-[#08121b] text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            {savingReferralCfg ? 'Đang lưu...' : 'Lưu Cấu hình Giới thiệu'}
          </button>
        </div>
      </div>

      {/* Feature Maintenance */}
      <div className="tst-card rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <h4 className="text-sm font-extrabold text-[var(--pv-text)]">Bảo trì từng công cụ AI</h4>
          <button
            type="button"
            onClick={async () => {
              await saveFeatureMaintenanceConfig(featMaint);
              notify('Đã lưu bảo trì từng công cụ!', 'success');
            }}
            className="px-4 py-1.5 rounded-xl bg-[var(--pv-accent)] text-[#08121b] text-xs font-bold cursor-pointer"
          >
            Lưu Bảo trì công cụ
          </button>
        </div>
        <input
          value={featMaint.message}
          onChange={(e) => setFeatMaint({ ...featMaint, message: e.target.value })}
          placeholder="Thông báo khi công cụ đang bảo trì..."
          className="w-full h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs"
        />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          {APP_CONFIG.main_features.map((f) => {
            const disabled = featMaint.disabledFeatureIds.includes(f.id);
            return (
              <label
                key={f.id}
                className="flex items-center gap-2 p-2.5 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={disabled}
                  onChange={() =>
                    setFeatMaint((p) => ({
                      ...p,
                      disabledFeatureIds: disabled
                        ? p.disabledFeatureIds.filter((x) => x !== f.id)
                        : [...p.disabledFeatureIds, f.id],
                    }))
                  }
                />
                <span className="truncate font-semibold">{f.name.vi}</span>
              </label>
            );
          })}
        </div>
      </div>

      {/* Tutorial, Guide Images & Payment Gateway */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="tst-card rounded-2xl p-5 space-y-3.5">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <div>
              <h4 className="text-sm font-extrabold text-[var(--pv-text)]">Video &amp; Ảnh Hướng Dẫn (R2 Video)</h4>
              <p className="text-[11px] text-[var(--pv-muted)] mt-0.5">
                Tự động nhận diện thiết bị: phát <strong>16:9</strong> trên Máy tính và <strong>9:16</strong> trên Điện thoại theo từng tính năng.
              </p>
            </div>
            <label className="flex items-center gap-2 text-xs font-bold cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={tutorial.isActive}
                onChange={(e) => setTutorial({ ...tutorial, isActive: e.target.checked })}
              />
              Bật Video
            </label>
          </div>

          {/* 4 Feature Tabs */}
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'image', label: 'Tạo Ảnh AI' },
                { id: 'video', label: 'Tạo Video AI' },
                { id: 'motion', label: 'Motion Control' },
                { id: 'edit', label: 'Chỉnh Sửa Ảnh' },
              ] as Array<{ id: TutorialVideoFeatureKey; label: string }>
            ).map((tab) => {
              const slot = tutorial.byFeature?.[tab.id];
              const count = (slot?.desktopUrl ? 1 : 0) + (slot?.mobileUrl ? 1 : 0);
              const active = tutorialActiveTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTutorialActiveTab(tab.id)}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-extrabold border transition cursor-pointer inline-flex items-center gap-1.5 ${
                    active
                      ? 'bg-[var(--pv-accent-soft)] border-[var(--pv-accent)] text-[var(--pv-accent-deep)]'
                      : 'bg-[var(--pv-panel)] border-[var(--pv-border)] text-[var(--pv-muted)] hover:text-[var(--pv-text)]'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="px-1.5 py-0.2 rounded-full bg-black/15 text-[9.5px] pv-mono">{count}/2</span>
                </button>
              );
            })}
          </div>

          {/* Desktop 16:9 & Mobile 9:16 Upload Slots for Active Feature */}
          {(() => {
            const slot = tutorial.byFeature?.[tutorialActiveTab] || {};
            const updateSlot = (device: 'desktopUrl' | 'mobileUrl', nextUrl: string) => {
              setTutorial((prev) => ({
                ...prev,
                byFeature: {
                  ...prev.byFeature,
                  [tutorialActiveTab]: {
                    ...(prev.byFeature?.[tutorialActiveTab] || {}),
                    [device]: nextUrl,
                  },
                },
              }));
            };

            const handleUploadGuideVideo = async (device: 'desktop' | 'mobile', file: File) => {
              if (!file.type.startsWith('video/') && !/\.(mp4|mov|webm)$/i.test(file.name)) {
                notify('Vui lòng chọn tệp video (.mp4, .mov, .webm).', 'warning');
                return;
              }
              if (file.size > 50 * 1024 * 1024) {
                notify('Video hướng dẫn tối đa 50MB để phát mượt trên điện thoại.', 'warning');
                return;
              }
              const slotId = `${tutorialActiveTab}:${device}`;
              setTutorialUploadingSlot(slotId);
              setTutorialUploadPct(5);
              try {
                const url = await uploadFileToR2(file, `video-guides/${tutorialActiveTab}/${device}`, (pct) =>
                  setTutorialUploadPct(Math.max(5, Math.min(100, Math.round(pct)))),
                );
                const field: 'desktopUrl' | 'mobileUrl' = device === 'desktop' ? 'desktopUrl' : 'mobileUrl';
                const nextByFeature: Partial<Record<TutorialVideoFeatureKey, TutorialVideoSlot>> = {
                  ...tutorial.byFeature,
                  [tutorialActiveTab]: {
                    ...(tutorial.byFeature?.[tutorialActiveTab] || {}),
                    [field]: url,
                  },
                };
                setTutorial((prev) => ({ ...prev, byFeature: nextByFeature }));
                const saved = await saveTutorialVideo(tutorial.url, tutorial.isActive, nextByFeature);
                if (saved.success) {
                  setTutorialSaveMsg(`✓ Đã tải & lưu video ${device === 'desktop' ? 'Máy tính 16:9' : 'Điện thoại 9:16'}!`);
                  notify(`Đã tải lên R2 Video & lưu tự động thành công!`, 'success');
                } else {
                  notify(`Đã tải lên R2, bấm "Lưu Media Hướng Dẫn" để lưu.`, 'info');
                }
              } catch (err: any) {
                notify(`Lỗi tải video lên R2: ${err?.message || err}`, 'error');
              } finally {
                setTutorialUploadingSlot(null);
                setTutorialUploadPct(0);
              }
            };

            return (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(
                  [
                    {
                      device: 'desktop' as const,
                      field: 'desktopUrl' as const,
                      title: 'Giao diện Máy tính (16:9)',
                      badge: '16:9',
                      aspectCls: 'aspect-video',
                    },
                    {
                      device: 'mobile' as const,
                      field: 'mobileUrl' as const,
                      title: 'Giao diện Điện thoại (9:16)',
                      badge: '9:16',
                      aspectCls: 'aspect-[9/16] max-h-44 mx-auto',
                    },
                  ]
                ).map((item) => {
                  const val = slot[item.field] || '';
                  const slotId = `${tutorialActiveTab}:${item.device}`;
                  const isUploading = tutorialUploadingSlot === slotId;
                  return (
                    <div
                      key={item.device}
                      className="rounded-xl border border-[var(--pv-border)] bg-[var(--pv-panel)] p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11.5px] font-extrabold text-[var(--pv-text)]">{item.title}</span>
                        <span className="px-1.5 py-0.5 rounded bg-[#0ea5ad]/15 text-[#0ea5ad] text-[10px] font-extrabold pv-mono">
                          {item.badge}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <input
                          value={val}
                          onChange={(e) => updateSlot(item.field, e.target.value)}
                          placeholder="Link R2 MP4 hoặc YouTube..."
                          className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-[var(--pv-surface)] border border-[var(--pv-border)] text-[11px] pv-mono"
                        />
                        {val && (
                          <button
                            type="button"
                            onClick={() => updateSlot(item.field, '')}
                            className="h-8 px-2 rounded-lg border border-rose-500/30 text-rose-500 text-[10.5px] font-bold cursor-pointer shrink-0"
                          >
                            Xóa
                          </button>
                        )}
                      </div>

                      <label className="w-full h-8 px-3 rounded-lg bg-[#0ea5ad]/15 hover:bg-[#0ea5ad]/25 border border-[#0ea5ad]/40 text-[#076f77] dark:text-[#67e8f9] text-[11px] font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition">
                        <span>{isUploading ? `Đang tải lên R2 (${tutorialUploadPct}%)...` : `↑ Tải video MP4 (${item.badge}) lên R2`}</span>
                        <input
                          type="file"
                          accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm"
                          disabled={isUploading}
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.currentTarget.value = '';
                            if (f) void handleUploadGuideVideo(item.device, f);
                          }}
                        />
                      </label>

                      {isUploading && (
                        <div className="w-full h-1.5 rounded-full bg-[var(--pv-surface)] overflow-hidden border border-[var(--pv-border)]">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#0ea5ad] to-[#22d3ee] transition-all duration-200"
                            style={{ width: `${tutorialUploadPct}%` }}
                          />
                        </div>
                      )}

                      {val && !/youtu\.?be/i.test(val) && (
                        <div className="rounded-lg overflow-hidden bg-black border border-[var(--pv-border)]">
                          <video
                            src={`${val}#t=0.1`}
                            controls
                            muted
                            playsInline
                            preload="metadata"
                            className={`w-full object-contain bg-black ${item.aspectCls}`}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })()}

          {/* Fallback URL & Guide Images */}
          <div className="space-y-2 pt-2 border-t border-[var(--pv-border)]">
            <input
              value={tutorial.url}
              onChange={(e) => setTutorial({ ...tutorial, url: e.target.value })}
              placeholder="Video hướng dẫn dự phòng chung (YouTube hoặc R2 MP4)..."
              className="w-full h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                value={guides.characterUrl}
                onChange={(e) => setGuides({ ...guides, characterUrl: e.target.value })}
                placeholder="Ảnh mẫu nhân vật"
                className="h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs"
              />
              <input
                value={guides.sampleUrl}
                onChange={(e) => setGuides({ ...guides, sampleUrl: e.target.value })}
                placeholder="Ảnh mẫu Pose"
                className="h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={async () => {
                setTutorialSaveMsg('');
                const res = await saveTutorialVideo(tutorial.url, tutorial.isActive, tutorial.byFeature);
                await saveGenerationGuideImages(guides.characterUrl, guides.sampleUrl);
                if (res.success) {
                  setTutorialSaveMsg(`✓ Đã lưu lúc ${new Date().toLocaleTimeString('vi-VN')}`);
                  notify('Đã lưu toàn bộ video & ảnh hướng dẫn!', 'success');
                } else {
                  notify(res.error || 'Lỗi lưu video hướng dẫn.', 'error');
                }
              }}
              className="px-4 py-2 rounded-xl bg-[var(--pv-accent)] text-[#08121b] text-xs font-extrabold cursor-pointer"
            >
              Lưu Media Hướng Dẫn
            </button>
            {tutorialSaveMsg && (
              <span className="text-[11px] font-extrabold text-emerald-500">{tutorialSaveMsg}</span>
            )}
          </div>
        </div>

        <div className="tst-card rounded-2xl p-5 space-y-3">
          <h4 className="text-sm font-extrabold text-[var(--pv-text)]">Cổng thanh toán (SePay / Bank)</h4>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <input
              value={paymentGateway.bankName || ''}
              onChange={(e) => setPaymentGateway({ ...paymentGateway, bankName: e.target.value })}
              placeholder="Tên ngân hàng"
              className="h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)]"
            />
            <input
              value={paymentGateway.accountNumber || ''}
              onChange={(e) => setPaymentGateway({ ...paymentGateway, accountNumber: e.target.value })}
              placeholder="Số tài khoản"
              className="h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] pv-mono"
            />
          </div>
          <button
            type="button"
            onClick={async () => {
              await savePaymentGatewayConfig(paymentGateway);
              notify('Đã lưu cấu hình cổng thanh toán!', 'success');
            }}
            className="px-4 py-2 rounded-xl bg-[var(--pv-accent)] text-[#08121b] text-xs font-bold cursor-pointer"
          >
            Lưu Cổng thanh toán
          </button>
        </div>
      </div>

      {/* API Keys & Database Cleanup */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="tst-card rounded-2xl p-5 space-y-3">
          <h4 className="text-sm font-extrabold text-[var(--pv-text)]">System API Keys ({keys.length})</h4>
          <div className="flex flex-wrap gap-2">
            <input
              type={showKeyInput ? 'text' : 'password'}
              value={newKeyVal}
              onChange={(e) => setNewKeyVal(e.target.value)}
              placeholder="Dán API Key mới..."
              className="flex-1 h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs pv-mono"
            />
            <select
              value={newKeyTier}
              onChange={(e) => setNewKeyTier(e.target.value as any)}
              className="h-9 px-2.5 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs font-bold"
            >
              <option value="flash">FLASH</option>
              <option value="pro">PRO</option>
            </select>
            <button
              type="button"
              onClick={() => setShowKeyInput((p) => !p)}
              className="h-9 px-2.5 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs font-bold cursor-pointer"
            >
              {showKeyInput ? 'Ẩn' : 'Hiện'}
            </button>
            <button
              type="button"
              onClick={async () => {
                if (!newKeyVal.trim()) return;
                await saveSystemApiKey(newKeyVal.trim(), newKeyTier as any);
                setNewKeyVal('');
                notify('Đã lưu API Key!', 'success');
                void load();
              }}
              className="h-9 px-3.5 rounded-xl bg-[var(--pv-accent)] text-[#08121b] text-xs font-bold cursor-pointer"
            >
              Thêm Key
            </button>
          </div>

          <div className="space-y-1.5 max-h-40 overflow-y-auto">
            {keys.map((k) => (
              <div
                key={k.id}
                className="px-3 py-2 rounded-xl bg-[var(--pv-panel)] flex items-center justify-between text-xs"
              >
                <div className="pv-mono truncate">
                  <span className="font-bold text-[#076f77] mr-2">[{(k.tier || 'claude').toUpperCase()}]</span>
                  <span>{String(k.key_value || k.id).slice(0, 14)}...</span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    confirm({
                      title: 'Xóa Key',
                      message: 'Xóa API Key này khỏi hệ thống?',
                      isDanger: true,
                      onConfirm: async () => {
                        await deleteApiKey(k.id);
                        void load();
                      },
                    })
                  }
                  className="text-rose-500 font-bold text-[11px] cursor-pointer"
                >
                  Xóa
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="tst-card rounded-2xl p-5 space-y-3">
          <h4 className="text-sm font-extrabold text-[var(--pv-text)]">Bảo trì Database & Dọn dẹp R2</h4>
          <p className="text-xs text-[var(--pv-muted)]">
            Dọn dẹp các file ảnh/video hết hạn lưu trữ trên Supabase & Cloudflare R2 để tối ưu dung lượng.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                confirm({
                  title: 'Dọn dẹp asset hết hạn',
                  message: 'Xóa toàn bộ ảnh/video đã quá hạn lưu trữ trên DB & R2?',
                  isDanger: true,
                  onConfirm: async () => {
                    await cleanupExpiredImages(true).catch(() => {});
                    await cleanupR2Directly().catch(() => {});
                    notify('Đã hoàn tất dọn dẹp asset hết hạn!', 'success');
                  },
                })
              }
              className="px-4 py-2 rounded-xl bg-rose-500/15 text-rose-500 text-xs font-bold cursor-pointer"
            >
              Dọn asset hết hạn (DB + R2)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
