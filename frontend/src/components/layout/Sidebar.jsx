import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  UploadCloud,
  FileText,
  History,
  FileCheck2,
  Settings,
  Shield,
  MessageSquare,
  HelpCircle,
  X,
  GitCompare,
  User,
} from 'lucide-react';
import { cn } from '../../utils/cn';

const NAV_ITEMS = [
  { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
  { label: 'Upload & Analyze', path: '/upload', icon: UploadCloud, highlight: true },
  { label: 'Documents Repository', path: '/documents', icon: FileText },
  { label: 'Compare Contracts', path: '/compare', icon: GitCompare },
  { label: 'Analysis History', path: '/history', icon: History },
  { label: 'Generated Reports', path: '/reports', icon: FileCheck2 },
  { label: 'Legal AI Chat', path: '/chat', icon: MessageSquare },
  { label: 'User Profile', path: '/profile', icon: User },
  { label: 'Settings & Privacy', path: '/settings', icon: Settings },
];

export default function Sidebar({ isOpen, onClose }) {
  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-xs lg:hidden transition-opacity"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {/* Sidebar Panel */}
      <aside
        className={cn(
          'fixed top-0 bottom-0 left-0 z-40 w-64 border-r border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900 transition-transform duration-200 ease-in-out lg:translate-x-0 lg:static lg:h-[calc(100vh-4rem)] flex flex-col',
          isOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        {/* Mobile Header */}
        <div className="flex h-16 items-center justify-between px-4 border-b border-slate-200/80 dark:border-slate-800 lg:hidden">
          <span className="font-bold text-slate-900 dark:text-white">Navigation</span>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <div className="flex-1 py-4 px-3 space-y-1 overflow-y-auto">
          <div className="px-3 pb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Main Workspace
          </div>

          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                onClick={onClose}
                className={({ isActive }) =>
                  cn(
                    'group flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150',
                    isActive
                      ? 'bg-indigo-50 text-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-200 shadow-xs font-semibold'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100',
                    item.highlight && !isActive && 'text-amber-700 dark:text-amber-400 font-semibold'
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <div className="flex items-center gap-3">
                      <Icon
                        className={cn(
                          'w-4 h-4 transition-transform group-hover:scale-110',
                          isActive
                            ? 'text-indigo-600 dark:text-indigo-400'
                            : item.highlight
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-slate-400 group-hover:text-slate-600 dark:text-slate-500 dark:group-hover:text-slate-300'
                        )}
                      />
                      <span>{item.label}</span>
                    </div>

                    {item.highlight && !isActive && (
                      <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                    )}
                  </>
                )}
              </NavLink>
            );
          })}
        </div>

        {/* Bottom In-Browser Privacy Card */}
        <div className="p-3 border-t border-slate-200/80 dark:border-slate-800">
          <div className="rounded-xl p-3 bg-slate-50 dark:bg-slate-950/60 border border-slate-200/60 dark:border-slate-800/80 text-xs">
            <div className="flex items-center gap-2 text-slate-800 dark:text-slate-200 font-semibold mb-1">
              <Shield className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>Private Backend Storage</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Auth, documents &amp; Gemini AI analysis are connected to Django REST Framework &amp; PostgreSQL with JWT ownership checks.
            </p>
          </div>
        </div>
      </aside>
    </>
  );
}
