import React, { lazy, Suspense } from 'react';
import type { PreviewId } from './shared/types';

const Preview1 = lazy(() => import('./preview1'));
const Preview2 = lazy(() => import('./preview2'));
const Preview3 = lazy(() => import('./preview3'));
const Preview4 = lazy(() => import('./preview4'));
const Preview5 = lazy(() => import('./preview5'));
const Preview6 = lazy(() => import('./preview6'));
const Preview7 = lazy(() => import('./preview7'));
const Preview8 = lazy(() => import('./preview8'));
const Preview9 = lazy(() => import('./preview9'));
const Preview10 = lazy(() => import('./preview10'));

const Fallback = () => (
  <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#09090b', color: '#fafafa' }}>
    Đang khởi tạo giao diện Preview...
  </div>
);

export default function PreviewRouter({ previewId }: { previewId: PreviewId }) {
  const renderPreview = () => {
    switch (previewId) {
      case 'preview1': return <Preview1 />;
      case 'preview2': return <Preview2 />;
      case 'preview3': return <Preview3 />;
      case 'preview4': return <Preview4 />;
      case 'preview5': return <Preview5 />;
      case 'preview6': return <Preview6 />;
      case 'preview7': return <Preview7 />;
      case 'preview8': return <Preview8 />;
      case 'preview9': return <Preview9 />;
      case 'preview10': return <Preview10 />;
      default: return <Preview1 />;
    }
  };

  return <Suspense fallback={<Fallback />}>{renderPreview()}</Suspense>;
}
