import React, { lazy, Suspense } from 'react';
import { Preview10NotificationProvider } from '../app/components/Preview10NotificationSystem';
import { PreviewId } from './shared/themes';

const Preview10App = lazy(() => import('../app/index'));

export function matchPreviewId(pathname: string): PreviewId | null {
  return /^\/preview10(?:\/|$)/.test(pathname) ? 'preview10' : null;
}

export const PreviewRouter: React.FC<{ previewId: PreviewId }> = () => {
  return (
    <Preview10NotificationProvider>
      <Suspense
        fallback={
          <div className="flex min-h-screen items-center justify-center bg-[#0b101b] text-white">
            <div className="h-9 w-9 animate-spin rounded-full border-2 border-cyan-500/20 border-t-cyan-400" />
          </div>
        }
      >
        <Preview10App />
      </Suspense>
    </Preview10NotificationProvider>
  );
};

export default PreviewRouter;
