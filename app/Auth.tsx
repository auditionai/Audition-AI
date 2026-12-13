import React, { useEffect, useRef, useState } from 'react';
import { supabase } from '../services/supabaseClient';
import { PreviewAuthComponentProps } from '../preview/shared/PreviewInstance';
import { PvIcon } from '../preview/shared/PreviewIcons';
import { animateAuthFormSwap, animatePageEntrance } from '../preview/shared/motionEngine';

type AuthMode = 'login' | 'register' | 'forgot' | 'reset';

const HEARD_FROM_OPTIONS = [
  { value: '', label: 'Không bắt buộc' },
  { value: 'facebook', label: 'Facebook' },
  { value: 'tiktok', label: 'TikTok' },
  { value: 'friend', label: 'Bạn bè giới thiệu' },
  { value: 'audition_group', label: 'Hội nhóm Audition' },
  { value: 'google', label: 'Tìm kiếm Google' },
  { value: 'other', label: 'Khác' },
];

const GoogleColorLogo: React.FC = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
    <path
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09Z"
      fill="#4285F4"
    />
    <path
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23Z"
      fill="#34A853"
    />
    <path
      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62Z"
      fill="#FBBC05"
    />
    <path
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53Z"
      fill="#EA4335"
    />
  </svg>
);

const getInitialAuthMode = (initialMode: 'login' | 'register'): AuthMode => {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const qMode = params.get('mode');
    if (qMode === 'reset') return 'reset';
    if (qMode === 'forgot') return 'forgot';
    if (qMode === 'register') return 'register';
    if (window.location.hash.includes('type=recovery')) return 'reset';
  }
  return initialMode;
};

export const Preview10Auth: React.FC<PreviewAuthComponentProps> = ({
  initialMode = 'login',
  onBackToLanding,
  onAuthenticated,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const formRef = useRef<HTMLDivElement | null>(null);

  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const saved = window.localStorage.getItem('pv10_theme_mode');
    if (saved === 'light') return false;
    if (saved === 'dark') return true;
    return true;
  });

  const [mode, setMode] = useState<AuthMode>(() => getInitialAuthMode(initialMode));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [heardFrom, setHeardFrom] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [agreeTerms, setAgreeTerms] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [forgotCooldown, setForgotCooldown] = useState(0);

  useEffect(() => animatePageEntrance(rootRef.current, 'monolith-precision'), []);

  useEffect(() => {
    if (!supabase) return;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event: string) => {
      if (event === 'PASSWORD_RECOVERY') {
        setMode('reset');
        setError(null);
        setSuccessMsg('Xác thực thành công! Hãy nhập mật khẩu mới cho tài khoản của bạn.');
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (forgotCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setForgotCooldown((c) => (c <= 1 ? 0 : c - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [forgotCooldown]);

  const toggleTheme = () => {
    setIsDark((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('pv10_theme_mode', next ? 'dark' : 'light');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const switchMode = (next: AuthMode) => {
    if (next === mode) return;
    setError(null);
    setSuccessMsg(null);
    const dir = next === 'register' || next === 'forgot' ? 1 : -1;
    setMode(next);
    requestAnimationFrame(() => animateAuthFormSwap(formRef.current, 'shutter-slide', dir));
  };

  // Live password strength checklist (matching Tramsangtao)
  const hasMinLength = password.length >= 8;
  const hasUppercase = /[A-Z]/.test(password);
  const passwordsMatch = password.length > 0 && password === confirmPassword;
  const isPasswordRuleValid = hasMinLength && hasUppercase && passwordsMatch;

  const mapAuthError = (raw: string) => {
    const msg = raw || '';
    if (/invalid login credentials/i.test(msg)) return 'Email hoặc mật khẩu không chính xác.';
    if (/user already registered|already exists/i.test(msg)) return 'Email này đã được đăng ký. Vui lòng chuyển sang tab Đăng nhập.';
    if (/email not confirmed/i.test(msg)) return 'Email chưa được xác nhận. Vui lòng kiểm tra hộp thư (hoặc thư mục Spam).';
    if (/rate limit|too many requests/i.test(msg)) return 'Bạn thao tác quá nhanh. Vui lòng đợi ít phút rồi thử lại.';
    if (/password should be at least/i.test(msg)) return 'Mật khẩu cần tối thiểu 8 ký tự.';
    return msg || 'Thao tác thất bại. Vui lòng thử lại.';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (mode === 'forgot') {
      if (!email.trim()) {
        setError('Vui lòng nhập email đã đăng ký.');
        return;
      }
      if (forgotCooldown > 0) return;
      setLoading(true);
      try {
        if (!supabase) throw new Error('Supabase chưa sẵn sàng.');
        const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/login?mode=reset`,
        });
        if (err) throw err;
        setForgotCooldown(60);
        setSuccessMsg(
          'Đã gửi liên kết đặt lại mật khẩu từ support@auditionai.io.vn! Vui lòng kiểm tra hộp thư (kể cả mục Spam/Quảng cáo).',
        );
      } catch (err: any) {
        setError(mapAuthError(err?.message));
      } finally {
        setLoading(false);
      }
      return;
    }

    if (mode === 'reset') {
      if (!isPasswordRuleValid) {
        setError('Vui lòng hoàn thành đầy đủ 3 điều kiện mật khẩu bên dưới.');
        return;
      }
      setLoading(true);
      try {
        if (!supabase) throw new Error('Supabase chưa sẵn sàng.');
        const { error: err } = await supabase.auth.updateUser({ password });
        if (err) throw err;
        setSuccessMsg('Đặt lại mật khẩu thành công! Đang đưa bạn vào Audition AI Studio...');
        window.setTimeout(() => onAuthenticated(), 900);
      } catch (err: any) {
        setError(mapAuthError(err?.message));
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!agreeTerms) {
      setError('Vui lòng đồng ý với Điều khoản sử dụng để tiếp tục.');
      return;
    }
    if (!email.trim() || !password) {
      setError('Vui lòng nhập đầy đủ Email và Mật khẩu.');
      return;
    }

    if (mode === 'register' && !isPasswordRuleValid) {
      setError('Mật khẩu cần ít nhất 8 ký tự, 1 chữ in hoa và khớp với ô nhập lại.');
      return;
    }

    setLoading(true);
    try {
      if (!supabase) throw new Error('Supabase chưa sẵn sàng.');
      if (mode === 'login') {
        const { error: err } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (err) throw err;
        onAuthenticated();
      } else {
        const { data, error: err } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/home`,
            data: {
              ...(heardFrom ? { heard_from: heardFrom } : {}),
            },
          },
        });
        if (err) throw err;
        if (data?.session?.access_token) {
          setSuccessMsg('Đăng ký thành công! Đang đưa bạn vào Audition AI Studio...');
          onAuthenticated();
        } else {
          setSuccessMsg(
            'Đăng ký thành công! Vui lòng kiểm tra email từ support@auditionai.io.vn để xác nhận tài khoản trước khi đăng nhập.',
          );
        }
      }
    } catch (err: any) {
      setError(mapAuthError(err?.message));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError(null);
    if (!agreeTerms && (mode === 'login' || mode === 'register')) {
      setError('Vui lòng đồng ý với Điều khoản sử dụng để tiếp tục.');
      return;
    }
    try {
      if (!supabase) throw new Error('Supabase chưa sẵn sàng.');
      const { error: err } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: `${window.location.origin}/home` },
      });
      if (err) throw err;
    } catch (err: any) {
      setError(mapAuthError(err?.message || 'Không thể kết nối Google OAuth.'));
    }
  };

  const inputClass = isDark
    ? 'w-full h-12 px-4 rounded-2xl bg-[#1d2533]/80 border border-white/15 focus:border-[#22d3ee] text-[14px] text-white placeholder:text-[#8692a6] outline-none transition-colors'
    : 'w-full h-12 px-4 rounded-2xl bg-white border border-[#cfd9e2] focus:border-[#0ea5ad] text-[14px] text-[#0f172a] placeholder:text-[#94a3b8] outline-none transition-colors shadow-sm';

  const renderChecklistItem = (ok: boolean, label: string) => (
    <li
      className={`flex items-center gap-2 text-[12.5px] transition-colors ${
        ok
          ? isDark
            ? 'text-emerald-400 font-medium'
            : 'text-emerald-600 font-medium'
          : isDark
            ? 'text-[#94a3b8]'
            : 'text-[#64748b]'
      }`}
    >
      <span
        className={`inline-flex items-center justify-center w-3.5 h-3.5 rounded-full text-[9px] font-extrabold shrink-0 border ${
          ok
            ? 'bg-emerald-500/20 border-emerald-400 text-emerald-400'
            : isDark
              ? 'border-[#64748b]'
              : 'border-[#94a3b8]'
        }`}
      >
        {ok ? '✓' : ''}
      </span>
      <span>{label}</span>
    </li>
  );

  return (
    <div
      ref={rootRef}
      data-pv-mode={isDark ? 'dark' : 'light'}
      className={`pv-root pv-theme-10 relative min-h-screen w-full flex flex-col lg:flex-row transition-colors ${
        isDark ? 'bg-[#121926] text-white' : 'bg-[#f8fafc] text-[#0f172a]'
      }`}
    >
      {/* Top-right subtle theme switch */}
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={isDark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
        className={`fixed top-4 right-4 z-30 w-9 h-9 rounded-full flex items-center justify-center border backdrop-blur-md transition cursor-pointer ${
          isDark
            ? 'bg-white/6 hover:bg-white/12 border-white/12 text-slate-300'
            : 'bg-white/90 hover:bg-slate-100 border-[#cfd9e2] text-slate-600 shadow-sm'
        }`}
      >
        <PvIcon name={isDark ? 'sun' : 'moon'} previewId="preview10" size={16} />
      </button>

      {/* Left 58% Cinematic Showcase Card (Desktop only — matching tramsangtao.com/login) */}
      <div className="hidden lg:block lg:w-[58%] p-5">
        <div className="relative w-full h-full min-h-[640px] rounded-3xl overflow-hidden bg-[#0b111c] shadow-2xl">
          <video
            src="/landing-media/auth-showcase.mp4"
            poster="/landing-media/auth-showcase-poster.webp"
            autoPlay
            loop
            muted
            playsInline
            preload="auto"
            className="w-full h-full object-cover opacity-90"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#080b10] via-[#080b10]/25 to-[#080b10]/45" />

          {/* Top Left Logo */}
          <button
            type="button"
            onClick={onBackToLanding}
            className="absolute top-6 left-6 flex items-center gap-2.5 text-white hover:opacity-90 cursor-pointer"
          >
            <span className="pv-seasonal-brand w-9 h-9 rounded-xl bg-[#0f1318]/90 border border-white/15 text-[#22d3ee] font-extrabold text-base flex items-center justify-center pv-display">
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

      {/* Right 42% Centered Auth Form (Tramsangtao-matched) */}
      <div className="flex-1 flex items-center justify-center px-5 py-10 sm:p-10">
        <div ref={formRef} className="w-full max-w-[400px] space-y-5">
          {/* Mobile Logo */}
          <button
            type="button"
            onClick={onBackToLanding}
            className="lg:hidden flex items-center gap-2.5 mx-auto mb-2 cursor-pointer"
          >
            <span className="pv-seasonal-brand w-9 h-9 rounded-xl bg-[#0f1318] border border-white/15 text-[#22d3ee] font-extrabold text-base flex items-center justify-center pv-display">
              A
            </span>
            <span className={`pv-display font-extrabold text-lg ${isDark ? 'text-white' : 'text-[#0f172a]'}`}>
              Audition AI
            </span>
          </button>

          {/* Header */}
          <div className="space-y-1.5">
            <h1 className={`pv-display text-[28px] sm:text-[32px] font-extrabold tracking-tight leading-tight ${isDark ? 'text-white' : 'text-[#0f172a]'}`}>
              {mode === 'login'
                ? 'Đăng nhập'
                : mode === 'register'
                  ? 'Tạo tài khoản'
                  : mode === 'forgot'
                    ? 'Quên mật khẩu'
                    : 'Đặt mật khẩu mới'}
            </h1>
            <p className={`text-[13.5px] leading-relaxed ${isDark ? 'text-[#94a3b8]' : 'text-[#4e687b]'}`}>
              {mode === 'login'
                ? 'Tạo ảnh 3D và video Audition bằng AI chuẩn 4K.'
                : mode === 'register'
                  ? 'Tạo tài khoản để trải nghiệm với Vcoin chào mừng.'
                  : mode === 'forgot'
                    ? 'Nhập email đã đăng ký để nhận liên kết đặt lại mật khẩu từ support@auditionai.io.vn.'
                    : 'Nhập mật khẩu mới để hoàn tất khôi phục tài khoản của bạn.'}
            </p>
          </div>

          {/* Segmented Tab (Login / Register only) */}
          {(mode === 'login' || mode === 'register') && (
            <div
              className={`grid grid-cols-2 p-1 rounded-full border ${
                isDark ? 'bg-[#1c2433] border-white/10' : 'bg-[#eaf1f7] border-[#dce3ea]'
              }`}
            >
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`h-10 rounded-full text-[13px] font-bold transition-all cursor-pointer ${
                  mode === 'login'
                    ? isDark
                      ? 'bg-[#3b4557] text-white shadow-sm'
                      : 'bg-white text-[#0f172a] shadow-sm'
                    : isDark
                      ? 'text-[#94a3b8] hover:text-white'
                      : 'text-[#4e687b] hover:text-[#0f172a]'
                }`}
              >
                Đăng nhập
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className={`h-10 rounded-full text-[13px] font-bold transition-all cursor-pointer ${
                  mode === 'register'
                    ? isDark
                      ? 'bg-[#3b4557] text-white shadow-sm'
                      : 'bg-white text-[#0f172a] shadow-sm'
                    : isDark
                      ? 'text-[#94a3b8] hover:text-white'
                      : 'text-[#4e687b] hover:text-[#0f172a]'
                }`}
              >
                Tạo tài khoản
              </button>
            </div>
          )}

          {/* Optional Discovery Source Pill (Register mode — matching Tramsangtao) */}
          {mode === 'register' && (
            <div className="flex items-center justify-between gap-3">
              <span className={`text-[13px] ${isDark ? 'text-[#cbd5e1]' : 'text-[#475569]'}`}>
                Bạn biết web qua đâu?
              </span>
              <select
                value={heardFrom}
                onChange={(e) => setHeardFrom(e.target.value)}
                aria-label="Bạn biết web qua đâu?"
                className={`h-9 px-3.5 rounded-full text-[13px] font-semibold border outline-none cursor-pointer transition-colors ${
                  isDark
                    ? 'bg-[#1c2433] border-white/15 text-white hover:border-white/30'
                    : 'bg-white border-[#cfd9e2] text-[#0f172a] hover:border-[#0ea5ad]'
                }`}
              >
                {HEARD_FROM_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value} className={isDark ? 'bg-[#1c2433] text-white' : 'bg-white text-[#0f172a]'}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Google OAuth Button (Login / Register only) */}
          {(mode === 'login' || mode === 'register') && (
            <>
              <button
                type="button"
                onClick={() => void handleGoogleLogin()}
                className={`w-full h-12 px-5 rounded-full text-[14px] font-bold flex items-center justify-center gap-2.5 transition-all cursor-pointer ${
                  isDark
                    ? 'bg-[#eef1f5] hover:bg-white text-[#0f172a] shadow-md'
                    : 'bg-white hover:bg-slate-50 text-[#0f172a] border border-[#cfd9e2] shadow-sm'
                }`}
              >
                <GoogleColorLogo />
                <span>Tiếp tục với Google</span>
              </button>

              <div className={`flex items-center gap-3 text-[12px] ${isDark ? 'text-[#8692a6]' : 'text-[#8a98a9]'}`}>
                <div className={`flex-1 h-px ${isDark ? 'bg-white/10' : 'bg-[#dce3ea]'}`} />
                <span>hoặc dùng email</span>
                <div className={`flex-1 h-px ${isDark ? 'bg-white/10' : 'bg-[#dce3ea]'}`} />
              </div>
            </>
          )}

          {/* Error / Success Alerts */}
          {error && (
            <div
              className={`p-3.5 rounded-2xl border text-[12.5px] font-semibold leading-relaxed ${
                isDark
                  ? 'bg-rose-500/12 border-rose-500/35 text-rose-300'
                  : 'bg-rose-50 border-rose-200 text-rose-700'
              }`}
            >
              {error}
            </div>
          )}
          {successMsg && (
            <div
              className={`p-3.5 rounded-2xl border text-[12.5px] font-semibold leading-relaxed ${
                isDark
                  ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-300'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-700'
              }`}
            >
              {successMsg}
            </div>
          )}

          {/* Main Form */}
          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode !== 'reset' && (
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email"
                autoComplete="email"
                className={inputClass}
                required
              />
            )}

            {mode !== 'forgot' && (
              <div className="relative">
                <input
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'reset' ? 'Mật khẩu mới' : 'Mật khẩu'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  className={`${inputClass} pr-11`}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPass((p) => !p)}
                  className={`absolute right-3.5 top-1/2 -translate-y-1/2 cursor-pointer transition-colors ${
                    isDark ? 'text-[#8692a6] hover:text-white' : 'text-[#64748b] hover:text-[#0f172a]'
                  }`}
                  aria-label="Hiện mật khẩu"
                >
                  <PvIcon name={showPass ? 'eyeOff' : 'eye'} previewId="preview10" size={17} />
                </button>
              </div>
            )}

            {(mode === 'register' || mode === 'reset') && (
              <div className="relative">
                <input
                  type={showConfirmPass ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Nhập lại mật khẩu"
                  autoComplete="new-password"
                  className={`${inputClass} pr-11`}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPass((p) => !p)}
                  className={`absolute right-3.5 top-1/2 -translate-y-1/2 cursor-pointer transition-colors ${
                    isDark ? 'text-[#8692a6] hover:text-white' : 'text-[#64748b] hover:text-[#0f172a]'
                  }`}
                  aria-label="Hiện xác nhận mật khẩu"
                >
                  <PvIcon name={showConfirmPass ? 'eyeOff' : 'eye'} previewId="preview10" size={17} />
                </button>
              </div>
            )}

            {/* Live Password Checklist (Register & Reset) */}
            {(mode === 'register' || mode === 'reset') && (
              <ul className="space-y-1.5 pt-0.5 pl-1">
                {renderChecklistItem(hasMinLength, 'Ít nhất 8 ký tự')}
                {renderChecklistItem(hasUppercase, 'Có ít nhất 1 chữ in hoa')}
                {renderChecklistItem(passwordsMatch, 'Hai mật khẩu khớp nhau')}
              </ul>
            )}

            {/* Forgot Password Link (Login mode — right-aligned like Tramsangtao) */}
            {mode === 'login' && (
              <div className="flex justify-end pt-0.5">
                <button
                  type="button"
                  onClick={() => switchMode('forgot')}
                  className={`text-[13px] font-medium hover:underline cursor-pointer ${
                    isDark ? 'text-[#cbd5e1] hover:text-[#22d3ee]' : 'text-[#076f77]'
                  }`}
                >
                  Quên mật khẩu?
                </button>
              </div>
            )}

            {/* Primary Cyan Pill CTA */}
            <button
              type="submit"
              disabled={loading || (mode === 'forgot' && forgotCooldown > 0)}
              className="w-full h-12 rounded-full bg-[#22d3ee] hover:bg-[#38e0f7] text-[#041d24] text-[14.5px] font-extrabold transition-all shadow-[0_12px_28px_-10px_rgba(34,211,238,0.55)] active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
            >
              {loading
                ? 'Đang xử lý...'
                : mode === 'login'
                  ? 'Đăng nhập'
                  : mode === 'register'
                    ? 'Tạo tài khoản'
                    : mode === 'forgot'
                      ? forgotCooldown > 0
                        ? `Gửi lại sau ${forgotCooldown}s`
                        : 'Gửi liên kết đặt lại mật khẩu'
                      : 'Cập nhật mật khẩu mới'}
            </button>

            {/* Back to Login (Forgot / Reset) */}
            {(mode === 'forgot' || mode === 'reset') && (
              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className={`text-[13px] font-semibold hover:underline cursor-pointer ${
                    isDark ? 'text-[#94a3b8] hover:text-white' : 'text-[#475569] hover:text-[#0f172a]'
                  }`}
                >
                  ← Quay lại đăng nhập
                </button>
              </div>
            )}

            {/* Terms & Privacy Checkbox (Login & Register) */}
            {(mode === 'login' || mode === 'register') && (
              <label
                className={`flex items-start gap-2.5 text-[12px] leading-relaxed cursor-pointer pt-1.5 ${
                  isDark ? 'text-[#94a3b8]' : 'text-[#4e687b]'
                }`}
              >
                <input
                  type="checkbox"
                  checked={agreeTerms}
                  onChange={(e) => setAgreeTerms(e.target.checked)}
                  className="mt-1 w-4 h-4 rounded border-white/25 accent-[#22d3ee] shrink-0 cursor-pointer"
                />
                <span>
                  Tôi đồng ý với{' '}
                  <span className="text-[#22d3ee] underline underline-offset-2 font-medium">
                    Điều khoản sử dụng
                  </span>
                  ,{' '}
                  <span className="text-[#22d3ee] underline underline-offset-2 font-medium">
                    các chính sách
                  </span>{' '}
                  của Audition AI và việc{' '}
                  <span className="text-[#22d3ee] underline underline-offset-2 font-medium">
                    xử lý dữ liệu cá nhân
                  </span>{' '}
                  của tôi.
                </span>
              </label>
            )}
          </form>
        </div>
      </div>
    </div>
  );
};
