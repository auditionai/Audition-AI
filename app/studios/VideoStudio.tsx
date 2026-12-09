import React from 'react';
import { useIsMobileViewport } from '../hooks/useViewport';
import { useVideoStudioController, type Preview10VideoStudioProps } from './video/useVideoStudioController';
import { VideoStudioDesktop } from './video/VideoStudio.desktop';
import { VideoStudioMobile } from './video/VideoStudio.mobile';

export const Preview10VideoStudio: React.FC<Preview10VideoStudioProps> = (props) => {
  const isMobile = useIsMobileViewport(1024);
  const ctx = useVideoStudioController(props);
  return isMobile ? <VideoStudioMobile ctx={ctx} /> : <VideoStudioDesktop ctx={ctx} />;
};
