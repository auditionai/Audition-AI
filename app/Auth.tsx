import React, { useEffect, useRef, useState } from 'react';
import { supabase } from '../services/supabaseClient';
import { PreviewAuthComponentProps } from '../preview/shared/PreviewInstance';
import { PvIcon } from '../preview/shared/PreviewIcons';
import { animateAuthFormSwap, animatePageEntrance } from '../preview/shared/motionEngine';

export const Preview10Auth: React.FC<PreviewAuthComponentProps> = ({
  initialMode = 'login',
  onBackToLanding,
  onAuthenticated,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const formRef = useRef<HTMLDivElement | null>(null);
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [agreeTerms, setAgreeTerms] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => animatePageEntrance(rootRef.current, 'monolith-precision'), []);

  const switchMode = (next: 'login' | 'register') => {
    if (next === mode) return;
    setError(null);
    setSuccessMsg(null);
    setMode(next);
    requestAnimationFrame(() => animateAuthFormSwap(formRef.current, 'shutter-slide', next === 'register' ? 1 : -1));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (!agreeTerms) {
      setError('Vui lòng đồng ý với Điều khoản sử dụng để tiếp tục.');
      return;
    }
    if (!email.trim() || !password) {
      setError('Vui lòng nhập đầy đủ Email và Mật khẩu.');
      return;
    }
    setLoading(true);
    try {
      const { supabase } = await import('../services/supabaseClient');
      if (!supabase) throw new Error('Supabase chưa sẵn sàng.');
      if (mode === 'login') {
        const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (err) throw err;
        onAuthenticated();
      } else {
        const { error: err } = await supabase.auth.signUp({ email: email.trim(), password });
        if (err) throw err;
        setSuccessMsg('Đăng ký thành công! Đang đưa bạn vào Studio...');
        onAuthenticated();
      }
    } catch (err: any) {
      setError(err?.message || 'Đăng nhập thất bại. Vui lòng kiểm tra lại thông tin.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError(null);
    try {
      const { supabase } = await import('../services/supabaseClient');
      if (!supabase) throw new Error('Supabase chưa sẵn sàng.');
      const { error: err } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin + '/preview10/home' },
      });
      if (err) throw err;
    } catch (err: any) {
      setError(err?.message || 'Không thể kết nối Google OAuth.');
    }
  };

  return (
    <div ref={rootRef} className="pv-root pv-theme-10 min-h-screen w-full bg-[#f8fafc] text-[#263043] flex flex-col lg:flex-row">
      {/* Left 58% Cinematic Showcase Card (Desktop only — matching tramsangtao.com/login) */}
      <div className="hidden lg:block lg:w-[58%] p-5">
        <div className="relative w-full h-full min-h-[640px] rounded-3xl overflow-hidden bg-[#0f1318] shadow-2xl">
          <video
            src="https://tramsangtao.com/video-studio/seedance-demo.mp4"
            poster="https://tramsangtao.com/video-studio/seedance-demo-poster.webp"
            autoPlay
            loop
            muted
            playsInline
            className="w-full h-full object-cover opacity-90"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#080b10] via-[#080b10]/25 to-[#080b10]/45" />

          {/* Top Left Logo */}
          <button
            type="button"
            onClick={onBackToLanding}
            className="absolute top-6 left-6 flex items-center gap-2.5 text-white hover:opacity-90"
          >
            <span className="w-9 h-9 rounded-xl bg-[#0f1318]/90 border border-white/15 text-[#22d3ee] font-extrabold text-base flex items-center justify-center pv-display">
              A
            </span>
            <span className="pv-display font-extrabold text-base">Audition AI</span>
          </button>

          {/* Bottom Left Caption */}
          <div className="absolute bottom-8 left-8 right-8 space-y-2 text-white">
            <h2 className="pv-display text-3xl font-extrabold leading-tight">
              Từ mô tả tới ảnh 3D &amp; video cinematic
            </h2>
            <p className="text-sm text-white/75 max-w-md">
              Tạo nhân vật Audition đơn, Couple Mode, đội hình Squad 8 người và Motion Control chuẩn 4K trong một tài khoản duy nhất.
            </p>
          </div>
        </div>
      </div>

      {/* Right 42% Centered Auth Form */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div ref={formRef} className="w-full max-w-[380px] space-y-5">
          {/* Mobile Logo */}
          <button
            type="button"
            onClick={onBackToLanding}
            className="lg:hidden flex items-center gap-2.5 mx-auto mb-2"
          >
            <span className="w-9 h-9 rounded-xl bg-[#0f1318] text-[#22d3ee] font-extrabold text-base flex items-center justify-center pv-display">
              A
            </span>
            <span className="pv-display font-extrabold text-lg text-[#263043]">Audition AI</span>
          </button>

          <div className="text-center lg:text-left space-y-1">
            <h1 className="pv-display text-2xl sm:text-3xl font-extrabold text-[#263043]">
              {mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}
            </h1>
            <p className="text-xs sm:text-sm text-[#4e687b]">
              Tạo ảnh 3D và video Audition bằng AI chuẩn 4K.
            </p>
          </div>

          {/* Segmented Tab */}
          <div className="grid grid-cols-2 p-1 rounded-full bg-[#eaf1f7] border border-[#dce3ea]">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`py-2 rounded-full text-xs font-bold transition-all ${
                mode === 'login' ? 'bg-white text-[#263043] shadow-sm' : 'text-[#4e687b]'
              }`}
            >
              Đăng nhập
            </button>
            <button
              type="button"
              onClick={() => switchMode('register')}
              className={`py-2 rounded-full text-xs font-bold transition-all ${
                mode === 'register' ? 'bg-white text-[#263043] shadow-sm' : 'text-[#4e687b]'
              }`}
            >
              Tạo tài khoản
            </button>
          </div>

          {/* Google OAuth Pill */}
          <button
            type="button"
            onClick={() => void handleGoogleLogin()}
            className="w-full py-2.5 px-4 rounded-full bg-white border border-[#cfd9e2] hover:border-[#22d3ee] text-xs font-bold text-[#263043] flex items-center justify-center gap-2 shadow-sm transition-colors"
          >
            <span className="font-extrabold text-[#076f77]">G</span>
            <span>Tiếp tục với Google</span>
          </button>

          <div className="flex items-center gap-3 text-[11px] text-[#8a98a9]">
            <div className="flex-1 h-px bg-[#dce3ea]" />
            <span>hoặc dùng email</span>
            <div className="flex-1 h-px bg-[#dce3ea]" />
          </div>

          {error && (
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
              {error}
            </div>
          )}
          {successMsg && (
            <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
              {successMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="space-y-1">
              <label className="text-xs font-bold text-[#263043] pl-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full px-4 py-2.5 rounded-full bg-white border border-[#cfd9e2] focus:border-[#22d3ee] text-sm text-[#263043] outline-none"
                required
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between px-1">
                <label className="text-xs font-bold text-[#263043]">Mật khẩu</label>
                <button
                  type="button"
                  onClick={async () => {
                    if (!email.trim()) {
                      alert('Vui lòng nhập email của bạn vào ô Email trước khi đặt lại mật khẩu.');
                      return;
                    }
                    if (!supabase) return;
                    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
                      redirectTo: window.location.origin,
                    });
                    if (error) {
                      alert(error.message);
                    } else {
                      alert('Đã gửi email đặt lại mật khẩu! Vui lòng kiểm tra hộp thư của bạn.');
                    }
                  }}
                  className="text-[11px] font-semibold text-[#076f77] hover:underline"
                >
                  Quên mật khẩu?
                </button>
              </div>
              <div className="relative">
                <input
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-4 py-2.5 pr-11 rounded-full bg-white border border-[#cfd9e2] focus:border-[#22d3ee] text-sm text-[#263043] outline-none"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPass((p) => !p)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#4e687b] hover:text-[#263043]"
                  aria-label="Hiện mật khẩu"
                >
                  <PvIcon name={showPass ? 'eyeOff' : 'eye'} previewId="preview10" size={16} />
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="tst-btn-cyan w-full py-3 text-sm disabled:opacity-60"
            >
              {loading ? 'Đang xử lý...' : mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}
            </button>

            <label className="flex items-start gap-2.5 text-[11px] text-[#4e687b] cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={agreeTerms}
                onChange={(e) => setAgreeTerms(e.target.checked)}
                className="mt-0.5 rounded border-[#cfd9e2] accent-[#0ea5ad]"
              />
              <span>
                Tôi đồng ý với <strong className="text-[#263043]">Điều khoản sử dụng</strong>, các chính sách và xử lý dữ liệu cá nhân.
              </span>
            </label>
          </form>
        </div>
      </div>
    </div>
  );
};
