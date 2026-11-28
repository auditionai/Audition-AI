import React, { useEffect, useRef, useState } from 'react';
import { PreviewAuthComponentProps } from '../shared/PreviewInstance';
import { PvIcon } from '../shared/PreviewIcons';
import { ThreeStage } from '../shared/ThreeStage';
import { animateAuthFormSwap, animatePageEntrance } from '../shared/motionEngine';
import { useAuthForm } from '../shared/useAuthForm';

export const Preview10Auth: React.FC<PreviewAuthComponentProps> = ({
  initialMode,
  onAuthenticated,
  onBackToLanding,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const shutterRef = useRef<HTMLDivElement | null>(null);
  const form = useAuthForm('preview10', initialMode, onAuthenticated);
  const [clock, setClock] = useState(() =>
    new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false })
  );

  useEffect(() => animatePageEntrance(rootRef.current, 'monolith-precision'), []);
  useEffect(() => {
    const id = window.setInterval(() => {
      setClock(new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false }));
    }, 15000);
    return () => window.clearInterval(id);
  }, []);

  const handleToggle = (next: 'login' | 'register') => {
    const dir = next === 'register' ? 1 : -1;
    form.switchMode(next);
    requestAnimationFrame(() => animateAuthFormSwap(shutterRef.current, 'shutter-slide', dir));
  };

  return (
    <div ref={rootRef} className="pv-root pv-theme-10 min-h-screen w-full relative grid grid-cols-1 lg:grid-cols-12">
      <ThreeStage sceneKind="topographic-horizon" intensity={1.1} />

      {/* Left 7-Col Architectural Editorial Pass */}
      <div className="hidden lg:flex lg:col-span-7 relative z-10 p-12 flex-col justify-between border-r border-white/10">
        <div className="flex items-center justify-between">
          <button type="button" onClick={onBackToLanding} className="pv-btn-ghost px-4 py-2 text-xs pv-mono">
            ← TRANG CHỦ
          </button>
          <span className="pv-mono text-xs text-[#FF5C00] font-bold">MONOLITH // AUTH</span>
        </div>

        <div className="space-y-6 max-w-xl">
          <div className="pv-mono text-5xl font-bold text-white/90">{clock}</div>
          <h1 className="pv-display text-5xl font-extrabold leading-[1.04] text-white">
            {form.mode === 'login' ? 'Truy cập phòng thu Audition AI.' : 'Khởi tạo tài khoản Studio.'}
          </h1>
          <p className="text-sm text-[#9CA3AF] leading-relaxed">
            Đồng bộ 14 công cụ tạo ảnh 4K, dựng video AI, Motion Control và ví Vcoin theo thời gian thực.
          </p>
        </div>

        <div className="pv-mono text-[11px] text-[#6B7280]">
          SUPABASE AUTH · GOOGLE OAUTH · SEPAY 24/7
        </div>
      </div>

      {/* Right 5-Col Clean Graphite Auth Form */}
      <div className="lg:col-span-5 relative z-10 flex items-center justify-center p-6 sm:p-10 bg-[#12141A]/95">
        <div className="w-full max-w-md space-y-6">
          <div className="flex items-center justify-between lg:hidden border-b border-white/10 pb-3">
            <button type="button" onClick={onBackToLanding} className="pv-mono text-xs text-[#9CA3AF]">← Trang chủ</button>
            <span className="pv-mono text-xs text-[#FF5C00] font-bold">AUDITION 42.0</span>
          </div>

          <div className="grid grid-cols-2 border border-white/15 bg-[#0A0B0E] p-1">
            <button
              type="button"
              onClick={() => handleToggle('login')}
              className={`py-2.5 text-xs pv-mono font-bold transition-colors ${
                form.mode === 'login' ? 'bg-[#F4F4F6] text-[#0A0B0E]' : 'text-[#9CA3AF] hover:text-white'
              }`}
            >
              ĐĂNG NHẬP
            </button>
            <button
              type="button"
              onClick={() => handleToggle('register')}
              className={`py-2.5 text-xs pv-mono font-bold transition-colors ${
                form.mode === 'register' ? 'bg-[#F4F4F6] text-[#0A0B0E]' : 'text-[#9CA3AF] hover:text-white'
              }`}
            >
              ĐĂNG KÝ
            </button>
          </div>

          <div ref={shutterRef} className="space-y-5">
            <div>
              <h2 className="pv-display text-2xl font-extrabold text-white">
                {form.mode === 'login' ? 'Chào mừng trở lại' : 'Tạo tài khoản mới'}
              </h2>
              <p className="text-xs text-[#9CA3AF] mt-1">
                {form.mode === 'login' ? 'Nhập thông tin tài khoản để tiếp tục.' : 'Đăng ký nhanh để vào phòng thu.'}
              </p>
            </div>

            <form onSubmit={form.handleSubmit} className="space-y-4">
              {form.mode === 'register' && (
                <div>
                  <label className="pv-mono text-[11px] text-[#9CA3AF] block mb-1.5">TÊN HIỂN THỊ</label>
                  <input
                    type="text"
                    value={form.displayName}
                    onChange={(e) => form.setDisplayName(e.target.value)}
                    placeholder="VD: Dancer Studio"
                    className="w-full border border-white/15 bg-[#0A0B0E] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#FF5C00]"
                  />
                </div>
              )}

              <div>
                <label className="pv-mono text-[11px] text-[#9CA3AF] block mb-1.5">EMAIL</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => form.setEmail(e.target.value)}
                  placeholder="name@auditionai.vn"
                  autoComplete="email"
                  className="w-full border border-white/15 bg-[#0A0B0E] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#FF5C00]"
                />
              </div>

              <div>
                <label className="pv-mono text-[11px] text-[#9CA3AF] block mb-1.5">MẬT KHẨU</label>
                <div className="flex border border-white/15 bg-[#0A0B0E] focus-within:border-[#FF5C00]">
                  <input
                    type={form.showPassword ? 'text' : 'password'}
                    value={form.password}
                    onChange={(e) => form.setPassword(e.target.value)}
                    placeholder="Tối thiểu 6 ký tự"
                    autoComplete={form.mode === 'login' ? 'current-password' : 'new-password'}
                    className="w-full bg-transparent px-3.5 py-2.5 text-sm text-white outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => form.setShowPassword((p) => !p)}
                    className="px-3 text-[#9CA3AF] hover:text-white"
                  >
                    <PvIcon name={form.showPassword ? 'eyeOff' : 'eye'} previewId="preview10" size={16} />
                  </button>
                </div>
              </div>

              {form.mode === 'register' && (
                <div>
                  <label className="pv-mono text-[11px] text-[#9CA3AF] block mb-1.5">XÁC NHẬN MẬT KHẨU</label>
                  <input
                    type={form.showPassword ? 'text' : 'password'}
                    value={form.confirmPassword}
                    onChange={(e) => form.setConfirmPassword(e.target.value)}
                    placeholder="Nhập lại mật khẩu"
                    autoComplete="new-password"
                    className="w-full border border-white/15 bg-[#0A0B0E] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#FF5C00]"
                  />
                </div>
              )}

              <button type="submit" disabled={form.isLoading} className="pv-btn-primary w-full py-3 text-xs pv-mono uppercase tracking-wider">
                {form.isLoading ? 'ĐANG XÁC THỰC...' : form.mode === 'login' ? 'ĐĂNG NHẬP VÀO STUDIO →' : 'TẠO TÀI KHOẢN →'}
              </button>
            </form>

            <button
              type="button"
              disabled={form.isLoading}
              onClick={() => void form.handleGoogleLogin()}
              className="pv-btn-ghost w-full py-2.5 text-xs font-semibold flex items-center justify-center gap-2"
            >
              <span>Tiếp tục với Google</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
