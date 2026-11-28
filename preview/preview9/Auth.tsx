import React, { useEffect, useRef } from 'react';
import { PreviewAuthComponentProps } from '../shared/PreviewInstance';
import { ThreeStage } from '../shared/ThreeStage';
import { animateAuthFormSwap, animatePageEntrance, triggerClickRipple } from '../shared/motionEngine';
import { useAuthForm } from '../shared/useAuthForm';

export const Preview9Auth: React.FC<PreviewAuthComponentProps> = ({
  initialMode,
  onAuthenticated,
  onBackToLanding,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const blockRef = useRef<HTMLDivElement | null>(null);
  const form = useAuthForm('preview9', initialMode, onAuthenticated);

  useEffect(() => animatePageEntrance(rootRef.current, 'bauhaus-lock'), []);

  const handleToggle = (next: 'login' | 'register', e: React.MouseEvent<HTMLButtonElement>) => {
    triggerClickRipple(e, '#D62828');
    const dir = next === 'register' ? 1 : -1;
    form.switchMode(next);
    requestAnimationFrame(() => animateAuthFormSwap(blockRef.current, 'geometric-split', dir));
  };

  return (
    <div ref={rootRef} className="pv-root pv-theme-9 min-h-screen relative flex items-center justify-center p-4">
      <ThreeStage sceneKind="bauhaus-primitives" intensity={1.1} />

      <div className="relative z-10 w-full max-w-3xl border-4 border-[#141414] bg-white grid grid-cols-1 md:grid-cols-12 shadow-[12px_12px_0px_#003049]">
        <div className="md:col-span-5 bg-[#003049] text-white p-8 flex flex-col justify-between border-b-4 md:border-b-0 md:border-r-4 border-[#141414]">
          <button type="button" onClick={onBackToLanding} className="text-xs font-bold uppercase text-[#F77F00] text-left">
            ← TRANG CHỦ
          </button>
          <div className="space-y-3">
            <div className="w-12 h-12 bg-[#D62828]" />
            <h1 className="pv-display text-3xl uppercase leading-tight">
              {form.mode === 'login' ? 'ĐĂNG NHẬP STUDIO' : 'ĐĂNG KÝ MỚI'}
            </h1>
          </div>
          <div className="text-[11px] uppercase">BAUHAUS CONSTRUCTIVISM</div>
        </div>

        <div className="md:col-span-7 p-6 md:p-8 space-y-5">
          <div className="grid grid-cols-2 border-2 border-[#141414]">
            <button
              type="button"
              onClick={(e) => handleToggle('login', e)}
              className={`py-2.5 text-xs font-bold uppercase border-r-2 border-[#141414] ${form.mode === 'login' ? 'bg-[#F77F00]' : 'bg-white'}`}
            >
              ĐĂNG NHẬP
            </button>
            <button
              type="button"
              onClick={(e) => handleToggle('register', e)}
              className={`py-2.5 text-xs font-bold uppercase ${form.mode === 'register' ? 'bg-[#F77F00]' : 'bg-white'}`}
            >
              ĐĂNG KÝ
            </button>
          </div>

          <div ref={blockRef} className="space-y-4">
            <form onSubmit={form.handleSubmit} className="space-y-3">
              {form.mode === 'register' && (
                <input
                  type="text"
                  value={form.displayName}
                  onChange={(e) => form.setDisplayName(e.target.value)}
                  placeholder="TÊN HIỂN THỊ"
                  className="w-full border-2 border-[#141414] px-3 py-2.5 text-sm outline-none"
                />
              )}
              <input
                type="email"
                value={form.email}
                onChange={(e) => form.setEmail(e.target.value)}
                placeholder="EMAIL"
                className="w-full border-2 border-[#141414] px-3 py-2.5 text-sm outline-none"
              />
              <input
                type={form.showPassword ? 'text' : 'password'}
                value={form.password}
                onChange={(e) => form.setPassword(e.target.value)}
                placeholder="MẬT KHẨU"
                className="w-full border-2 border-[#141414] px-3 py-2.5 text-sm outline-none"
              />
              {form.mode === 'register' && (
                <input
                  type={form.showPassword ? 'text' : 'password'}
                  value={form.confirmPassword}
                  onChange={(e) => form.setConfirmPassword(e.target.value)}
                  placeholder="XÁC NHẬN MẬT KHẨU"
                  className="w-full border-2 border-[#141414] px-3 py-2.5 text-sm outline-none"
                />
              )}
              <button type="submit" disabled={form.isLoading} className="pv-btn pv-btn-primary w-full py-3 text-xs font-bold uppercase">
                {form.isLoading ? 'ĐANG XỬ LÝ...' : form.mode === 'login' ? 'TIẾP TỤC →' : 'TẠO TÀI KHOẢN →'}
              </button>
            </form>

            <button
              type="button"
              disabled={form.isLoading}
              onClick={() => void form.handleGoogleLogin()}
              className="w-full border-2 border-[#141414] bg-[#EAE5DA] py-2.5 text-xs font-bold uppercase"
            >
              GOOGLE OAUTH
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
