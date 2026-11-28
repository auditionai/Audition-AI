import React, { useEffect, useRef } from 'react';
import { PreviewAuthComponentProps } from '../shared/PreviewInstance';
import { PvIcon } from '../shared/PreviewIcons';
import { ThreeStage } from '../shared/ThreeStage';
import { animateAuthFormSwap, animatePageEntrance, triggerClickRipple } from '../shared/motionEngine';
import { useAuthForm } from '../shared/useAuthForm';

export const Preview3Auth: React.FC<PreviewAuthComponentProps> = ({
  initialMode,
  onAuthenticated,
  onBackToLanding,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const slotRef = useRef<HTMLDivElement | null>(null);
  const form = useAuthForm('preview3', initialMode, onAuthenticated);

  useEffect(() => animatePageEntrance(rootRef.current, 'arcade-beat'), []);

  const handleToggle = (next: 'login' | 'register', e: React.MouseEvent<HTMLButtonElement>) => {
    triggerClickRipple(e, '#84CC16');
    const dir = next === 'register' ? 1 : -1;
    form.switchMode(next);
    requestAnimationFrame(() => animateAuthFormSwap(slotRef.current, 'cartridge-swap', dir));
  };

  return (
    <div ref={rootRef} className="pv-root pv-theme-3 min-h-screen relative flex items-center justify-center p-4">
      <ThreeStage sceneKind="holo-prism" intensity={1.2} />

      <div className="relative z-10 w-full max-w-lg pv-surface p-6 md:p-8 space-y-5">
        <div className="flex items-center justify-between">
          <button type="button" onClick={onBackToLanding} className="font-mono text-xs font-bold text-[#2563EB]">
            ← ARCADE HOME
          </button>
          <span className="pv-badge px-2.5 py-0.5 text-[10px] font-mono">PLAYER SELECT</span>
        </div>

        {/* Arcade Cartridge Switcher */}
        <div className="grid grid-cols-2 gap-2 bg-[#0F172A] p-1.5">
          <button
            type="button"
            onClick={(e) => handleToggle('login', e)}
            className={`py-2.5 text-xs font-mono font-bold ${
              form.mode === 'login' ? 'bg-[#84CC16] text-[#0F172A]' : 'text-slate-300'
            }`}
          >
            [P1] ĐĂNG NHẬP
          </button>
          <button
            type="button"
            onClick={(e) => handleToggle('register', e)}
            className={`py-2.5 text-xs font-mono font-bold ${
              form.mode === 'register' ? 'bg-[#84CC16] text-[#0F172A]' : 'text-slate-300'
            }`}
          >
            [P2] ĐĂNG KÝ
          </button>
        </div>

        <div ref={slotRef} className="space-y-4">
          <form onSubmit={form.handleSubmit} className="space-y-3">
            {form.mode === 'register' && (
              <input
                type="text"
                value={form.displayName}
                onChange={(e) => form.setDisplayName(e.target.value)}
                placeholder="PLAYER NAME"
                className="w-full bg-[#EEF2F6] border-2 border-[#CBD5E1] px-3.5 py-2.5 text-sm font-mono outline-none focus:border-[#2563EB]"
              />
            )}
            <input
              type="email"
              value={form.email}
              onChange={(e) => form.setEmail(e.target.value)}
              placeholder="EMAIL ADDRESS"
              className="w-full bg-[#EEF2F6] border-2 border-[#CBD5E1] px-3.5 py-2.5 text-sm font-mono outline-none focus:border-[#2563EB]"
            />
            <div className="flex bg-[#EEF2F6] border-2 border-[#CBD5E1]">
              <input
                type={form.showPassword ? 'text' : 'password'}
                value={form.password}
                onChange={(e) => form.setPassword(e.target.value)}
                placeholder="PASSWORD"
                className="w-full px-3.5 py-2.5 text-sm font-mono outline-none bg-transparent"
              />
              <button type="button" onClick={() => form.setShowPassword((p) => !p)} className="px-3">
                <PvIcon name={form.showPassword ? 'eyeOff' : 'eye'} previewId="preview3" size={16} />
              </button>
            </div>
            {form.mode === 'register' && (
              <input
                type={form.showPassword ? 'text' : 'password'}
                value={form.confirmPassword}
                onChange={(e) => form.setConfirmPassword(e.target.value)}
                placeholder="CONFIRM PASSWORD"
                className="w-full bg-[#EEF2F6] border-2 border-[#CBD5E1] px-3.5 py-2.5 text-sm font-mono outline-none focus:border-[#2563EB]"
              />
            )}
            <button type="submit" disabled={form.isLoading} className="pv-btn pv-btn-primary w-full py-3 text-xs font-mono font-bold">
              {form.isLoading ? 'LOADING...' : form.mode === 'login' ? 'START SESSION →' : 'CREATE PLAYER →'}
            </button>
          </form>

          <button
            type="button"
            disabled={form.isLoading}
            onClick={() => void form.handleGoogleLogin()}
            className="pv-btn pv-btn-secondary w-full py-2.5 text-xs font-mono font-bold"
          >
            GOOGLE QUICK-CONNECT
          </button>
        </div>
      </div>
    </div>
  );
};
