import React, { useEffect, useRef } from 'react';
import { PreviewAuthComponentProps } from '../shared/PreviewInstance';
import { PvIcon } from '../shared/PreviewIcons';
import { ThreeStage } from '../shared/ThreeStage';
import { animateAuthFormSwap, animatePageEntrance, triggerClickRipple } from '../shared/motionEngine';
import { useAuthForm } from '../shared/useAuthForm';

export const Preview5Auth: React.FC<PreviewAuthComponentProps> = ({
  initialMode,
  onAuthenticated,
  onBackToLanding,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const curtainRef = useRef<HTMLDivElement | null>(null);
  const form = useAuthForm('preview5', initialMode, onAuthenticated);

  useEffect(() => animatePageEntrance(rootRef.current, 'silk-curtain'), []);

  const handleToggle = (next: 'login' | 'register', e: React.MouseEvent<HTMLButtonElement>) => {
    triggerClickRipple(e, '#D4AF37');
    const dir = next === 'register' ? 1 : -1;
    form.switchMode(next);
    requestAnimationFrame(() => animateAuthFormSwap(curtainRef.current, 'curtain-crossfade', dir));
  };

  return (
    <div ref={rootRef} className="pv-root pv-theme-5 min-h-screen relative grid grid-cols-1 lg:grid-cols-2">
      <ThreeStage sceneKind="velvet-gold-wave" intensity={1} />

      {/* Left Full-Height Lookbook Portrait */}
      <div className="hidden lg:flex relative z-10 p-12 flex-col justify-between border-r border-[#D4AF37]/20">
        <button type="button" onClick={onBackToLanding} className="text-xs uppercase tracking-[0.25em] text-[#D4AF37] text-left">
          ← Maison Audition
        </button>
        <div className="space-y-4 max-w-md">
          <div className="text-xs uppercase tracking-[0.3em] text-[#B8AA99]">Private Invitation</div>
          <h1 className="pv-display text-5xl leading-tight">
            Bước vào <span className="italic text-[#D4AF37]">xưởng sáng tạo</span> riêng tư.
          </h1>
        </div>
        <div className="text-xs text-[#B8AA99]">AUDITION AI · VELVET ATELIER</div>
      </div>

      {/* Right Silk Curtain Form */}
      <div className="relative z-10 flex items-center justify-center p-6 md:p-12">
        <div className="w-full max-w-md space-y-6">
          <button type="button" onClick={onBackToLanding} className="lg:hidden text-xs uppercase tracking-widest text-[#D4AF37]">
            ← Quay lại
          </button>

          <div className="flex border-b border-[#D4AF37]/25">
            <button
              type="button"
              onClick={(e) => handleToggle('login', e)}
              className={`flex-1 pb-3 text-xs uppercase tracking-[0.2em] border-b-2 transition-colors ${
                form.mode === 'login' ? 'border-[#D4AF37] text-[#D4AF37] font-bold' : 'border-transparent text-[#B8AA99]'
              }`}
            >
              Đăng nhập
            </button>
            <button
              type="button"
              onClick={(e) => handleToggle('register', e)}
              className={`flex-1 pb-3 text-xs uppercase tracking-[0.2em] border-b-2 transition-colors ${
                form.mode === 'register' ? 'border-[#D4AF37] text-[#D4AF37] font-bold' : 'border-transparent text-[#B8AA99]'
              }`}
            >
              Đăng ký
            </button>
          </div>

          <div ref={curtainRef} className="space-y-4">
            <form onSubmit={form.handleSubmit} className="space-y-4">
              {form.mode === 'register' && (
                <input
                  type="text"
                  value={form.displayName}
                  onChange={(e) => form.setDisplayName(e.target.value)}
                  placeholder="Tên nghệ danh"
                  className="w-full bg-[#1D1714] border border-[#D4AF37]/30 px-4 py-3 text-sm outline-none focus:border-[#D4AF37]"
                />
              )}
              <input
                type="email"
                value={form.email}
                onChange={(e) => form.setEmail(e.target.value)}
                placeholder="Email"
                className="w-full bg-[#1D1714] border border-[#D4AF37]/30 px-4 py-3 text-sm outline-none focus:border-[#D4AF37]"
              />
              <div className="flex bg-[#1D1714] border border-[#D4AF37]/30 px-4">
                <input
                  type={form.showPassword ? 'text' : 'password'}
                  value={form.password}
                  onChange={(e) => form.setPassword(e.target.value)}
                  placeholder="Mật khẩu"
                  className="w-full py-3 text-sm outline-none bg-transparent"
                />
                <button type="button" onClick={() => form.setShowPassword((p) => !p)} className="text-[#B8AA99]">
                  <PvIcon name={form.showPassword ? 'eyeOff' : 'eye'} previewId="preview5" size={16} />
                </button>
              </div>
              {form.mode === 'register' && (
                <input
                  type={form.showPassword ? 'text' : 'password'}
                  value={form.confirmPassword}
                  onChange={(e) => form.setConfirmPassword(e.target.value)}
                  placeholder="Xác nhận mật khẩu"
                  className="w-full bg-[#1D1714] border border-[#D4AF37]/30 px-4 py-3 text-sm outline-none focus:border-[#D4AF37]"
                />
              )}
              <button type="submit" disabled={form.isLoading} className="pv-btn pv-btn-primary w-full py-3 text-xs uppercase tracking-[0.2em] font-bold">
                {form.isLoading ? 'Đang xác thực...' : form.mode === 'login' ? 'Vào Atelier' : 'Tạo thẻ thành viên'}
              </button>
            </form>

            <button
              type="button"
              disabled={form.isLoading}
              onClick={() => void form.handleGoogleLogin()}
              className="w-full border border-[#D4AF37]/30 py-2.5 text-xs text-[#E7D4B5] hover:bg-white/5"
            >
              Tiếp tục với Google
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
