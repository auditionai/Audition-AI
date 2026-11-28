import React, { useEffect, useRef } from 'react';
import { PreviewAuthComponentProps } from '../shared/PreviewInstance';
import { PvIcon } from '../shared/PreviewIcons';
import { ThreeStage } from '../shared/ThreeStage';
import { animateAuthFormSwap, animatePageEntrance, triggerClickRipple } from '../shared/motionEngine';
import { useAuthForm } from '../shared/useAuthForm';

export const Preview2Auth: React.FC<PreviewAuthComponentProps> = ({
  initialMode,
  onAuthenticated,
  onBackToLanding,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const monolithRef = useRef<HTMLDivElement | null>(null);
  const form = useAuthForm('preview2', initialMode, onAuthenticated);

  useEffect(() => animatePageEntrance(rootRef.current, 'spatial-parallax'), []);

  const handleToggle = (next: 'login' | 'register', e: React.MouseEvent<HTMLButtonElement>) => {
    triggerClickRipple(e, '#38BDF8');
    const dir = next === 'register' ? 1 : -1;
    form.switchMode(next);
    requestAnimationFrame(() => animateAuthFormSwap(monolithRef.current, 'depth-zoom', dir));
  };

  return (
    <div ref={rootRef} className="pv-root pv-theme-2 min-h-screen relative flex items-center justify-center p-4">
      <ThreeStage sceneKind="spatial-particles" intensity={1.3} />

      {/* Centered Translucent Spatial Monolith */}
      <div className="relative z-10 w-full max-w-md pv-surface p-7 md:p-9 space-y-6">
        <div className="flex items-center justify-between">
          <button type="button" onClick={onBackToLanding} className="text-xs text-[#94A3B8] hover:text-white">
            ← Trang chủ
          </button>
          <span className="px-2.5 py-0.5 rounded-full bg-[#38BDF8]/15 text-[#7DD3FC] text-[11px] font-mono">
            SPATIAL PASS
          </span>
        </div>

        <div className="p-1 rounded-full bg-white/5 border border-white/10 grid grid-cols-2">
          <button
            type="button"
            onClick={(e) => handleToggle('login', e)}
            className={`py-2 rounded-full text-xs font-bold transition-all ${
              form.mode === 'login' ? 'bg-[#38BDF8] text-[#04121E]' : 'text-[#94A3B8]'
            }`}
          >
            Đăng nhập
          </button>
          <button
            type="button"
            onClick={(e) => handleToggle('register', e)}
            className={`py-2 rounded-full text-xs font-bold transition-all ${
              form.mode === 'register' ? 'bg-[#38BDF8] text-[#04121E]' : 'text-[#94A3B8]'
            }`}
          >
            Đăng ký
          </button>
        </div>

        <div ref={monolithRef} className="space-y-4">
          <div className="text-center">
            <h1 className="text-2xl font-extrabold">{form.mode === 'login' ? 'Kết nối Spatial Studio' : 'Tạo Spatial ID'}</h1>
            <p className="text-xs text-[#94A3B8] mt-1">Không gian sáng tạo 3D đa lớp</p>
          </div>

          <form onSubmit={form.handleSubmit} className="space-y-3.5">
            {form.mode === 'register' && (
              <input
                type="text"
                value={form.displayName}
                onChange={(e) => form.setDisplayName(e.target.value)}
                placeholder="Tên hiển thị"
                className="w-full rounded-2xl bg-white/5 border border-white/15 px-4 py-3 text-sm outline-none focus:border-[#38BDF8]"
              />
            )}
            <input
              type="email"
              value={form.email}
              onChange={(e) => form.setEmail(e.target.value)}
              placeholder="Email"
              className="w-full rounded-2xl bg-white/5 border border-white/15 px-4 py-3 text-sm outline-none focus:border-[#38BDF8]"
            />
            <div className="flex items-center rounded-2xl bg-white/5 border border-white/15 px-4">
              <input
                type={form.showPassword ? 'text' : 'password'}
                value={form.password}
                onChange={(e) => form.setPassword(e.target.value)}
                placeholder="Mật khẩu"
                className="w-full py-3 text-sm outline-none bg-transparent"
              />
              <button type="button" onClick={() => form.setShowPassword((p) => !p)} className="text-[#94A3B8]">
                <PvIcon name={form.showPassword ? 'eyeOff' : 'eye'} previewId="preview2" size={16} />
              </button>
            </div>
            {form.mode === 'register' && (
              <input
                type={form.showPassword ? 'text' : 'password'}
                value={form.confirmPassword}
                onChange={(e) => form.setConfirmPassword(e.target.value)}
                placeholder="Xác nhận mật khẩu"
                className="w-full rounded-2xl bg-white/5 border border-white/15 px-4 py-3 text-sm outline-none focus:border-[#38BDF8]"
              />
            )}
            <button type="submit" disabled={form.isLoading} className="pv-btn pv-btn-primary w-full py-3 rounded-full text-sm font-bold">
              {form.isLoading ? 'Đang xử lý...' : form.mode === 'login' ? 'Đăng nhập' : 'Đăng ký'}
            </button>
          </form>

          <button
            type="button"
            disabled={form.isLoading}
            onClick={() => void form.handleGoogleLogin()}
            className="w-full py-2.5 rounded-full bg-white/5 border border-white/15 text-xs font-semibold hover:bg-white/10"
          >
            Tiếp tục với Google
          </button>
        </div>
      </div>
    </div>
  );
};
