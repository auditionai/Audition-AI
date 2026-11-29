import React from 'react';
import type { Feature } from '../../types';
import type { PreviewAppContextValue } from './usePreviewApp';
import type { PreviewPageKey } from './types';
import { PreviewStudioWorkspace } from './StudioWorkspace';
import {
  PreviewAdminView,
  PreviewDanceOrdersView,
  PreviewGalleryView,
  PreviewInfoView,
  PreviewProfileView,
  PreviewPromptLibraryView,
  PreviewTopUpView,
} from './DataViews';

interface PreviewPageSwitchProps {
  app: PreviewAppContextValue;
  page: PreviewPageKey;
  activeFeature: Feature;
  layoutVariant?: 'split' | 'stacked' | 'editorial' | 'cockpit';
  onNavigate: (page: PreviewPageKey, opts?: { toolId?: string | null }) => void;
  onNavigateToFeature: (feature: Feature) => void;
}

export const PreviewPageSwitch: React.FC<PreviewPageSwitchProps> = ({
  app,
  page,
  activeFeature,
  layoutVariant = 'split',
  onNavigate,
  onNavigateToFeature,
}) => {
  switch (page) {
    case 'image':
    case 'prompt_image':
    case 'video':
    case 'motion':
    case 'edit':
      return (
        <PreviewStudioWorkspace
          app={app}
          page={page}
          activeFeature={activeFeature}
          layoutVariant={layoutVariant}
          onNavigate={onNavigate}
          onNavigateToFeature={onNavigateToFeature}
        />
      );
    case 'gallery':
      return <PreviewGalleryView app={app} onNavigate={onNavigate} />;
    case 'prompt_library':
      return <PreviewPromptLibraryView app={app} onNavigate={onNavigate} />;
    case 'dance_orders':
      return <PreviewDanceOrdersView app={app} onNavigate={onNavigate} />;
    case 'topup':
      return <PreviewTopUpView app={app} onNavigate={onNavigate} />;
    case 'profile':
      return <PreviewProfileView app={app} onNavigate={onNavigate} />;
    case 'admin':
      return <PreviewAdminView app={app} onNavigate={onNavigate} />;
    case 'guide':
    case 'about':
    case 'support':
    case 'payment_gateway':
      return <PreviewInfoView page={page} onNavigate={onNavigate} />;
    default:
      return null;
  }
};
