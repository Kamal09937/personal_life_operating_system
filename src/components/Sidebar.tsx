import {
  LayoutDashboard, StickyNote, CheckSquare, Calendar, Target,
  FileText, Wallet, Bell, Brain, Search, Bot, Settings, LogOut, Moon, Sun, type LucideIcon,
} from 'lucide-react';
import type { ViewKey } from '@/lib/types';
import type { ThemeMode } from '@/lib/theme';
import { useAuth } from '@/lib/auth';

interface SidebarProps {
  current: ViewKey;
  onNavigate: (v: ViewKey) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  alertCount?: number;
  onBellClick?: () => void;
}

const NAV: { key: ViewKey; label: string; icon: LucideIcon }[] = [
  { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { key: 'notes', label: 'Notes', icon: StickyNote },
  { key: 'tasks', label: 'Tasks', icon: CheckSquare },
  { key: 'calendar', label: 'Calendar', icon: Calendar },
  { key: 'goals', label: 'Goals', icon: Target },
  { key: 'documents', label: 'Documents', icon: FileText },
  { key: 'expenses', label: 'Expenses', icon: Wallet },
  { key: 'reminders', label: 'Reminders', icon: Bell },
  { key: 'memory', label: 'Memory', icon: Brain },
  { key: 'search', label: 'Global Search', icon: Search },
  { key: 'ai', label: 'AI Assistant', icon: Bot },
  { key: 'settings', label: 'Settings', icon: Settings },
];

export function Sidebar({ current, onNavigate, theme, onToggleTheme, alertCount = 0, onBellClick }: SidebarProps) {
  const { user, signOut } = useAuth();

  return (
    <aside className="w-64 flex-shrink-0 h-screen flex flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
      <div className="px-5 py-5 flex items-center gap-2.5 border-b border-slate-200 dark:border-slate-800">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-500 to-emerald-500 flex items-center justify-center">
          <LayoutDashboard size={20} className="text-white" />
        </div>
        <div>
          <h1 className="text-sm font-bold tracking-tight">Life OS</h1>
          <p className="text-[11px] text-slate-400">Personal Productivity</p>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
        {NAV.map((item) => {
          const Icon = item.icon;
          const active = current === item.key;
          const showBadge = item.key === 'dashboard' && alertCount > 0;
          return (
            <button
              key={item.key}
              onClick={() => onNavigate(item.key)}
              className={`nav-item w-full ${active ? 'nav-item-active' : ''}`}
            >
              <Icon size={18} />
              <span>{item.label}</span>
              {showBadge && (
                <span className="ml-auto flex-shrink-0 min-w-[20px] h-5 px-1.5 rounded-full bg-red-500 text-white text-[11px] font-semibold flex items-center justify-center animate-pulse">
                  {alertCount > 99 ? '99+' : alertCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="px-3 py-3 border-t border-slate-200 dark:border-slate-800 space-y-1">
        {alertCount > 0 && onBellClick && (
          <button onClick={onBellClick} className="nav-item w-full text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20">
            <Bell size={18} />
            <span>{alertCount} important alert{alertCount !== 1 ? 's' : ''}</span>
          </button>
        )}
        <button onClick={onToggleTheme} className="nav-item w-full">
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
        </button>
        <div className="px-3 py-2 text-xs text-slate-400 truncate">{user?.email}</div>
        <button onClick={signOut} className="nav-item w-full text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20">
          <LogOut size={18} />
          <span>Log Out</span>
        </button>
      </div>
    </aside>
  );
}
