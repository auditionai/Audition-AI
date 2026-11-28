import React, { useEffect, useRef } from 'react';
import { PreviewAuthComponentProps } from '../shared/PreviewInstance';
import { PvIcon } from '../shared/PreviewIcons';
import { ThreeStage } from '../shared/ThreeStage';
import { animateAuthFormSwap, animatePageEntrance, triggerClickRipple } from '../shared/motionEngine';
import { useAuthForm } from '../shared/useAuthForm';

export const Preview4Auth: React.FC<PreviewAuthComponentProps> = ({
  initialMode,
  onAuthenticated,
  onBackToLanding,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const apertureRef = useRef<HTMLDivElement | null>(null);
  const form = useAuthForm('preview4', initialMode, onAuthenticated);

  useEffect(() => animatePageEntrance(rootRef.current, 'mechanical-detent'), []);

  const handleToggle = (next: 'login' | 'register', e: React.MouseEvent<HTMLButtonElement>) => {
    triggerClickRipple(e, '#FF4F00');
    const dir = next === 'register' ? 1 : -1;
    form.switchMode(next);
    requestAnimationFrame(() => animateAuthFormSwap(apertureRef.current, 'aperture-slide', dir));
  };

  return (
    <div ref={rootRef} className="pv-root pv-theme-4 min-h-screen relative flex items-center justify-center p-4">
      <ThreeStage sceneKind="wireframe-terrain" intensity={0.9} />

      <div className="relative z-10 w-full max-w-md border border-[#C8C8C2] bg-[#F7F7F5] p-6 md:p-8 space-y-5">
        <div className="flex items-center justify-between border-b border-[#C8C8C2] pb-3 font-mono text-xs">
          <button type="button" onClick={onBackToLanding} className="text-[#5E5E58] hover:text-[#1C1C1C]">
            ← INDEX
          </button>
          <span className="text-[#FF4F00] font-bold">CALIBRATION // AUTH</span>
        </div>

        <div className="grid grid-cols-2 border border-[#C8C8C2] font-mono text-xs">
          <button
            type="button"
            onClick={(e) => handleToggle('login', e)}
            className={`py-2 font-bold ${form.mode === 'login' ? 'bg-[#1C1C1C] text-white' : 'bg-[#ECECE9]'}`}
          >
            AUTH.IN
          </button>
          <button
            type="button"
            onClick={(e) => handleToggle('register', e)}
            className={`py-2 font-bold ${form.mode === 'register' ? 'bg-[#1C1C1C] text-white' : 'bg-[#ECECE9]'}`}
          >
            AUTH.NEW
          </button>
        </div>

        <div ref={apertureRef} className="space-y-4">
          <form onSubmit={form.handleSubmit} className="space-y-3">
            {form.mode === 'register' && (
              <input
                type="text"
                value={form.displayName}
                onChange={(e) => form.setDisplayName(e.target.value)}
                placeholder="DISPLAY NAME"
                className="w-full border border-[#C8C8C2] bg-[#ECECE9] px-3 py-2.5 text-xs font-mono outline-none focus:border-[#FF4F00]"
              />
            )}
            <input
              type="email"
              value={form.email}
              onChange={(e) => form.setEmail(e.target.value)}
              placeholder="EMAIL"
              className="w-full border border-[#C8C8C2] bg-[#ECECE9] px-3 py-2.5 text-xs font-mono outline-none focus:border-[#FF4F00]"
            />
            <div className="flex border border-[#C8C8C2] bg-[#ECECE9]">
              <input
                type={form.showPassword ? 'text' : 'password'}
                value={form.password}
                onChange={(e) => form.setPassword(e.target.value)}
                placeholder="PASSWORD"
                className="w-full px-3 py-2.5 text-xs font-mono outline-none bg-transparent"
              />
              <button type="button" onClick={() => form.setShowPassword((p) => !p)} className="px-3 border-l border-[#C8C8C2]">
                <PvIcon name={form.showPassword ? 'eyeOff' : 'eye'} previewId="preview4" size={14} />
              </button>
            </div>
            {form.mode === 'register' && (
              <input
                type={form.showPassword ? 'text' : 'password'}
                value={form.confirmPassword}
                onChange={(e) => form.setConfirmPassword(e.target.value)}
                placeholder="CONFIRM PASSWORD"
                className="w-full border border-[#C8C8C2] bg-[#ECECE9] px-3 py-2.5 text-xs font-mono outline-none focus:border-[#FF4F00]"
              />
            )}
            <button type="submit" disabled={form.isLoading} className="pv-btn pv-btn-primary w-full py-2.5 text-xs font-mono font-bold">
              {form.isLoading ? 'PROCESSING...' : form.mode === 'login' ? 'CONNECT →' : 'REGISTER →'}
            </button>
          </form>

          <button
            type="button"
            disabled={form.isLoading}
            onClick={() => void form.handleGoogleLogin()}
            className="w-full border border-[#C8C8C2] bg-[#ECECE9] py-2 text-xs font-mono font-bold"
          >
            GOOGLE OAUTH
          </button>
        </div>
      </div>
    </div>
  );
};
