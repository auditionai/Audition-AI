import React, { useEffect, useRef } from 'react';
import { PreviewAuthComponentProps } from '../shared/PreviewInstance';
import { ThreeStage } from '../shared/ThreeStage';
import { animateAuthFormSwap, animatePageEntrance, triggerClickRipple } from '../shared/motionEngine';
import { useAuthForm } from '../shared/useAuthForm';

export const Preview8Auth: React.FC<PreviewAuthComponentProps> = ({
  initialMode,
  onAuthenticated,
  onBackToLanding,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const form = useAuthForm('preview8', initialMode, onAuthenticated);

  useEffect(() => animatePageEntrance(rootRef.current, 'nordic-spring'), []);

  const handleToggle = (next: 'login' | 'register', e: React.MouseEvent<HTMLButtonElement>) => {
    triggerClickRipple(e, '#C86D51');
    const dir = next === 'register' ? 1 : -1;
    form.switchMode(next);
    requestAnimationFrame(() => animateAuthFormSwap(cardRef.current, 'card-flip', dir));
  };

  return (
    <div ref={rootRef} className="pv-root pv-theme-8 min-h-screen relative flex items-center justify-center p-4" style={{ perspective: '1200px' }}>
      <ThreeStage sceneKind="nordic-clay-spheres" intensity={1} />

      <div ref={cardRef} className="relative z-10 w-full max-w-md pv-surface p-8 space-y-5">
        <div className="flex items-center justify-between">
          <button type="button" onClick={onBackToLanding} className="text-xs text-[#6F6A61] hover:text-[#23201C]">
            ← Trang chủ
          </button>
          <span className="pv-badge px-2.5 py-0.5 text-[11px] font-semibold">Nordic Pass</span>
        </div>

        <div className="grid grid-cols-2 p-1 rounded-full bg-[#EFECE4]">
          <button
            type="button"
            onClick={(e) => handleToggle('login', e)}
            className={`py-2 rounded-full text-xs font-bold ${form.mode === 'login' ? 'bg-[#C86D51] text-white' : 'text-[#6F6A61]'}`}
          >
            Đăng nhập
          </button>
          <button
            type="button"
            onClick={(e) => handleToggle('register', e)}
            className={`py-2 rounded-full text-xs font-bold ${form.mode === 'register' ? 'bg-[#C86D51] text-white' : 'text-[#6F6A61]'}`}
          >
            Đăng ký
          </button>
        </div>

        <form onSubmit={form.handleSubmit} className="space-y-3.5">
          {form.mode === 'register' && (
            <input
              type="text"
              value={form.displayName}
              onChange={(e) => form.setDisplayName(e.target.value)}
              placeholder="Tên hiển thị"
              className="w-full rounded-2xl bg-[#EFECE4] px-4 py-3 text-sm outline-none"
            />
          )}
          <input
            type="email"
            value={form.email}
            onChange={(e) => form.setEmail(e.target.value)}
            placeholder="Email"
            className="w-full rounded-2xl bg-[#EFECE4] px-4 py-3 text-sm outline-none"
          />
          <input
            type={form.showPassword ? 'text' : 'password'}
            value={form.password}
            onChange={(e) => form.setPassword(e.target.value)}
            placeholder="Mật khẩu"
            className="w-full rounded-2xl bg-[#EFECE4] px-4 py-3 text-sm outline-none"
          />
          {form.mode === 'register' && (
            <input
              type={form.showPassword ? 'text' : 'password'}
              value={form.confirmPassword}
              onChange={(e) => form.setConfirmPassword(e.target.value)}
              placeholder="Xác nhận mật khẩu"
              className="w-full rounded-2xl bg-[#EFECE4] px-4 py-3 text-sm outline-none"
            />
          )}
          <button type="submit" disabled={form.isLoading} className="pv-btn pv-btn-primary w-full py-3 rounded-full text-sm font-bold">
            {form.isLoading ? 'Đang xử lý...' : form.mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}
          </button>
        </form>

        <button
          type="button"
          disabled={form.isLoading}
          onClick={() => void form.handleGoogleLogin()}
          className="w-full py-2.5 rounded-full bg-[#EFECE4] text-xs font-semibold"
        >
          Tiếp tục với Google
        </button>
      </div>
    </div>
  );
};
