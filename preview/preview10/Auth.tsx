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
  const prismRef = useRef<HTMLDivElement | null>(null);
  const form = useAuthForm('preview10', initialMode, onAuthenticated);
  const [clock, setClock] = useState(() =>
    new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false })
  );

  useEffect(() => animatePageEntrance(rootRef.current, 'pearl-elastic'), []);
  useEffect(() => {
    const id = window.setInterval(() => {
      setClock(new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false }));
    }, 15000);
    return () => window.clearInterval(id);
  }, []);

  const handleToggle = (next: 'login' | 'register') => {
    const dir = next === 'register' ? 1 : -1;
    form.switchMode(next);
    requestAnimationFrame(() => animateAuthFormSwap(prismRef.current, 'prism-refract', dir));
  };

  return (
    <div ref={rootRef} className="pv-root pv-theme-10 min-h-screen w-full relative grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
      <ThreeStage sceneKind="iridescent-pearl-cosmos" intensity={1.25} />

      {/* Left 7-Col Spatial OS Lockscreen Experience */}
      <div className="hidden lg:flex lg:col-span-7 relative z-10 p-10 xl:p-14 flex-col justify-between">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBackToLanding}
            className="pv-surface px-4 py-2 rounded-full text-xs font-bold text-[#0F172A] inline-flex items-center gap-2 hover:border-[#6366F1]"
          >
            <PvIcon name="arrowRight" previewId="preview10" size={14} className="rotate-180" />
            <span>Quay lại Landing Page</span>
          </button>
          <div className="pv-surface px-4 py-2 rounded-full flex items-center gap-2 text-xs font-mono font-bold text-[#6366F1]">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>AUDITION OS · ONLINE</span>
          </div>
        </div>

        <div className="space-y-6 max-w-2xl">
          <div className="pv-display text-6xl xl:text-7xl font-extrabold tracking-tight text-[#0F172A]/85">
            {clock}
          </div>
          <h1 className="pv-display text-4xl xl:text-5xl font-extrabold leading-[1.08] text-[#0F172A]">
            {form.mode === 'login' ? (
              <>
                Mở khóa{' '}
                <span className="bg-gradient-to-r from-[#6366F1] via-[#EC4899] to-[#0EA5E9] bg-clip-text text-transparent">
                  Audition Spatial OS
                </span>
              </>
            ) : (
              <>
                Khởi tạo{' '}
                <span className="bg-gradient-to-r from-[#6366F1] via-[#EC4899] to-[#0EA5E9] bg-clip-text text-transparent">
                  Spatial ID mới
                </span>
              </>
            )}
          </h1>
          <p className="text-base text-[#475569] leading-relaxed">
            Một tài khoản đồng bộ toàn bộ 14 công cụ tạo ảnh 4K, dựng video AI, Motion Control và ví Vcoin realtime trên cả Desktop &amp; Mobile.
          </p>

          <div className="grid grid-cols-3 gap-4 pt-2">
            <div className="pv-surface pv-card-3d p-3.5 flex items-center gap-3">
              <img src="/assets/audition-characters/desktop-hero-squad-light-v2.webp" alt="Squad" className="w-12 h-12 rounded-xl object-cover shrink-0" />
              <div>
                <div className="text-xs font-extrabold">Squad 8 NV</div>
                <div className="text-[11px] text-[#64748B]">Đồng bộ 3D</div>
              </div>
            </div>
            <div className="pv-surface pv-card-3d p-3.5 flex items-center gap-3">
              <img src="/assets/audition-characters/desktop-hero-couple-light-v2.webp" alt="Couple" className="w-12 h-12 rounded-xl object-cover shrink-0" />
              <div>
                <div className="text-xs font-extrabold">Couple Mode</div>
                <div className="text-[11px] text-[#64748B]">Tình yêu 4K</div>
              </div>
            </div>
            <div className="pv-surface pv-card-3d p-3.5 flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-[#6366F1] to-[#EC4899] text-white flex items-center justify-center shrink-0">
                <PvIcon name="video" previewId="preview10" size={20} />
              </div>
              <div>
                <div className="text-xs font-extrabold">Motion AI</div>
                <div className="text-[11px] text-[#64748B]">Copy Dance</div>
              </div>
            </div>
          </div>
        </div>

        <div className="text-xs text-[#64748B] font-semibold">
          Supabase Auth · Google OAuth · SePay QR 24/7
        </div>
      </div>

      {/* Right 5-Col Frosted Spatial OS Auth Window */}
      <div className="lg:col-span-5 relative z-10 flex items-center justify-center p-4 sm:p-8 lg:p-10">
        <div className="w-full max-w-lg pv-os-window pv-prism-ring p-6 sm:p-8 space-y-6">
          {/* OS Window Titlebar */}
          <div className="flex items-center justify-between border-b border-indigo-100 pb-3">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-rose-400" />
              <span className="w-3 h-3 rounded-full bg-amber-400" />
              <span className="w-3 h-3 rounded-full bg-emerald-400" />
              <span className="ml-2 text-xs font-mono font-bold text-[#475569]">SpatialPass.auth</span>
            </div>
            <button type="button" onClick={onBackToLanding} className="lg:hidden text-xs font-bold text-[#6366F1]">
              ← Trang chủ
            </button>
          </div>

          <div className="grid grid-cols-2 p-1.5 rounded-full bg-indigo-50/90 border border-indigo-100">
            <button
              type="button"
              onClick={() => handleToggle('login')}
              className={`py-2.5 rounded-full text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                form.mode === 'login' ? 'pv-btn-3d' : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              Đăng nhập
            </button>
            <button
              type="button"
              onClick={() => handleToggle('register')}
              className={`py-2.5 rounded-full text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                form.mode === 'register' ? 'pv-btn-3d' : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              Đăng ký
            </button>
          </div>

          <div ref={prismRef} className="space-y-5">
            <div>
              <h2 className="pv-display text-2xl font-extrabold text-[#0F172A]">
                {form.mode === 'login' ? 'Chào mừng trở lại Studio' : 'Tạo tài khoản mới'}
              </h2>
              <p className="text-xs text-[#64748B] mt-1">
                {form.mode === 'login'
                  ? 'Nhập email và mật khẩu hoặc tiếp tục nhanh với Google.'
                  : 'Điền thông tin bên dưới để kích hoạt tài khoản Audition OS.'}
              </p>
            </div>

            <form onSubmit={form.handleSubmit} className="space-y-3.5">
              {form.mode === 'register' && (
                <div className="space-y-1">
                  <label className="text-xs font-bold text-[#334155]">Tên hiển thị</label>
                  <div className="flex items-center gap-2.5 rounded-2xl bg-indigo-50/60 border border-indigo-200/80 px-4 py-3 focus-within:border-[#6366F1] focus-within:bg-white transition-all">
                    <PvIcon name="user" previewId="preview10" size={16} className="text-[#6366F1] shrink-0" />
                    <input
                      type="text"
                      value={form.displayName}
                      onChange={(e) => form.setDisplayName(e.target.value)}
                      placeholder="VD: Dancer Studio"
                      className="w-full bg-transparent text-sm outline-none"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <label className="text-xs font-bold text-[#334155]">Email</label>
                <div className="flex items-center gap-2.5 rounded-2xl bg-indigo-50/60 border border-indigo-200/80 px-4 py-3 focus-within:border-[#6366F1] focus-within:bg-white transition-all">
                  <PvIcon name="mail" previewId="preview10" size={16} className="text-[#6366F1] shrink-0" />
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => form.setEmail(e.target.value)}
                    placeholder="name@auditionai.vn"
                    autoComplete="email"
                    className="w-full bg-transparent text-sm outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-[#334155]">Mật khẩu</label>
                <div className="flex items-center gap-2.5 rounded-2xl bg-indigo-50/60 border border-indigo-200/80 px-4 py-3 focus-within:border-[#6366F1] focus-within:bg-white transition-all">
                  <PvIcon name="lock" previewId="preview10" size={16} className="text-[#6366F1] shrink-0" />
                  <input
                    type={form.showPassword ? 'text' : 'password'}
                    value={form.password}
                    onChange={(e) => form.setPassword(e.target.value)}
                    placeholder="Tối thiểu 6 ký tự"
                    autoComplete={form.mode === 'login' ? 'current-password' : 'new-password'}
                    className="w-full bg-transparent text-sm outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => form.setShowPassword((p) => !p)}
                    className="text-[#64748B] hover:text-[#0F172A]"
                    aria-label={form.showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  >
                    <PvIcon name={form.showPassword ? 'eyeOff' : 'eye'} previewId="preview10" size={16} />
                  </button>
                </div>
              </div>

              {form.mode === 'register' && (
                <div className="space-y-1">
                  <label className="text-xs font-bold text-[#334155]">Xác nhận mật khẩu</label>
                  <div className="flex items-center gap-2.5 rounded-2xl bg-indigo-50/60 border border-indigo-200/80 px-4 py-3 focus-within:border-[#6366F1] focus-within:bg-white transition-all">
                    <PvIcon name="lock" previewId="preview10" size={16} className="text-[#6366F1] shrink-0" />
                    <input
                      type={form.showPassword ? 'text' : 'password'}
                      value={form.confirmPassword}
                      onChange={(e) => form.setConfirmPassword(e.target.value)}
                      placeholder="Nhập lại mật khẩu"
                      autoComplete="new-password"
                      className="w-full bg-transparent text-sm outline-none"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={form.isLoading}
                className="pv-btn-3d w-full py-3.5 rounded-full text-sm font-extrabold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <span>{form.isLoading ? 'Đang xác thực...' : form.mode === 'login' ? 'Đăng nhập vào Studio' : 'Tạo tài khoản ngay'}</span>
                <PvIcon name="arrowRight" previewId="preview10" size={16} />
              </button>
            </form>

            <div className="flex items-center gap-3">
              <div className="h-px flex-1 bg-indigo-200/70" />
              <span className="text-[11px] font-mono text-[#64748B]">HOẶC</span>
              <div className="h-px flex-1 bg-indigo-200/70" />
            </div>

            <button
              type="button"
              disabled={form.isLoading}
              onClick={() => void form.handleGoogleLogin()}
              className="w-full py-3 rounded-full bg-white border border-indigo-200 text-xs sm:text-sm font-bold text-[#0F172A] hover:border-[#6366F1] transition-all flex items-center justify-center gap-2.5 shadow-sm"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#EA4335" d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.9-5.4 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.4 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.8 9.1-9.2 0-.6-.1-1.1-.2-1.6H12z" />
              </svg>
              <span>Tiếp tục với Google</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
