import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  User,
  Mail,
  Briefcase,
  Save,
  CheckCircle2,
  Shield,
  Phone,
  MapPin,
  Lock,
  Globe,
  Code2,
  Link2,
  AlertCircle,
  Send,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { computeInitials } from '../services/authService';
import Button from '../components/ui/Button';
import Card, { CardHeader, CardTitle } from '../components/ui/Card';

const AVATAR_COLORS = [
  { label: 'Indigo', className: 'bg-indigo-600' },
  { label: 'Navy', className: 'bg-slate-900' },
  { label: 'Gold', className: 'bg-amber-600' },
  { label: 'Purple', className: 'bg-purple-600' },
  { label: 'Emerald', className: 'bg-emerald-600' },
];

export default function ProfilePage() {
  const { user, updateProfile, changePassword, resendVerification, refreshProfile } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [firstName, setFirstName] = useState(user?.first_name || '');
  const [lastName, setLastName] = useState(user?.last_name || '');
  const [phoneNumber, setPhoneNumber] = useState(user?.phone_number || '');
  const [location, setLocation] = useState(user?.location || '');
  const [preferredRole, setPreferredRole] = useState(user?.preferred_role || '');
  const [experience, setExperience] = useState(user?.experience || '');
  const [skills, setSkills] = useState(user?.skills || '');
  const [githubUrl, setGithubUrl] = useState(user?.github_url || '');
  const [linkedinUrl, setLinkedinUrl] = useState(user?.linkedin_url || '');
  const [portfolioUrl, setPortfolioUrl] = useState(user?.portfolio_url || '');
  const [avatarBg, setAvatarBg] = useState(user?.avatarBg || 'bg-indigo-600');

  const [isSaving, setIsSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [resendingEmail, setResendingEmail] = useState(false);

  // Change password state
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwError, setPwError] = useState('');
  const [pwFieldErrors, setPwFieldErrors] = useState({});
  const [isChangingPw, setIsChangingPw] = useState(false);

  useEffect(() => {
    refreshProfile().catch(() => {});
  }, [refreshProfile]);

  useEffect(() => {
    if (user) {
      setFirstName(user.first_name || '');
      setLastName(user.last_name || '');
      setPhoneNumber(user.phone_number || '');
      setLocation(user.location || '');
      setPreferredRole(user.preferred_role || '');
      setExperience(user.experience || '');
      setSkills(user.skills || '');
      setGithubUrl(user.github_url || '');
      setLinkedinUrl(user.linkedin_url || '');
      setPortfolioUrl(user.portfolio_url || '');
      setAvatarBg(user.avatarBg || 'bg-indigo-600');
    }
  }, [user]);

  const fullName = [firstName, lastName].filter(Boolean).join(' ').trim() || user?.username || 'Legal User';
  const previewInitials = computeInitials(fullName);

  const renderFieldError = (errorsObj, field) => {
    const msgs = errorsObj?.[field];
    if (!msgs || (Array.isArray(msgs) && msgs.length === 0)) return null;
    return <p className="text-[11px] text-rose-600 dark:text-rose-400 mt-1">{Array.isArray(msgs) ? msgs[0] : msgs}</p>;
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (isSaving) return;
    setError('');
    setFieldErrors({});
    setSavedNotice(false);

    try {
      setIsSaving(true);
      await updateProfile(
        {
          first_name: firstName.trim(),
          last_name: lastName.trim(),
          phone_number: phoneNumber.trim(),
          location: location.trim(),
          preferred_role: preferredRole.trim(),
          experience: experience.trim(),
          skills: skills.trim(),
          github_url: githubUrl.trim(),
          linkedin_url: linkedinUrl.trim(),
          portfolio_url: portfolioUrl.trim(),
        },
        { method: 'PATCH' }
      );
      setSavedNotice(true);
      addToast({
        type: 'success',
        title: 'Profile Updated',
        message: 'Your profile has been saved to PostgreSQL.',
      });
    } catch (err) {
      if (err?.errors) setFieldErrors(err.errors);
      setError(err?.message || 'Failed to update profile.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleResendVerification = async () => {
    if (resendingEmail) return;
    try {
      setResendingEmail(true);
      const res = await resendVerification(user?.email || '');
      addToast({
        type: 'info',
        title: 'Verification Email Sent',
        message: res.message,
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Failed to Resend',
        message: err?.message || 'Could not send verification email.',
      });
    } finally {
      setResendingEmail(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (isChangingPw) return;
    setPwError('');
    setPwFieldErrors({});

    if (!oldPassword || !newPassword || !confirmPassword) {
      setPwError('All password fields are required.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setPwFieldErrors({ confirm_password: ['Passwords do not match.'] });
      setPwError('New passwords do not match.');
      return;
    }

    try {
      setIsChangingPw(true);
      const res = await changePassword({
        old_password: oldPassword,
        new_password: newPassword,
        confirm_password: confirmPassword,
      });
      addToast({
        type: 'success',
        title: 'Password Updated',
        message: res.message || 'Please sign in again with your new password.',
      });
      navigate('/login', { replace: true });
    } catch (err) {
      if (err?.errors) setPwFieldErrors(err.errors);
      setPwError(err?.message || 'Failed to change password.');
    } finally {
      setIsChangingPw(false);
    }
  };

  return (
    <div className="space-y-6 pb-12 max-w-4xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            User Profile
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Manage your counsel identity, professional links, and account security.
          </p>
        </div>

        {user?.email_verified ? (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 w-fit">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Email Verified
          </span>
        ) : (
          <button
            type="button"
            onClick={handleResendVerification}
            disabled={resendingEmail}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25 w-fit hover:bg-amber-500/20 transition-colors"
          >
            <AlertCircle className="w-3.5 h-3.5" />
            <span>{resendingEmail ? 'Sending...' : 'Email Unverified · Resend'}</span>
            <Send className="w-3 h-3" />
          </button>
        )}
      </div>

      {/* Avatar & Identity Summary */}
      <Card className="p-6">
        <div className="flex flex-col sm:flex-row items-center gap-5">
          <div
            className={`w-20 h-20 rounded-2xl ${avatarBg} text-white flex items-center justify-center text-2xl font-extrabold shadow-lg shrink-0 transition-colors`}
          >
            {previewInitials}
          </div>

          <div className="text-center sm:text-left space-y-1 flex-1">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {fullName}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              @{user?.username} · {user?.email}
            </p>
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/70">
                {preferredRole || 'Role not specified'}
              </span>
              {location && (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                  {location}
                </span>
              )}
              {user?.created_at && (
                <span className="text-[11px] text-slate-400">
                  Joined {new Date(user.created_at).toLocaleDateString()}
                </span>
              )}
            </div>
          </div>

          {/* Avatar Color Selector */}
          <div className="space-y-1.5 text-center sm:text-right">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">
              Avatar Accent
            </span>
            <div className="flex items-center gap-2">
              {AVATAR_COLORS.map((c) => (
                <button
                  key={c.className}
                  type="button"
                  onClick={() => setAvatarBg(c.className)}
                  title={c.label}
                  aria-label={`Select ${c.label} avatar color`}
                  className={`w-6 h-6 rounded-full ${c.className} transition-transform ${
                    avatarBg === c.className ? 'ring-2 ring-offset-2 ring-amber-500 scale-110' : 'opacity-75 hover:opacity-100'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      </Card>

      {/* Edit Profile Form */}
      <Card className="p-6 space-y-4">
        <CardHeader className="mb-0 pb-3">
          <CardTitle className="text-sm flex items-center gap-2">
            <User className="w-4 h-4 text-indigo-500" />
            <span>Edit Profile Information</span>
          </CardTitle>
        </CardHeader>

        {error && (
          <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        {savedNotice && (
          <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Profile updated and saved securely to PostgreSQL.</span>
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-4 text-xs" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-slate-400" />
                <span>First Name</span>
              </label>
              <input
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="Priya"
                className="w-full py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              {renderFieldError(fieldErrors, 'first_name')}
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-slate-400" />
                <span>Last Name</span>
              </label>
              <input
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="Deshmukh"
                className="w-full py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              {renderFieldError(fieldErrors, 'last_name')}
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-slate-400" />
                <span>Email Address (Read-only)</span>
              </label>
              <input
                type="email"
                value={user?.email || ''}
                readOnly
                disabled
                className="w-full py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 text-slate-500 dark:text-slate-400 cursor-not-allowed"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-slate-400" />
                <span>Phone Number</span>
              </label>
              <input
                type="text"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              {renderFieldError(fieldErrors, 'phone_number')}
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-slate-400" />
                <span>Location</span>
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Mumbai, India"
                className="w-full py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              {renderFieldError(fieldErrors, 'location')}
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Briefcase className="w-3.5 h-3.5 text-slate-400" />
                <span>Preferred Role / Designation</span>
              </label>
              <input
                type="text"
                value={preferredRole}
                onChange={(e) => setPreferredRole(e.target.value)}
                placeholder="Advocate & Corporate Counsel"
                className="w-full py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              {renderFieldError(fieldErrors, 'preferred_role')}
            </div>

            <div className="space-y-1 sm:col-span-2">
              <label className="font-semibold text-slate-700 dark:text-slate-300">
                Experience
              </label>
              <textarea
                rows={2}
                value={experience}
                onChange={(e) => setExperience(e.target.value)}
                placeholder="5 years in commercial contracts, compliance, and dispute resolution"
                className="w-full py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              {renderFieldError(fieldErrors, 'experience')}
            </div>

            <div className="space-y-1 sm:col-span-2">
              <label className="font-semibold text-slate-700 dark:text-slate-300">
                Skills (comma-separated)
              </label>
              <input
                type="text"
                value={skills}
                onChange={(e) => setSkills(e.target.value)}
                placeholder="Contract Law, Compliance, M&A, Arbitration"
                className="w-full py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              {renderFieldError(fieldErrors, 'skills')}
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Code2 className="w-3.5 h-3.5 text-slate-400" />
                <span>GitHub URL</span>
              </label>
              <input
                type="url"
                value={githubUrl}
                onChange={(e) => setGithubUrl(e.target.value)}
                placeholder="https://github.com/username"
                className="w-full py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              {renderFieldError(fieldErrors, 'github_url')}
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5 text-slate-400" />
                <span>LinkedIn URL</span>
              </label>
              <input
                type="url"
                value={linkedinUrl}
                onChange={(e) => setLinkedinUrl(e.target.value)}
                placeholder="https://www.linkedin.com/in/username"
                className="w-full py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              {renderFieldError(fieldErrors, 'linkedin_url')}
            </div>

            <div className="space-y-1 sm:col-span-2">
              <label className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-slate-400" />
                <span>Portfolio URL</span>
              </label>
              <input
                type="url"
                value={portfolioUrl}
                onChange={(e) => setPortfolioUrl(e.target.value)}
                placeholder="https://your-portfolio.example.com"
                className="w-full py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              {renderFieldError(fieldErrors, 'portfolio_url')}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-emerald-500" />
              Connected to Django REST Framework & PostgreSQL with JWT protection.
            </span>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={isSaving}
              disabled={isSaving}
              leftIcon={<Save className="w-3.5 h-3.5" />}
            >
              Save Changes
            </Button>
          </div>
        </form>
      </Card>

      {/* Change Password Card */}
      <Card className="p-6 space-y-4">
        <CardHeader className="mb-0 pb-3">
          <CardTitle className="text-sm flex items-center gap-2">
            <Lock className="w-4 h-4 text-amber-500" />
            <span>Change Password</span>
          </CardTitle>
        </CardHeader>

        {pwError && (
          <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
            {pwError}
          </div>
        )}

        <form onSubmit={handleChangePassword} className="space-y-4 text-xs" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300">
                Current Password
              </label>
              <input
                type="password"
                autoComplete="current-password"
                value={oldPassword}
                onChange={(e) => setOldPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              {renderFieldError(pwFieldErrors, 'old_password')}
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300">
                New Password
              </label>
              <input
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              {renderFieldError(pwFieldErrors, 'new_password')}
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300">
                Confirm New Password
              </label>
              <input
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              {renderFieldError(pwFieldErrors, 'confirm_password')}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Changing your password invalidates all active sessions and requires signing in again.
            </span>
            <Button
              type="submit"
              variant="accent"
              size="sm"
              isLoading={isChangingPw}
              disabled={isChangingPw}
              leftIcon={<Lock className="w-3.5 h-3.5" />}
            >
              Update Password
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
