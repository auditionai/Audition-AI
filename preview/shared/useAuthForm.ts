import { useEffect, useState } from 'react';
import { useNotification } from '../../components/NotificationSystem';
import { getSupabaseSession, signInWithEmail, signInWithGoogle, signUpWithEmail } from '../../services/supabaseClient';
import { PreviewId } from './themes';

export function useAuthForm(previewId: PreviewId, initialMode: 'login' | 'register', onAuthenticated: () => void) {
  const { notify } = useNotification();
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => setMode(initialMode), [initialMode]);

  useEffect(() => {
    void getSupabaseSession().then((session) => {
      if (session) onAuthenticated();
    });
  }, [onAuthenticated]);

  const switchMode = (nextMode: 'login' | 'register') => {
    if (nextMode === mode) return;
    setMode(nextMode);
    const params = new URLSearchParams(window.location.search);
    const next = params.get('next');
    const query = next ? `?next=${encodeURIComponent(next)}` : '';
    window.history.replaceState({}, '', `/${previewId}/${nextMode}${query}`);
  };

  const validate = () => {
    if (!email.trim() || !password.trim()) {
      notify('Vui lòng nhập email và mật khẩu.', 'warning');
      return false;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      notify('Địa chỉ email không hợp lệ.', 'warning');
      return false;
    }
    if (password.length < 6) {
      notify('Mật khẩu cần ít nhất 6 ký tự.', 'warning');
      return false;
    }
    if (mode === 'register' && !displayName.trim()) {
      notify('Vui lòng nhập tên hiển thị.', 'warning');
      return false;
    }
    if (mode === 'register' && password !== confirmPassword) {
      notify('Mật khẩu xác nhận không khớp.', 'warning');
      return false;
    }
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setIsLoading(true);
    try {
      const result =
        mode === 'login'
          ? await signInWithEmail(email.trim(), password)
          : await signUpWithEmail(email.trim(), password, displayName.trim());

      if (result.error) {
        notify(result.error.message || 'Không thể xác thực tài khoản.', 'error');
        return;
      }
      if (mode === 'register' && !result.data?.session) {
        notify('Đăng ký thành công. Hãy kiểm tra email để xác nhận tài khoản.', 'success');
        return;
      }
      notify(mode === 'login' ? 'Đăng nhập thành công!' : 'Tạo tài khoản thành công!', 'success');
      onAuthenticated();
    } catch (error: any) {
      notify(error?.message || 'Không thể xác thực tài khoản.', 'error');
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
        notify(error.message || 'Không thể kết nối Google.', 'error');
        setIsLoading(false);
      }
    } catch (error: any) {
      notify(error?.message || 'Không thể kết nối Google.', 'error');
      setIsLoading(false);
    }
  };

  return {
    mode,
    switchMode,
    displayName,
    setDisplayName,
    email,
    setEmail,
    password,
    setPassword,
    confirmPassword,
    setConfirmPassword,
    showPassword,
    setShowPassword,
    isLoading,
    handleSubmit,
    handleGoogleLogin,
  };
}
