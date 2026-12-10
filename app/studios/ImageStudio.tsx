import React from 'react';
import { useIsMobileViewport } from '../hooks/useViewport';
import { useImageStudioController, type Preview10ImageStudioProps } from './image/useImageStudioController';
import { ImageStudioDesktop } from './image/ImageStudio.desktop';
import { ImageStudioMobile } from './image/ImageStudio.mobile';

export const Preview10ImageStudio: React.FC<Preview10ImageStudioProps> = (props) => {
  const isMobile = useIsMobileViewport(1024);
  const ctx = useImageStudioController(props);
  return isMobile ? <ImageStudioMobile ctx={ctx} /> : <ImageStudioDesktop ctx={ctx} />;
};
