import React, { lazy, Suspense } from 'react';
import { NotificationProvider } from '../components/NotificationSystem';
import { isPreviewId, PreviewId } from './shared/themes';

const PREVIEW_COMPONENTS: Record<PreviewId, React.LazyExoticComponent<React.ComponentType>> = {
  preview1: lazy(() => import('./preview1')),
  preview2: lazy(() => import('./preview2')),
  preview3: lazy(() => import('./preview3')),
  preview4: lazy(() => import('./preview4')),
  preview5: lazy(() => import('./preview5')),
  preview6: lazy(() => import('./preview6')),
  preview7: lazy(() => import('./preview7')),
  preview8: lazy(() => import('./preview8')),
  preview9: lazy(() => import('./preview9')),
  preview10: lazy(() => import('./preview10')),
};

export function matchPreviewId(pathname: string): PreviewId | null {
  const match = pathname.match(/^\/(preview(?:10|[1-9]))(?:\/|$)/);
  if (match && isPreviewId(match[1])) {
    return match[1];
  }
  return null;
}

export const PreviewRouter: React.FC<{ previewId: PreviewId }> = ({ previewId }) => {
  const PreviewComponent = PREVIEW_COMPONENTS[previewId];
  return (
    <NotificationProvider>
      <Suspense
        fallback={
          <div className="flex min-h-screen items-center justify-center bg-[#090B10] text-white">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-white/20 border-t-white" />
          </div>
        }
      >
        <PreviewComponent />
      </Suspense>
    </NotificationProvider>
  );
};

export default PreviewRouter;
