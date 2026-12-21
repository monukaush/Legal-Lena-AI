import React, { useState, useEffect } from 'react';
import {
  User,
  Mail,
  Building2,
  Briefcase,
  Save,
  CheckCircle2,
  Sparkles,
  Shield,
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
  const { user, updateProfile } = useAuth();
  const { addToast } = useToast();

  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [organization, setOrganization] = useState(user?.organization || '');
  const [role, setRole] = useState(user?.role || '');
  const [avatarBg, setAvatarBg] = useState(user?.avatarBg || 'bg-indigo-600');
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (user) {
      setName(user.name || '');
      setEmail(user.email || '');
      setOrganization(user.organization || '');
      setRole(user.role || '');
      setAvatarBg(user.avatarBg || 'bg-indigo-600');
    }
  }, [user]);

  const previewInitials = computeInitials(name || user?.name || 'LL');

  const handleSave = (e) => {
    e.preventDefault();
    setError('');
    setSavedNotice(false);

    if (!name.trim() || !email.trim()) {
      setError('Name and Email are required fields.');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }

    updateProfile({
      name: name.trim(),
      email: email.trim(),
      organization: organization.trim() || 'Independent Practice',
      role: role.trim() || 'Legal Counsel',
      avatarBg,
    });

    setSavedNotice(true);
    addToast({
      type: 'success',
      title: 'Profile Saved',
      message: 'Your demo profile changes have been persisted locally.',
    });
  };

  return (
    <div className="space-y-6 pb-12 max-w-4xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            User Profile
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Manage your counsel identity, organization details, and demo workspace profile.
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25 w-fit">
          <Sparkles className="w-3.5 h-3.5" />
          Demo Authentication Mode
        </span>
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
              {name || 'Legal User'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{email}</p>
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/70">
                {role || 'Role not specified'}
              </span>
              {organization && (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                  {organization}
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
            <span>Profile updated and saved in browser storage.</span>
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-slate-400" />
                <span>Full Name</span>
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Adv. Priya Deshmukh"
                className="w-full py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-slate-400" />
                <span>Email Address</span>
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="counsel@firm.in"
                className="w-full py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-slate-400" />
                <span>Organization / Law Firm</span>
              </label>
              <input
                type="text"
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                placeholder="Deshmukh & Associates LLP"
                className="w-full py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Briefcase className="w-3.5 h-3.5 text-slate-400" />
                <span>Role / Designation</span>
              </label>
              <input
                type="text"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="Advocate & Corporate Counsel"
                className="w-full py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-emerald-500" />
              Profile updates sync to local demo session; JWT backend integration ready.
            </span>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              leftIcon={<Save className="w-3.5 h-3.5" />}
            >
              Save Changes
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
