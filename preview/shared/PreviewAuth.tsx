import React, { useEffect, useRef, useState } from 'react';
import { useNotification } from '../../components/NotificationSystem';
import { getSupabaseSession, signInWithEmail, signInWithGoogle, signUpWithEmail } from '../../services/supabaseClient';
import { animateAuthFormSwap, animatePageEntrance, triggerClickRipple } from './motionEngine';
import { PvIcon } from './PreviewIcons';
import { PREVIEW_THEMES, PreviewId } from './themes';
import { ThreeStage } from './ThreeStage';

interface PreviewAuthProps {
  previewId: PreviewId;
  initialMode: 'login' | 'register';
  onAuthenticated: () => void;
  onBackToLanding: () => void;
}

export const PreviewAuth: React.FC<PreviewAuthProps> = ({
  previewId,
  initialMode,
  onAuthenticated,
  onBackToLanding,
}) => {
  const theme = PREVIEW_THEMES[previewId];
  const { notify } = useNotification();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const formPanelRef = useRef<HTMLDivElement | null>(null);

  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    return animatePageEntrance(rootRef.current, theme.motionPreset);
  }, [theme.motionPreset]);

  useEffect(() => {
    void getSupabaseSession().then((session) => {
      if (session) onAuthenticated();
    });
  }, [onAuthenticated]);

  const handleModeSwitch = (nextMode: 'login' | 'register', e?: React.MouseEvent<HTMLElement>) => {
    if (e) triggerClickRipple(e, theme.accent);
    if (nextMode === mode) return;
    const direction = nextMode === 'register' ? 1 : -1;
    setMode(nextMode);
    const params = new URLSearchParams(window.location.search);
    const next = params.get('next');
    const query = next ? `?next=${encodeURIComponent(next)}` : '';
    window.history.replaceState({}, '', `/${previewId}/${nextMode}${query}`);
    requestAnimationFrame(() => {
      animateAuthFormSwap(formPanelRef.current, theme.authTransition, direction);
    });
  };

  const validate = () => {
    if (!email.trim() || !password.trim()) {
      notify('Vui lòng nhập email và mật khẩu.', 'warning');
      return false;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      notify('Địa chỉ email không hợp lệ.', 'warning');
      return false;
    }
    if (password.length < 6) {
      notify('Mật khẩu cần ít nhất 6 ký tự.', 'warning');
      return false;
    }
    if (mode === 'register' && !displayName.trim()) {
      notify('Vui lòng nhập tên hiển thị.', 'warning');
      return false;
    }
    if (mode === 'register' && password !== confirmPassword) {
      notify('Mật khẩu xác nhận không khớp.', 'warning');
      return false;
    }
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setIsLoading(true);
    try {
      const result =
        mode === 'login'
          ? await signInWithEmail(email.trim(), password)
          : await signUpWithEmail(email.trim(), password, displayName.trim());

      if (result.error) {
        notify(result.error.message || 'Không thể xác thực tài khoản.', 'error');
        return;
      }
      if (mode === 'register' && !result.data?.session) {
        notify('Đăng ký thành công. Hãy kiểm tra email để xác nhận tài khoản.', 'success');
        return;
      }
      notify(mode === 'login' ? 'Đăng nhập thành công!' : 'Tạo tài khoản thành công!', 'success');
      onAuthenticated();
    } catch (error: any) {
      notify(error?.message || 'Không thể xác thực tài khoản.', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleLogin = async (e: React.MouseEvent<HTMLButtonElement>) => {
    triggerClickRipple(e, theme.accent);
    setIsLoading(true);
    try {
      const redirectTo = `${window.location.origin}${window.location.pathname}${window.location.search}`;
      const { error } = await signInWithGoogle(redirectTo);
      if (error) {
        notify(error.message || 'Không thể kết nối Google.', 'error');
        setIsLoading(false);
      }
    } catch (error: any) {
      notify(error?.message || 'Không thể kết nối Google.', 'error');
      setIsLoading(false);
    }
  };

  return (
    <div
      ref={rootRef}
      className={`pv-root pv-theme-${theme.number} pv-auth-page min-h-screen relative flex items-center justify-center p-4 md:p-8 overflow-hidden`}
      data-preview-layout={theme.layoutKind}
    >
      <ThreeStage sceneKind={theme.threeScene} intensity={1.15} />

      <div className="pv-auth-shell relative z-10 w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Editorial / Interactive Visual Column */}
        <div
          data-pv-animate
          className="pv-surface pv-auth-showcase lg:col-span-6 p-6 md:p-10 flex flex-col justify-between gap-8"
        >
          <div className="flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={(e) => {
                triggerClickRipple(e, theme.accent);
                onBackToLanding();
              }}
              className="pv-btn pv-btn-ghost inline-flex items-center gap-2 text-xs font-semibold px-3 py-2"
            >
              <PvIcon name="arrowRight" previewId={previewId} size={15} className="rotate-180" />
              <span>Trang chủ</span>
            </button>
            <span className="pv-badge text-[11px] font-mono px-3 py-1">
              PREVIEW {String(theme.number).padStart(2, '0')} · {theme.name}
            </span>
          </div>

          <div className="space-y-4">
            <div className="pv-pill inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium">
              <PvIcon name="sparkles" previewId={previewId} size={14} />
              <span>AUDITION AI STUDIO v42.0</span>
            </div>
            <h1 className="pv-display text-3xl md:text-5xl leading-[1.08] tracking-tight">
              {mode === 'login' ? 'Bước vào sân khấu sáng tạo 3D' : 'Khởi tạo hồ sơ nghệ sĩ AI'}
            </h1>
            <p className="pv-muted text-sm md:text-base leading-relaxed">
              {theme.tagline}. Đăng nhập hoặc đăng ký ngay trên cùng một không gian chuyển cảnh mượt mà để mở khóa 14 công cụ tạo ảnh, video AI và đồng bộ Vcoin realtime.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3">
            {[
              { label: 'Công cụ AI', value: '14+' },
              { label: 'Độ phân giải', value: '4K' },
              { label: 'Realtime', value: '24/7' },
            ].map((item) => (
              <div key={item.label} className="pv-subcard p-3">
                <div className="pv-display text-xl md:text-2xl font-bold">{item.value}</div>
                <div className="pv-muted text-[11px] mt-0.5">{item.label}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Right Unified Login / Register Card */}
        <div
          data-pv-animate
          className="pv-surface pv-auth-card lg:col-span-6 p-6 md:p-10 flex flex-col justify-center"
        >
          {/* Animated Mode Switcher Pill */}
          <div className="pv-segmented relative grid grid-cols-2 p-1.5 mb-7">
            <button
              type="button"
              onClick={(e) => handleModeSwitch('login', e)}
              className={`pv-seg-btn relative z-10 py-2.5 text-xs md:text-sm font-bold flex items-center justify-center gap-2 transition-all ${
                mode === 'login' ? 'is-active' : ''
              }`}
            >
              <PvIcon name="login" previewId={previewId} size={16} />
              <span>Đăng nhập</span>
            </button>
            <button
              type="button"
              onClick={(e) => handleModeSwitch('register', e)}
              className={`pv-seg-btn relative z-10 py-2.5 text-xs md:text-sm font-bold flex items-center justify-center gap-2 transition-all ${
                mode === 'register' ? 'is-active' : ''
              }`}
            >
              <PvIcon name="register" previewId={previewId} size={16} />
              <span>Đăng ký</span>
            </button>
          </div>

          <div ref={formPanelRef} className="space-y-5">
            <div>
              <h2 className="pv-display text-2xl font-bold">
                {mode === 'login' ? 'Chào mừng trở lại' : 'Tạo tài khoản mới'}
              </h2>
              <p className="pv-muted text-xs mt-1">
                {mode === 'login'
                  ? 'Sử dụng email hoặc Google để tiếp tục vào Studio.'
                  : 'Đăng ký nhanh để nhận quyền truy cập toàn bộ Studio AI.'}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold block">Tên hiển thị</label>
                  <div className="pv-input-wrap flex items-center gap-2.5 px-3.5 py-2.5">
                    <PvIcon name="user" previewId={previewId} size={16} className="pv-muted shrink-0" />
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="VD: Dancer Studio"
                      className="pv-input-raw w-full bg-transparent outline-none text-sm"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-semibold block">Email</label>
                <div className="pv-input-wrap flex items-center gap-2.5 px-3.5 py-2.5">
                  <PvIcon name="mail" previewId={previewId} size={16} className="pv-muted shrink-0" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@auditionai.vn"
                    autoComplete="email"
                    className="pv-input-raw w-full bg-transparent outline-none text-sm"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold block">Mật khẩu</label>
                <div className="pv-input-wrap flex items-center gap-2.5 px-3.5 py-2.5">
                  <PvIcon name="lock" previewId={previewId} size={16} className="pv-muted shrink-0" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Tối thiểu 6 ký tự"
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    className="pv-input-raw w-full bg-transparent outline-none text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="pv-muted hover:opacity-100 opacity-75 transition-opacity"
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  >
                    <PvIcon name={showPassword ? 'eyeOff' : 'eye'} previewId={previewId} size={16} />
                  </button>
                </div>
              </div>

              {mode === 'register' && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold block">Xác nhận mật khẩu</label>
                  <div className="pv-input-wrap flex items-center gap-2.5 px-3.5 py-2.5">
                    <PvIcon name="lock" previewId={previewId} size={16} className="pv-muted shrink-0" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Nhập lại mật khẩu"
                      autoComplete="new-password"
                      className="pv-input-raw w-full bg-transparent outline-none text-sm"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={isLoading}
                onClick={(e) => triggerClickRipple(e, '#ffffff')}
                className="pv-btn pv-btn-primary w-full py-3 px-5 text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <span>{isLoading ? 'Đang xử lý...' : mode === 'login' ? 'Đăng nhập vào Studio' : 'Tạo tài khoản ngay'}</span>
                <PvIcon name="arrowRight" previewId={previewId} size={16} />
              </button>
            </form>

            <div className="flex items-center gap-3">
              <div className="h-px flex-1 pv-divider" />
              <span className="pv-muted text-[11px] font-mono uppercase">Hoặc</span>
              <div className="h-px flex-1 pv-divider" />
            </div>

            <button
              type="button"
              disabled={isLoading}
              onClick={handleGoogleLogin}
              className="pv-btn pv-btn-secondary w-full py-2.5 px-4 text-sm font-semibold flex items-center justify-center gap-2.5"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#EA4335" d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.9-5.4 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.4 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.8 9.1-9.2 0-.6-.1-1.1-.2-1.6H12z" />
              </svg>
              <span>Tiếp tục với Google</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
