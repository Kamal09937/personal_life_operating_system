import { useState } from 'react';
import { AuthProvider, useAuth } from '@/lib/auth';
import { useTheme } from '@/lib/theme';
import { ToastProvider } from '@/components/Toast';
import { LoginPage } from '@/components/LoginPage';
import { Sidebar } from '@/components/Sidebar';
import { Dashboard } from '@/components/Dashboard';
import { NotesView } from '@/components/NotesView';
import { TasksView } from '@/components/TasksView';
import { CalendarView } from '@/components/CalendarView';
import { GoalsView } from '@/components/GoalsView';
import { DocumentsView } from '@/components/DocumentsView';
import { ExpensesView } from '@/components/ExpensesView';
import { RemindersView } from '@/components/RemindersView';
import { MemoryView } from '@/components/MemoryView';
import { SearchView } from '@/components/SearchView';
import { AiAssistantView } from '@/components/AiAssistantView';
import { SettingsView } from '@/components/SettingsView';
import { Spinner } from '@/components/Feedback';
import { useEventReminders } from '@/lib/useEventReminders';
import { useSmartReminders } from '@/lib/useSmartReminders';
import type { ViewKey } from '@/lib/types';

function AppContent() {
  const { session, loading } = useAuth();
  const [theme, setTheme] = useTheme();
  const [view, setView] = useState<ViewKey>('dashboard');
  useEventReminders(!!session);
  useSmartReminders(!!session);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <Spinner size={32} />
      </div>
    );
  }

  if (!session) {
    return <LoginPage />;
  }

  const toggleTheme = () => setTheme(theme === 'dark' ? 'light' : 'dark');

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50 dark:bg-slate-950">
      <Sidebar current={view} onNavigate={setView} theme={theme} onToggleTheme={toggleTheme} />
      <main className="flex-1 overflow-y-auto p-6">
        {view === 'dashboard' && <Dashboard onNavigate={setView} theme={theme} />}
        {view === 'notes' && <NotesView />}
        {view === 'tasks' && <TasksView />}
        {view === 'calendar' && <CalendarView />}
        {view === 'goals' && <GoalsView />}
        {view === 'documents' && <DocumentsView />}
        {view === 'expenses' && <ExpensesView />}
        {view === 'reminders' && <RemindersView />}
        {view === 'memory' && <MemoryView />}
        {view === 'search' && <SearchView onNavigate={setView} />}
        {view === 'ai' && <AiAssistantView onNavigate={setView} />}
        {view === 'settings' && <SettingsView theme={theme} onToggleTheme={toggleTheme} />}
      </main>
    </div>
  );
}

function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </ToastProvider>
  );
}

export default App;
