import React from 'react';
import { useIsMobileViewport } from '../hooks/useViewport';
import { useMotionStudioController, type Preview10MotionStudioProps } from './motion/useMotionStudioController';
import { MotionStudioDesktop } from './motion/MotionStudio.desktop';
import { MotionStudioMobile } from './motion/MotionStudio.mobile';

export const Preview10MotionStudio: React.FC<Preview10MotionStudioProps> = (props) => {
  const isMobile = useIsMobileViewport(1024);
  const ctx = useMotionStudioController(props);
  return isMobile ? <MotionStudioMobile ctx={ctx} /> : <MotionStudioDesktop ctx={ctx} />;
};
