import React, { useEffect, useRef } from 'react';
import { PreviewAuthComponentProps } from '../shared/PreviewInstance';
import { ThreeStage } from '../shared/ThreeStage';
import { animateAuthFormSwap, animatePageEntrance, triggerClickRipple } from '../shared/motionEngine';
import { useAuthForm } from '../shared/useAuthForm';

export const Preview10Auth: React.FC<PreviewAuthComponentProps> = ({
  initialMode,
  onAuthenticated,
  onBackToLanding,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const prismRef = useRef<HTMLDivElement | null>(null);
  const form = useAuthForm('preview10', initialMode, onAuthenticated);

  useEffect(() => animatePageEntrance(rootRef.current, 'pearl-elastic'), []);

  const handleToggle = (next: 'login' | 'register', e: React.MouseEvent<HTMLButtonElement>) => {
    triggerClickRipple(e, '#EC4899');
    const dir = next === 'register' ? 1 : -1;
    form.switchMode(next);
    requestAnimationFrame(() => animateAuthFormSwap(prismRef.current, 'prism-refract', dir));
  };

  return (
    <div ref={rootRef} className="pv-root pv-theme-10 min-h-screen relative flex items-center justify-center p-4">
      <ThreeStage sceneKind="iridescent-torus-knot" intensity={1.2} />

      <div className="relative z-10 w-full max-w-md pv-surface p-8 space-y-5">
        <div className="flex items-center justify-between">
          <button type="button" onClick={onBackToLanding} className="text-xs font-bold text-[#64748B] hover:text-[#0F172A]">
            ← Trang chủ
          </button>
          <span className="text-xs font-bold bg-gradient-to-r from-[#6366F1] to-[#EC4899] bg-clip-text text-transparent">
            PEARL PASS
          </span>
        </div>

        <div className="grid grid-cols-2 p-1 rounded-full bg-indigo-50">
          <button
            type="button"
            onClick={(e) => handleToggle('login', e)}
            className={`py-2 rounded-full text-xs font-bold ${form.mode === 'login' ? 'bg-gradient-to-r from-[#6366F1] to-[#EC4899] text-white' : 'text-[#64748B]'}`}
          >
            Đăng nhập
          </button>
          <button
            type="button"
            onClick={(e) => handleToggle('register', e)}
            className={`py-2 rounded-full text-xs font-bold ${form.mode === 'register' ? 'bg-gradient-to-r from-[#6366F1] to-[#EC4899] text-white' : 'text-[#64748B]'}`}
          >
            Đăng ký
          </button>
        </div>

        <div ref={prismRef} className="space-y-4">
          <form onSubmit={form.handleSubmit} className="space-y-3">
            {form.mode === 'register' && (
              <input
                type="text"
                value={form.displayName}
                onChange={(e) => form.setDisplayName(e.target.value)}
                placeholder="Tên hiển thị"
                className="w-full rounded-2xl bg-indigo-50/70 border border-indigo-200 px-4 py-3 text-sm outline-none"
              />
            )}
            <input
              type="email"
              value={form.email}
              onChange={(e) => form.setEmail(e.target.value)}
              placeholder="Email"
              className="w-full rounded-2xl bg-indigo-50/70 border border-indigo-200 px-4 py-3 text-sm outline-none"
            />
            <input
              type={form.showPassword ? 'text' : 'password'}
              value={form.password}
              onChange={(e) => form.setPassword(e.target.value)}
              placeholder="Mật khẩu"
              className="w-full rounded-2xl bg-indigo-50/70 border border-indigo-200 px-4 py-3 text-sm outline-none"
            />
            {form.mode === 'register' && (
              <input
                type={form.showPassword ? 'text' : 'password'}
                value={form.confirmPassword}
                onChange={(e) => form.setConfirmPassword(e.target.value)}
                placeholder="Xác nhận mật khẩu"
                className="w-full rounded-2xl bg-indigo-50/70 border border-indigo-200 px-4 py-3 text-sm outline-none"
              />
            )}
            <button type="submit" disabled={form.isLoading} className="w-full py-3 rounded-full bg-gradient-to-r from-[#6366F1] to-[#EC4899] text-white text-sm font-bold shadow-md">
              {form.isLoading ? 'Đang xử lý...' : form.mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}
            </button>
          </form>

          <button
            type="button"
            disabled={form.isLoading}
            onClick={() => void form.handleGoogleLogin()}
            className="w-full py-2.5 rounded-full bg-white border border-indigo-200 text-xs font-bold"
          >
            Tiếp tục với Google
          </button>
        </div>
      </div>
    </div>
  );
};
