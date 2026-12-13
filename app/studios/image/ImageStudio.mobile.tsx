// Giao diện Điện thoại (Mobile) độc lập cho ImageStudio. Chỉnh sửa file này không ảnh hưởng giao diện Máy tính.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNotification } from '../../../components/NotificationSystem';
import {
  getGenerationDiscountConfig,
  getGenerationGuideImages,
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
  setActiveQueueProvider,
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
import { downloadAssetToBrowser } from '../../../services/downloadService';
import {
  applyServerAvailabilityToRuntimeModels,
  fetchTstModels,
  fetchTstPricing,
  getCompatibleGenerationResolutions,
  getCompatibleGenerationServers,
  getCompatibleGenerationSpeeds,
  getGenerationAspectRatios,
  getGenerationCostBreakdown,
  getGenerationModelId,
  getVertexEditResolutionCostMap,
  getVertexEditToolCostBreakdown,
  resolveGenerationSelection,
  sanitizePricingEntriesWithRuntimeModels,
  tstServerToUi,
  uiServerToTst,
  uiSpeedToTst,
  type AuditionPricingOverride,
  type TstGenerationTier,
  type TstPricingEntry,
  type TstRuntimeModel,
} from '../../../services/tstCatalog';
import {
  getAuditionProviderPricing,
  GPTI2_SERVER_ID,
  GPTI2_SERVER_LABEL,
  resolveProviderForModel,
} from '../../../services/providerCatalog';
import {
  canonicalGenerationModelId,
  getAllowedModelsForFeature,
  getImageProviderRouteKey,
  type GenerationProviderRouteKey,
} from '../../../shared/providerRouting';
import type { GeneratedImage, GenerationDiscountConfig } from '../../../types';
import {
  buildAuditionKoreaMmoStylePrompt,
  DEFAULT_IMAGE_NEGATIVE_PROMPT,
  GPT_IMAGE_25_REFERENCE_LOCK_PROMPT,
} from '../../../shared/imagePromptDefaults';
import {
  analyzeCharacterAppearanceProfile,
  calculateAspectRatioString,
  loadImageWithTimeout,
} from '../../../utils/imageProcessor';
import type {
  CharacterReferenceGroup,
  ImageEditRecipePayload,
  ImageGenerateRecipePayload,
} from '../../../shared/queueRecipes';
import { DIRECT_IMAGE_EDIT_QUEUE_KIND } from '../../../shared/queueKinds';
import { runDirectImageEdit } from '../../../services/directImageEditService';
import { Preview10ResultDetailModal } from '../../components/ResultDetailModal';
import { buildEnhancedVertexEditInstruction } from '../../../services/characterImageAssistService';
import { caulenhauClient, supabase } from '../../../services/supabaseClient';
import {
  CAULENHAU_SAMPLE_CATEGORIES,
  consumeStashedPromptForGenerator,
  type CaulenhauSampleCategoryId,
  type CaulenhauSamplePrompt,
  fetchCaulenhauSamples,
  PROMPT_LIBRARY_APPLY_EVENT,
  trackPromptLibrarySampleUse,
} from '../../../shared/caulenhauSamples';
import { Feature, ViewId } from '../../../types';
import { PvIcon } from '../../../preview/shared/PreviewIcons';
import { PromptMentionEditor, type PromptMentionItem } from '../../components/PromptMentionEditor';
import { Preview10ModelSelector, type Preview10ModelOption } from '../../components/ModelSelector';
import { Preview10Select } from '../../components/Select';
import { Preview10ModalPortal } from '../../components/ModalPortal';
import {
  formatFeatureDiscountTitle,
  Preview10DiscountSummaryCard,
  Preview10InsufficientBalanceBanner,
  Preview10ProcessingJobCard,
  Preview10ResilientMedia,
  Preview10UploadedAssetsGrid,
  groupItemsByDate,
} from '../../components/StudioWidgets';
import { Preview10AssetPickerModal, type PickerAssetItem } from '../../components/AssetPickerModal';
import { MODE_LIST, EDIT_MODE_LIST, type ImageStudioController } from './useImageStudioController';

export const ImageStudioMobile: React.FC<{ ctx: ImageStudioController }> = ({ ctx }) => {
  const {
    feature,
    onNavigateToFeature,
    onNavigateView,
    notify,
    activeProvider,
    rawQueueStats,
    queueStats,
    queueLimits,
    activeModeMeta,
    charCount,
    characters,
    setCharacters,
    poseImage,
    setPoseImage,
    showPoseSlot,
    setShowPoseSlot,
    showNameOverlay,
    setShowNameOverlay,
    characterNames,
    setCharacterNames,
    groupTitleName,
    setGroupTitleName,
    activeFilledNameCount,
    workspaceTab,
    setWorkspaceTab,
    mobileSubTab,
    setMobileSubTab,
    panelCollapsed,
    setPanelCollapsed,
    prompt,
    setPrompt,
    aiModel,
    setAiModel,
    resolution,
    setResolution,
    aspectRatio,
    setAspectRatio,
    gptQuality,
    setGptQuality,
    editTier,
    setEditTier,
    speedUi,
    setSpeedUi,
    serverUi,
    setServerUi,
    settingsOpen,
    setSettingsOpen,
    isSubmitting,
    setIsSubmitting,
    latestResultUrl,
    setLatestResultUrl,
    userBalance,
    setUserBalance,
    sampleAssets,
    setSampleAssets,
    runtimeModels,
    setRuntimeModels,
    pricingEntries,
    setPricingEntries,
    auditionPricing,
    setAuditionPricing,
    providerConfig,
    setProviderConfig,
    discountConfig,
    setDiscountConfig,
    nowMs,
    setNowMs,
    fileInputRef,
    uploadTargetRef,
    pickerTarget,
    setPickerTarget,
    sessionOutputAssets,
    setSessionOutputAssets,
    sessionHistoryAssets,
    setSessionHistoryAssets,
    dbJobs,
    setDbJobs,
    statusFilter,
    setStatusFilter,
    gridCols,
    setGridCols,
    selectMode,
    setSelectMode,
    selectedJobIds,
    setSelectedJobIds,
    zoomImageUrl,
    setZoomImageUrl,
    detailJob,
    setDetailJob,
    promptInputRef,
    prevPoseImageRef,
    promptMentions,
    buildStrictPosePrompt,
    insertReferenceTag,
    featureToSampleCategory,
    templateCategoryId,
    setTemplateCategoryId,
    templateSamples,
    setTemplateSamples,
    templatesLoading,
    setTemplatesLoading,
    templatesLoadingMore,
    setTemplatesLoadingMore,
    templatesPage,
    setTemplatesPage,
    templatesHasMore,
    setTemplatesHasMore,
    handleLoadMoreTemplates,
    hasActiveJobs,
    overrides,
    modelId,
    isGptImageTier,
    providerRouteKey,
    selectedProvider,
    isGpti2Selected,
    generationSpeedId,
    generationServerId,
    availableServers,
    availableResolutions,
    availableSpeeds,
    availableRatios,
    gpti2SelectedPricing,
    costBreakdown,
    isEditMode,
    activeEditTier,
    configuredEditModelId,
    configuredEditModelLabel,
    editCostBreakdown,
    editResolutionMap,
    originalCost,
    discountActive,
    estimatedCost,
    discountCountdown,
    IMAGE_MODEL_OPTIONS,
    triggerFilePick,
    handleFileChange,
    handleRender,
  } = ctx;

  return (
    <div className="tst-studio-layout">
      <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleFileChange} />

      {/* ==================== MOBILE SUB-TAB BAR (Cấu hình | Kết quả + Xem cách làm) ==================== */}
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

      {/* ==================== LEFT CONFIGURATION PANEL (Desktop 440px — exact tramsangtao.com/image) ==================== */}
      <aside
        className={`tst-config-aside ${
          mobileSubTab === 'config' ? 'flex' : 'hidden lg:flex'
        } flex-col justify-between relative bg-[#f3f6f9] border-r border-[#cfd9e2] transition-all duration-200 ${
          panelCollapsed ? 'is-collapsed' : ''
        }`}
      >
        {/* Collapse Toggle Handle (20x56px) */}
        <button
          type="button"
          onClick={() => setPanelCollapsed((p) => !p)}
          title="Thu gọn bảng cấu hình"
          className="hidden lg:flex absolute -right-[11px] top-1/2 -translate-y-1/2 z-20 w-5 h-14 rounded-full bg-[#fcfdfe] border border-[#cfd9e2] items-center justify-center text-xs font-bold text-[#4e687b] hover:text-[#263043]"
        >
          «
        </button>

        <div className="p-4 lg:p-6 flex flex-col gap-4 overflow-y-auto flex-1 relative">
          {/* Continuous Vertical Route Spine (x=12px) */}
          <div className="hidden sm:block pointer-events-none absolute left-3 top-[74px] bottom-0 w-px bg-[#b8c6d2]" />

          {/* Mode Switcher: Clean 1-click grid */}
          {(() => {
            const isEditMode = feature.toolType === 'editing';
            return (
              <div data-tour-id="desktop.generation.modes" className="space-y-2 shrink-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#4e687b]">
                    {isEditMode ? 'Công cụ Edit Ảnh' : `Số lượng nhân vật (${charCount} NV)`}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setPrompt('');
                      setPoseImage(null);
                      setShowNameOverlay(false);
                      setCharacterNames(Array.from({ length: isEditMode ? 1 : charCount }, () => ''));
                      setGroupTitleName('');
                      setCharacters(Array.from({ length: isEditMode ? 1 : charCount }, () => ({ gender: 'female', image: null })));
                    }}
                    className="text-xs text-[#4e687b] hover:text-[#263043] flex items-center gap-1 shrink-0"
                  >
                    <span>↺</span>
                    <span>Đặt lại</span>
                  </button>
                </div>

                <div className={`grid ${isEditMode ? 'grid-cols-3' : 'grid-cols-4'} gap-1.5 p-1.5 rounded-2xl bg-[#fcfdfe] border border-[#cfd9e2]`}>
                  {(isEditMode ? EDIT_MODE_LIST : MODE_LIST).map((m) => {
                    const isActive = feature.id === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onNavigateToFeature?.(m.id)}
                        className={`h-8 px-1.5 rounded-xl text-[12px] font-semibold transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                          isActive
                            ? 'tst-selected-soft'
                            : 'text-[#4e687b] hover:text-[#263043] hover:bg-[#f3f6f9] border border-transparent'
                        }`}
                      >
                        {isActive && <span className="tst-active-dot" />}
                        <span>{m.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* Numbered Timeline Steps — Step 1 flex-1 expands cleanly on taller monitors */}
          <div className="flex flex-col gap-3.5">
            {/* Step 1: Nhân vật & Pose (Tramsangtao Style) */}
            <div data-tour-id="desktop.generation.characters" className="relative space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center">
                  <span className="relative w-5 h-5 mr-2 rounded-full border-[1.5px] border-[#b8c6d2] bg-[#f3f6f9] text-[#4e687b] text-[11px] font-bold flex items-center justify-center shrink-0 before:content-[''] before:hidden sm:before:block before:absolute before:right-full before:mr-[1.5px] before:w-2.5 before:h-px before:bg-[#b8c6d2]">
                    1
                  </span>
                  <span className="text-[13px] font-semibold text-[#4e687b]">
                    {feature.toolType === 'editing' ? 'Ảnh gốc cần chỉnh sửa' : 'Ảnh nhân vật'}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  {!isEditMode && feature.id !== 'group_8_gen' && (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={showPoseSlot}
                      onClick={() => {
                        setShowPoseSlot((prev) => {
                          const next = !prev;
                          if (!next) setPoseImage(null);
                          return next;
                        });
                      }}
                      className="inline-flex items-center gap-2 text-xs font-semibold text-[#4e687b] hover:text-[#076f77] cursor-pointer"
                    >
                      <span>Pose mẫu</span>
                      <span
                        className={`relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full transition-colors ${
                          showPoseSlot ? 'bg-[#0ea5ad]' : 'bg-[#cbd5e1] dark:bg-slate-600'
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                            showPoseSlot ? 'translate-x-[15px]' : 'translate-x-[2px]'
                          }`}
                        />
                      </span>
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-start gap-2.5">
                {characters.map((char, idx) => (
                  <div key={idx} className="flex flex-col items-center gap-1.5 w-[84px]">
                    <div
                      onClick={() => setPickerTarget({ kind: 'char', index: idx })}
                      className={`relative w-[84px] h-[84px] rounded-2xl overflow-hidden cursor-pointer transition group flex items-center justify-center ${
                        char.image
                          ? 'border border-[#076f77]/50 bg-[#fcfdfe]'
                          : 'border border-dashed border-[#b8c6d2] hover:border-[#076f77] bg-[#fcfdfe]'
                      }`}
                    >
                      {char.image ? (
                        <>
                          <img src={char.image} alt={`NV ${idx + 1}`} className="w-full h-full object-cover" />
                          <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded-md bg-black/75 text-[#22d3ee] text-[9.5px] font-extrabold pv-mono shadow">
                            @image{idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setCharacters((p) => p.map((c, i) => (i === idx ? { ...c, image: null } : c)));
                            }}
                            className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-black/70 text-white opacity-0 group-hover:opacity-100 flex items-center justify-center transition"
                            aria-label={`Xóa ảnh nhân vật ${idx + 1}`}
                          >
                            <PvIcon name="close" previewId="preview10" size={10} />
                          </button>
                        </>
                      ) : (
                        <div className="flex flex-col items-center gap-1 text-[#4e687b] group-hover:text-[#076f77] transition">
                          <span className="w-9 h-9 rounded-full bg-[var(--pv-panel,#f1f5f9)] flex items-center justify-center">
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M10.3 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10l-3.1-3.1a2 2 0 0 0-2.814.014L6 21" />
                              <path d="m14 19.5 3-3 3 3" />
                              <path d="M17 22v-5.5" />
                              <circle cx="9" cy="9" r="2" />
                            </svg>
                          </span>
                          {charCount > 1 && <span className="text-[10px] font-semibold">NV {idx + 1}</span>}
                        </div>
                      )}
                    </div>

                    {/* Prominent per-slot Gender Segmented Pill (hidden in Edit mode) */}
                    {!isEditMode && (
                    <div
                      className="w-full grid grid-cols-2 p-0.5 rounded-lg bg-[#fcfdfe] border border-[#cfd9e2]"
                      role="group"
                      aria-label={`Chọn giới tính nhân vật ${idx + 1}`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setCharacters((p) =>
                            p.map((c, i) => (i === idx ? { ...c, gender: 'female' } : c))
                          )
                        }
                        className={`py-0.5 rounded-md text-[10px] font-bold flex items-center justify-center gap-0.5 transition-all ${
                          char.gender === 'female'
                            ? 'bg-pink-500/15 text-pink-600 border border-pink-400/50'
                            : 'text-[#4e687b] hover:text-[#263043] border border-transparent'
                        }`}
                      >
                        <span>♀</span>
                        <span>Nữ</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setCharacters((p) =>
                            p.map((c, i) => (i === idx ? { ...c, gender: 'male' } : c))
                          )
                        }
                        className={`py-0.5 rounded-md text-[10px] font-bold flex items-center justify-center gap-0.5 transition-all ${
                          char.gender === 'male'
                            ? 'bg-sky-500/15 text-sky-600 border border-sky-400/50'
                            : 'text-[#4e687b] hover:text-[#263043] border border-transparent'
                        }`}
                      >
                        <span>♂</span>
                        <span>Nam</span>
                      </button>
                    </div>
                    )}
                  </div>
                ))}

                {/* Dedicated Pose Reference Square Slot */}
                {!isEditMode && feature.id !== 'group_8_gen' && (showPoseSlot || Boolean(poseImage)) && (
                  <div className="flex flex-col items-center gap-1.5 w-[84px]">
                    <div
                      onClick={() => setPickerTarget({ kind: 'pose' })}
                      className={`relative w-[84px] h-[84px] rounded-2xl overflow-hidden cursor-pointer transition group flex items-center justify-center ${
                        poseImage
                          ? 'border border-[#076f77]/50 bg-[#fcfdfe]'
                          : 'border border-dashed border-[#b8c6d2] hover:border-[#076f77] bg-[#fcfdfe]'
                      }`}
                    >
                      {poseImage ? (
                        <>
                          <img src={poseImage} alt="Pose mẫu" className="w-full h-full object-cover" />
                          <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded-md bg-black/75 text-[#c4b5fd] text-[9.5px] font-extrabold pv-mono shadow">
                            @posemau
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setPoseImage(null);
                            }}
                            className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-black/70 text-white opacity-0 group-hover:opacity-100 flex items-center justify-center transition"
                            aria-label="Xóa ảnh Pose mẫu"
                          >
                            <PvIcon name="close" previewId="preview10" size={10} />
                          </button>
                        </>
                      ) : (
                        <div className="flex flex-col items-center gap-1 text-[#4e687b] group-hover:text-[#076f77] transition">
                          <span className="w-9 h-9 rounded-full bg-[var(--pv-panel,#f1f5f9)] flex items-center justify-center">
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M10.3 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10l-3.1-3.1a2 2 0 0 0-2.814.014L6 21" />
                              <path d="m14 19.5 3-3 3 3" />
                              <path d="M17 22v-5.5" />
                              <circle cx="9" cy="9" r="2" />
                            </svg>
                          </span>
                          <span className="text-[10px] font-semibold">Pose mẫu</span>
                        </div>
                      )}
                    </div>
                    <span className="text-[10px] text-[#4e687b]">Tùy chọn</span>
                  </div>
                )}
              </div>

              {(isEditMode || (feature.id !== 'group_8_gen' && (showPoseSlot || Boolean(poseImage)))) && (
                <p className="text-[11px] text-[#4e687b] leading-snug">
                  {isEditMode
                    ? 'Tải lên 1 ảnh cần xử lý. Tỷ lệ khung hình được giữ nguyên tự động theo ảnh gốc.'
                    : 'Khi tải lên ảnh Pose mẫu, AI sẽ giữ đúng nhân vật của bạn và tạo ảnh theo dáng đứng, bố cục giống ảnh Pose mẫu.'}
                </p>
              )}
            </div>

            {/* Step 2: Mô tả ảnh */}
            <div data-tour-id="desktop.generation.prompt" className="relative flex flex-col gap-2 shrink-0">
              <div className="flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center">
                  <span className="relative w-5 h-5 mr-2 rounded-full border-[1.5px] border-[#b8c6d2] bg-[#f3f6f9] text-[#4e687b] text-[11px] font-bold flex items-center justify-center shrink-0 before:content-[''] before:hidden sm:before:block before:absolute before:right-full before:mr-[1.5px] before:w-3 before:h-px before:bg-[#b8c6d2]">
                    2
                  </span>
                  <span className="text-sm font-medium text-[#4e687b]">
                    {feature.toolType === 'editing' ? 'Yêu cầu chỉnh sửa' : 'Mô tả ảnh'}
                  </span>
                </div>
                {!isEditMode && (
                  <button
                    type="button"
                    onClick={() => {
                      setWorkspaceTab('templates');
                      setMobileSubTab('results');
                    }}
                    className="lg:hidden px-2.5 py-1 rounded-full bg-[var(--pv-accent-soft)] border border-[#0ea5ad]/40 text-[#076f77] text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <PvIcon name="sparkles" previewId="preview10" size={12} />
                    <span>Chọn ảnh mẫu</span>
                  </button>
                )}
              </div>

              <PromptMentionEditor
                value={prompt}
                onChange={setPrompt}
                mentions={promptMentions}
                maxLength={isGptImageTier ? 50000 : 4000}
                placeholder={
                  feature.toolType === 'editing'
                    ? feature.id === 'magic_editor_pro'
                      ? 'Mô tả chi tiết yêu cầu chỉnh sửa (trang phục, bối cảnh, tóc, phụ kiện...)'
                      : feature.id === 'remove_bg_pro'
                        ? 'Tách nền AI tự động đưa về nền sạch 100% (có thể bỏ trống)...'
                        : 'Làm nét 4K khôi phục khuôn mặt và trang phục (có thể bỏ trống)...'
                    : 'Mô tả ý tưởng hình ảnh của bạn chi tiết ở đây (có thể gõ @ hoặc bấm tag bên dưới để chèn)...'
                }
                extraActions={
                  poseImage && !isEditMode ? (
                    <button
                      type="button"
                      onClick={() => {
                        setPrompt(buildStrictPosePrompt());
                        notify('Đã áp dụng lệnh swap nhân vật vào @posemau', 'success');
                      }}
                      className="px-2 py-0.5 rounded-full bg-[#0ea5ad] text-white text-[10.5px] font-bold hover:bg-[#0891b2] transition cursor-pointer"
                    >
                      ✨ Lệnh Pose chuẩn
                    </button>
                  ) : undefined
                }
              />

              {/* Optional Toggleable "Chèn Tên Vào Ảnh" (hidden by default like Pose mẫu) */}
              {(!isEditMode || feature.id === 'magic_editor_pro') && (
                <div className="rounded-2xl border border-[#cfd9e2] dark:border-white/12 bg-[#f8fbfd] dark:bg-white/[0.03] px-3 py-2.5 space-y-2.5 transition-all">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs font-bold text-[#263043] dark:text-slate-200 truncate">
                        Chèn tên vào ảnh
                      </span>
                      {showNameOverlay && activeFilledNameCount > 0 ? (
                        <span className="px-2 py-0.5 rounded-full bg-[#0ea5ad]/15 border border-[#0ea5ad]/35 text-[#076f77] dark:text-[#67e8f9] text-[10px] font-extrabold pv-mono shrink-0">
                          {activeFilledNameCount} tên
                        </span>
                      ) : (
                        <span className="text-[10.5px] text-[#64748b] dark:text-slate-400 shrink-0">
                          Tùy chọn
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={showNameOverlay}
                      onClick={() => setShowNameOverlay((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4e687b] hover:text-[#076f77] cursor-pointer shrink-0"
                    >
                      <span
                        className={`relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full transition-colors ${
                          showNameOverlay ? 'bg-[#0ea5ad]' : 'bg-[#cbd5e1] dark:bg-slate-600'
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                            showNameOverlay ? 'translate-x-[15px]' : 'translate-x-[2px]'
                          }`}
                        />
                      </span>
                    </button>
                  </div>

                  {showNameOverlay && (
                    <div className="space-y-2 pt-0.5">
                      <div className={`grid gap-2 ${charCount >= 2 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                        {Array.from({ length: Math.max(1, charCount) }).map((_, idx) => {
                          const thumb = characters[idx]?.image;
                          return (
                            <div
                              key={idx}
                              className="flex items-center gap-1.5 h-9 px-2 rounded-xl border border-[#cfd9e2] dark:border-white/15 bg-white dark:bg-[#0f172a]/80 focus-within:border-[#0ea5ad] transition-colors"
                            >
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#0ea5ad]/12 border border-[#0ea5ad]/30 text-[#076f77] dark:text-[#67e8f9] text-[10px] font-extrabold pv-mono shrink-0">
                                {thumb && (
                                  <img
                                    src={thumb}
                                    alt={`Image ${idx + 1}`}
                                    className="w-3.5 h-3.5 rounded-[3px] object-cover"
                                  />
                                )}
                                <span>Image {idx + 1}</span>
                              </span>
                              <input
                                type="text"
                                value={characterNames[idx] || ''}
                                maxLength={40}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setCharacterNames((prev) =>
                                    Array.from({ length: Math.max(1, charCount) }, (__, i) =>
                                      i === idx ? val : prev[i] || ''
                                    )
                                  );
                                }}
                                placeholder={charCount === 1 ? 'VD: Vitur, Audition AI...' : `Tên NV ${idx + 1}...`}
                                className="w-full min-w-0 bg-transparent text-xs text-[#0f172a] dark:text-white placeholder:text-[#94a3b8] outline-none"
                              />
                            </div>
                          );
                        })}
                      </div>

                      {charCount >= 2 && (
                        <div className="flex items-center gap-1.5 h-9 px-2.5 rounded-xl border border-dashed border-[#cfd9e2] dark:border-white/15 bg-white/80 dark:bg-[#0f172a]/60 focus-within:border-[#0ea5ad] transition-colors">
                          <span className="text-[10px] font-bold text-[#64748b] dark:text-slate-400 shrink-0">
                            {charCount === 2 ? 'Tên Couple:' : 'Tên Nhóm:'}
                          </span>
                          <input
                            type="text"
                            value={groupTitleName}
                            maxLength={50}
                            onChange={(e) => setGroupTitleName(e.target.value)}
                            placeholder="Tùy chọn (VD: Toby × Lya, ANCOKO...)"
                            className="w-full min-w-0 bg-transparent text-xs text-[#0f172a] dark:text-white placeholder:text-[#94a3b8] outline-none"
                          />
                        </div>
                      )}

                      <p className="text-[10.5px] text-[#64748b] dark:text-slate-400 leading-snug">
                        {charCount === 1
                          ? 'AI tự động thiết kế tên nghệ thuật hợp tông màu bức ảnh, đặt ở khoảng trống đẹp và không đè lên mặt hay trang phục.'
                          : 'Tên ở mỗi ô sẽ gắn chính xác cạnh nhân vật Image tương ứng, tự động phối màu chữ hợp bối cảnh và không che mặt hay trang phục.'}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {isEditMode ? (
              <>
                {/* Edit Ảnh Step 3: Cấu hình & Độ phân giải (Exact Audition AI EditingTool Parity) */}
                <div className="relative space-y-3">
                  <div className="flex items-center gap-2">
                    <span className="relative w-5 h-5 rounded-full border-[1.5px] border-[#076f77]/55 bg-[#f3f6f9] text-[#076f77] text-[11px] font-bold flex items-center justify-center shrink-0 before:content-[''] before:hidden sm:before:block before:absolute before:right-full before:mr-[1.5px] before:w-2.5 before:h-px before:bg-[#b8c6d2]">
                      3
                    </span>
                    <span className="text-[13px] font-semibold text-[#4e687b]">Cấu hình &amp; Độ phân giải</span>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#4e687b]">
                      Chất lượng &amp; Độ phân giải
                    </span>
                    <div className="grid grid-cols-3 gap-2">
                      {(['1K', '2K', '4K'] as const).map((r) => {
                        const costEntry = editResolutionMap[r];
                        const disabled = !costEntry || costEntry.vcoin < 0;
                        const active = resolution === r;
                        const presetLabel = r === '1K' ? 'Giá rẻ' : r === '2K' ? 'Cân bằng' : 'Nét nhất';
                        return (
                          <button
                            key={r}
                            type="button"
                            disabled={disabled}
                            onClick={() => !disabled && setResolution(r)}
                            className={`px-2.5 py-2 rounded-xl border text-left transition cursor-pointer flex flex-col justify-center gap-0.5 disabled:opacity-40 disabled:cursor-not-allowed ${
                              active
                                ? 'bg-[#d6f0f3]/80 border-[#0ea5ad] text-[#076f77] shadow-xs'
                                : 'bg-[#fcfdfe] border-[#cfd9e2] text-[#4e687b] hover:border-[#94a3b8] hover:text-[#263043]'
                            }`}
                          >
                            <span className="flex items-center gap-1.5 text-xs font-bold leading-tight">
                              {r === '1K' ? (
                                <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                  <circle cx="8" cy="8" r="6" />
                                  <path d="M18.09 10.37A6 6 0 1 1 10.34 18" />
                                  <path d="M7 6h1v4" />
                                  <path d="m16.71 13.88.7.71-2.82 2.82" />
                                </svg>
                              ) : r === '2K' ? (
                                <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" />
                                  <path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" />
                                  <path d="M7 21h10" />
                                  <path d="M12 3v18" />
                                  <path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2" />
                                </svg>
                              ) : (
                                <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M6 3h12l4 6-10 13L2 9Z" />
                                  <path d="M11 3 8 9l4 13 4-13-3-6" />
                                  <path d="M2 9h20" />
                                </svg>
                              )}
                              <span>{presetLabel}</span>
                            </span>
                            <span className={`text-[11px] font-semibold pv-mono pl-5 ${active ? 'text-[#076f77]' : 'text-[#64748b]'}`}>
                              {r}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#4e687b]">
                      Engine AI
                    </span>
                    <div className="h-9 px-3 rounded-xl tst-selected-soft text-xs font-extrabold flex items-center justify-between gap-2">
                      <span>Engine AI mặc định</span>
                      <span className="pv-mono text-[#076f77] truncate">{configuredEditModelLabel}</span>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <>
            {/* Step 3: Model AI */}
            <div data-tour-id="desktop.generation.settings" className="relative space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="relative w-5 h-5 rounded-full border-[1.5px] border-[#076f77]/55 bg-[#f3f6f9] text-[#076f77] text-[11px] font-bold flex items-center justify-center shrink-0 before:content-[''] before:hidden sm:before:block before:absolute before:right-full before:mr-[1.5px] before:w-2.5 before:h-px before:bg-[#b8c6d2]">
                  3
                </span>
                <span className="text-[13px] font-semibold text-[#4e687b]">Model AI</span>
                <span className="h-6 px-2.5 rounded-full bg-[#e0f2fe] border border-[#bae6fd] text-[#0369a1] text-[11px] font-bold inline-flex items-center">
                  Tạo ảnh trong ~60s
                </span>
              </div>
              <Preview10ModelSelector
                value={aiModel}
                options={IMAGE_MODEL_OPTIONS}
                onChange={(id) => setAiModel(id as TstGenerationTier)}
              />
            </div>

            {/* Step 4: Tỷ lệ khung hình */}
            <div className="relative space-y-1.5">
              <div className="flex items-center">
                <span className="relative w-5 h-5 mr-2 rounded-full border-[1.5px] border-[#076f77]/55 bg-[#f3f6f9] text-[#076f77] text-[11px] font-bold flex items-center justify-center shrink-0 before:content-[''] before:hidden sm:before:block before:absolute before:right-full before:mr-[1.5px] before:w-2.5 before:h-px before:bg-[#b8c6d2]">
                  4
                </span>
                <span className="text-[13px] font-semibold text-[#4e687b]">Tỷ lệ khung hình</span>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-6 p-1 gap-1 rounded-2xl bg-[#fcfdfe] border border-[#cfd9e2]">
                {['9:16', '2:3', '3:4', '1:1', '4:3', '16:9']
                  .filter((r) => availableRatios.includes(r) || availableRatios.length === 0)
                  .concat(availableRatios.filter((r) => r !== 'auto' && !['9:16', '2:3', '3:4', '1:1', '4:3', '16:9'].includes(r)))
                  .map((r) => {
                    const active = aspectRatio === r;
                    const boxStyle =
                      r === '9:16'
                        ? 'w-[9px] h-[16px]'
                        : r === '2:3'
                        ? 'w-[11px] h-[16px]'
                        : r === '3:4'
                        ? 'w-[12px] h-[16px]'
                        : r === '1:1'
                        ? 'w-[16px] h-[16px]'
                        : r === '4:3'
                        ? 'w-[16px] h-[12px]'
                        : 'w-[16px] h-[9px]';
                    return (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setAspectRatio(r)}
                        className={`h-[40px] rounded-xl text-[11px] font-semibold flex flex-col items-center justify-center gap-0.5 transition-colors ${
                          active
                            ? 'tst-selected-soft'
                            : 'text-[#4e687b] hover:text-[#263043] border border-transparent'
                        }`}
                      >
                        <span className={`${boxStyle} rounded-[3px] border-[1.5px] ${active ? 'border-[#076f77]' : 'border-current'}`} />
                        <span>{r}</span>
                      </button>
                    );
                  })}
              </div>
            </div>

            {/* Tùy chỉnh thêm */}
            <div className="border-t border-[#cfd9e2] pt-2.5">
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
                <div className="space-y-3 pt-2.5">
                  <div className="space-y-1.5">
                    <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#4e687b]">
                      {isGptImageTier ? 'Độ phân giải' : 'Chất lượng & Độ phân giải'}
                    </span>
                    <div
                      className={`grid gap-2 ${
                        availableResolutions.length <= 2
                          ? 'grid-cols-2'
                          : availableResolutions.length === 4
                            ? 'grid-cols-2 sm:grid-cols-4'
                            : 'grid-cols-3'
                      }`}
                    >
                      {availableResolutions.map((res) => {
                        const upper = res.toUpperCase();
                        const preset =
                          upper === '1K'
                            ? { label: isGptImageTier ? 'Tiêu chuẩn' : 'Giá rẻ' }
                            : upper === '2K'
                              ? { label: isGptImageTier ? 'HD Sắc nét' : 'Cân bằng' }
                              : upper === '4K'
                                ? { label: isGptImageTier ? 'Siêu nét' : 'Nét nhất' }
                                : { label: upper === '8K' ? 'Cực nét' : upper };
                        const active = resolution === res;
                        return (
                          <button
                            key={res}
                            type="button"
                            onClick={() => setResolution(res)}
                            className={`px-2.5 py-2 rounded-xl border text-left transition cursor-pointer flex flex-col justify-center gap-0.5 ${
                              active
                                ? 'bg-[#d6f0f3]/80 border-[#0ea5ad] text-[#076f77] shadow-xs'
                                : 'bg-[#fcfdfe] border-[#cfd9e2] text-[#4e687b] hover:border-[#94a3b8] hover:text-[#263043]'
                            }`}
                          >
                            <span className="flex items-center gap-1.5 text-xs font-bold leading-tight">
                              {upper === '1K' ? (
                                <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                  <circle cx="8" cy="8" r="6" />
                                  <path d="M18.09 10.37A6 6 0 1 1 10.34 18" />
                                  <path d="M7 6h1v4" />
                                  <path d="m16.71 13.88.7.71-2.82 2.82" />
                                </svg>
                              ) : upper === '2K' ? (
                                <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" />
                                  <path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" />
                                  <path d="M7 21h10" />
                                  <path d="M12 3v18" />
                                  <path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2" />
                                </svg>
                              ) : (
                                <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M6 3h12l4 6-10 13L2 9Z" />
                                  <path d="M11 3 8 9l4 13 4-13-3-6" />
                                  <path d="M2 9h20" />
                                </svg>
                              )}
                              <span>{preset.label}</span>
                            </span>
                            <span className={`text-[11px] font-semibold pv-mono pl-5 ${active ? 'text-[#076f77]' : 'text-[#64748b]'}`}>
                              {upper}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {isGptImageTier && (
                    <div className="space-y-1.5">
                      <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#4e687b]">
                        Chất lượng
                      </span>
                      <div className="grid grid-cols-3 gap-2">
                        {(
                          [
                            { id: 'low' as const, label: 'Giá rẻ', sub: 'Low' },
                            { id: 'medium' as const, label: 'Cân bằng', sub: 'Medium' },
                            { id: 'high' as const, label: 'Nét nhất', sub: 'High' },
                          ]
                        ).map((q) => {
                          const active = gptQuality === q.id;
                          return (
                            <button
                              key={q.id}
                              type="button"
                              onClick={() => setGptQuality(q.id)}
                              className={`px-2.5 py-2 rounded-xl border text-left transition cursor-pointer flex flex-col justify-center gap-0.5 ${
                                active
                                  ? 'bg-[#d6f0f3]/80 border-[#0ea5ad] text-[#076f77] shadow-xs'
                                  : 'bg-[#fcfdfe] border-[#cfd9e2] text-[#4e687b] hover:border-[#94a3b8] hover:text-[#263043]'
                              }`}
                            >
                              <span className="flex items-center gap-1.5 text-xs font-bold leading-tight">
                                {q.id === 'low' ? (
                                  <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <circle cx="8" cy="8" r="6" />
                                    <path d="M18.09 10.37A6 6 0 1 1 10.34 18" />
                                    <path d="M7 6h1v4" />
                                    <path d="m16.71 13.88.7.71-2.82 2.82" />
                                  </svg>
                                ) : q.id === 'medium' ? (
                                  <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" />
                                    <path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" />
                                    <path d="M7 21h10" />
                                    <path d="M12 3v18" />
                                    <path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2" />
                                  </svg>
                                ) : (
                                  <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M6 3h12l4 6-10 13L2 9Z" />
                                    <path d="M11 3 8 9l4 13 4-13-3-6" />
                                    <path d="M2 9h20" />
                                  </svg>
                                )}
                                <span>{q.label}</span>
                              </span>
                              <span className={`text-[11px] font-semibold pv-mono pl-5 ${active ? 'text-[#076f77]' : 'text-[#64748b]'}`}>
                                {q.sub}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className={`grid gap-2 ${isGpti2Selected ? 'grid-cols-1' : 'grid-cols-2'}`}>
                    <div className="space-y-1">
                      <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#4e687b]">
                        Máy chủ
                      </span>
                      {isGpti2Selected ? (
                        <div className="h-8 px-3 rounded-lg tst-selected-soft text-xs font-extrabold flex items-center justify-center">
                          {GPTI2_SERVER_LABEL}
                        </div>
                      ) : (
                        <Preview10Select
                          value={serverUi}
                          placement="up"
                          onChange={setServerUi}
                          options={availableServers.map((sv) => ({
                            value: sv,
                            label: sv,
                            badge: sv === 'VIP 2' ? 'Ổn định' : sv === 'VIP 1' ? 'Nhanh' : undefined,
                          }))}
                        />
                      )}
                    </div>

                    {!isGpti2Selected && (
                      <div className="space-y-1">
                        <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#4e687b]">
                          Tốc độ
                        </span>
                        <Preview10Select
                          value={speedUi}
                          placement="up"
                          onChange={(val) => setSpeedUi(val as any)}
                          options={availableSpeeds.map((sp) => ({
                            value: sp,
                            label: sp,
                            badge: sp === 'Nhanh' ? 'Ưu tiên' : 'Giá rẻ',
                          }))}
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
              </>
            )}
          </div>
        </div>

        {/* Sticky Bottom CTA + Event Discount + Queue Progress Bar */}
        <div data-tour-id="desktop.generation.generate" className="sticky bottom-[61px] lg:static z-20 p-4 lg:px-5 lg:py-3 border-t border-[#cfd9e2] bg-[#f3f6f9] space-y-2">
          {discountActive && discountConfig && estimatedCost < originalCost && (
            <Preview10DiscountSummaryCard
              label="Giá tạo ảnh"
              title={formatFeatureDiscountTitle(feature.name?.vi)}
              discountPercent={discountConfig.discountPercent}
              originalCost={originalCost}
              finalCost={estimatedCost}
              endTime={discountConfig.endTime}
              nowMs={nowMs}
            />
          )}

          <Preview10InsufficientBalanceBanner
            balance={userBalance}
            requiredCost={estimatedCost}
            onTopup={() => onNavigateView?.('topup')}
          />

          <button
            type="button"
            disabled={isSubmitting || (userBalance !== null && estimatedCost > 0 && userBalance < estimatedCost)}
            onClick={() => void handleRender()}
            className="tst-btn-cyan-rect tst-cta-route w-full h-12 text-sm font-bold text-[#04212A] disabled:opacity-50 flex items-center justify-center gap-2"
          >
            <PvIcon name="image" previewId="preview10" size={18} />
            <span>
              {isSubmitting
                ? 'Đang gửi lệnh xử lý...'
                : feature.id === 'remove_bg_pro'
                  ? 'Tách nền'
                  : feature.id === 'sharpen_upscale'
                    ? 'Làm nét'
                    : feature.toolType === 'editing'
                      ? 'Chỉnh sửa ảnh'
                      : 'Tạo ảnh'}
            </span>
            {!isSubmitting && (
              <span className="px-2.5 py-0.5 rounded-full bg-white/40 text-xs font-semibold text-[#04212A]">
                {estimatedCost} Vcoin
              </span>
            )}
          </button>
        </div>
      </aside>

      {/* ==================== RIGHT WORKSPACE / GALLERY AREA ==================== */}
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

        {/* Single-Row Top Toolbar (matching tramsangtao.com) */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {!isEditMode && workspaceTab === 'templates' && (
            <div className="lg:hidden w-full flex items-center justify-between gap-2 pb-1">
              <span className="text-sm font-extrabold text-[var(--pv-text)]">Chọn ảnh mẫu</span>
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
          <div className={`${!isEditMode && workspaceTab === 'templates' ? 'hidden lg:flex' : 'flex'} flex-wrap items-center gap-2.5`}>
            <div className="inline-flex p-0.5 gap-0.5 rounded-full bg-[#fcfdfe] border border-[#cfd9e2] shrink-0">
              {[
                ...(!isEditMode ? [{ id: 'templates' as const, label: 'Xem mẫu' }] : []),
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

            <div className="inline-flex flex-wrap items-center p-0.5 gap-0.5 rounded-full bg-[#f3f6f9] border border-[#cfd9e2]">
              {(
                [
                  { id: 'all' as const, label: 'Tất cả', count: dbJobs.length },
                  {
                    id: 'completed' as const,
                    label: 'Hoàn thành',
                    count: dbJobs.filter((j) => j.status === 'completed').length,
                  },
                  {
                    id: 'processing' as const,
                    label: 'Đang xử lý',
                    count: dbJobs.filter((j) => j.status === 'processing' || j.status === 'queued').length,
                  },
                  {
                    id: 'failed' as const,
                    label: 'Lỗi',
                    count: dbJobs.filter((j) => j.status === 'failed').length,
                  },
                ] as const
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => {
                    setStatusFilter(st.id);
                    setWorkspaceTab('results');
                  }}
                  className={`px-2.5 py-[3px] rounded-full text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition ${
                    statusFilter === st.id
                      ? 'bg-[#d6f0f3] text-[#076f77]'
                      : 'text-[#4e687b] hover:text-[#263043]'
                  }`}
                >
                  <span>{st.label}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white/70 font-semibold">
                    {st.count}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 ml-auto">
            {selectMode && selectedJobIds.length > 0 && (
              <button
                type="button"
                onClick={async () => {
                  await Promise.all(selectedJobIds.map((id) => deleteImageFromStorage(id).catch(() => {})));
                  setDbJobs((prev) => prev.filter((j) => !selectedJobIds.includes(j.id)));
                  setSelectedJobIds([]);
                  setSelectMode(false);
                  notify(`Đã xóa ${selectedJobIds.length} ảnh.`, 'success');
                }}
                className="h-[30px] px-3 rounded-full bg-rose-500 text-white text-xs font-bold cursor-pointer"
              >
                Xóa ({selectedJobIds.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setSelectMode((p) => !p);
                setSelectedJobIds([]);
              }}
              className={`h-[30px] px-3 rounded-full border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                selectMode
                  ? 'tst-selected-soft'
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
          </div>
        </div>

        {/* Main Stage Content */}
        {!isEditMode && workspaceTab === 'templates' ? (
          <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-y-auto pr-1">
            {templatesLoading ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-2.5">
                {Array.from({ length: 10 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl bg-[#fcfdfe] border border-[#cfd9e2] overflow-hidden animate-pulse"
                  >
                    <div className="w-full aspect-[4/5] bg-[#f3f6f9]" />
                    <div className="p-2 space-y-2">
                      <div className="h-3 bg-[#dce4ec] rounded w-4/5" />
                      <div className="h-7 bg-[#dce4ec] rounded-lg w-full" />
                    </div>
                  </div>
                ))}
              </div>
            ) : templateSamples.length === 0 ? (
              <div className="flex-1 min-h-[240px] flex flex-col items-center justify-center text-center rounded-2xl border border-dashed border-[#b8c6d2] bg-[#fcfdfe] p-6">
                <p className="text-sm font-bold text-[#263043]">Chưa có mẫu prompt cho chuyên mục này</p>
                <p className="text-xs text-[#4e687b] mt-1">Vui lòng chọn chế độ tạo ảnh khác ở bảng bên trái.</p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-2.5">
                  {templateSamples.map((tpl) => {
                    const applySample = () => {
                      setPrompt(tpl.prompt);
                      void trackPromptLibrarySampleUse(supabase, tpl);
                      setWorkspaceTab('results');
                      setMobileSubTab('config');
                      notify('Đã áp dụng prompt mẫu vào mô tả ảnh', 'success');
                    };
                    return (
                      <div
                        key={tpl.id}
                        className="rounded-xl bg-[#fcfdfe] border border-[#cfd9e2] hover:border-[#076f77] overflow-hidden text-left group relative flex flex-col transition"
                      >
                        <span className="absolute top-2 left-2 z-10 px-2 py-0.5 rounded-md bg-[#0ea5ad] text-white text-[9px] font-extrabold shadow">
                          {tpl.category}
                        </span>
                        <div
                          onClick={applySample}
                          className="w-full aspect-[4/5] overflow-hidden bg-[#f3f6f9] cursor-pointer"
                        >
                          <img
                            src={tpl.image_url}
                            alt={tpl.category}
                            loading="lazy"
                            className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
                          />
                        </div>
                        <div className="p-2 flex flex-col gap-2 flex-1 justify-between">
                          <p className="text-[11px] leading-snug text-[#4e687b] line-clamp-2">
                            {tpl.prompt}
                          </p>
                          <button
                            type="button"
                            onClick={applySample}
                            className="w-full py-1.5 px-2.5 rounded-lg bg-[#0ea5ad] hover:bg-[#06b6d4] text-white text-[11px] font-extrabold transition cursor-pointer"
                          >
                            Sử dụng mẫu
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {templatesHasMore && (
                  <div className="flex justify-center pt-1 pb-2">
                    <button
                      type="button"
                      onClick={handleLoadMoreTemplates}
                      disabled={templatesLoadingMore}
                      className="px-4 py-2 rounded-xl bg-[#fcfdfe] hover:bg-[#f3f6f9] border border-[#cfd9e2] text-xs font-bold text-[#076f77] transition disabled:opacity-50"
                    >
                      {templatesLoadingMore ? 'Đang tải thêm...' : 'Xem thêm mẫu'}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        ) : workspaceTab === 'uploads' ? (
          <Preview10UploadedAssetsGrid
            gridCols={gridCols}
            onUploadClick={() => triggerFilePick({ kind: 'char', index: 0 })}
            items={[
              ...characters
                .filter((c) => c.image)
                .map((c, i) => ({
                  id: `char-${i}`,
                  url: c.image!,
                  label: `Nhân vật ${i + 1}`,
                  kind: 'image' as const,
                  timestamp: Date.now(),
                })),
              ...(poseImage
                ? [{ id: 'pose', url: poseImage, label: 'Pose mẫu', kind: 'image' as const, timestamp: Date.now() }]
                : []),
              ...sessionHistoryAssets.map((a, idx) => ({
                id: a.id || `hist-${idx}`,
                url: a.url,
                label: a.label,
                kind: 'image' as const,
                timestamp: (a as any).timestamp || Date.now() - 86400000,
              })),
            ]}
            onUse={(item) => {
              setCharacters((prev) => prev.map((c, idx) => (idx === 0 ? { ...c, image: item.url } : c)));
              setMobileSubTab('config');
              notify('Đã chọn ảnh làm Nhân vật 1!', 'success');
            }}
          />
        ) : (() => {
          const filteredJobs = dbJobs.filter((j) => {
            if (statusFilter === 'completed') return j.status === 'completed';
            if (statusFilter === 'processing') return j.status === 'processing' || j.status === 'queued';
            if (statusFilter === 'failed') return j.status === 'failed';
            return true;
          });
          if (filteredJobs.length === 0) {
            return (
              <div className="flex-1 min-h-[340px] flex flex-col items-center justify-center text-center p-6">
                <div className="w-20 h-20 rounded-full bg-[#d6f0f3] border border-[#076f77]/30 text-[#076f77] flex items-center justify-center mb-5">
                  <PvIcon name="image" previewId="preview10" size={36} />
                </div>
                <h3 className="pv-display text-base font-semibold text-[#263043] mb-2">Chưa có ảnh nào</h3>
                <p className="text-sm text-[#4e687b]">
                  Mô tả nhân vật ở bên trái rồi bấm Tạo ảnh.
                </p>
                <div className="w-[384px] max-w-full px-3.5 py-3 mt-6 rounded-xl border border-dashed border-[#b8c6d2] bg-[#d6f0f3]/40 text-left space-y-1.5">
                  <div className="text-[13.5px] font-bold text-[#263043]">Mới dùng? Xem 1 phút</div>
                  <p className="text-[12.5px] leading-5 text-[#4e687b]">
                    Từ một tấm ảnh chụp trong game ra ảnh nghệ thuật 4K trong 4 bước.
                  </p>
                  <div className="flex items-center gap-4 pt-1 text-xs">
                    <button
                      type="button"
                      onClick={() => window.dispatchEvent(new Event('pv10:open-guide-video'))}
                      className="font-semibold text-[#076f77] hover:underline flex items-center gap-1"
                    >
                      <PvIcon name="play" previewId="preview10" size={12} />
                      <span>Xem video · 1:30</span>
                    </button>
                    {!isEditMode && (
                      <button
                        type="button"
                        onClick={() => setWorkspaceTab('templates')}
                        className="text-[#4e687b] hover:text-[#263043]"
                      >
                        Xem mẫu
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          }
          return (
            <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-5">
              {groupItemsByDate(filteredJobs).map((grp) => (
                <div key={grp.label} className="space-y-2.5">
                  <div className="flex items-center gap-2.5 text-[11px] font-bold tracking-wider text-[#4e687b] uppercase">
                    <span>{grp.label}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#fcfdfe] border border-[#cfd9e2]">
                      {grp.items.length}
                    </span>
                    <div className="flex-1 h-px bg-[#cfd9e2]" />
                  </div>

                  <div
                    className="grid gap-3"
                    style={{ gridTemplateColumns: `repeat(${gridCols}, minmax(0, 1fr))` }}
                  >
                    {grp.items.map((job) => {
                      const isProc = job.status === 'processing' || job.status === 'queued';
                      const isFailed = job.status === 'failed';
                      const isChecked = selectedJobIds.includes(job.id);

                      if (isProc) {
                        return (
                          <Preview10ProcessingJobCard
                            key={job.id}
                            job={job}
                            aspectClass="aspect-square"
                            onCancel={(id) => {
                              void cancelGenerationJob(id).catch(() => {});
                              setDbJobs((prev) => prev.filter((x) => x.id !== id));
                              notify('Đã hủy tác vụ.', 'info');
                            }}
                          />
                        );
                      }

                      return (
                        <div
                          key={job.id}
                          onClick={() => {
                            if (selectMode) {
                              setSelectedJobIds((prev) =>
                                prev.includes(job.id) ? prev.filter((x) => x !== job.id) : [...prev, job.id]
                              );
                            } else {
                              setDetailJob(job);
                            }
                          }}
                          className={`rounded-xl bg-[#fcfdfe] border overflow-hidden flex flex-col transition relative group cursor-pointer ${
                            isChecked ? 'border-[#0ea5ad] ring-2 ring-[#22d3ee]/40' : 'border-[#cfd9e2]'
                          }`}
                        >
                          {selectMode && (
                            <span
                              className={`absolute top-2 left-2 z-10 w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                                isChecked ? 'bg-[#0ea5ad] text-white' : 'bg-black/45 text-white'
                              }`}
                            >
                              {isChecked ? '✓' : ''}
                            </span>
                          )}
                          <div className="aspect-square bg-[#f3f6f9] flex items-center justify-center overflow-hidden relative">
                            {isFailed ? (
                              <div className="p-3 text-center space-y-2">
                                <span className="text-xs font-bold text-rose-500 block">Render thất bại</span>
                                <p className="text-[10px] text-[#4e687b] line-clamp-3">{job.error || 'Lỗi xử lý'}</p>
                              </div>
                            ) : (
                              <Preview10ResilientMedia
                                url={job.url}
                                isVideo={false}
                                timestamp={job.timestamp}
                                alt={job.toolName || 'Kết quả AI'}
                                loading="lazy"
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          );
        })()}
      </section>

      {zoomImageUrl && (
        <Preview10ModalPortal>
        <div
          className="fixed inset-0 z-[10000] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setZoomImageUrl(null)}
        >
          <img
            src={zoomImageUrl}
            alt="Zoom preview"
            className="max-w-full max-h-[88vh] rounded-2xl object-contain"
          />
        </div>
        </Preview10ModalPortal>
      )}

      <Preview10ResultDetailModal
        job={detailJob}
        onClose={() => setDetailJob(null)}
        onRegenerate={(job) => {
          const p = job.userPrompt || job.prompt || '';
          if (p) setPrompt(p);
          notify('Đã nạp lại prompt để bạn tạo lại.', 'info');
        }}
        onCreateVideo={
          onNavigateToFeature
            ? () => onNavigateToFeature('video_ai_gen')
            : undefined
        }
        onDelete={async (job) => {
          await deleteImageFromStorage(job.id, job.userId, job.url).catch(() => {});
          setDbJobs((prev) => prev.filter((x) => x.id !== job.id));
          notify('Đã xóa tác vụ.', 'info');
        }}
      />

      <Preview10AssetPickerModal
        isOpen={Boolean(pickerTarget)}
        title="Chọn thành phần"
        maxSelect={1}
        outputItems={sessionOutputAssets}
        historyItems={sessionHistoryAssets}
        initialSelected={
          pickerTarget?.kind === 'pose'
            ? poseImage
              ? [poseImage]
              : []
            : pickerTarget?.kind === 'char'
              ? characters[pickerTarget.index]?.image
                ? [characters[pickerTarget.index].image!]
                : []
              : []
        }
        onClose={() => setPickerTarget(null)}
        onConfirm={(selectedUrls, newlyUploaded) => {
          if (newlyUploaded.length > 0) {
            setSessionHistoryAssets((prev) => [...newlyUploaded, ...prev]);
          }
          const chosenUrl = selectedUrls[0];
          if (chosenUrl && pickerTarget) {
            if (pickerTarget.kind === 'pose') {
              setPoseImage(chosenUrl);
            } else {
              const targetIdx = pickerTarget.index;
              setCharacters((prev) =>
                prev.map((c, i) => (i === targetIdx ? { ...c, image: chosenUrl } : c))
              );
            }
          }
          setPickerTarget(null);
        }}
      />
    </div>
  );
};
