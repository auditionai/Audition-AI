import React, { useEffect, useRef } from 'react';
import { PreviewAuthComponentProps } from '../shared/PreviewInstance';
import { PvIcon } from '../shared/PreviewIcons';
import { ThreeStage } from '../shared/ThreeStage';
import { animateAuthFormSwap, animatePageEntrance, triggerClickRipple } from '../shared/motionEngine';
import { useAuthForm } from '../shared/useAuthForm';

export const Preview6Auth: React.FC<PreviewAuthComponentProps> = ({
  initialMode,
  onAuthenticated,
  onBackToLanding,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const podRef = useRef<HTMLDivElement | null>(null);
  const form = useAuthForm('preview6', initialMode, onAuthenticated);

  useEffect(() => animatePageEntrance(rootRef.current, 'ocean-sine'), []);

  const handleToggle = (next: 'login' | 'register', e: React.MouseEvent<HTMLButtonElement>) => {
    triggerClickRipple(e, '#2DD4BF');
    const dir = next === 'register' ? 1 : -1;
    form.switchMode(next);
    requestAnimationFrame(() => animateAuthFormSwap(podRef.current, 'liquid-morph', dir));
  };

  return (
    <div ref={rootRef} className="pv-root pv-theme-6 min-h-screen relative flex items-center justify-center p-4">
      <ThreeStage sceneKind="bioluminescent-caustics" intensity={1.2} />

      <div className="relative z-10 w-full max-w-md pv-surface p-7 md:p-9 space-y-5">
        <div className="flex items-center justify-between">
          <button type="button" onClick={onBackToLanding} className="text-xs text-[#7AB8B4] hover:text-white">
            ← Trang chủ
          </button>
          <span className="text-xs text-[#2DD4BF] font-bold">ABYSSAL POD</span>
        </div>

        <div className="grid grid-cols-2 p-1 rounded-full bg-[#041418]/60 border border-[#2DD4BF]/25">
          <button
            type="button"
            onClick={(e) => handleToggle('login', e)}
            className={`py-2 rounded-full text-xs font-bold ${form.mode === 'login' ? 'bg-[#2DD4BF] text-[#03221F]' : 'text-[#7AB8B4]'}`}
          >
            Đăng nhập
          </button>
          <button
            type="button"
            onClick={(e) => handleToggle('register', e)}
            className={`py-2 rounded-full text-xs font-bold ${form.mode === 'register' ? 'bg-[#2DD4BF] text-[#03221F]' : 'text-[#7AB8B4]'}`}
          >
            Đăng ký
          </button>
        </div>

        <div ref={podRef} className="space-y-4">
          <form onSubmit={form.handleSubmit} className="space-y-3">
            {form.mode === 'register' && (
              <input
                type="text"
                value={form.displayName}
                onChange={(e) => form.setDisplayName(e.target.value)}
                placeholder="Tên hiển thị"
                className="w-full rounded-[18px] bg-[#041418]/70 border border-[#2DD4BF]/30 px-4 py-3 text-sm outline-none focus:border-[#2DD4BF]"
              />
            )}
            <input
              type="email"
              value={form.email}
              onChange={(e) => form.setEmail(e.target.value)}
              placeholder="Email"
              className="w-full rounded-[18px] bg-[#041418]/70 border border-[#2DD4BF]/30 px-4 py-3 text-sm outline-none focus:border-[#2DD4BF]"
            />
            <div className="flex rounded-[18px] bg-[#041418]/70 border border-[#2DD4BF]/30 px-4">
              <input
                type={form.showPassword ? 'text' : 'password'}
                value={form.password}
                onChange={(e) => form.setPassword(e.target.value)}
                placeholder="Mật khẩu"
                className="w-full py-3 text-sm outline-none bg-transparent"
              />
              <button type="button" onClick={() => form.setShowPassword((p) => !p)} className="text-[#7AB8B4]">
                <PvIcon name={form.showPassword ? 'eyeOff' : 'eye'} previewId="preview6" size={16} />
              </button>
            </div>
            {form.mode === 'register' && (
              <input
                type={form.showPassword ? 'text' : 'password'}
                value={form.confirmPassword}
                onChange={(e) => form.setConfirmPassword(e.target.value)}
                placeholder="Xác nhận mật khẩu"
                className="w-full rounded-[18px] bg-[#041418]/70 border border-[#2DD4BF]/30 px-4 py-3 text-sm outline-none focus:border-[#2DD4BF]"
              />
            )}
            <button type="submit" disabled={form.isLoading} className="pv-btn pv-btn-primary w-full py-3 rounded-full text-sm font-bold">
              {form.isLoading ? 'Đang kết nối...' : form.mode === 'login' ? 'Đăng nhập' : 'Đăng ký'}
            </button>
          </form>

          <button
            type="button"
            disabled={form.isLoading}
            onClick={() => void form.handleGoogleLogin()}
            className="w-full py-2.5 rounded-full border border-[#2DD4BF]/30 text-xs font-semibold hover:bg-white/5"
          >
            Tiếp tục với Google
          </button>
        </div>
      </div>
    </div>
  );
};
