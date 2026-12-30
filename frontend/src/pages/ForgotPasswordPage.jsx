import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Scale, Mail, ArrowLeft, CheckCircle2, Send } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import Button from '../components/ui/Button';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [sentResult, setSentResult] = useState(null);

  const { requestPasswordReset } = useAuth();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    setError('');

    const trimmed = email.trim();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!trimmed) {
      setError('Please enter your registered email address.');
      return;
    }
    if (!emailRegex.test(trimmed)) {
      setError('Please enter a valid email address format (e.g. counsel@firm.in).');
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await requestPasswordReset(trimmed);
      setSentResult(res);
    } catch (err) {
      setError(err?.message || 'Unable to process password reset request.');
    } finally {
      setIsSubmitting(false);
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
            Reset Your Password
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Enter your account email address to receive password recovery instructions.
          </p>
        </div>

        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4">
          {sentResult ? (
            <div className="space-y-4 text-center py-2">
              <div className="w-12 h-12 rounded-full bg-emerald-50 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>

              <div className="space-y-1.5">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Check Your Email
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {sentResult.message}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  In local development, the reset UID and token are printed in the Django server console.
                </p>
              </div>

              <div className="pt-2 flex flex-col gap-2">
                <Link to="/reset-password">
                  <Button variant="accent" size="md" className="w-full">
                    Enter Reset Code
                  </Button>
                </Link>
                <Link to="/login">
                  <Button variant="primary" size="md" className="w-full" leftIcon={<ArrowLeft className="w-4 h-4" />}>
                    Return to Login
                  </Button>
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setSentResult(null);
                    setEmail('');
                  }}
                  className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline py-1"
                >
                  Try a different email address
                </button>
              </div>
            </div>
          ) : (
            <>
              {error && (
                <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                <div className="space-y-1 text-left">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Registered Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="advocate@barcouncil.in"
                      className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <Button
                  type="submit"
                  variant="accent"
                  size="md"
                  className="w-full"
                  isLoading={isSubmitting}
                  disabled={isSubmitting}
                  rightIcon={<Send className="w-4 h-4" />}
                >
                  Send Recovery Link
                </Button>
              </form>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-center flex items-center justify-between text-xs">
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1.5 font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Sign In</span>
                </Link>
                <Link
                  to="/reset-password"
                  className="text-slate-500 dark:text-slate-400 hover:underline"
                >
                  Have a reset token?
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
