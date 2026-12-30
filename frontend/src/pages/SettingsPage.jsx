import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  User,
  Shield,
  Bell,
  Sun,
  Moon,
  Trash2,
  LogOut,
  CheckCircle2,
  Lock,
  Database,
  Save,
  AlertTriangle,
  Briefcase,
  Building2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { STORAGE_KEYS } from '../services/apiConfig';
import { clearAllIndexedDbStorage, getStorageStats } from '../services/storageService';
import { formatFileSize } from '../utils/formatters';
import Button from '../components/ui/Button';
import Card, { CardHeader, CardTitle } from '../components/ui/Card';
import Modal from '../components/ui/Modal';

export default function SettingsPage() {
  const { user, updateProfile, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { addToast } = useToast();
  const navigate = useNavigate();

  // Edit profile state (mapped to Django UserProfile fields)
  const [firstName, setFirstName] = useState(user?.first_name || '');
  const [lastName, setLastName] = useState(user?.last_name || '');
  const [location, setLocation] = useState(user?.location || '');
  const [preferredRole, setPreferredRole] = useState(user?.preferred_role || '');
  const [phoneNumber, setPhoneNumber] = useState(user?.phone_number || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [storageStats, setStorageStats] = useState(null);

  useEffect(() => {
    if (user) {
      setFirstName(user.first_name || '');
      setLastName(user.last_name || '');
      setLocation(user.location || '');
      setPreferredRole(user.preferred_role || '');
      setPhoneNumber(user.phone_number || '');
    }
  }, [user]);

  useEffect(() => {
    getStorageStats().then(setStorageStats).catch(() => {});
  }, []);

  // Notifications state (persisted in LocalStorage)
  const [notifyAnalysis, setNotifyAnalysis] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.userPreferences) || '{}');
      return saved.notifyAnalysis !== undefined ? Boolean(saved.notifyAnalysis) : true;
    } catch {
      return true;
    }
  });
  const [notifyHighRisk, setNotifyHighRisk] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.userPreferences) || '{}');
      return saved.notifyHighRisk !== undefined ? Boolean(saved.notifyHighRisk) : true;
    } catch {
      return true;
    }
  });
  const [notifyWeeklyDigest, setNotifyWeeklyDigest] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.userPreferences) || '{}');
      return saved.notifyWeeklyDigest !== undefined ? Boolean(saved.notifyWeeklyDigest) : false;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.userPreferences,
        JSON.stringify({ notifyAnalysis, notifyHighRisk, notifyWeeklyDigest })
      );
    } catch (e) {
      console.warn('Could not save notification preferences:', e);
    }
  }, [notifyAnalysis, notifyHighRisk, notifyWeeklyDigest]);

  // Modals
  const [clearDataModal, setClearDataModal] = useState(false);
  const [logoutModal, setLogoutModal] = useState(false);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (savingProfile) return;
    try {
      setSavingProfile(true);
      await updateProfile(
        {
          first_name: firstName.trim(),
          last_name: lastName.trim(),
          preferred_role: preferredRole.trim(),
          location: location.trim(),
          phone_number: phoneNumber.trim(),
        },
        { method: 'PATCH' }
      );
      addToast({
        type: 'success',
        title: 'Profile Updated',
        message: 'Your profile details have been saved to PostgreSQL.',
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Update Failed',
        message: err?.message || 'Could not save profile changes.',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleClearAllLocalData = async () => {
    try {
      await clearAllIndexedDbStorage();
      Object.values(STORAGE_KEYS).forEach((key) => {
        try {
          localStorage.removeItem(key);
        } catch {
          // ignore individual key errors
        }
      });
      setClearDataModal(false);
      addToast({
        type: 'info',
        title: 'Storage Cleared',
        message: 'All Legal Lena AI IndexedDB documents and LocalStorage records have been cleared. Reloading...',
      });
      setTimeout(() => {
        window.location.href = '/';
      }, 800);
    } catch (e) {
      addToast({ type: 'error', message: 'Could not reset local storage.' });
    }
  };

  return (
    <div className="space-y-6 pb-12 max-w-4xl mx-auto">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
          Settings & Privacy Preferences
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
          Manage your advocate profile, interface themes, notification alerts, and browser storage.
        </p>
      </div>

      {/* 1. Edit Profile Card */}
      <Card className="p-6 space-y-4">
        <CardHeader className="mb-0 pb-3">
          <CardTitle className="text-sm flex items-center gap-2">
            <User className="w-4 h-4 text-indigo-500" />
            <span>Profile & Credentials</span>
          </CardTitle>
        </CardHeader>

        <form onSubmit={handleSaveProfile} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300">
                First Name
              </label>
              <input
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="w-full py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300">
                Last Name
              </label>
              <input
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="w-full py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300">
                Professional Email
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
              <label className="font-semibold text-slate-700 dark:text-slate-300">
                Preferred Role / Designation
              </label>
              <input
                type="text"
                value={preferredRole}
                onChange={(e) => setPreferredRole(e.target.value)}
                className="w-full py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300">
                Location
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300">
                Phone Number
              </label>
              <input
                type="text"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={savingProfile}
              disabled={savingProfile}
              leftIcon={<Save className="w-3.5 h-3.5" />}
            >
              Save Profile Changes
            </Button>
          </div>
        </form>
      </Card>

      {/* 2. Theme & Display Preferences */}
      <Card className="p-6 space-y-4">
        <CardHeader className="mb-0 pb-3">
          <CardTitle className="text-sm flex items-center gap-2">
            {theme === 'dark' ? (
              <Moon className="w-4 h-4 text-amber-400" />
            ) : (
              <Sun className="w-4 h-4 text-amber-500" />
            )}
            <span>Theme & Display Preferences</span>
          </CardTitle>
        </CardHeader>

        <div className="flex items-center justify-between text-xs">
          <div>
            <p className="font-semibold text-slate-800 dark:text-slate-200">
              Active Color Scheme
            </p>
            <p className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5">
              Switch between High-Contrast Dark Navy and Clean Professional Light theme.
            </p>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors font-semibold"
          >
            {theme === 'dark' ? (
              <>
                <Moon className="w-4 h-4 text-amber-400" />
                <span>Dark Navy Theme</span>
              </>
            ) : (
              <>
                <Sun className="w-4 h-4 text-amber-600" />
                <span>Professional Light Theme</span>
              </>
            )}
          </button>
        </div>
      </Card>

      {/* 3. Notification Preferences */}
      <Card className="p-6 space-y-4">
        <CardHeader className="mb-0 pb-3">
          <CardTitle className="text-sm flex items-center gap-2">
            <Bell className="w-4 h-4 text-indigo-500" />
            <span>Notification Preferences</span>
          </CardTitle>
        </CardHeader>

        <div className="space-y-3 text-xs">
          <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 cursor-pointer">
            <div>
              <span className="font-semibold text-slate-800 dark:text-slate-200 block">
                Analysis Completion Alerts
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Show toast alert when staged clause detection completes
              </span>
            </div>
            <input
              type="checkbox"
              checked={notifyAnalysis}
              onChange={(e) => setNotifyAnalysis(e.target.checked)}
              className="rounded text-indigo-600 focus:ring-indigo-500 w-4 h-4"
            />
          </label>

          <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 cursor-pointer">
            <div>
              <span className="font-semibold text-slate-800 dark:text-slate-200 block">
                High Risk Exposure Warnings
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Immediately highlight clauses exceeding 60/100 risk score
              </span>
            </div>
            <input
              type="checkbox"
              checked={notifyHighRisk}
              onChange={(e) => setNotifyHighRisk(e.target.checked)}
              className="rounded text-indigo-600 focus:ring-indigo-500 w-4 h-4"
            />
          </label>

          <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 cursor-pointer">
            <div>
              <span className="font-semibold text-slate-800 dark:text-slate-200 block">
                Periodic Statutory Digest
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Receive updates on High Court rulings modifying Section 27 and Section 74
              </span>
            </div>
            <input
              type="checkbox"
              checked={notifyWeeklyDigest}
              onChange={(e) => setNotifyWeeklyDigest(e.target.checked)}
              className="rounded text-indigo-600 focus:ring-indigo-500 w-4 h-4"
            />
          </label>
        </div>
      </Card>

      {/* 4. Privacy & Security Architecture Information */}
      <Card className="p-6 space-y-4">
        <CardHeader className="mb-0 pb-3">
          <CardTitle className="text-sm flex items-center gap-2">
            <Lock className="w-4 h-4 text-emerald-500" />
            <span>Privacy Architecture & Data Security</span>
          </CardTitle>
        </CardHeader>

        <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          <p>
            Legal Lena AI operates with a <strong>client-side parsing architecture</strong>. In this frontend demo environment:
          </p>
          <ul className="list-disc list-inside space-y-1 text-slate-500 dark:text-slate-400">
            <li>Original uploaded PDF, DOCX, and TXT binaries and extracted text are stored in your browser's IndexedDB.</li>
            <li>Lightweight settings, document metadata, and chat history are stored in LocalStorage.</li>
            <li>Note: Future backend integration (Django REST Framework, PostgreSQL, and external LLM/RAG providers) will transmit documents when enabled.</li>
          </ul>
          {storageStats && (
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 text-[11px] flex flex-wrap items-center justify-between gap-2">
              <span>
                IndexedDB Storage: <strong>{storageStats.fileCount}</strong> file(s),{' '}
                <strong>{storageStats.extractionCount}</strong> extraction record(s)
              </span>
              <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                {formatFileSize(storageStats.totalBytes)}
              </span>
            </div>
          )}
        </div>
      </Card>

      {/* 5. Data Management & Destructive Actions */}
      <Card className="p-6 space-y-4 border-rose-200/80 dark:border-rose-900/40">
        <CardHeader className="mb-0 pb-3">
          <CardTitle className="text-sm text-rose-600 dark:text-rose-400 flex items-center gap-2">
            <Database className="w-4 h-4" />
            <span>Data Management & Session Termination</span>
          </CardTitle>
        </CardHeader>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
          <div>
            <p className="font-semibold text-slate-800 dark:text-slate-200">
              Clear All Local Data
            </p>
            <p className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5">
              Permanently purges all cached contracts, risk ratings, and chat records from this browser.
            </p>
          </div>

          <Button
            variant="danger"
            size="sm"
            onClick={() => setClearDataModal(true)}
            leftIcon={<Trash2 className="w-3.5 h-3.5" />}
          >
            Clear Local Data
          </Button>
        </div>

        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
          <div>
            <p className="font-semibold text-slate-800 dark:text-slate-200">
              Sign Out of Session
            </p>
            <p className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5">
              Disconnect active counsel session and return to portal login.
            </p>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setLogoutModal(true)}
            leftIcon={<LogOut className="w-3.5 h-3.5 text-slate-500" />}
          >
            Log Out
          </Button>
        </div>
      </Card>

      {/* Clear Data Modal */}
      <Modal
        isOpen={clearDataModal}
        onClose={() => setClearDataModal(false)}
        title="Confirm Browser Storage Purge"
      >
        <div className="space-y-4 text-xs">
          <div className="flex items-start gap-3 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200">
            <AlertTriangle className="w-5 h-5 shrink-0 text-rose-600" />
            <div>
              <p className="font-bold">Irreversible Action</p>
              <p className="text-[11px] mt-0.5">
                This will delete all custom uploaded documents, generated PDF history, and conversational threads stored in your browser.
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setClearDataModal(false)}>
              Cancel
            </Button>
            <Button variant="danger" size="sm" onClick={handleClearAllLocalData}>
              Yes, Purge Local Data
            </Button>
          </div>
        </div>
      </Modal>

      {/* Logout Modal */}
      <Modal
        isOpen={logoutModal}
        onClose={() => setLogoutModal(false)}
        title="Sign Out of Legal Lena AI"
      >
        <div className="space-y-4 text-xs">
          <p className="text-slate-600 dark:text-slate-300">
            Are you sure you want to end your active counsel session?
          </p>
          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setLogoutModal(false)}>
              Stay Signed In
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={async () => {
                setLogoutModal(false);
                await logout();
                navigate('/login', { replace: true });
              }}
            >
              Sign Out
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
