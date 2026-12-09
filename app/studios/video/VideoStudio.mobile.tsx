// Giao diện Điện thoại (Mobile) độc lập cho VideoStudio. Chỉnh sửa file này không ảnh hưởng giao diện Máy tính.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  useActiveQueueProvider,
  useConcurrency,
} from '../../../services/concurrencyService';
import { enqueueServerJob, QUEUE_SUBMITTED_EVENT } from '../../../services/serverQueueService';
import {
  cancelGenerationJob,
  deleteImageFromStorage,
  getAllImagesFromStorage,
  saveImageToLocalCache,
  uploadFileToR2,
} from '../../../services/storageService';
import { compressDataImageForDirector, generateVideoScriptWithClaude } from '../../../services/videoScriptDirectorService';
import { compileVideoScriptForDuration } from '../../../shared/videoScriptCompiler';
import {
  applyServerAvailabilityToRuntimeModels,
  fetchTstModels,
  fetchTstPricing,
  getMotionCostBreakdown,
  getVideoCompatibleDurations,
  getVideoCompatibleResolutions,
  getVideoCompatibleServers,
  getVideoCompatibleSpeeds,
  getVideoCostBreakdown,
  getVideoModelSpecs,
  sanitizePricingEntriesWithRuntimeModels,
  tstServerToUi,
  uiServerToTst,
  uiSpeedToTst,
  type AuditionPricingOverride,
  type TstPricingEntry,
  type TstRuntimeModel,
} from '../../../services/tstCatalog';
import type { MotionGenerateRecipePayload, VideoGenerateRecipePayload } from '../../../shared/queueRecipes';
import { Feature, GeneratedImage, GenerationDiscountConfig, ViewId } from '../../../types';
import { PvIcon } from '../../../preview/shared/PreviewIcons';
import { PromptMentionEditor } from '../../components/PromptMentionEditor';
import { Preview10ModelSelector, type Preview10ModelOption } from '../../components/ModelSelector';
import { Preview10ResultDetailModal } from '../../components/ResultDetailModal';
import { Preview10Select } from '../../components/Select';
import {
  Preview10VideoTemplateModal,
  type VideoTemplateItem,
} from '../../components/VideoTemplateModal';
import {
  formatFeatureDiscountTitle,
  Preview10DiscountSummaryCard,
  Preview10ProcessingJobCard,
  Preview10ResilientMedia,
  Preview10UploadedAssetsGrid,
  groupItemsByDate,
} from '../../components/StudioWidgets';
import { measureVideoDuration, type VideoStudioController } from './useVideoStudioController';
import { saveLocalUploadHistoryItems } from '../../../services/localUploadHistoryService';

export const VideoStudioMobile: React.FC<{ ctx: VideoStudioController }> = ({ ctx }) => {
  const {
    feature,
    onNavigateToFeature,
    onNavigateView,
    notify,
    rawQueueStats,
    queueStats,
    queueLimits,
    isMotion,
    keyframe,
    setKeyframe,
    motionVideo,
    setMotionVideo,
    motionDurationSec,
    setMotionDurationSec,
    prompt,
    setPrompt,
    videoModel,
    setVideoModel,
    motionModel,
    setMotionModel,
    resolution,
    setResolution,
    duration,
    setDuration,
    aspectRatio,
    setAspectRatio,
    speedUi,
    setSpeedUi,
    serverUi,
    setServerUi,
    settingsOpen,
    setSettingsOpen,
    workspaceTab,
    setWorkspaceTab,
    mobileSubTab,
    setMobileSubTab,
    panelCollapsed,
    setPanelCollapsed,
    isDirecting,
    setIsDirecting,
    isSubmitting,
    setIsSubmitting,
    userBalance,
    setUserBalance,
    userId,
    setUserId,
    videoJobs,
    setVideoJobs,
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
    videoTemplates,
    setVideoTemplates,
    videoTemplatesTotal,
    setVideoTemplatesTotal,
    videoTemplatesPage,
    setVideoTemplatesPage,
    videoTemplatesLoading,
    setVideoTemplatesLoading,
    videoTemplatesLoadingMore,
    setVideoTemplatesLoadingMore,
    tplSearch,
    setTplSearch,
    tplModel,
    setTplModel,
    tplSort,
    setTplSort,
    tplSeed,
    activeTemplateModal,
    setActiveTemplateModal,
    runtimeModels,
    setRuntimeModels,
    pricingEntries,
    setPricingEntries,
    overrides,
    setOverrides,
    providerConfig,
    setProviderConfig,
    discountConfig,
    setDiscountConfig,
    nowMs,
    setNowMs,
    keyframeInputRef,
    motionVideoInputRef,
    promptInputRef,
    insertReferenceTag,
    loadJobs,
    handleLoadMoreTemplates,
    costBreakdown,
    originalCost,
    discountActive,
    estimatedCost,
    liveVideoSpecs,
    activeVideoSpec,
    availableResolutions,
    availableDurations,
    availableAspectRatios,
    availableServers,
    availableSpeeds,
    liveVideoModelOptions,
    handleAiDirector,
    handleRender,
  } = ctx;

  return (
    <div className="w-full">
      <input
        ref={keyframeInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          const r = new FileReader();
          r.onload = () => {
            const dataUrl = String(r.result || '');
            setKeyframe(dataUrl);
            if (dataUrl) {
              void saveLocalUploadHistoryItems([{ url: dataUrl, label: f.name || 'Ảnh Keyframe' }]);
            }
          };
          r.readAsDataURL(f);
        }}
      />
      <input
        ref={motionVideoInputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          const r = new FileReader();
          r.onload = async () => {
            const dataUrl = String(r.result || '');
            const sec = await measureVideoDuration(dataUrl);
            setMotionDurationSec(sec);
            setMotionVideo(dataUrl);
            if (sec < 3 || sec > 30) {
              notify(`Video dài ${sec}s — Motion Control yêu cầu video từ 3 đến 30 giây.`, 'warning');
            }
          };
          r.readAsDataURL(f);
        }}
      />

      {/* ==================== MOBILE SUB-TAB BAR ==================== */}
      <div className="lg:hidden bg-[var(--pv-surface)] border-b border-[var(--pv-border)] px-3 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setMobileSubTab('config')}
            className={`pb-1.5 text-xs font-bold border-b-2 transition-colors ${
              mobileSubTab === 'config'
                ? 'border-[#0ea5ad] text-[var(--pv-text)]'
                : 'border-transparent text-[var(--pv-muted)]'
            }`}
          >
            Cấu hình
          </button>
          <button
            type="button"
            onClick={() => setMobileSubTab('results')}
            className={`pb-1.5 text-xs font-bold border-b-2 transition-colors ${
              mobileSubTab === 'results'
                ? 'border-[#0ea5ad] text-[var(--pv-text)]'
                : 'border-transparent text-[var(--pv-muted)]'
            }`}
          >
            Kết quả
          </button>
        </div>

        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event('pv10:open-guide-video'))}
          className="px-3 py-1 rounded-full bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)] text-[11px] font-bold flex items-center gap-1"
        >
          <PvIcon name="play" previewId="preview10" size={11} />
          <span>Xem cách làm</span>
        </button>
      </div>

      <div className="tst-studio-layout">
        {/* ==================== LEFT CONFIGURATION PANEL (exact ImageStudio 1:1) ==================== */}
        <aside
          className={`tst-config-aside ${
            mobileSubTab === 'config' ? 'flex' : 'hidden lg:flex'
          } flex-col justify-between relative bg-[#f3f6f9] border-r border-[#cfd9e2] transition-all duration-200 ${
            panelCollapsed ? 'is-collapsed' : ''
          }`}
        >
          <button
            type="button"
            onClick={() => setPanelCollapsed((p) => !p)}
            title="Thu gọn bảng cấu hình"
            className="hidden lg:flex absolute -right-[11px] top-1/2 -translate-y-1/2 z-20 w-5 h-14 rounded-full bg-[#fcfdfe] border border-[#cfd9e2] items-center justify-center text-xs font-bold text-[#4e687b] hover:text-[#263043]"
          >
            «
          </button>

          <div className="p-4 lg:p-6 flex flex-col gap-4 overflow-y-auto flex-1 relative">
            <div className="hidden sm:block pointer-events-none absolute left-3 top-[74px] bottom-0 w-px bg-[#b8c6d2]" />

            {/* Header + Reset */}
            <div className="flex items-center justify-between gap-2 shrink-0">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#4e687b]">
                Cấu hình tạo video
              </span>

              <button
                type="button"
                onClick={() => {
                  setPrompt('');
                  setKeyframe(null);
                  setMotionVideo(null);
                }}
                className="text-xs text-[#4e687b] hover:text-[#263043] flex items-center gap-1 shrink-0"
              >
                <span>↺</span>
                <span>Đặt lại</span>
              </button>
            </div>

            {/* Numbered Timeline Steps */}
            <div className="flex flex-col gap-3.5">
              {/* Step 1: Khung hình bắt đầu */}
              <div data-tour-id="desktop.video.upload" className="relative space-y-2 shrink-0">
                <div className="flex items-center justify-between">
                  <div className="flex items-center">
                    <span className="relative w-5 h-5 mr-2 rounded-full border-[1.5px] border-[#b8c6d2] bg-[#f3f6f9] text-[#4e687b] text-[11px] font-bold flex items-center justify-center shrink-0 before:content-[''] before:hidden sm:before:block before:absolute before:right-full before:mr-[1.5px] before:w-3 before:h-px before:bg-[#b8c6d2]">
                      1
                    </span>
                    <span className="text-sm font-medium text-[#4e687b]">Khung hình bắt đầu</span>
                  </div>
                  <span className="text-xs text-[#8a98a9]">Bắt buộc</span>
                </div>
                <button
                  type="button"
                  onClick={() => keyframeInputRef.current?.click()}
                  className="w-full min-h-[72px] px-4 py-2.5 rounded-2xl bg-[#fcfdfe] border border-dashed border-[#b8c6d2] hover:border-[#22d3ee] flex items-center justify-between gap-3 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    {keyframe ? (
                      <div className="relative w-11 h-11 rounded-lg overflow-hidden border border-[#cfd9e2] shrink-0">
                        <img src={keyframe} alt="Keyframe" className="w-full h-full object-cover" />
                        <span className="absolute bottom-0.5 left-0.5 px-1 rounded bg-black/75 text-[#22d3ee] text-[8px] font-extrabold pv-mono">
                          @image1
                        </span>
                      </div>
                    ) : (
                      <span className="w-10 h-10 rounded-full bg-[var(--pv-panel,#f1f5f9)] flex items-center justify-center text-[#4e687b]">
                        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M10.3 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10l-3.1-3.1a2 2 0 0 0-2.814.014L6 21" />
                          <path d="m14 19.5 3-3 3 3" />
                          <path d="M17 22v-5.5" />
                          <circle cx="9" cy="9" r="2" />
                        </svg>
                      </span>
                    )}
                    <div className="text-left">
                      <div className="text-[13px] font-medium text-[#263043]">
                        {keyframe ? '✓ Đã chọn Ảnh Keyframe' : 'Tải ảnh đầu của video'}
                      </div>
                      <div className="text-[11px] text-[#8a98a9]">AI sẽ tạo chuyển động từ ảnh này</div>
                    </div>
                  </div>
                  <span className="text-xl font-light text-[#4e687b]">+</span>
                </button>
              </div>

              {/* Step 2: Mô tả video */}
              <div data-tour-id="desktop.video.prompt" className="relative flex flex-col gap-2 shrink-0">
                <div className="flex items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center">
                    <span className="relative w-5 h-5 mr-2 rounded-full border-[1.5px] border-[#b8c6d2] bg-[#f3f6f9] text-[#4e687b] text-[11px] font-bold flex items-center justify-center shrink-0 before:content-[''] before:hidden sm:before:block before:absolute before:right-full before:mr-[1.5px] before:w-3 before:h-px before:bg-[#b8c6d2]">
                      2
                    </span>
                    <span className="text-sm font-medium text-[#4e687b]">Mô tả video</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setWorkspaceTab('templates');
                      setMobileSubTab('results');
                    }}
                    className="lg:hidden px-2.5 py-1 rounded-full bg-[var(--pv-accent-soft)] border border-[#0ea5ad]/40 text-[#076f77] text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <PvIcon name="sparkles" previewId="preview10" size={12} />
                    <span>Chọn video mẫu</span>
                  </button>
                </div>
                <PromptMentionEditor
                  value={prompt}
                  onChange={setPrompt}
                  mentions={
                    keyframe
                      ? [{ token: '@image1', label: 'Image 1', kind: 'image', url: keyframe, fileName: 'Khung hình bắt đầu' }]
                      : []
                  }
                  placeholder="Mô tả chuyển động nhân vật, góc máy, hiệu ứng sân khấu (có thể gõ @ hoặc bấm tag bên dưới để tham chiếu)..."
                />
              </div>

              {/* Step 3: Model AI */}
              <div data-tour-id="desktop.video.model" className="relative space-y-2 shrink-0">
                <div className="flex items-center gap-2">
                  <span className="relative w-5 h-5 rounded-full border-[1.5px] border-[#076f77]/55 bg-[#f3f6f9] text-[#076f77] text-[11px] font-bold flex items-center justify-center shrink-0 before:content-[''] before:hidden sm:before:block before:absolute before:right-full before:mr-[1.5px] before:w-3 before:h-px before:bg-[#b8c6d2]">
                    3
                  </span>
                  <span className="text-sm font-medium text-[#4e687b]">Model AI</span>
                  {discountActive && discountConfig ? (
                    <span className="h-6 px-2.5 rounded-full bg-[#fef3c7] border border-[#f0c36b] text-[#92400e] text-[11px] font-bold inline-flex items-center gap-1">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5 shrink-0">
                        <circle cx="12" cy="12" r="9" />
                        <path d="M9 15 15 9" />
                        <circle cx="9.5" cy="9.5" r="0.8" fill="currentColor" />
                        <circle cx="14.5" cy="14.5" r="0.8" fill="currentColor" />
                      </svg>
                      <span>Giảm đến {discountConfig.discountPercent}%</span>
                    </span>
                  ) : (
                    <span className="h-6 px-2.5 rounded-full bg-[#fef3c7] border border-[#f0c36b] text-[#a54b08] text-[11px] font-bold inline-flex items-center">
                      Có Audio
                    </span>
                  )}
                </div>
                <Preview10ModelSelector
                  value={videoModel}
                  options={liveVideoModelOptions}
                  onChange={setVideoModel}
                />
                <div className="grid grid-cols-3 p-1 gap-1 rounded-lg bg-[#dce4ec]">
                  {availableResolutions.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setResolution(r)}
                      className={`py-1.5 rounded-md text-xs font-semibold transition-colors ${
                        resolution === r ? 'bg-[#d6f0f3] text-[#263043]' : 'text-[#4e687b] hover:text-[#263043]'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>

              {/* Step 4: Tỷ lệ & Thời lượng */}
              <div className="relative space-y-2 shrink-0">
                <div className="flex items-center">
                  <span className="relative w-5 h-5 mr-2 rounded-full border-[1.5px] border-[#076f77]/55 bg-[#f3f6f9] text-[#076f77] text-[11px] font-bold flex items-center justify-center shrink-0 before:content-[''] before:hidden sm:before:block before:absolute before:right-full before:mr-[1.5px] before:w-3 before:h-px before:bg-[#b8c6d2]">
                    4
                  </span>
                  <span className="text-sm font-medium text-[#4e687b]">Tỷ lệ &amp; Thời lượng</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex flex-wrap p-1 gap-1 rounded-lg bg-[#dce4ec]">
                    {availableAspectRatios.slice(0, 4).map((ar) => (
                      <button
                        key={ar}
                        type="button"
                        onClick={() => setAspectRatio(ar)}
                        className={`flex-1 min-w-[38px] py-1.5 rounded-md text-xs font-semibold ${
                          aspectRatio === ar ? 'bg-[#d6f0f3] text-[#263043]' : 'text-[#4e687b]'
                        }`}
                      >
                        {ar}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap p-1 gap-1 rounded-lg bg-[#dce4ec]">
                    {availableDurations.slice(0, 4).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setDuration(d)}
                        className={`flex-1 min-w-[36px] py-1.5 rounded-md text-xs font-semibold ${
                          duration === d ? 'bg-[#d6f0f3] text-[#263043]' : 'text-[#4e687b]'
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Tùy chỉnh thêm */}
              <div className="border-t border-[#cfd9e2] pt-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setSettingsOpen((p) => !p)}
                  className="w-full flex items-center justify-between text-[13px] font-medium text-[#263043]"
                >
                  <span className="flex items-center gap-2">
                    <PvIcon name="settings" previewId="preview10" size={15} className="text-[#4e687b]" />
                    <span>Tùy chỉnh thêm</span>
                  </span>
                  <PvIcon name="chevronDown" previewId="preview10" size={15} className={settingsOpen ? 'rotate-180 transition-transform' : 'transition-transform'} />
                </button>
                {settingsOpen && (
                  <div className="grid grid-cols-2 gap-2.5 pt-2.5">
                    <Preview10Select
                      label="Máy chủ"
                      value={serverUi}
                      placement="up"
                      onChange={setServerUi}
                      options={availableServers.map((sv) => ({
                        value: sv,
                        label: sv,
                        badge: sv === 'VIP 2' ? 'Ổn định' : sv === 'FAST' ? 'Nhanh' : undefined,
                      }))}
                    />
                    <Preview10Select
                      label="Tốc độ"
                      value={speedUi}
                      placement="up"
                      onChange={(val) => setSpeedUi(val as any)}
                      options={availableSpeeds.map((sp) => ({
                        value: sp,
                        label: sp,
                        badge: sp === 'Nhanh' ? 'Ưu tiên' : 'Rẻ hơn',
                      }))}
                    />
                  </div>
                )}
              </div>
            </div>
          </div>

          <div data-tour-id="desktop.video.generate" className="sticky bottom-[61px] lg:static z-20 p-4 lg:px-5 lg:py-3 border-t border-[#cfd9e2] bg-[#f3f6f9] space-y-2">
            {discountActive && discountConfig && originalCost > estimatedCost && (
              <Preview10DiscountSummaryCard
                label="Giá tạo video"
                title={formatFeatureDiscountTitle(feature.name?.vi)}
                discountPercent={discountConfig.discountPercent}
                originalCost={originalCost}
                finalCost={estimatedCost}
                endTime={discountConfig.endTime}
                nowMs={nowMs}
              />
            )}

            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => void handleRender()}
              className="tst-btn-cyan-rect tst-cta-route w-full h-12 text-sm font-bold text-[#04212A] disabled:opacity-60 flex items-center justify-center gap-2"
            >
              <PvIcon name="video" previewId="preview10" size={18} />
              <span>{isSubmitting ? 'Đang gửi lệnh tạo video...' : 'Tạo video'}</span>
              {!isSubmitting && (
                <span className="px-2.5 py-0.5 rounded-full bg-white/40 text-xs font-semibold text-[#04212A]">
                  {estimatedCost} Vcoin
                </span>
              )}
            </button>
          </div>
        </aside>

        {/* ==================== RIGHT WORKSPACE AREA (exact ImageStudio 1:1) ==================== */}
        <section className={`${mobileSubTab === 'results' ? 'flex' : 'hidden lg:flex'} flex-1 min-w-0 min-h-0 overflow-y-auto flex-col p-4 lg:p-6 gap-4 bg-[#e5ebf1]`}>
          {panelCollapsed && (
            <button
              type="button"
              onClick={() => setPanelCollapsed(false)}
              className="hidden lg:inline-flex self-start px-3 py-1.5 rounded-xl bg-[#fcfdfe] border border-[#cfd9e2] text-xs font-semibold text-[#263043]"
            >
              » Mở bảng cấu hình
            </button>
          )}

          {(() => {
            const completedJobs = videoJobs.filter((j) => j.status === 'completed' || (!j.status && Boolean(j.url)));
            const processingJobs = videoJobs.filter((j) => j.status === 'queued' || j.status === 'processing');
            const failedJobs = videoJobs.filter((j) => j.status === 'failed');
            const visibleJobs =
              statusFilter === 'completed'
                ? completedJobs
                : statusFilter === 'processing'
                  ? processingJobs
                  : statusFilter === 'failed'
                    ? failedJobs
                    : videoJobs;

            const handleBulkDelete = async () => {
              if (!selectedIds.length) return;
              for (const id of selectedIds) {
                const target = videoJobs.find((j) => j.id === id);
                await deleteImageFromStorage(id, userId, target?.url);
              }
              setVideoJobs((prev) => prev.filter((j) => !selectedIds.includes(j.id)));
              setSelectedIds([]);
              setSelectMode(false);
              notify(`Đã xóa ${selectedIds.length} video đã chọn.`, 'info');
            };

            const gridStyle: React.CSSProperties = {
              gridTemplateColumns: `repeat(${Math.max(1, Math.min(6, gridCols))}, minmax(0, 1fr))`,
            };

            return (
              <>
                {/* Single-Row Top Toolbar (matching tramsangtao.com) */}
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  {workspaceTab === 'templates' && (
                    <div className="lg:hidden w-full flex items-center justify-between gap-2 pb-1">
                      <span className="text-sm font-extrabold text-[var(--pv-text)]">Chọn video mẫu</span>
                      <button
                        type="button"
                        onClick={() => {
                          setWorkspaceTab('results');
                          setMobileSubTab('config');
                        }}
                        className="px-3 py-1 rounded-full border border-[var(--pv-border)] bg-[var(--pv-surface)] text-xs font-bold text-[var(--pv-text)]"
                      >
                        ← Quay lại Cấu hình
                      </button>
                    </div>
                  )}
                  <div className={`${workspaceTab === 'templates' ? 'hidden lg:flex' : 'flex'} flex-wrap items-center gap-2.5`}>
                    <div className="inline-flex p-0.5 gap-0.5 rounded-full bg-[#fcfdfe] border border-[#cfd9e2] shrink-0">
                      {[
                        { id: 'templates' as const, label: 'Xem mẫu' },
                        { id: 'results' as const, label: 'Kết quả' },
                        { id: 'uploads' as const, label: 'Tải lên' },
                      ].map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setWorkspaceTab(tab.id)}
                          className={`${
                            tab.id === 'templates' ? 'hidden lg:inline-flex' : 'inline-flex'
                          } px-3.5 py-[3px] rounded-full text-[13px] font-semibold transition-colors items-center gap-2 whitespace-nowrap ${
                            workspaceTab === tab.id
                              ? 'tst-selected-soft'
                              : 'text-[#4e687b] hover:text-[#263043] border border-transparent'
                          }`}
                        >
                          {workspaceTab === tab.id && <span className="tst-active-dot" />}
                          <span>{tab.label}</span>
                        </button>
                      ))}
                    </div>

                    {workspaceTab === 'results' && (
                      <div className="inline-flex flex-wrap items-center p-0.5 gap-0.5 rounded-full bg-[#f3f6f9] border border-[#cfd9e2]">
                        {[
                          { id: 'all' as const, label: 'Tất cả', count: videoJobs.length },
                          { id: 'completed' as const, label: 'Hoàn thành', count: completedJobs.length },
                          { id: 'processing' as const, label: 'Đang xử lý', count: Math.max(processingJobs.length, queueStats.myVideoProcessing) },
                          { id: 'failed' as const, label: 'Lỗi', count: failedJobs.length },
                        ].map((st) => {
                          const active = statusFilter === st.id;
                          return (
                            <button
                              key={st.id}
                              type="button"
                              onClick={() => setStatusFilter(st.id)}
                              className={`px-2.5 py-[3px] rounded-full text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                                active ? 'bg-[#d6f0f3] text-[#076f77]' : 'text-[#4e687b] hover:text-[#263043]'
                              }`}
                            >
                              <span>{st.label}</span>
                              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white/70 font-semibold">{st.count}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 ml-auto">
                    {workspaceTab === 'templates' ? (
                      <>
                        <div className="relative">
                          <input
                            type="text"
                            value={tplSearch}
                            onChange={(e) => setTplSearch(e.target.value)}
                            placeholder="Tìm prompt..."
                            className="h-[30px] w-40 sm:w-48 px-3 rounded-full border border-[#cfd9e2] bg-[#fcfdfe] text-xs text-[#263043] outline-none focus:border-[#0ea5ad]"
                          />
                        </div>
                        <Preview10Select
                          value={tplModel}
                          onChange={setTplModel}
                          className="min-w-[125px]"
                          options={[
                            { value: 'all', label: 'Tất cả Model' },
                            { value: 'seedance-2.0', label: 'Seedance 2.0' },
                            { value: 'kling-3.0-omni', label: 'Kling 3.0 Omni' },
                            { value: 'kling-2.6', label: 'Kling 2.6' },
                            { value: 'grok-i2v', label: 'Grok Video' },
                          ]}
                        />
                        <Preview10Select
                          value={tplSort}
                          onChange={(v) => setTplSort(v as 'random' | 'newest')}
                          className="min-w-[105px]"
                          options={[
                            { value: 'random', label: 'Ngẫu nhiên' },
                            { value: 'newest', label: 'Mới nhất' },
                          ]}
                        />
                        <span className="text-xs font-bold pv-mono text-[#4e687b] px-1">
                          {videoTemplatesTotal.toLocaleString('vi-VN')} mẫu
                        </span>
                      </>
                    ) : (
                      <>
                        {workspaceTab === 'results' && selectMode && selectedIds.length > 0 && (
                          <button
                            type="button"
                            onClick={() => void handleBulkDelete()}
                            className="h-[30px] px-3 rounded-full bg-[#fef2f2] border border-[#fecaca] text-xs font-semibold text-[#dc2626] hover:bg-[#fee2e2]"
                          >
                            Xóa ({selectedIds.length})
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setWorkspaceTab('results');
                            setSelectMode((p) => !p);
                            setSelectedIds([]);
                          }}
                          className={`h-[30px] px-3 rounded-full border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap ${
                            selectMode
                              ? 'bg-[#d6f0f3] border-[#076f77]/40 text-[#076f77]'
                              : 'bg-[#f3f6f9] border-[#cfd9e2] text-[#4e687b] hover:text-[#263043]'
                          }`}
                        >
                          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
                            <path d="M14 4.1 12 6" />
                            <path d="m5.1 8-2.9-.8" />
                            <path d="m6 12-1.9 2" />
                            <path d="M7.2 2.2 8 5.1" />
                            <path d="M9.037 9.69a.498.498 0 0 1 .653-.653l11 4.5a.5.5 0 0 1-.074.949l-4.349 1.041a1 1 0 0 0-.74.739l-1.04 4.35a.5.5 0 0 1-.95.074z" />
                          </svg>
                          <span>{selectMode ? 'Hủy chọn' : 'Chọn'}</span>
                        </button>
                        <div className="hidden md:flex items-center gap-2 h-[30px] px-3 rounded-full bg-[#f3f6f9] border border-[#cfd9e2]">
                          <PvIcon name="grid" previewId="preview10" size={14} className="text-[#4e687b]" />
                          <input
                            type="range"
                            min={2}
                            max={6}
                            value={gridCols}
                            onChange={(e) => setGridCols(Number(e.target.value))}
                            aria-label="Kích thước lưới"
                            className="w-20 h-1 accent-[#22D3EE] cursor-pointer"
                          />
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-[#4e687b]"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {workspaceTab === 'templates' ? (
                  videoTemplatesLoading ? (
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                      {Array.from({ length: 10 }).map((_, i) => (
                        <div key={i} className="aspect-[3/4] rounded-2xl bg-[#e2e8f0]/60 animate-pulse" />
                      ))}
                    </div>
                  ) : videoTemplates.length === 0 ? (
                    <div className="rounded-2xl border border-[#cfd9e2] bg-[#fcfdfe] p-10 text-center space-y-2">
                      <div className="text-sm font-bold text-[#263043]">Không tìm thấy mẫu video phù hợp</div>
                      <p className="text-xs text-[#4e687b]">Thử từ khóa khác hoặc chọn Tất cả Model.</p>
                    </div>
                  ) : (
                    <div className="space-y-5">
                      <div className="columns-2 sm:columns-3 lg:columns-4 xl:columns-5 gap-3 space-y-3">
                        {videoTemplates.map((tpl) => {
                          const aspectCls =
                            tpl.ratio === '9:16'
                              ? 'aspect-[9/16]'
                              : tpl.ratio === '16:9'
                                ? 'aspect-video'
                                : tpl.ratio === '1:1'
                                  ? 'aspect-square'
                                  : 'aspect-[3/4]';
                          return (
                            <div
                              key={tpl.id}
                              role="button"
                              tabIndex={0}
                              onClick={() => setActiveTemplateModal(tpl)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  setActiveTemplateModal(tpl);
                                }
                              }}
                              className={`group relative w-full break-inside-avoid rounded-2xl overflow-hidden bg-[#0f172a] border border-[#cfd9e2] hover:border-[#22d3ee] transition-all cursor-pointer block ${aspectCls}`}
                            >
                              <video
                                src={tpl.output_url}
                                muted
                                loop
                                playsInline
                                preload="metadata"
                                onMouseEnter={(e) => {
                                  void e.currentTarget.play().catch(() => {});
                                }}
                                onMouseLeave={(e) => {
                                  e.currentTarget.pause();
                                  e.currentTarget.currentTime = 0;
                                }}
                                className="w-full h-full object-cover"
                              />
                              <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/45 via-transparent to-black/55" />
                              <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-[#22d3ee] text-[#04212a] text-[10px] font-extrabold uppercase tracking-wide shadow">
                                {tpl.model_label || tpl.model || 'Video AI'}
                              </span>
                              <span className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-black/55 backdrop-blur-md text-white flex items-center justify-center text-[10px]">
                                ▶
                              </span>
                              <div className="absolute inset-x-2.5 bottom-2.5 opacity-0 group-hover:opacity-100 transition-opacity">
                                <button
                                  type="button"
                                  onClick={async (e) => {
                                    e.stopPropagation();
                                    let resolvedPrompt = tpl.prompt_text || tpl.description || tpl.title || '';
                                    let resolvedRatio = tpl.ratio || '';
                                    try {
                                      const res = await fetch(`/api/video-templates?id=${encodeURIComponent(String(tpl.id))}`);
                                      if (res.ok) {
                                        const detail = await res.json();
                                        resolvedPrompt = detail?.prompt_text || detail?.description || resolvedPrompt;
                                        resolvedRatio = detail?.ratio || resolvedRatio;
                                      }
                                    } catch {
                                      // fallback to list item text
                                    }
                                    if (resolvedPrompt) setPrompt(resolvedPrompt);
                                    if (resolvedRatio && ['9:16', '16:9', '1:1', '3:4', '4:3'].includes(resolvedRatio)) {
                                      setAspectRatio(resolvedRatio);
                                    }
                                    setMobileSubTab('config');
                                    notify('Đã áp dụng kịch bản mẫu vào studio!', 'success');
                                  }}
                                  className="w-full h-9 rounded-full bg-[#22d3ee] hover:bg-[#06b6d4] text-[#04212a] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-lg cursor-pointer"
                                >
                                  <span>✓</span>
                                  <span>Sử dụng</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {videoTemplates.length < videoTemplatesTotal && (
                        <div className="flex justify-center pt-1">
                          <button
                            type="button"
                            disabled={videoTemplatesLoadingMore}
                            onClick={() => void handleLoadMoreTemplates()}
                            className="px-6 py-2.5 rounded-full bg-[#d6f0f3] hover:bg-[#bae6fd] text-[#076f77] text-xs font-extrabold transition cursor-pointer disabled:opacity-50"
                          >
                            {videoTemplatesLoadingMore ? 'Đang tải...' : 'Tải thêm 20 mẫu'}
                          </button>
                        </div>
                      )}
                    </div>
                  )
                ) : workspaceTab === 'uploads' ? (
                  <Preview10UploadedAssetsGrid
                    gridCols={gridCols}
                    onUploadClick={() => keyframeInputRef.current?.click()}
                    items={[
                      ...(keyframe
                        ? [{ id: 'kf-current', url: keyframe, label: 'Ảnh Keyframe', kind: 'image' as const, timestamp: Date.now() }]
                        : []),
                      ...(isMotion && motionVideo
                        ? [{ id: 'mv-current', url: motionVideo, label: 'Video mẫu', kind: 'video' as const, timestamp: Date.now() }]
                        : []),
                    ]}
                    onUse={(item) => {
                      if (item.kind === 'video') setMotionVideo(item.url);
                      else setKeyframe(item.url);
                      setMobileSubTab('config');
                      notify('Đã chọn tệp vào bảng cấu hình!', 'success');
                    }}
                  />
                ) : visibleJobs.length > 0 ? (
                  <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-5">
                    {groupItemsByDate(visibleJobs).map((grp) => (
                      <div key={grp.label} className="space-y-2.5">
                        <div className="flex items-center gap-2.5 text-[11px] font-bold tracking-wider text-[#4e687b] uppercase">
                          <span>{grp.label}</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#fcfdfe] border border-[#cfd9e2]">
                            {grp.items.length}
                          </span>
                          <div className="flex-1 h-px bg-[#cfd9e2]" />
                        </div>

                        <div className="grid gap-4" style={gridStyle}>
                          {grp.items.map((job) => {
                            const isProcessing = job.status === 'queued' || job.status === 'processing';
                            const isFailed = job.status === 'failed';
                            const isSelected = selectedIds.includes(job.id);

                            if (isProcessing) {
                              return (
                                <Preview10ProcessingJobCard
                                  key={job.id}
                                  job={job}
                                  aspectClass="aspect-square"
                                  onCancel={(id) => {
                                    void cancelGenerationJob(id).then(() => {
                                      notify('Đã hủy job tạo video.', 'info');
                                      void loadJobs();
                                    });
                                  }}
                                />
                              );
                            }

                            return (
                              <div
                                key={job.id}
                                onClick={() => {
                                  if (selectMode) {
                                    setSelectedIds((prev) =>
                                      prev.includes(job.id) ? prev.filter((x) => x !== job.id) : [...prev, job.id]
                                    );
                                  } else {
                                    setDetailJob(job);
                                  }
                                }}
                                className={`rounded-2xl bg-[#fcfdfe] border overflow-hidden flex flex-col transition-all cursor-pointer ${
                                  isSelected ? 'border-[#076f77] ring-2 ring-[#22D3EE]/40' : 'border-[#cfd9e2]'
                                }`}
                              >
                                <div className="relative aspect-square bg-[#0f172a] flex items-center justify-center overflow-hidden">
                                  {job.url ? (
                                    <>
                                      <Preview10ResilientMedia
                                        url={job.url}
                                        isVideo
                                        timestamp={job.timestamp}
                                        className="w-full h-full object-cover pointer-events-none"
                                      />
                                      <span
                                        className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/15"
                                        aria-hidden="true"
                                      >
                                        <span className="w-10 h-10 rounded-full bg-black/55 border border-white/25 backdrop-blur-sm flex items-center justify-center shadow-lg">
                                          <svg width="16" height="16" viewBox="0 0 24 24" fill="#ffffff" className="ml-0.5">
                                            <polygon points="6 4 20 12 6 20 6 4" />
                                          </svg>
                                        </span>
                                      </span>
                                    </>
                                  ) : (
                                    <div className="flex flex-col items-center gap-2 text-[#fca5a5] p-4 text-center">
                                      <span className="text-xs font-bold">Lỗi tạo video</span>
                                      <span className="text-[11px] opacity-80 line-clamp-3">{job.error || 'Không thể xử lý yêu cầu.'}</span>
                                    </div>
                                  )}

                                  {selectMode && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setSelectedIds((prev) =>
                                          prev.includes(job.id) ? prev.filter((x) => x !== job.id) : [...prev, job.id]
                                        )
                                      }
                                      className={`absolute top-2.5 left-2.5 w-6 h-6 rounded-full border flex items-center justify-center text-xs font-bold ${
                                        isSelected
                                          ? 'bg-[#076f77] border-[#076f77] text-white'
                                          : 'bg-white/85 border-[#cfd9e2] text-[#263043]'
                                      }`}
                                    >
                                      {isSelected ? '✓' : ''}
                                    </button>
                                  )}
                                </div>

                                <div className="p-3 flex items-center justify-between gap-2 border-t border-[#cfd9e2] bg-[#fcfdfe]">
                                  <div className="min-w-0">
                                    <div className="text-xs font-semibold text-[#263043] truncate">
                                      {job.prompt || 'AI Video'}
                                    </div>
                                    <div className="text-[10px] text-[#8a98a9]">
                                      {new Date(job.timestamp).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                                      {job.engine ? ` · ${job.engine}` : ''}
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0">
                                    {job.url && (
                                      <a
                                        href={job.url}
                                        download={`video-${job.id}.mp4`}
                                        target="_blank"
                                        rel="noreferrer"
                                        title="Tải xuống"
                                        className="w-7 h-7 rounded-lg border border-[#cfd9e2] bg-[#f3f6f9] hover:bg-[#d6f0f3] text-[#4e687b] hover:text-[#076f77] flex items-center justify-center"
                                      >
                                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                                      </a>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        void deleteImageFromStorage(job.id, userId, job.url).then(() => {
                                          setVideoJobs((prev) => prev.filter((x) => x.id !== job.id));
                                          notify(isFailed ? 'Đã xóa job lỗi.' : 'Đã xóa video.', 'info');
                                        });
                                      }}
                                      title="Xóa"
                                      className="w-7 h-7 rounded-lg border border-[#cfd9e2] bg-[#f3f6f9] hover:bg-[#fef2f2] text-[#4e687b] hover:text-[#dc2626] flex items-center justify-center text-xs"
                                    >
                                      ×
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex-1 min-h-[340px] flex flex-col items-center justify-center text-center p-6">
                    <div className="w-20 h-20 rounded-full bg-[#d6f0f3] border border-[#076f77]/30 text-[#076f77] flex items-center justify-center mb-5">
                      <PvIcon name="video" previewId="preview10" size={36} />
                    </div>
                    <h3 className="pv-display text-base font-semibold text-[#263043] mb-2">Chưa có video nào</h3>
                    <p className="text-sm text-[#4e687b]">
                      Tải ảnh Keyframe và mô tả chuyển động ở bên trái rồi bấm Tạo video.
                    </p>
                    <div className="w-[384px] max-w-full px-3.5 py-3 mt-6 rounded-xl border border-dashed border-[#b8c6d2] bg-[#d6f0f3]/40 text-left space-y-1.5">
                      <div className="text-[13.5px] font-bold text-[#263043]">Mới dùng? Xem 1 phút</div>
                      <p className="text-[12.5px] leading-5 text-[#4e687b]">
                        Dùng Đạo diễn Claude AI để tự động viết kịch bản quay phim chuyên nghiệp.
                      </p>
                      <div className="flex items-center gap-4 pt-1 text-xs">
                        <button
                          type="button"
                          onClick={() => window.dispatchEvent(new Event('pv10:open-guide-video'))}
                          className="font-semibold text-[#076f77] hover:underline flex items-center gap-1"
                        >
                          <PvIcon name="play" previewId="preview10" size={12} />
                          <span>Xem video · 1:11</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </>
            );
          })()}
        </section>
      </div>

      <Preview10ResultDetailModal
        job={detailJob}
        onClose={() => setDetailJob(null)}
        onRegenerate={(job) => {
          const p = job.userPrompt || job.prompt || '';
          if (p) setPrompt(p);
          notify('Đã nạp lại prompt để bạn tạo lại video.', 'info');
        }}
        onDelete={async (job) => {
          await deleteImageFromStorage(job.id, userId, job.url).catch(() => {});
          setVideoJobs((prev) => prev.filter((x) => x.id !== job.id));
          notify('Đã xóa video.', 'info');
        }}
      />

      <Preview10VideoTemplateModal
        template={activeTemplateModal}
        onClose={() => setActiveTemplateModal(null)}
        onUseTemplate={(tpl) => {
          const nextPrompt = tpl.prompt_text || tpl.description || tpl.title || '';
          if (nextPrompt) setPrompt(nextPrompt);
          if (tpl.ratio && ['9:16', '16:9', '1:1', '3:4', '4:3'].includes(tpl.ratio)) {
            setAspectRatio(tpl.ratio);
          }
          setMobileSubTab('config');
          notify('Đã áp dụng kịch bản mẫu vào studio!', 'success');
        }}
      />
    </div>
  );
};
