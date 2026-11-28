import React, { useEffect, useRef } from 'react';
import { PreviewAuthComponentProps } from '../shared/PreviewInstance';
import { ThreeStage } from '../shared/ThreeStage';
import { animateAuthFormSwap, animatePageEntrance } from '../shared/motionEngine';
import { useAuthForm } from '../shared/useAuthForm';

export const Preview7Auth: React.FC<PreviewAuthComponentProps> = ({
  initialMode,
  onAuthenticated,
  onBackToLanding,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const termRef = useRef<HTMLDivElement | null>(null);
  const form = useAuthForm('preview7', initialMode, onAuthenticated);

  useEffect(() => animatePageEntrance(rootRef.current, 'crt-scan'), []);

  const handleToggle = (next: 'login' | 'register') => {
    const dir = next === 'register' ? 1 : -1;
    form.switchMode(next);
    requestAnimationFrame(() => animateAuthFormSwap(termRef.current, 'terminal-boot', dir));
  };

  return (
    <div ref={rootRef} className="pv-root pv-theme-7 min-h-screen relative flex items-center justify-center p-4 font-mono">
      <ThreeStage sceneKind="crt-vector-grid" intensity={0.9} />

      <div className="relative z-10 w-full max-w-md pv-surface p-6 space-y-4">
        <div className="flex items-center justify-between text-xs border-b border-[#FFB000]/30 pb-2">
          <button type="button" onClick={onBackToLanding} className="text-[#33FF66]">
            &lt; EXIT_TO_ROOT
          </button>
          <span className="text-[#FFB000]">[AUTH_GATEWAY]</span>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs">
          <button
            type="button"
            onClick={() => handleToggle('login')}
            className={`py-2 font-bold border ${form.mode === 'login' ? 'bg-[#33FF66] text-[#0A0E0C] border-[#33FF66]' : 'border-[#FFB000]/40 text-[#FFB000]'}`}
          >
            &gt; LOGIN
          </button>
          <button
            type="button"
            onClick={() => handleToggle('register')}
            className={`py-2 font-bold border ${form.mode === 'register' ? 'bg-[#33FF66] text-[#0A0E0C] border-[#33FF66]' : 'border-[#FFB000]/40 text-[#FFB000]'}`}
          >
            &gt; REGISTER
          </button>
        </div>

        <div ref={termRef} className="space-y-3">
          <form onSubmit={form.handleSubmit} className="space-y-3 text-xs">
            {form.mode === 'register' && (
              <input
                type="text"
                value={form.displayName}
                onChange={(e) => form.setDisplayName(e.target.value)}
                placeholder="USER_ALIAS="
                className="w-full bg-[#0A0E0C] border border-[#33FF66]/50 px-3 py-2.5 text-[#33FF66] outline-none"
              />
            )}
            <input
              type="email"
              value={form.email}
              onChange={(e) => form.setEmail(e.target.value)}
              placeholder="USER_EMAIL="
              className="w-full bg-[#0A0E0C] border border-[#33FF66]/50 px-3 py-2.5 text-[#33FF66] outline-none"
            />
            <input
              type={form.showPassword ? 'text' : 'password'}
              value={form.password}
              onChange={(e) => form.setPassword(e.target.value)}
              placeholder="PASS_KEY="
              className="w-full bg-[#0A0E0C] border border-[#33FF66]/50 px-3 py-2.5 text-[#33FF66] outline-none"
            />
            {form.mode === 'register' && (
              <input
                type={form.showPassword ? 'text' : 'password'}
                value={form.confirmPassword}
                onChange={(e) => form.setConfirmPassword(e.target.value)}
                placeholder="CONFIRM_KEY="
                className="w-full bg-[#0A0E0C] border border-[#33FF66]/50 px-3 py-2.5 text-[#33FF66] outline-none"
              />
            )}
            <button type="submit" disabled={form.isLoading} className="w-full bg-[#FFB000] text-[#0A0E0C] py-2.5 font-bold">
              {form.isLoading ? 'AUTHENTICATING...' : '[EXECUTE_AUTH]'}
            </button>
          </form>

          <button
            type="button"
            disabled={form.isLoading}
            onClick={() => void form.handleGoogleLogin()}
            className="w-full border border-[#33FF66]/50 py-2 text-xs text-[#33FF66]"
          >
            [OAUTH_GOOGLE]
          </button>
        </div>
      </div>
    </div>
  );
};
