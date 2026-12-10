import type React from 'react';
import type { PreviewShellComponentProps } from '../../preview/shared/PreviewInstance';
import type { VideoInterfaceId } from '../../shared/providerRouting';

export interface ShellViewProps extends PreviewShellComponentProps {
  stageRef: React.RefObject<HTMLElement>;
  themeMode: 'light' | 'dark' | 'system';
  resolvedThemeMode: 'light' | 'dark';
  toggleThemeMode: (mode: 'light' | 'dark' | 'system') => void;
  activeNavTitle: string;
  visibleVideoInterfaces: VideoInterfaceId[];
  profile: any;
  queueStats: any;
  limits: any;
  setGuideVideoOpen: (open: boolean) => void;
}
