import React, { useEffect, useState } from 'react';
import { Icons } from '../components/Icons';
import { useNotification } from '../components/NotificationSystem';
import { getSupabaseSession, signInWithEmail, signInWithGoogle, signUpWithEmail } from '../services/supabaseClient';

interface AuthProps {
  initialMode: 'login' | 'register';
  onAuthenticated: () => void;
}

export const Auth: React.FC<AuthProps> = ({ initialMode, onAuthenticated }) => {
  const { notify } = useNotification();
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => setMode(initialMode), [initialMode]);

  useEffect(() => {
    void getSupabaseSession().then((session) => {
      if (session) onAuthenticated();
    });
  }, [onAuthenticated]);

  const switchMode = (nextMode: 'login' | 'register') => {
    setMode(nextMode);
    const params = new URLSearchParams(window.location.search);
    const next = params.get('next');
    const query = next ? `?next=${encodeURIComponent(next)}` : '';
    window.history.replaceState({}, '', `/${nextMode === 'login' ? 'login' : 'register'}${query}`);
  };

  const validate = () => {
    if (!email.trim() || !password.trim()) {
      notify('Vui long nhap email va mat khau.', 'warning');
      return false;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      notify('Dia chi email khong hop le.', 'warning');
      return false;
    }
    if (password.length < 6) {
      notify('Mat khau can it nhat 6 ky tu.', 'warning');
      return false;
    }
    if (mode === 'register' && !displayName.trim()) {
      notify('Vui long nhap ten hien thi.', 'warning');
      return false;
    }
    if (mode === 'register' && password !== confirmPassword) {
      notify('Mat khau xac nhan khong khop.', 'warning');
      return false;
    }
    return true;
  };

  const handleEmailAuth = async () => {
    if (!validate()) return;
    setIsLoading(true);
    try {
      const result = mode === 'login'
        ? await signInWithEmail(email.trim(), password)
        : await signUpWithEmail(email.trim(), password, displayName.trim());
      if (result.error) {
        notify(result.error.message || 'Khong the xac thuc tai khoan.', 'error');
        return;
      }
      if (mode === 'register' && !result.data?.session) {
        notify('Dang ky thanh cong. Hay kiem tra email de xac nhan tai khoan.', 'success');
        return;
      }
      onAuthenticated();
    } catch (error: any) {
      notify(error?.message || 'Khong the xac thuc tai khoan.', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setIsLoading(true);
    try {
      const redirectTo = `${window.location.origin}${window.location.pathname}${window.location.search}`;
      const { error } = await signInWithGoogle(redirectTo);
      if (error) {
        notify(error.message || 'Khong the ket noi voi Google.', 'error');
        setIsLoading(false);
      }
    } catch (error: any) {
      notify(error?.message || 'Khong the ket noi voi Google.', 'error');
      setIsLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#07090f] px-4 py-8 text-white flex items-center justify-center">
      <section className="w-full max-w-md rounded-2xl border border-white/15 bg-[#111522] p-6 shadow-2xl sm:p-8">
        <button type="button" onClick={() => window.location.assign('/')} className="mb-8 flex items-center gap-2 text-sm text-slate-300 hover:text-white">
          <Icons.ChevronLeft className="h-4 w-4" /> Audition AI
        </button>
        <h1 className="text-2xl font-bold">{mode === 'login' ? 'Dang nhap' : 'Tao tai khoan'}</h1>
        <p className="mt-2 text-sm text-slate-400">{mode === 'login' ? 'Tiep tuc su dung Audition AI.' : 'Tao tai khoan de bat dau sang tao.'}</p>

        <div className="mt-6 space-y-4">
          {mode === 'register' && <label className="block text-sm font-medium text-slate-200">Ten hien thi<input value={displayName} onChange={(event) => setDisplayName(event.target.value)} autoComplete="name" className="mt-1.5 w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2.5 text-white outline-none focus:border-audi-cyan" /></label>}
          <label className="block text-sm font-medium text-slate-200">Email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" className="mt-1.5 w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2.5 text-white outline-none focus:border-audi-cyan" /></label>
          <label className="block text-sm font-medium text-slate-200">Mat khau<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} className="mt-1.5 w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2.5 text-white outline-none focus:border-audi-cyan" /></label>
          {mode === 'register' && <label className="block text-sm font-medium text-slate-200">Nhap lai mat khau<input type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} autoComplete="new-password" className="mt-1.5 w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2.5 text-white outline-none focus:border-audi-cyan" /></label>}
          <button type="button" onClick={() => void handleEmailAuth()} disabled={isLoading} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-audi-pink px-4 py-3 font-semibold text-white hover:bg-pink-500 disabled:cursor-not-allowed disabled:opacity-60">
            {isLoading && <Icons.Loader className="h-4 w-4 animate-spin" />}{mode === 'login' ? 'Dang nhap' : 'Dang ky'}
          </button>
          <div className="flex items-center gap-3 text-xs text-slate-500"><span className="h-px flex-1 bg-white/10" />HOAC<span className="h-px flex-1 bg-white/10" /></div>
          <button type="button" onClick={() => void handleGoogleLogin()} disabled={isLoading} className="min-h-11 w-full rounded-lg bg-white px-4 py-3 font-semibold text-slate-900 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60">Tiep tuc voi Google</button>
        </div>
        <p className="mt-6 text-center text-sm text-slate-400">{mode === 'login' ? 'Chua co tai khoan?' : 'Da co tai khoan?'} <button type="button" onClick={() => switchMode(mode === 'login' ? 'register' : 'login')} className="font-semibold text-audi-cyan hover:underline">{mode === 'login' ? 'Dang ky' : 'Dang nhap'}</button></p>
      </section>
    </main>
  );
};
