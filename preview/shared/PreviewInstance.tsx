import React, { lazy, Suspense, useEffect } from 'react';
import { AppEventPopup, SystemAnnouncementModal } from '../../components/AppNotificationPopups';
import { AppTour } from '../../components/AppTour';
import { useNotification } from '../../components/NotificationSystem';
import { Icons } from '../../components/Icons';
import { APP_CONFIG } from '../../constants';
import { Feature, ViewId } from '../../types';
import { type FeatureMaintenanceConfig } from '../../services/economyService';
import { PREVIEW_THEMES, PreviewId } from './themes';
import { dismissSystemAnnouncement, usePreviewApp } from './usePreviewApp';
import './PreviewThemeBase.css';

const ToolWorkspace = lazy(() =>
  import('../../views/ToolWorkspace').then((m) => ({ default: m.ToolWorkspace }))
);
const Preview10ImageStudio = lazy(() =>
  import('../preview10/studios/Preview10ImageStudio').then((m) => ({ default: m.Preview10ImageStudio }))
);
const Preview10VideoStudio = lazy(() =>
  import('../preview10/studios/Preview10VideoStudio').then((m) => ({ default: m.Preview10VideoStudio }))
);
const Admin = lazy(() => import('../../views/Admin').then((m) => ({ default: m.Admin })));
const Gallery = lazy(() => import('../../views/Gallery').then((m) => ({ default: m.Gallery })));
const Settings = lazy(() => import('../../views/Settings').then((m) => ({ default: m.Settings })));
const About = lazy(() => import('../../views/About').then((m) => ({ default: m.About })));
const Guide = lazy(() => import('../../views/Guide').then((m) => ({ default: m.Guide })));
const Support = lazy(() => import('../../views/Support').then((m) => ({ default: m.Support })));
const PromptLibrary = lazy(() =>
  import('../../views/PromptLibrary').then((m) => ({ default: m.PromptLibrary }))
);
const DanceVideoOrders = lazy(() =>
  import('../../views/DanceVideoOrders').then((m) => ({ default: m.DanceVideoOrders }))
);
const TopUp = lazy(() => import('../../views/TopUp').then((m) => ({ default: m.TopUp })));
const ManualPaymentGateway = lazy(() =>
  import('../../views/ManualPaymentGateway').then((m) => ({ default: m.ManualPaymentGateway }))
);

export interface PreviewLandingComponentProps {
  isAuthenticated: boolean;
  onEnterStudio: () => void;
  onLogin: (mode?: 'login' | 'register') => void;
}

export interface PreviewAuthComponentProps {
  initialMode: 'login' | 'register';
  onAuthenticated: () => void;
  onBackToLanding: () => void;
}

export interface PreviewShellComponentProps {
  currentView: ViewId;
  selectedFeature: Feature | null;
  isAuthenticated: boolean;
  userRole: 'user' | 'admin';
  showCheckin: boolean;
  setShowCheckin: (v: boolean) => void;
  onNavigate: (view: ViewId) => void;
  onLogin: (mode?: 'login' | 'register') => void;
  onLogout: () => void | Promise<void>;
  onBackToLanding: () => void;
  children: React.ReactNode;
}

export interface PreviewHomeComponentProps {
  onSelectFeature: (feature: Feature) => void;
  onNavigate: (view: ViewId) => void;
  onOpenCheckin: () => void;
  isMaintenance?: boolean;
  maintenanceMessage?: string;
  featureMaintenance?: FeatureMaintenanceConfig | null;
}

interface PreviewInstanceProps {
  previewId: PreviewId;
  LandingComponent: React.ComponentType<PreviewLandingComponentProps>;
  AuthComponent: React.ComponentType<PreviewAuthComponentProps>;
  ShellComponent: React.ComponentType<PreviewShellComponentProps>;
  HomeComponent: React.ComponentType<PreviewHomeComponentProps>;
}

const WorkspaceFallback = () => (
  <div className="pv-surface p-10 flex items-center justify-center">
    <div className="h-7 w-7 animate-spin rounded-full border-2 border-current border-t-transparent opacity-70" />
  </div>
);

export const PreviewInstance: React.FC<PreviewInstanceProps> = ({
  previewId,
  LandingComponent,
  AuthComponent,
  ShellComponent,
  HomeComponent,
}) => {
  const theme = PREVIEW_THEMES[previewId];
  const { notify } = useNotification();
  const app = usePreviewApp(previewId);

  useEffect(() => {
    const linkId = `pv-font-${previewId}`;
    if (!document.getElementById(linkId)) {
      const link = document.createElement('link');
      link.id = linkId;
      link.rel = 'stylesheet';
      link.href = theme.fontsUrl;
      document.head.appendChild(link);
    }

    const rootEl = document.documentElement;
    const wasDark = rootEl.classList.contains('dark');
    if (theme.mode === 'dark') {
      rootEl.classList.add('dark');
    } else {
      rootEl.classList.remove('dark');
    }
    return () => {
      if (wasDark) rootEl.classList.add('dark');
      else rootEl.classList.remove('dark');
    };
  }, [previewId, theme.fontsUrl, theme.mode]);

  if (app.isAuthRoute) {
    return (
      <AuthComponent
        initialMode={app.subPath === '/register' ? 'register' : 'login'}
        onAuthenticated={app.completeAuthentication}
        onBackToLanding={app.navigateToLanding}
      />
    );
  }

  if (app.isLandingRoute) {
    return (
      <LandingComponent
        isAuthenticated={app.isAuthenticated}
        onEnterStudio={app.navigateToStudioHome}
        onLogin={app.navigateToLogin}
      />
    );
  }

  const renderView = () => {
    switch (app.currentView) {
      case 'home':
        return (
          <HomeComponent
            onSelectFeature={app.handleSelectFeature}
            onNavigate={app.handleNavigate}
            onOpenCheckin={() => app.setShowCheckin(true)}
            isMaintenance={app.maintenanceMode.isActive && app.userRole !== 'admin'}
            maintenanceMessage={app.maintenanceMode.message}
            featureMaintenance={app.userRole !== 'admin' ? app.featureMaintenance : undefined}
          />
        );
      case 'admin':
        return <Admin lang={app.lang} isAdmin={app.userRole === 'admin'} />;
      case 'settings':
        return (
          <Settings
            lang={app.lang}
            onLogout={app.handleLogout}
            onNavigate={app.handleNavigate}
            isAdmin={app.userRole === 'admin'}
          />
        );
      case 'guide':
        return <Guide lang={app.lang} />;
      case 'about':
        return <About lang={app.lang} />;
      case 'support':
        return <Support lang={app.lang} onNavigate={app.handleNavigate} />;
      case 'gallery':
        return <Gallery lang={app.lang} />;
      case 'prompt_library':
        return (
          <PromptLibrary
            onUsePrompt={(featureId) => {
              app.handleNavigateToFeature(featureId || APP_CONFIG.main_features[0].id);
            }}
          />
        );
      case 'dance_video_orders':
        return <DanceVideoOrders />;
      case 'topup':
        return <TopUp lang={app.lang} onNavigate={app.handleNavigate} />;
      case 'payment_gateway':
        return app.pendingTransaction ? (
          <ManualPaymentGateway
            transaction={app.pendingTransaction}
            onSuccess={() => {
              notify('Giao dịch đã được ghi nhận! Vui lòng chờ Admin duyệt.', 'info');
              app.handleNavigate('topup');
            }}
            onCancel={() => app.handleNavigate('topup')}
          />
        ) : (
          <TopUp lang={app.lang} onNavigate={app.handleNavigate} />
        );
      default:
        return null;
    }
  };

  return (
    <ShellComponent
      currentView={app.currentView}
      selectedFeature={app.selectedFeature}
      isAuthenticated={app.isAuthenticated}
      userRole={app.userRole}
      showCheckin={app.showCheckin}
      setShowCheckin={app.setShowCheckin}
      onNavigate={app.handleNavigate}
      onLogin={app.navigateToLogin}
      onLogout={app.handleLogout}
      onBackToLanding={app.navigateToLanding}
    >
      <SystemAnnouncementModal
        config={app.showSystemAnnouncement ? app.systemAnnouncement : null}
        mode={app.isMobileViewport ? 'mobile' : 'desktop'}
        onClose={() => {
          dismissSystemAnnouncement(app.systemAnnouncement);
          app.setShowSystemAnnouncement(false);
        }}
      />
      <AppEventPopup
        data={app.eventPopup}
        mode={app.isMobileViewport ? 'mobile' : 'desktop'}
        onClose={() => app.setEventPopup(null)}
        onAction={() => {
          const target = app.eventPopup?.type === 'payment_success' ? 'topup' : 'gallery';
          app.setEventPopup(null);
          app.handleNavigate(target);
        }}
      />

      {app.maintenanceMode.isActive && app.userRole !== 'admin' && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="pv-surface p-8 max-w-md w-full text-center space-y-5">
            <div className="w-16 h-16 bg-red-500/15 rounded-full flex items-center justify-center mx-auto">
              <Icons.AlertTriangle className="w-8 h-8 text-red-500" />
            </div>
            <h2 className="pv-display text-2xl font-bold">Hệ Thống Đang Bảo Trì</h2>
            <p className="pv-muted text-sm leading-relaxed">
              {app.maintenanceMode.message || 'Hệ thống đang bảo trì, vui lòng quay lại sau.'}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="pv-btn pv-btn-primary px-6 py-3 text-sm font-bold w-full"
            >
              Tải lại trang
            </button>
          </div>
        </div>
      )}

      {app.currentView === 'home' ? (
        <Suspense fallback={<WorkspaceFallback />}>{renderView()}</Suspense>
      ) : (
        <div className="pv-workspace">
          <div className="flex items-center justify-between border-b border-indigo-400/20 pb-3 mb-4">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
              <span className="ml-2 text-xs font-mono font-bold text-indigo-200">
                {app.currentView === 'tool_workspace' && app.selectedFeature
                  ? `${app.selectedFeature.name.vi} — Studio.app`
                  : `${app.currentView.toUpperCase()}.app`}
              </span>
            </div>
            <button
              type="button"
              onClick={() => app.handleNavigate('home')}
              className="px-3 py-1 rounded-full bg-white/10 hover:bg-white/15 text-[11px] font-bold text-slate-200 transition-colors"
            >
              ← Trang chủ OS
            </button>
          </div>
          <Suspense fallback={<WorkspaceFallback />}>
            {app.currentView === 'tool_workspace' && app.selectedFeature ? (
              app.selectedFeature.toolType === 'generation' && app.selectedFeature.id !== 'ai_image_tool' ? (
                <Preview10ImageStudio
                  feature={app.selectedFeature}
                  onNavigateToFeature={app.handleNavigateToFeature}
                  onNavigateView={app.handleNavigate}
                />
              ) : app.selectedFeature.toolType === 'video' ? (
                <Preview10VideoStudio
                  feature={app.selectedFeature}
                  onNavigateToFeature={app.handleNavigateToFeature}
                  onNavigateView={app.handleNavigate}
                />
              ) : (
                <ToolWorkspace
                  feature={app.selectedFeature}
                  lang={app.lang}
                  onNavigateToFeature={app.handleNavigateToFeature}
                  onNavigateView={app.handleNavigate}
                />
              )
            ) : (
              renderView()
            )}
          </Suspense>
        </div>
      )}

      <AppTour
        surface={app.isMobileViewport ? 'mobile' : 'desktop'}
        screen={app.currentView}
        featureId={app.currentView === 'tool_workspace' ? app.selectedFeature?.id : undefined}
        disabled={!app.isAuthenticated || app.currentView === 'admin'}
      />
    </ShellComponent>
  );
};
