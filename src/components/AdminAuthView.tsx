import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  UserCheck,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';
import type { AdminPublicProfile } from '../types/store';

interface AdminAuthViewProps {
  onAuthenticated: (admin: AdminPublicProfile) => void;
  onBackToStorefront: () => void;
}

type AuthScreen = 'loading' | 'setup_email' | 'setup_credentials' | 'login' | 'two_factor' | 'forgot_password';

export function AdminAuthView({ onAuthenticated, onBackToStorefront }: AdminAuthViewProps) {
  const [screen, setScreen] = useState<AuthScreen>('loading');
  const [emailServiceConfigured, setEmailServiceConfigured] = useState(false);

  // Setup state
  const [setupEmail, setSetupEmail] = useState('');
  const [setupOtp, setSetupOtp] = useState('');
  const [setupOtpSent, setSetupOtpSent] = useState(false);
  const [canUseGoogleProof, setCanUseGoogleProof] = useState(true);
  const [totpQrDataUrl, setTotpQrDataUrl] = useState('');
  const [totpManualKey, setTotpManualKey] = useState('');
  const [setupUsername, setSetupUsername] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirmPassword, setSetupConfirmPassword] = useState('');
  const [setupTotpCode, setSetupTotpCode] = useState('');

  // Standard login state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // 2FA state
  const [twoFactorMethod, setTwoFactorMethod] = useState<'totp' | 'email_otp'>('totp');
  const [emailOtpAvailable, setEmailOtpAvailable] = useState(false);
  const [maskedEmail, setMaskedEmail] = useState('');
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [trustDevice, setTrustDevice] = useState(false);
  const [otpCooldown, setOtpCooldown] = useState(0);

  // Forgot password state
  const [resetEmail, setResetEmail] = useState('');
  const [resetOtp, setResetOtp] = useState('');
  const [resetOtpSent, setResetOtpSent] = useState(false);
  const [resetNewPwd, setResetNewPwd] = useState('');
  const [resetConfirmPwd, setResetConfirmPwd] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadStatus = async () => {
    setError('');
    try {
      const res = await fetch('/api/admin/auth/status', { credentials: 'include' });
      const data = (await res.json()) as {
        initialized?: boolean;
        emailServiceConfigured?: boolean;
      };
      setEmailServiceConfigured(Boolean(data.emailServiceConfigured));
      setScreen(data.initialized ? 'login' : 'setup_email');
    } catch {
      setError('Unable to reach Owner Authentication Server.');
      setScreen('login');
    }
  };

  useEffect(() => {
    void loadStatus();
  }, []);

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const t = window.setInterval(() => {
      setOtpCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [otpCooldown]);

  const passwordRules = [
    { label: 'At least 12 characters', ok: setupPassword.length >= 12 },
    { label: 'Uppercase letter (A–Z)', ok: /[A-Z]/.test(setupPassword) },
    { label: 'Lowercase letter (a–z)', ok: /[a-z]/.test(setupPassword) },
    { label: 'Number (0–9)', ok: /[0-9]/.test(setupPassword) },
    { label: 'Special character (@, #, !, $...)', ok: /[^A-Za-z0-9]/.test(setupPassword) },
  ];

  // --- Initial Setup Handlers ---
  const handleRequestSetupOtp = async () => {
    setError('');
    setNotice('');
    if (!setupEmail.trim()) {
      setError('Enter the store owner official email address.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/admin/auth/setup/request-email-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: setupEmail.trim() }),
      });
      const data = (await res.json()) as {
        sent?: boolean;
        maskedEmail?: string;
        error?: string;
        canUseGoogleEmailProof?: boolean;
      };
      if (!res.ok) {
        if (data.canUseGoogleEmailProof) setCanUseGoogleProof(true);
        setError(data.error || 'Could not send email OTP.');
        return;
      }
      setSetupOtpSent(true);
      setOtpCooldown(60);
      setNotice(`Verification OTP sent to ${data.maskedEmail}. Enter the 6-digit code below.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to request OTP.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifySetupOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const res = await fetch('/api/admin/auth/setup/verify-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: setupEmail.trim(), otp: setupOtp.trim() }),
      });
      const data = (await res.json()) as {
        emailVerified?: boolean;
        verifiedEmail?: string;
        totpQrDataUrl?: string;
        totpManualKey?: string;
        error?: string;
      };
      if (!res.ok || !data.emailVerified) {
        setError(data.error || 'Email verification failed.');
        return;
      }
      setTotpQrDataUrl(data.totpQrDataUrl || '');
      setTotpManualKey(data.totpManualKey || '');
      setScreen('setup_credentials');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifySetupWithGoogle = async () => {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const googleEmail = (cred.user.email || '').trim().toLowerCase();
      if (!googleEmail) {
        throw new Error('Google account has no verified email.');
      }
      if (setupEmail.trim() && setupEmail.trim().toLowerCase() !== googleEmail) {
        throw new Error(`Signed-in Google email (${googleEmail}) does not match ${setupEmail.trim()}.`);
      }
      const idToken = await cred.user.getIdToken();
      await signOut(auth).catch(() => {});

      setSetupEmail(googleEmail);
      const res = await fetch('/api/admin/auth/setup/verify-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: googleEmail, googleIdToken: idToken }),
      });
      const data = (await res.json()) as {
        emailVerified?: boolean;
        totpQrDataUrl?: string;
        totpManualKey?: string;
        error?: string;
      };
      if (!res.ok || !data.emailVerified) {
        setError(data.error || 'Email verification failed.');
        return;
      }
      setTotpQrDataUrl(data.totpQrDataUrl || '');
      setTotpManualKey(data.totpManualKey || '');
      setScreen('setup_credentials');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google verification failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (setupPassword !== setupConfirmPassword) {
      setError('Password and Confirm Password do not match.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/admin/auth/setup/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          username: setupUsername.trim(),
          password: setupPassword,
          confirmPassword: setupConfirmPassword,
          totpCode: setupTotpCode.trim(),
        }),
      });
      const data = (await res.json()) as {
        authenticated?: boolean;
        admin?: AdminPublicProfile;
        error?: string;
      };
      if (!res.ok || !data.authenticated || !data.admin) {
        setError(data.error || 'Could not complete Owner Admin setup.');
        return;
      }
      onAuthenticated(data.admin);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Setup completion failed.');
    } finally {
      setBusy(false);
    }
  };

  // --- Standard Login Handlers ---
  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const res = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = (await res.json()) as {
        requiresTwoFactor?: boolean;
        authenticated?: boolean;
        admin?: AdminPublicProfile;
        methods?: { totp?: boolean; emailOtp?: boolean };
        maskedEmail?: string;
        error?: string;
      };
      if (!res.ok) {
        setError(data.error || 'Login failed.');
        return;
      }
      if (data.authenticated && data.admin) {
        onAuthenticated(data.admin);
        return;
      }
      if (data.requiresTwoFactor) {
        setEmailOtpAvailable(Boolean(data.methods?.emailOtp));
        setMaskedEmail(data.maskedEmail || '');
        setTwoFactorMethod(data.methods?.totp ? 'totp' : 'email_otp');
        setTwoFactorCode('');
        setScreen('two_factor');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error during login.');
    } finally {
      setBusy(false);
    }
  };

  const handleSend2faEmailOtp = async () => {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const res = await fetch('/api/admin/auth/2fa/send-email-otp', {
        method: 'POST',
        credentials: 'include',
      });
      const data = (await res.json()) as { sent?: boolean; maskedEmail?: string; error?: string };
      if (!res.ok) {
        setError(data.error || 'Could not send Email OTP.');
        return;
      }
      setOtpCooldown(60);
      setNotice(`6-digit verification code sent to ${data.maskedEmail}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send Email OTP.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerify2fa = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await fetch('/api/admin/auth/2fa/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          code: twoFactorCode.trim(),
          method: twoFactorMethod,
          trustDevice,
        }),
      });
      const data = (await res.json()) as {
        authenticated?: boolean;
        admin?: AdminPublicProfile;
        error?: string;
      };
      if (!res.ok || !data.authenticated || !data.admin) {
        setError(data.error || 'Verification failed.');
        return;
      }
      onAuthenticated(data.admin);
    } catch (err) {
      setError(err instanceof Error ? err.message : '2FA verification error.');
    } finally {
      setBusy(false);
    }
  };

  // --- Forgot Password Handlers ---
  const handleRequestPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const res = await fetch('/api/admin/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: resetEmail.trim() }),
      });
      const data = (await res.json()) as { sent?: boolean; message?: string; error?: string };
      if (!res.ok) {
        setError(data.error || 'Could not initiate password reset.');
        return;
      }
      setResetOtpSent(true);
      setOtpCooldown(60);
      setNotice(data.message || 'Verification code sent to registered email.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reset request failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (resetNewPwd !== resetConfirmPwd) {
      setError('New password and confirm password do not match.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/admin/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          email: resetEmail.trim(),
          otp: resetOtp.trim(),
          newPassword: resetNewPwd,
          confirmPassword: resetConfirmPwd,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (!res.ok) {
        setError(data.error || 'Password reset failed.');
        return;
      }
      setResetOtp('');
      setResetNewPwd('');
      setResetConfirmPwd('');
      setResetOtpSent(false);
      setScreen('login');
      setNotice(data.message || 'Password reset successful. Sign in with your new password.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reset submission failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-[82vh] bg-stone-950 text-stone-100 py-10 px-4 flex flex-col items-center justify-center">
      <div className="w-full max-w-lg space-y-5">
        <button
          type="button"
          onClick={onBackToStorefront}
          className="text-xs font-medium text-stone-400 hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Return to Storefront</span>
        </button>

        <div className="bg-stone-900 border border-stone-800 rounded-2xl p-6 sm:p-8 shadow-2xl space-y-6">
          {/* Official Owner Header */}
          <div className="flex items-center gap-3.5 pb-5 border-b border-stone-800">
            <img
              src="/src/assets/images/ambika_store_logo_1797601334402.jpg"
              alt="Ambika Store Logo"
              className="w-12 h-12 rounded-full object-cover border-2 border-amber-500/60 shrink-0"
            />
            <div>
              <div className="text-[11px] font-bold uppercase tracking-widest text-amber-400">
                AMBIKA STORE
              </div>
              <h1 className="font-display text-xl sm:text-2xl font-bold text-white tracking-tight">
                OWNER ADMINISTRATOR LOGIN
              </h1>
            </div>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-red-950/70 border border-red-800 text-xs text-red-200 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div className="p-3.5 rounded-xl bg-emerald-950/70 border border-emerald-800 text-xs text-emerald-200 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
              <span>{notice}</span>
            </div>
          )}

          {screen === 'loading' && (
            <div className="py-8 text-center text-xs text-stone-400">Verifying security state...</div>
          )}

          {/* INITIAL SETUP: STEP 1 EMAIL VERIFICATION */}
          {screen === 'setup_email' && (
            <div className="space-y-4">
              <div className="bg-amber-950/40 border border-amber-700/50 rounded-xl p-4 text-xs text-amber-100 space-y-1">
                <div className="font-semibold text-amber-300">First-Time Owner Setup (Step 1 of 2)</div>
                <p className="text-stone-300 leading-relaxed">
                  No owner administrator account exists yet. Verify your official store owner email to initialize your private Admin ID, strong password, and mandatory Two-Factor Authentication. Once created, public setup locks permanently.
                </p>
              </div>

              <form onSubmit={handleVerifySetupOtp} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-stone-300 mb-1.5">
                    Official Store Owner Email *
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-stone-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={setupEmail}
                      onChange={(e) => setSetupEmail(e.target.value)}
                      placeholder="owner@yourdomain.com"
                      className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-stone-950 border border-stone-700 rounded-xl text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>

                {emailServiceConfigured && (
                  <div className="space-y-3">
                    <button
                      type="button"
                      disabled={busy || otpCooldown > 0}
                      onClick={() => void handleRequestSetupOtp()}
                      className="w-full py-2.5 bg-stone-800 hover:bg-stone-700 text-stone-100 text-xs font-semibold rounded-xl border border-stone-700 cursor-pointer disabled:opacity-50"
                    >
                      {otpCooldown > 0
                        ? `Resend Email OTP in ${otpCooldown}s`
                        : setupOtpSent
                        ? 'Resend Email Verification OTP'
                        : 'Send Email Verification OTP'}
                    </button>

                    {setupOtpSent && (
                      <>
                        <div>
                          <label className="block text-xs font-medium text-stone-300 mb-1">
                            6-Digit Email Verification OTP
                          </label>
                          <input
                            type="text"
                            required
                            maxLength={6}
                            value={setupOtp}
                            onChange={(e) => setSetupOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                            placeholder="6-digit code"
                            className="w-full px-3.5 py-2.5 text-sm font-mono tracking-widest bg-stone-950 border border-stone-700 rounded-xl text-white"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={busy}
                          className="w-full py-3 bg-[#0F5A43] hover:bg-[#136d52] text-white text-xs font-semibold rounded-xl cursor-pointer"
                        >
                          {busy ? 'Verifying...' : 'Verify Email & Continue'}
                        </button>
                      </>
                    )}
                  </div>
                )}

                {canUseGoogleProof && (
                  <div className="space-y-2 pt-2">
                    {emailServiceConfigured && (
                      <div className="text-center text-[11px] text-stone-500">Or verify email ownership instantly</div>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleVerifySetupWithGoogle()}
                      className="w-full py-3 bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <UserCheck className="w-4 h-4" />
                      <span>Verify Official Email with Google</span>
                    </button>
                  </div>
                )}
              </form>
            </div>
          )}

          {/* INITIAL SETUP: STEP 2 ADMIN ID + STRONG PASSWORD + AUTHENTICATOR QR */}
          {screen === 'setup_credentials' && (
            <form onSubmit={handleCompleteSetup} className="space-y-4">
              <div className="text-xs text-emerald-300 bg-emerald-950/50 border border-emerald-800/70 rounded-xl p-3">
                Verified Official Email: <strong>{setupEmail}</strong>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-300 mb-1">
                  Create Admin ID / Username *
                </label>
                <input
                  type="text"
                  required
                  minLength={4}
                  maxLength={32}
                  value={setupUsername}
                  onChange={(e) => setSetupUsername(e.target.value)}
                  placeholder="e.g. ambika_owner"
                  className="w-full px-3.5 py-2.5 text-sm bg-stone-950 border border-stone-700 rounded-xl text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-300 mb-1">Strong Password *</label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={setupPassword}
                      onChange={(e) => setSetupPassword(e.target.value)}
                      placeholder="12+ chars"
                      className="w-full pl-3.5 pr-9 py-2.5 text-sm bg-stone-950 border border-stone-700 rounded-xl text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((p) => !p)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-300 mb-1">Confirm Password *</label>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={setupConfirmPassword}
                    onChange={(e) => setSetupConfirmPassword(e.target.value)}
                    placeholder="Repeat password"
                    className="w-full px-3.5 py-2.5 text-sm bg-stone-950 border border-stone-700 rounded-xl text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] bg-stone-950/60 border border-stone-800 rounded-xl p-3">
                {passwordRules.map((rule) => (
                  <div
                    key={rule.label}
                    className={`flex items-center gap-1.5 ${rule.ok ? 'text-emerald-400' : 'text-stone-400'}`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{rule.label}</span>
                  </div>
                ))}
              </div>

              {/* Mandatory Authenticator 2FA Setup */}
              <div className="bg-stone-950 border border-stone-800 rounded-xl p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                  <QrCode className="w-4 h-4" />
                  <span>Setup Mandatory Two-Step Verification (Authenticator App)</span>
                </div>
                <p className="text-[11px] text-stone-400 leading-relaxed">
                  Scan this QR code in Google Authenticator, Microsoft Authenticator, or Authy, then enter the 6-digit code below.
                </p>
                {totpQrDataUrl && (
                  <div className="flex flex-col sm:flex-row items-center gap-4">
                    <img
                      src={totpQrDataUrl}
                      alt="Authenticator 2FA QR Code"
                      className="w-36 h-36 rounded-xl bg-white p-1.5 shrink-0"
                    />
                    <div className="text-[11px] text-stone-300 space-y-1.5 break-all">
                      <div className="text-stone-400">Manual Setup Key:</div>
                      <div className="font-mono text-xs bg-stone-900 border border-stone-700 rounded-lg px-2.5 py-1.5 select-all text-amber-300">
                        {totpManualKey}
                      </div>
                    </div>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-medium text-stone-300 mb-1">
                    Enter 6-Digit Authenticator Code *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={setupTotpCode}
                    onChange={(e) => setSetupTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="w-full px-3.5 py-2.5 text-sm font-mono tracking-widest bg-stone-900 border border-stone-700 rounded-xl text-white"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 bg-[#0F5A43] hover:bg-[#136d52] text-white text-sm font-semibold rounded-xl cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Finalizing Owner Account...' : 'Create Owner Admin & Enable 2FA'}
              </button>
            </form>
          )}

          {/* STANDARD LOGIN SCREEN */}
          {screen === 'login' && (
            <form onSubmit={handleAdminLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-stone-300 mb-1.5">
                  Admin ID / Username
                </label>
                <div className="relative">
                  <ShieldCheck className="w-4 h-4 text-stone-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Enter Admin ID"
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-stone-950 border border-stone-700 rounded-xl text-white focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-300 mb-1.5">Admin Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-stone-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter Admin Password"
                    className="w-full pl-10 pr-10 py-2.5 text-sm bg-stone-950 border border-stone-700 rounded-xl text-white focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((p) => !p)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-white cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 bg-[#0F5A43] hover:bg-[#136d52] text-white text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
              >
                <Lock className="w-4 h-4" />
                <span>{busy ? 'Authenticating...' : 'Secure Login'}</span>
              </button>

              <div className="grid grid-cols-2 gap-2.5 pt-1 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setNotice('');
                    setScreen('forgot_password');
                  }}
                  className="py-2 px-3 bg-stone-800 hover:bg-stone-700 text-stone-200 rounded-xl border border-stone-700 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Forgot Password</span>
                </button>
                <div className="py-2 px-3 bg-stone-950 text-stone-300 rounded-xl border border-stone-800 inline-flex items-center justify-center gap-1.5 text-[11px]">
                  <Smartphone className="w-3.5 h-3.5 text-amber-400" />
                  <span>2FA Enforced</span>
                </div>
              </div>
            </form>
          )}

          {/* TWO-STEP VERIFICATION SCREEN */}
          {screen === 'two_factor' && (
            <form onSubmit={handleVerify2fa} className="space-y-4">
              <div className="bg-stone-950 border border-stone-800 rounded-xl p-4 text-xs text-stone-300 space-y-1">
                <div className="font-semibold text-amber-300 flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4" />
                  <span>Two-Step Verification Required</span>
                </div>
                <p>
                  Verify your identity using your Authenticator App or a 6-digit OTP sent to {maskedEmail || 'your verified email'}.
                </p>
              </div>

              <div className="grid grid-cols-2 bg-stone-950 p-1 rounded-xl border border-stone-800 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setTwoFactorMethod('totp')}
                  className={`py-2 rounded-lg cursor-pointer ${
                    twoFactorMethod === 'totp' ? 'bg-stone-800 text-white' : 'text-stone-400'
                  }`}
                >
                  Authenticator App
                </button>
                <button
                  type="button"
                  onClick={() => setTwoFactorMethod('email_otp')}
                  className={`py-2 rounded-lg cursor-pointer ${
                    twoFactorMethod === 'email_otp' ? 'bg-stone-800 text-white' : 'text-stone-400'
                  }`}
                >
                  Email OTP
                </button>
              </div>

              {twoFactorMethod === 'email_otp' && (
                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={busy || otpCooldown > 0 || !emailOtpAvailable}
                    onClick={() => void handleSend2faEmailOtp()}
                    className="w-full py-2.5 bg-stone-800 hover:bg-stone-700 text-stone-100 text-xs font-semibold rounded-xl border border-stone-700 cursor-pointer disabled:opacity-50"
                  >
                    {!emailOtpAvailable
                      ? 'Email SMTP/Resend not configured — use Authenticator'
                      : otpCooldown > 0
                      ? `Resend Email OTP (${otpCooldown}s)`
                      : `Send OTP to ${maskedEmail}`}
                  </button>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-stone-300 mb-1">
                  {twoFactorMethod === 'totp' ? '6-Digit Authenticator Code' : '6-Digit Email OTP'}
                </label>
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={twoFactorCode}
                  onChange={(e) => setTwoFactorCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-full px-3.5 py-2.5 text-base font-mono tracking-widest text-center bg-stone-950 border border-stone-700 rounded-xl text-white"
                  autoFocus
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-stone-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={trustDevice}
                  onChange={(e) => setTrustDevice(e.target.checked)}
                />
                <span>Trust this browser device for 14 days</span>
              </label>

              <div className="flex items-center gap-2.5">
                <button
                  type="submit"
                  disabled={busy}
                  className="flex-1 py-3 bg-[#0F5A43] hover:bg-[#136d52] text-white text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-50"
                >
                  {busy ? 'Verifying...' : 'Verify & Open Owner Dashboard'}
                </button>
                <button
                  type="button"
                  onClick={() => setScreen('login')}
                  className="px-4 py-3 border border-stone-700 text-stone-300 text-xs font-medium rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {/* FORGOT PASSWORD & RESET SCREEN */}
          {screen === 'forgot_password' && (
            <div className="space-y-4">
              <div className="text-xs text-stone-300 leading-relaxed">
                Enter your verified owner administrator email to receive a password reset OTP. Completing a reset automatically logs out all active admin sessions.
              </div>

              {!resetOtpSent ? (
                <form onSubmit={handleRequestPasswordReset} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-stone-300 mb-1">
                      Registered Verified Admin Email
                    </label>
                    <input
                      type="email"
                      required
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="owner@yourdomain.com"
                      className="w-full px-3.5 py-2.5 text-sm bg-stone-950 border border-stone-700 rounded-xl text-white"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      disabled={busy}
                      className="flex-1 py-2.5 bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold rounded-xl cursor-pointer disabled:opacity-50"
                    >
                      {busy ? 'Sending...' : 'Send Reset Verification OTP'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setScreen('login')}
                      className="px-4 py-2.5 border border-stone-700 text-stone-300 text-xs font-medium rounded-xl cursor-pointer"
                    >
                      Back
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleConfirmPasswordReset} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-medium text-stone-300 mb-1">Email Verification OTP</label>
                    <input
                      type="text"
                      required
                      maxLength={6}
                      value={resetOtp}
                      onChange={(e) => setResetOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="6-digit OTP"
                      className="w-full px-3.5 py-2.5 text-sm font-mono tracking-widest bg-stone-950 border border-stone-700 rounded-xl text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-300 mb-1">
                      New Strong Password (12+ chars)
                    </label>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={resetNewPwd}
                      onChange={(e) => setResetNewPwd(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm bg-stone-950 border border-stone-700 rounded-xl text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-300 mb-1">Confirm New Password</label>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={resetConfirmPwd}
                      onChange={(e) => setResetConfirmPwd(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm bg-stone-950 border border-stone-700 rounded-xl text-white"
                    />
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="submit"
                      disabled={busy}
                      className="flex-1 py-2.5 bg-[#0F5A43] hover:bg-[#136d52] text-white text-xs font-semibold rounded-xl cursor-pointer"
                    >
                      {busy ? 'Resetting...' : 'Verify OTP & Reset Password'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setResetOtpSent(false);
                        setScreen('login');
                      }}
                      className="px-4 py-2.5 border border-stone-700 text-stone-300 text-xs rounded-xl cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* Security Notice */}
          <div className="pt-4 border-t border-stone-800 flex items-start gap-2.5 text-[11px] text-stone-400">
            <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>
              <strong>Security Notice:</strong> This Owner Administrator portal is strictly isolated from Customer Accounts. Sessions use HttpOnly encrypted cookies, mandatory Two-Step Verification, rate limiting, and audit logging.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
