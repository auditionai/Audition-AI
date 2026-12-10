import React from 'react';
import { useIsMobileViewport } from '../hooks/useViewport';
import { useMaxH3VideoStudioController, type Preview10MaxH3VideoStudioProps } from './maxh3/useMaxH3VideoStudioController';
import { MaxH3VideoStudioDesktop } from './maxh3/MaxH3VideoStudio.desktop';
import { MaxH3VideoStudioMobile } from './maxh3/MaxH3VideoStudio.mobile';

export const Preview10MaxH3VideoStudio: React.FC<Preview10MaxH3VideoStudioProps> = (props) => {
  const isMobile = useIsMobileViewport(1024);
  const ctx = useMaxH3VideoStudioController(props);
  return isMobile ? <MaxH3VideoStudioMobile ctx={ctx} /> : <MaxH3VideoStudioDesktop ctx={ctx} />;
};
