import { useState } from 'react';
import { User, Lock, Palette, Bell, Database, Download, Upload, LogOut, Moon, Sun, Check, type LucideIcon } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { useToast } from '@/components/Toast';
import { supabase } from '@/lib/supabase';
import type { ThemeMode } from '@/lib/theme';
import { Modal } from '@/components/Modal';

interface SettingsProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
}

export function SettingsView({ theme, onToggleTheme }: SettingsProps) {
  const { user, signOut, updatePassword } = useAuth();
  const toast = useToast();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [notifications, setNotifications] = useState(() => localStorage.getItem('lifeos-notifications') !== 'off');
  const [autoOrganize, setAutoOrganize] = useState(() => localStorage.getItem('lifeos-autoorganize') === 'on');

  const handleChangePassword = async () => {
    if (newPassword.length < 6) { toast('error', 'Password must be at least 6 characters.'); return; }
    if (newPassword !== confirmPassword) { toast('error', 'Passwords do not match.'); return; }
    const { error } = await updatePassword(newPassword);
    if (error) { toast('error', error); }
    else {
      toast('success', 'Password changed successfully.');
      setShowPasswordModal(false);
      setNewPassword('');
      setConfirmPassword('');
    }
  };

  const toggleNotifications = () => {
    const next = !notifications;
    setNotifications(next);
    localStorage.setItem('lifeos-notifications', next ? 'on' : 'off');
    toast('success', `Notifications ${next ? 'enabled' : 'disabled'}.`);
  };

  const toggleAutoOrganize = () => {
    const next = !autoOrganize;
    setAutoOrganize(next);
    localStorage.setItem('lifeos-autoorganize', next ? 'on' : 'off');
    toast('success', `Auto-organize ${next ? 'enabled' : 'disabled'}.`);
  };

  const exportData = async () => {
    try {
      const tables = ['notes', 'tasks', 'events', 'goals', 'milestones', 'documents', 'expenses', 'reminders', 'memories'];
      const dump: Record<string, unknown> = { exported_at: new Date().toISOString(), user: user?.email };
      for (const t of tables) {
        const { data } = await supabase.from(t).select('*');
        dump[t] = data ?? [];
      }
      const blob = new Blob([JSON.stringify(dump, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `lifeos-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast('success', 'Data exported successfully.');
    } catch {
      toast('error', 'Failed to export data.');
    }
  };

  const backupDatabase = async () => {
    try {
      const tables = ['notes', 'tasks', 'events', 'goals', 'milestones', 'documents', 'expenses', 'reminders', 'memories'];
      const dump: Record<string, unknown> = { backup_at: new Date().toISOString(), version: 1 };
      for (const t of tables) {
        const { data } = await supabase.from(t).select('*');
        dump[t] = data ?? [];
      }
      const blob = new Blob([JSON.stringify(dump, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `lifeos-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast('success', 'Backup downloaded successfully.');
    } catch {
      toast('error', 'Backup failed.');
    }
  };

  return (
    <div className="space-y-5 animate-fade-in max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Manage your profile, preferences, and data</p>
      </div>

      {/* Profile */}
      <SettingsSection icon={User} title="Profile">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-full bg-gradient-to-br from-sky-500 to-emerald-500 flex items-center justify-center text-white text-xl font-bold">
            {(user?.email ?? '?')[0].toUpperCase()}
          </div>
          <div>
            <p className="font-medium">{user?.email}</p>
            <p className="text-xs text-slate-400">Signed in via Supabase Auth</p>
          </div>
        </div>
      </SettingsSection>

      {/* Security */}
      <SettingsSection icon={Lock} title="Security">
        <button onClick={() => setShowPasswordModal(true)} className="btn-secondary w-full justify-start">
          <Lock size={16} /> Change Password
        </button>
      </SettingsSection>

      {/* Appearance */}
      <SettingsSection icon={Palette} title="Appearance">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            {theme === 'dark' ? <Moon size={18} className="text-sky-400" /> : <Sun size={18} className="text-amber-500" />}
            <div>
              <p className="text-sm font-medium">{theme === 'dark' ? 'Dark Mode' : 'Light Mode'}</p>
              <p className="text-xs text-slate-400">Switch between light and dark themes</p>
            </div>
          </div>
          <button onClick={onToggleTheme} className="btn-secondary">
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />} Switch to {theme === 'dark' ? 'Light' : 'Dark'}
          </button>
        </div>
      </SettingsSection>

      {/* Notifications */}
      <SettingsSection icon={Bell} title="Notifications">
        <ToggleRow label="Reminder Notifications" desc="Show alerts when reminders are due" value={notifications} onChange={toggleNotifications} />
      </SettingsSection>

      {/* AI Settings */}
      <SettingsSection icon={Check} title="AI & Automation">
        <ToggleRow label="Auto-organize Notes" desc="Automatically categorize notes by keywords" value={autoOrganize} onChange={toggleAutoOrganize} />
        <div className="mt-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            The AI Assistant uses a built-in natural-language engine to answer questions about your data safely. It cannot execute arbitrary commands or access raw SQL.
          </p>
        </div>
      </SettingsSection>

      {/* Data Management */}
      <SettingsSection icon={Database} title="Data Management">
        <div className="space-y-2">
          <button onClick={backupDatabase} className="btn-secondary w-full justify-start">
            <Download size={16} /> Backup Database (download JSON)
          </button>
          <button onClick={exportData} className="btn-secondary w-full justify-start">
            <Upload size={16} /> Export All Data (JSON)
          </button>
        </div>
        <p className="text-xs text-slate-400 mt-3">
          Backups include all your notes, tasks, events, goals, milestones, documents, expenses, reminders, and memories. Store the downloaded file somewhere safe.
        </p>
      </SettingsSection>

      {/* Logout */}
      <SettingsSection icon={LogOut} title="Session">
        <button onClick={signOut} className="btn-danger w-full justify-start">
          <LogOut size={16} /> Log Out
        </button>
      </SettingsSection>

      {/* Password Modal */}
      <Modal open={showPasswordModal} onClose={() => setShowPasswordModal(false)} title="Change Password" size="sm">
        <div className="space-y-4">
          <div>
            <label className="label">New Password</label>
            <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="input" autoFocus />
          </div>
          <div>
            <label className="label">Confirm Password</label>
            <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="input" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button className="btn-secondary" onClick={() => setShowPasswordModal(false)}>Cancel</button>
            <button className="btn-primary" onClick={handleChangePassword}>Update Password</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function SettingsSection({ icon: Icon, title, children }: {
  icon: LucideIcon;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="card p-5">
      <div className="flex items-center gap-2 mb-4">
        <Icon size={18} className="text-slate-500" />
        <h3 className="font-semibold text-sm">{title}</h3>
      </div>
      {children}
    </div>
  );
}

function ToggleRow({ label, desc, value, onChange }: {
  label: string;
  desc: string;
  value: boolean;
  onChange: () => void;
}) {
  return (
    <div className="flex items-center justify-between">
      <div>
        <p className="text-sm font-medium">{label}</p>
        <p className="text-xs text-slate-400">{desc}</p>
      </div>
      <button
        onClick={onChange}
        className={`relative w-11 h-6 rounded-full transition-colors ${value ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'}`}
      >
        <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${value ? 'translate-x-5' : ''}`} />
      </button>
    </div>
  );
}
