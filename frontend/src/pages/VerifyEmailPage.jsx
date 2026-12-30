import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Scale, CheckCircle2, Mail, KeyRound, Send, ArrowLeft } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import Button from '../components/ui/Button';

export default function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const initialUid = searchParams.get('uid') || '';
  const initialToken = searchParams.get('token') || '';

  const [uid, setUid] = useState(initialUid);
  const [token, setToken] = useState(initialToken);
  const [resendEmail, setResendEmail] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');
  const [verified, setVerified] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isResending, setIsResending] = useState(false);

  const { verifyEmail, resendVerification, isAuthenticated } = useAuth();

  // Auto-submit when navigated from an emailed verification link.
  useEffect(() => {
    if (!initialToken) return;
    let active = true;
    setIsVerifying(true);
    setError('');
    verifyEmail({ uid: initialUid, token: initialToken })
      .then((res) => {
        if (active) {
          setVerified(true);
          setStatusMsg(res.message || 'Email verified successfully.');
        }
      })
      .catch((err) => {
        if (active) {
          setError(err?.message || 'Verification token is invalid or expired.');
        }
      })
      .finally(() => {
        if (active) setIsVerifying(false);
      });
    return () => {
      active = false;
    };
  }, [initialUid, initialToken, verifyEmail]);

  const handleVerify = async (e) => {
    e.preventDefault();
    if (isVerifying) return;
    setError('');
    setStatusMsg('');

    if (!token.trim()) {
      setError('Please enter the verification token from your email.');
      return;
    }

    try {
      setIsVerifying(true);
      const res = await verifyEmail({ uid: uid.trim(), token: token.trim() });
      setVerified(true);
      setStatusMsg(res.message || 'Email verified successfully.');
    } catch (err) {
      setError(err?.message || 'Verification failed. Token may be invalid or expired.');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleResend = async (e) => {
    e.preventDefault();
    if (isResending) return;
    setError('');
    setStatusMsg('');

    if (!resendEmail.trim()) {
      setError('Enter your email address to request a new verification token.');
      return;
    }

    try {
      setIsResending(true);
      const res = await resendVerification(resendEmail.trim());
      setStatusMsg(res.message);
    } catch (err) {
      setError(err?.message || 'Could not resend verification email.');
    } finally {
      setIsResending(false);
    }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center py-10 px-4">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-slate-900 dark:bg-indigo-600 text-white shadow-lg mb-2">
            <Scale className="w-6 h-6 text-amber-400" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Verify Email Address
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Confirm ownership of your email to complete account setup.
          </p>
        </div>

        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-5">
          {verified ? (
            <div className="text-center space-y-4 py-2">
              <div className="w-12 h-12 rounded-full bg-emerald-50 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Email Verified
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {statusMsg}
                </p>
              </div>
              <Link to={isAuthenticated ? '/dashboard' : '/login'} className="block pt-2">
                <Button variant="primary" size="md" className="w-full">
                  {isAuthenticated ? 'Continue to Dashboard' : 'Sign In to Workspace'}
                </Button>
              </Link>
            </div>
          ) : (
            <>
              {error && (
                <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                  {error}
                </div>
              )}
              {statusMsg && (
                <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300">
                  {statusMsg}
                </div>
              )}

              <form onSubmit={handleVerify} className="space-y-3" noValidate>
                <div className="space-y-1 text-left">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    UID (Optional)
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={uid}
                      onChange={(e) => setUid(e.target.value)}
                      placeholder="MQ"
                      className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                    />
                  </div>
                </div>
                <div className="space-y-1 text-left">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Verification Token
                  </label>
                  <input
                    type="text"
                    value={token}
                    onChange={(e) => setToken(e.target.value)}
                    placeholder="Token from verification email"
                    className="w-full px-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>
                <Button type="submit" variant="primary" size="md" className="w-full" isLoading={isVerifying}>
                  Verify Email
                </Button>
              </form>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Need a new verification link?
                </p>
                <form onSubmit={handleResend} className="flex gap-2" noValidate>
                  <div className="relative flex-1">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      value={resendEmail}
                      onChange={(e) => setResendEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    />
                  </div>
                  <Button type="submit" variant="outline" size="sm" isLoading={isResending} rightIcon={<Send className="w-3.5 h-3.5" />}>
                    Resend
                  </Button>
                </form>
              </div>

              <div className="text-center pt-1">
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Sign In</span>
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
