import React, { lazy, Suspense } from 'react';
import { NotificationProvider } from '../components/NotificationSystem';
import { PreviewId } from './shared/themes';

const Preview10App = lazy(() => import('./preview10'));

export function matchPreviewId(pathname: string): PreviewId | null {
  return /^\/preview10(?:\/|$)/.test(pathname) ? 'preview10' : null;
}

export const PreviewRouter: React.FC<{ previewId: PreviewId }> = () => {
  return (
    <NotificationProvider>
      <Suspense
        fallback={
          <div className="flex min-h-screen items-center justify-center bg-[#F4F6FB] text-[#0F172A]">
            <div className="h-9 w-9 animate-spin rounded-full border-2 border-indigo-200 border-t-indigo-600" />
          </div>
        }
      >
        <Preview10App />
      </Suspense>
    </NotificationProvider>
  );
};

export default PreviewRouter;
