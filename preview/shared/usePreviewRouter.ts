import { useCallback, useEffect, useState } from 'react';
import { APP_CONFIG } from '../../constants';
import type { Feature, ViewId } from '../../types';
import type { PreviewId, PreviewPageKey, PreviewRouteState } from './types';

const normalizePath = (p: string) => {
  const trimmed = p.replace(/\/+$/, '');
  return trimmed || '/';
};

export const parsePreviewLocation = (previewId: PreviewId): PreviewRouteState => {
  if (typeof window === 'undefined') {
    return { previewId, page: 'home', toolId: null, pathname: `/${previewId}/home`, search: '' };
  }

  const pathname = normalizePath(window.location.pathname);
  const search = window.location.search || '';
  const params = new URLSearchParams(search);
  const prefix = `/${previewId}`;
  const subPath = pathname.startsWith(prefix) ? pathname.slice(prefix.length) || '/' : '/';

  if (subPath === '/' || subPath === '') {
    return { previewId, page: 'landing', toolId: null, pathname, search };
  }
  if (subPath === '/login') {
    return { previewId, page: 'login', toolId: null, pathname, search };
  }
  if (subPath === '/register') {
    return { previewId, page: 'register', toolId: null, pathname, search };
  }
  if (subPath === '/home' || subPath === '/app') {
    return { previewId, page: 'home', toolId: null, pathname, search };
  }
  if (subPath === '/generate/image') {
    const tool = params.get('tool');
    if (tool === 'ai_image_tool') {
      return { previewId, page: 'prompt_image', toolId: 'ai_image_tool', pathname, search };
    }
    return { previewId, page: 'image', toolId: tool || 'single_photo_gen', pathname, search };
  }
  if (subPath === '/tools/ai-image') {
    return { previewId, page: 'prompt_image', toolId: 'ai_image_tool', pathname, search };
  }
  if (subPath === '/generate/video') {
    const tool = params.get('tool');
    if (tool === 'motion_control_gen') {
      return { previewId, page: 'motion', toolId: 'motion_control_gen', pathname, search };
    }
    return { previewId, page: 'video', toolId: tool || 'video_ai_gen', pathname, search };
  }
  if (subPath === '/tools') {
    return { previewId, page: 'edit', toolId: 'magic_editor_pro', pathname, search };
  }
  const toolMatch = subPath.match(/^\/tools\/([^/]+)$/);
  if (toolMatch) {
    const tid = decodeURIComponent(toolMatch[1]);
    return { previewId, page: 'edit', toolId: tid, pathname, search };
  }
  if (subPath === '/dat-lam-video-ai') {
    return { previewId, page: 'dance_orders', toolId: null, pathname, search };
  }
  if (subPath === '/nhan-vcoin-mien-phi') {
    return { previewId, page: 'free_vcoin', toolId: null, pathname, search };
  }
  if (subPath === '/prompt-library') {
    return { previewId, page: 'prompt_library', toolId: null, pathname, search };
  }
  if (subPath === '/gallery') {
    return { previewId, page: 'gallery', toolId: null, pathname, search };
  }
  if (subPath === '/topup') {
    return { previewId, page: 'topup', toolId: null, pathname, search };
  }
  if (subPath === '/payment-gateway') {
    return { previewId, page: 'payment_gateway', toolId: null, pathname, search };
  }
  if (subPath === '/profile') {
    return { previewId, page: 'profile', toolId: null, pathname, search };
  }
  if (subPath === '/guide') {
    return { previewId, page: 'guide', toolId: null, pathname, search };
  }
  if (subPath === '/about') {
    return { previewId, page: 'about', toolId: null, pathname, search };
  }
  if (subPath === '/support') {
    return { previewId, page: 'support', toolId: null, pathname, search };
  }
  if (subPath === '/admin') {
    return { previewId, page: 'admin', toolId: null, pathname, search };
  }

  return { previewId, page: 'home', toolId: null, pathname, search };
};

export const buildPreviewUrl = (previewId: PreviewId, page: PreviewPageKey, toolId?: string | null): string => {
  const base = `/${previewId}`;
  switch (page) {
    case 'landing':
      return `${base}/`;
    case 'login':
      return `${base}/login`;
    case 'register':
      return `${base}/register`;
    case 'home':
      return `${base}/home`;
    case 'image':
      return toolId && toolId !== 'single_photo_gen'
        ? `${base}/generate/image?tool=${encodeURIComponent(toolId)}`
        : `${base}/generate/image`;
    case 'prompt_image':
      return `${base}/generate/image?tool=ai_image_tool`;
    case 'video':
      return `${base}/generate/video`;
    case 'motion':
      return `${base}/generate/video?tool=motion_control_gen`;
    case 'edit':
      return `${base}/tools/${encodeURIComponent(toolId || 'magic_editor_pro')}`;
    case 'dance_orders':
      return `${base}/dat-lam-video-ai`;
    case 'prompt_library':
      return `${base}/prompt-library`;
    case 'gallery':
      return `${base}/gallery`;
    case 'topup':
      return `${base}/topup`;
    case 'payment_gateway':
      return `${base}/payment-gateway`;
    case 'profile':
      return `${base}/profile`;
    case 'guide':
      return `${base}/guide`;
    case 'about':
      return `${base}/about`;
    case 'support':
      return `${base}/support`;
    case 'admin':
      return `${base}/admin`;
    default:
      return `${base}/home`;
  }
};

export const mapFeatureToPreviewTarget = (feature: Feature): { page: PreviewPageKey; toolId: string } => {
  if (feature.id === 'ai_image_tool') return { page: 'prompt_image', toolId: feature.id };
  if (feature.id === 'motion_control_gen') return { page: 'motion', toolId: feature.id };
  if (feature.toolType === 'video') return { page: 'video', toolId: feature.id };
  if (feature.toolType === 'editing') return { page: 'edit', toolId: feature.id };
  return { page: 'image', toolId: feature.id };
};

export const mapViewIdToPreviewPage = (view: ViewId): PreviewPageKey => {
  switch (view) {
    case 'home': return 'home';
    case 'tools': return 'image';
    case 'video': return 'video';
    case 'prompt_library': return 'prompt_library';
    case 'dance_video_orders': return 'dance_orders';
    case 'gallery': return 'gallery';
    case 'admin': return 'admin';
    case 'guide': return 'guide';
    case 'about': return 'about';
    case 'support': return 'support';
    case 'settings': return 'profile';
    case 'topup': return 'topup';
    case 'free_vcoin': return 'free_vcoin';
    case 'payment_gateway': return 'payment_gateway';
    case 'tool_workspace': return 'image';
    default: return 'home';
  }
};

export const findFeatureById = (toolId?: string | null): Feature => {
  if (toolId) {
    const found = APP_CONFIG.main_features.find((f) => f.id === toolId);
    if (found) return found;
  }
  return APP_CONFIG.main_features[0];
};

export function usePreviewRouter(previewId: PreviewId) {
  const [route, setRoute] = useState<PreviewRouteState>(() => parsePreviewLocation(previewId));

  useEffect(() => {
    const sync = () => setRoute(parsePreviewLocation(previewId));
    sync();
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, [previewId]);

  const navigate = useCallback(
    (page: PreviewPageKey, opts?: { toolId?: string | null; replace?: boolean; query?: string }) => {
      const baseUrl = buildPreviewUrl(previewId, page, opts?.toolId);
      const url = opts?.query ? `${baseUrl}${baseUrl.includes('?') ? '&' : '?'}${opts.query}` : baseUrl;
      if (opts?.replace) {
        window.history.replaceState({}, '', url);
      } else {
        window.history.pushState({}, '', url);
      }
      setRoute(parsePreviewLocation(previewId));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [previewId],
  );

  const navigateToFeature = useCallback(
    (feature: Feature) => {
      const target = mapFeatureToPreviewTarget(feature);
      navigate(target.page, { toolId: target.toolId });
    },
    [navigate],
  );

  const navigateToView = useCallback(
    (view: ViewId, feature?: Feature | null) => {
      if (view === 'tool_workspace' && feature) {
        navigateToFeature(feature);
        return;
      }
      navigate(mapViewIdToPreviewPage(view));
    },
    [navigate, navigateToFeature],
  );

  return {
    route,
    navigate,
    navigateToFeature,
    navigateToView,
    activeFeature: findFeatureById(route.toolId),
  };
}
