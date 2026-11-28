import React, { useEffect, useRef } from 'react';
import { PreviewAuthComponentProps } from '../shared/PreviewInstance';
import { PvIcon } from '../shared/PreviewIcons';
import { ThreeStage } from '../shared/ThreeStage';
import { animateAuthFormSwap, animatePageEntrance, triggerClickRipple } from '../shared/motionEngine';
import { useAuthForm } from '../shared/useAuthForm';

export const Preview1Auth: React.FC<PreviewAuthComponentProps> = ({
  initialMode,
  onAuthenticated,
  onBackToLanding,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const shutterRef = useRef<HTMLDivElement | null>(null);
  const form = useAuthForm('preview1', initialMode, onAuthenticated);

  useEffect(() => animatePageEntrance(rootRef.current, 'brutalist-snap'), []);

  const handleToggle = (next: 'login' | 'register', e: React.MouseEvent<HTMLButtonElement>) => {
    triggerClickRipple(e, '#E63946');
    const dir = next === 'register' ? 1 : -1;
    form.switchMode(next);
    requestAnimationFrame(() => animateAuthFormSwap(shutterRef.current, 'page-turn', dir));
  };

  return (
    <div ref={rootRef} className="pv-root pv-theme-1 min-h-screen relative flex items-center justify-center p-4 md:p-8">
      <ThreeStage sceneKind="wireframe-sculpture" intensity={1} />

      <div className="relative z-10 w-full max-w-4xl border-4 border-[#111111] bg-[#FFFDF8] shadow-[10px_10px_0px_#111111]">
        {/* Broadsheet Top Strip */}
        <div className="border-b-2 border-[#111111] px-6 py-3 flex items-center justify-between bg-[#EFECE3]">
          <button type="button" onClick={onBackToLanding} className="font-mono text-xs font-bold hover:text-[#E63946]">
            ← TRANG CHỦ CHRONICLE
          </button>
          <span className="font-mono text-xs uppercase font-bold">MỤC XÁC THỰC · ISSUE 42</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12">
          {/* Left Vertical Tear-sheet */}
          <div className="md:col-span-5 p-6 md:p-8 border-b-2 md:border-b-0 md:border-r-2 border-[#111111] flex flex-col justify-between gap-6 bg-[#111111] text-[#FFFDF8]">
            <div className="space-y-4">
              <span className="inline-block bg-[#E63946] text-white font-mono text-[10px] px-2 py-0.5 uppercase font-bold">
                Editorial Pass
              </span>
              <h1 className="pv-display text-4xl leading-tight">
                {form.mode === 'login' ? 'Mở khóa phòng thu sáng tạo.' : 'Ghi danh nghệ sĩ mới.'}
              </h1>
              <p className="text-xs text-[#FFFDF8]/75 leading-relaxed">
                Một tài khoản duy nhất cho 14 công cụ AI, thư viện tác phẩm 4K và quản lý Vcoin realtime.
              </p>
            </div>
            <div className="font-mono text-[11px] border-t border-white/20 pt-3">
              AUDITION AI · NEO-BRUTALIST EDITION
            </div>
          </div>

          {/* Right Shutter Form */}
          <div className="md:col-span-7 p-6 md:p-8 space-y-6">
            <div className="grid grid-cols-2 border-2 border-[#111111]">
              <button
                type="button"
                onClick={(e) => handleToggle('login', e)}
                className={`py-2.5 text-xs font-mono font-bold uppercase border-r-2 border-[#111111] ${
                  form.mode === 'login' ? 'bg-[#E63946] text-white' : 'bg-[#EFECE3]'
                }`}
              >
                01. Đăng nhập
              </button>
              <button
                type="button"
                onClick={(e) => handleToggle('register', e)}
                className={`py-2.5 text-xs font-mono font-bold uppercase ${
                  form.mode === 'register' ? 'bg-[#E63946] text-white' : 'bg-[#EFECE3]'
                }`}
              >
                02. Đăng ký
              </button>
            </div>

            <div ref={shutterRef} className="space-y-4">
              <form onSubmit={form.handleSubmit} className="space-y-3.5">
                {form.mode === 'register' && (
                  <div>
                    <label className="font-mono text-[11px] font-bold uppercase block mb-1">Tên hiển thị</label>
                    <input
                      type="text"
                      value={form.displayName}
                      onChange={(e) => form.setDisplayName(e.target.value)}
                      placeholder="VD: Artist 42"
                      className="w-full border-2 border-[#111111] bg-[#FFFDF8] px-3 py-2 text-sm outline-none focus:border-[#E63946]"
                    />
                  </div>
                )}
                <div>
                  <label className="font-mono text-[11px] font-bold uppercase block mb-1">Email</label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => form.setEmail(e.target.value)}
                    placeholder="name@auditionai.vn"
                    className="w-full border-2 border-[#111111] bg-[#FFFDF8] px-3 py-2 text-sm outline-none focus:border-[#E63946]"
                  />
                </div>
                <div>
                  <label className="font-mono text-[11px] font-bold uppercase block mb-1">Mật khẩu</label>
                  <div className="flex border-2 border-[#111111] bg-[#FFFDF8]">
                    <input
                      type={form.showPassword ? 'text' : 'password'}
                      value={form.password}
                      onChange={(e) => form.setPassword(e.target.value)}
                      placeholder="Tối thiểu 6 ký tự"
                      className="w-full px-3 py-2 text-sm outline-none bg-transparent"
                    />
                    <button
                      type="button"
                      onClick={() => form.setShowPassword((p) => !p)}
                      className="px-3 border-l-2 border-[#111111]"
                    >
                      <PvIcon name={form.showPassword ? 'eyeOff' : 'eye'} previewId="preview1" size={15} />
                    </button>
                  </div>
                </div>
                {form.mode === 'register' && (
                  <div>
                    <label className="font-mono text-[11px] font-bold uppercase block mb-1">Xác nhận mật khẩu</label>
                    <input
                      type={form.showPassword ? 'text' : 'password'}
                      value={form.confirmPassword}
                      onChange={(e) => form.setConfirmPassword(e.target.value)}
                      placeholder="Nhập lại mật khẩu"
                      className="w-full border-2 border-[#111111] bg-[#FFFDF8] px-3 py-2 text-sm outline-none focus:border-[#E63946]"
                    />
                  </div>
                )}
                <button
                  type="submit"
                  disabled={form.isLoading}
                  className="pv-btn pv-btn-primary w-full py-3 text-xs font-mono font-bold uppercase"
                >
                  {form.isLoading ? 'ĐANG XỬ LÝ...' : form.mode === 'login' ? 'ĐĂNG NHẬP NGAY →' : 'TẠO TÀI KHOẢN →'}
                </button>
              </form>

              <button
                type="button"
                disabled={form.isLoading}
                onClick={() => void form.handleGoogleLogin()}
                className="pv-btn pv-btn-secondary w-full py-2.5 text-xs font-mono font-bold uppercase"
              >
                Tiếp tục với Google OAuth
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
