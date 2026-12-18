import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Phone,
  RefreshCw,
  User as UserIcon,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  logoutUser,
  refreshCustomerAuthUser,
  registerCustomerWithEmail,
  resendCustomerEmailVerification,
  sendCustomerPasswordReset,
  signInCustomerWithEmail,
  signInWithGoogle,
  syncCustomerBackendSession,
  translateFirebaseAuthError,
} from '../lib/firebase';

export type CustomerAuthTab = 'login' | 'register' | 'forgot';

interface CustomerAuthPanelProps {
  user: User | null;
  initialTab?: CustomerAuthTab;
  title?: string;
  subtitle?: string;
  onAuthSuccess?: () => void;
  onOpenAdminLogin?: () => void;
}

export function CustomerAuthPanel({
  user,
  initialTab = 'login',
  title,
  subtitle,
  onAuthSuccess,
  onOpenAdminLogin,
}: CustomerAuthPanelProps) {
  const [tab, setTab] = useState<CustomerAuthTab>(initialTab);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    setTab(initialTab);
    setError('');
    setNotice('');
  }, [initialTab]);

  const handleGoogleSignIn = async () => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const signedUser = await signInWithGoogle();
      await syncCustomerBackendSession(signedUser);
      onAuthSuccess?.();
    } catch (err) {
      setError(translateFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const signedUser = await signInCustomerWithEmail(email, password);
      await syncCustomerBackendSession(signedUser);
      if (signedUser.emailVerified) {
        onAuthSuccess?.();
      } else {
        setNotice('Please verify your email address using the link sent to your inbox to activate your account.');
      }
    } catch (err) {
      setError(translateFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');

    if (!fullName.trim()) {
      setError('Please enter your full name.');
      return;
    }
    if (!/^[0-9]{10}$/.test(mobile.replace(/\D/g, '').slice(-10))) {
      setError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Password and Confirm Password do not match.');
      return;
    }

    setBusy(true);
    try {
      const newUser = await registerCustomerWithEmail(fullName.trim(), email.trim(), password);
      await syncCustomerBackendSession(newUser, {
        fullName: fullName.trim(),
        mobileNumber: mobile.trim(),
      });
      setNotice(
        `Account created! A verification link has been sent to ${email.trim()}. Please verify your email and click "I've Verified Email — Continue".`
      );
    } catch (err) {
      setError(translateFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      setError('Enter your registered customer email address.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await sendCustomerPasswordReset(email.trim());
      setNotice('Password reset instructions have been sent to your registered email address.');
    } catch (err) {
      setError(translateFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRefreshVerification = async () => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const refreshed = await refreshCustomerAuthUser();
      if (refreshed?.emailVerified) {
        await syncCustomerBackendSession(refreshed);
        onAuthSuccess?.();
      } else {
        setError('Your email is still marked unverified. Please click the verification link in your inbox (check Spam/Promotions too).');
      }
    } catch (err) {
      setError(translateFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async () => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await resendCustomerEmailVerification();
      setNotice('A fresh email verification link has been sent to your inbox.');
    } catch (err) {
      setError(translateFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  // Dedicated Email Verification Gate when signed in via Email/Password but not yet verified
  if (user && !user.emailVerified) {
    return (
      <div className="max-w-lg mx-auto bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 space-y-5 shadow-xs">
        <div className="flex items-center gap-3">
          <img
            src="/src/assets/images/ambika_store_logo_1797601334402.jpg"
            alt="Ambika Store"
            className="w-11 h-11 rounded-full object-cover border border-amber-600/30"
          />
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-800">
              Email Verification Required
            </div>
            <h2 className="font-display text-xl font-bold text-stone-950">Verify Your Customer Email</h2>
          </div>
        </div>

        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs text-amber-950 space-y-1.5 leading-relaxed">
          <p>
            We sent a verification link to <strong>{user.email}</strong>.
          </p>
          <p>
            Open the link in your email inbox, then click <strong>I&apos;ve Verified Email — Continue</strong> below to unlock checkout, saved addresses, and order history.
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
        {notice && (
          <div className="p-3 rounded-lg bg-[#0F5A43]/10 border border-[#0F5A43]/30 text-xs text-[#0F5A43] flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{notice}</span>
          </div>
        )}

        <div className="space-y-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleRefreshVerification()}
            className="w-full py-3 bg-[#0F5A43] hover:bg-[#0B4634] text-white text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} />
            <span>I&apos;ve Verified Email — Continue</span>
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleResendVerification()}
              className="py-2.5 border border-stone-300 hover:bg-stone-50 text-stone-800 text-xs font-medium rounded-xl cursor-pointer"
            >
              Resend Verification Email
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void logoutUser()}
              className="py-2.5 border border-stone-300 hover:bg-stone-50 text-stone-700 text-xs font-medium rounded-xl cursor-pointer"
            >
              Sign Out / Switch
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 space-y-6 shadow-xs">
      <div className="flex items-center gap-3">
        <img
          src="/src/assets/images/ambika_store_logo_1797601334402.jpg"
          alt="Ambika Store Logo"
          className="w-12 h-12 rounded-full object-cover border border-amber-600/30 shrink-0"
        />
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#0F5A43]">
            Ambika Store · Customer Portal
          </div>
          <h1 className="font-display text-2xl font-bold text-stone-950">
            {title ||
              (tab === 'register'
                ? 'Create Customer Account'
                : tab === 'forgot'
                ? 'Reset Customer Password'
                : 'Customer Sign In')}
          </h1>
          {subtitle && <p className="text-xs text-stone-600 mt-0.5">{subtitle}</p>}
        </div>
      </div>

      {/* Mode Switch Tabs */}
      <div className="grid grid-cols-2 bg-stone-100 p-1 rounded-xl text-xs font-semibold">
        <button
          type="button"
          onClick={() => {
            setTab('login');
            setError('');
            setNotice('');
          }}
          className={`py-2 rounded-lg transition-colors cursor-pointer ${
            tab === 'login' ? 'bg-white text-stone-950 shadow-xs' : 'text-stone-600 hover:text-stone-900'
          }`}
        >
          Customer Login
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('register');
            setError('');
            setNotice('');
          }}
          className={`py-2 rounded-lg transition-colors cursor-pointer ${
            tab === 'register' ? 'bg-white text-stone-950 shadow-xs' : 'text-stone-600 hover:text-stone-900'
          }`}
        >
          Register
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="p-3 rounded-xl bg-[#0F5A43]/10 border border-[#0F5A43]/30 text-xs text-[#0F5A43] flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{notice}</span>
        </div>
      )}

      {/* LOGIN FORM */}
      {tab === 'login' && (
        <form onSubmit={handleEmailLogin} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">Email Address</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full pl-10 pr-3.5 py-2.5 text-sm border border-stone-300 rounded-xl focus:outline-none focus:border-[#0F5A43]"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-medium text-stone-700">Password</label>
              <button
                type="button"
                onClick={() => {
                  setTab('forgot');
                  setError('');
                  setNotice('');
                }}
                className="text-xs font-medium text-[#0F5A43] hover:underline cursor-pointer"
              >
                Forgot password?
              </button>
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full pl-10 pr-10 py-2.5 text-sm border border-stone-300 rounded-xl focus:outline-none focus:border-[#0F5A43]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full py-3 bg-[#0F5A43] hover:bg-[#0B4634] text-white text-sm font-semibold rounded-xl transition-colors disabled:opacity-50 cursor-pointer"
          >
            {busy ? 'Signing In...' : 'Customer Sign In'}
          </button>
        </form>
      )}

      {/* REGISTRATION FORM */}
      {tab === 'register' && (
        <form onSubmit={handleRegister} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">Full Name *</label>
            <div className="relative">
              <UserIcon className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                maxLength={120}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Priya Sharma"
                className="w-full pl-10 pr-3.5 py-2.5 text-sm border border-stone-300 rounded-xl focus:outline-none focus:border-[#0F5A43]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">Email Address *</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full pl-10 pr-3 py-2.5 text-sm border border-stone-300 rounded-xl focus:outline-none focus:border-[#0F5A43]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">Mobile Number *</label>
              <div className="relative">
                <Phone className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  required
                  maxLength={15}
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="10-digit mobile"
                  className="w-full pl-10 pr-3 py-2.5 text-sm border border-stone-300 rounded-xl focus:outline-none focus:border-[#0F5A43]"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">Password (min 8 chars) *</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Create a strong password"
                className="w-full pl-10 pr-10 py-2.5 text-sm border border-stone-300 rounded-xl focus:outline-none focus:border-[#0F5A43]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">Confirm Password *</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="w-full pl-10 pr-3.5 py-2.5 text-sm border border-stone-300 rounded-xl focus:outline-none focus:border-[#0F5A43]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full py-3 bg-[#0F5A43] hover:bg-[#0B4634] text-white text-sm font-semibold rounded-xl transition-colors disabled:opacity-50 cursor-pointer"
          >
            {busy ? 'Creating Account...' : 'Create Customer Account & Verify Email'}
          </button>
        </form>
      )}

      {/* FORGOT PASSWORD FORM */}
      {tab === 'forgot' && (
        <form onSubmit={handleForgotPassword} className="space-y-4">
          <p className="text-xs text-stone-600 leading-relaxed">
            Enter your registered customer email address and we will send you a verified password reset link.
          </p>
          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">Registered Email Address</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full pl-10 pr-3.5 py-2.5 text-sm border border-stone-300 rounded-xl focus:outline-none focus:border-[#0F5A43]"
              />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={busy}
              className="flex-1 py-2.5 bg-[#0F5A43] hover:bg-[#0B4634] text-white text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Sending...' : 'Send Reset Link'}
            </button>
            <button
              type="button"
              onClick={() => setTab('login')}
              className="px-4 py-2.5 border border-stone-300 text-stone-700 text-xs font-medium rounded-xl cursor-pointer"
            >
              Back
            </button>
          </div>
        </form>
      )}

      {/* GOOGLE SIGN-IN DIVIDER */}
      {tab !== 'forgot' && (
        <>
          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-stone-200" />
            <span className="shrink mx-3 text-[11px] font-medium uppercase tracking-wider text-stone-400">
              Or continue instantly
            </span>
            <div className="flex-grow border-t border-stone-200" />
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleGoogleSignIn()}
            className="w-full py-2.5 px-4 border border-stone-300 hover:bg-stone-50 text-stone-900 text-xs font-semibold rounded-xl flex items-center justify-center gap-2.5 transition-colors disabled:opacity-50 cursor-pointer"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            <span>Continue with Google</span>
          </button>
        </>
      )}

      {onOpenAdminLogin && (
        <div className="pt-3 border-t border-stone-100 text-center text-[11px] text-stone-500">
          Are you the Ambika Store owner?{' '}
          <button
            type="button"
            onClick={onOpenAdminLogin}
            className="font-semibold text-stone-800 hover:text-[#0F5A43] underline cursor-pointer"
          >
            Go to Owner Administrator Login
          </button>
        </div>
      )}
    </div>
  );
}
