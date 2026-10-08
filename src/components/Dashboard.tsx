import { useEffect, useState } from 'react';
import {
  CheckSquare, Calendar, Target, Wallet, Bell, FileText, StickyNote,
  TrendingUp, Clock, AlertCircle, ArrowRight, type LucideIcon,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Task, EventItem, Goal, Expense, Reminder, DocumentItem, Note, ViewKey } from '@/lib/types';
import { fmtDate, fmtMoney, relativeDue, isOverdue, daysUntil, todayISO } from '@/lib/helpers';
import { Spinner } from '@/components/Feedback';
import type { ThemeMode } from '@/lib/theme';

interface DashboardProps {
  onNavigate: (v: ViewKey) => void;
  theme: ThemeMode;
}

export function Dashboard({ onNavigate }: DashboardProps) {
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(new Date());
  const [tasks, setTasks] = useState<Task[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    (async () => {
      const today = todayISO();
      const endOfWeek = new Date();
      endOfWeek.setDate(endOfWeek.getDate() + 7);
      const endISO = endOfWeek.toISOString().slice(0, 10);

      const [t, e, g, ex, r, d, n] = await Promise.all([
        supabase.from('tasks').select('*').order('due_date', { ascending: true }),
        supabase.from('events').select('*').gte('event_date', today).order('event_date', { ascending: true }),
        supabase.from('goals').select('*').order('created_at', { ascending: false }),
        supabase.from('expenses').select('*').gte('expense_date', today.slice(0, 7) + '-01').order('expense_date', { ascending: false }),
        supabase.from('reminders').select('*').eq('completed', false).order('reminder_date', { ascending: true }),
        supabase.from('documents').select('*').order('updated_at', { ascending: false }),
        supabase.from('notes').select('*').eq('archived', false).order('updated_at', { ascending: false }).limit(5),
      ]);

      setTasks(t.data ?? []);
      setEvents(e.data ?? []);
      setGoals(g.data ?? []);
      setExpenses(ex.data ?? []);
      setReminders(r.data ?? []);
      setDocuments(d.data ?? []);
      setNotes(n.data ?? []);
      setLoading(false);
    })();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Spinner size={32} />
      </div>
    );
  }

  const todayTasks = tasks.filter((t) => t.due_date === todayISO() && t.status !== 'Completed');
  const overdueTasks = tasks.filter((t) => isOverdue(t.due_date) && t.status !== 'Completed');
  const upcomingEvents = events.slice(0, 5);
  const activeGoals = goals.filter((g) => g.status === 'Active');
  const upcomingReminders = reminders.filter((r) => daysUntil(r.reminder_date) !== null && daysUntil(r.reminder_date)! <= 3);
  const expiringDocs = documents.filter((d) => !d.archived && d.expiry_date && daysUntil(d.expiry_date) !== null && daysUntil(d.expiry_date)! <= 30);
  const monthExpenseByCurrency = expenses.reduce<Record<string, number>>((acc, e) => {
    acc[e.currency] = (acc[e.currency] ?? 0) + Number(e.amount);
    return acc;
  }, {});
  const monthExpenseLabel = Object.entries(monthExpenseByCurrency)
    .map(([cur, amt]) => fmtMoney(amt, cur))
    .join(' + ');
  const completedTasks = tasks.filter((t) => t.status === 'Completed').length;
  const totalTasks = tasks.length;
  const completionRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {now.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
          </p>
        </div>
        <div className="card px-5 py-3">
          <div className="text-3xl font-bold tabular-nums tracking-tight">
            {now.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
          </div>
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon={CheckSquare} label="Tasks Due Today" value={todayTasks.length} accent="sky" onClick={() => onNavigate('tasks')} />
        <StatCard icon={AlertCircle} label="Overdue Tasks" value={overdueTasks.length} accent="red" onClick={() => onNavigate('tasks')} />
        <StatCard icon={Target} label="Active Goals" value={activeGoals.length} accent="emerald" onClick={() => onNavigate('goals')} />
        <StatCard icon={Wallet} label="Spent This Month" value={monthExpenseLabel || fmtMoney(0)} accent="amber" onClick={() => onNavigate('expenses')} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left column */}
        <div className="lg:col-span-2 space-y-6">
          {/* Today's tasks */}
          <SectionCard title="Today's Tasks" icon={CheckSquare} onAction={() => onNavigate('tasks')}>
            {todayTasks.length === 0 && overdueTasks.length === 0 ? (
              <Empty message="No tasks due today. You're all caught up!" />
            ) : (
              <div className="space-y-2">
                {overdueTasks.slice(0, 3).map((t) => (
                  <TaskRow key={t.id} task={t} overdue />
                ))}
                {todayTasks.slice(0, 5).map((t) => (
                  <TaskRow key={t.id} task={t} />
                ))}
              </div>
            )}
          </SectionCard>

          {/* Upcoming events */}
          <SectionCard title="Upcoming Events" icon={Calendar} onAction={() => onNavigate('calendar')}>
            {upcomingEvents.length === 0 ? (
              <Empty message="No upcoming events scheduled." />
            ) : (
              <div className="space-y-2">
                {upcomingEvents.map((e) => (
                  <div key={e.id} className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                    <div className="flex-shrink-0 w-12 h-12 rounded-lg bg-sky-50 dark:bg-sky-900/20 flex flex-col items-center justify-center">
                      <span className="text-[10px] font-semibold text-sky-600 dark:text-sky-400 uppercase">
                        {new Date(e.event_date + 'T00:00:00').toLocaleDateString(undefined, { month: 'short' })}
                      </span>
                      <span className="text-lg font-bold text-sky-700 dark:text-sky-300">
                        {new Date(e.event_date + 'T00:00:00').getDate()}
                      </span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{e.title}</p>
                      <p className="text-xs text-slate-500">{e.start_time ? `Starts at ${e.start_time}` : 'All day'}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>

          {/* Active goals */}
          <SectionCard title="Active Goals" icon={Target} onAction={() => onNavigate('goals')}>
            {activeGoals.length === 0 ? (
              <Empty message="No active goals yet. Create one to start tracking progress." />
            ) : (
              <div className="space-y-3">
                {activeGoals.slice(0, 4).map((g) => (
                  <div key={g.id}>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-sm font-medium truncate">{g.title}</span>
                      <span className="text-xs font-semibold text-slate-500 ml-2">{g.progress}%</span>
                    </div>
                    <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-emerald-500 to-sky-500 rounded-full transition-all duration-500"
                        style={{ width: `${g.progress}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        </div>

        {/* Right column */}
        <div className="space-y-6">
          {/* Productivity overview */}
          <SectionCard title="Productivity" icon={TrendingUp}>
            <div className="flex items-center justify-center py-4">
              <div className="relative w-32 h-32">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
                  <circle cx="60" cy="60" r="52" fill="none" strokeWidth="10" className="stroke-slate-100 dark:stroke-slate-800" />
                  <circle
                    cx="60" cy="60" r="52" fill="none" strokeWidth="10"
                    className="stroke-emerald-500 transition-all duration-700"
                    strokeDasharray={`${(completionRate / 100) * 327} 327`}
                    strokeLinecap="round"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-2xl font-bold">{completionRate}%</span>
                  <span className="text-[10px] text-slate-400 uppercase tracking-wide">Complete</span>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/50">
                <p className="text-lg font-bold">{completedTasks}</p>
                <p className="text-[10px] text-slate-400 uppercase">Done</p>
              </div>
              <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/50">
                <p className="text-lg font-bold">{totalTasks - completedTasks}</p>
                <p className="text-[10px] text-slate-400 uppercase">Open</p>
              </div>
            </div>
          </SectionCard>

          {/* Reminders */}
          <SectionCard title="Reminders" icon={Bell} onAction={() => onNavigate('reminders')}>
            {upcomingReminders.length === 0 ? (
              <Empty message="No reminders due soon." />
            ) : (
              <div className="space-y-2">
                {upcomingReminders.slice(0, 4).map((r) => (
                  <div key={r.id} className="flex items-start gap-2.5 px-2 py-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <Bell size={14} className="text-amber-500 mt-0.5 flex-shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{r.title}</p>
                      <p className="text-xs text-slate-400">{fmtDate(r.reminder_date)} {r.reminder_time || ''}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>

          {/* Document expiry alerts */}
          {expiringDocs.length > 0 && (
            <SectionCard title="Expiring Documents" icon={FileText} onAction={() => onNavigate('documents')}>
              <div className="space-y-2">
                {expiringDocs.slice(0, 3).map((d) => {
                  const days = daysUntil(d.expiry_date)!;
                  return (
                    <div key={d.id} className="flex items-center gap-2.5 px-2 py-2 rounded-lg bg-red-50 dark:bg-red-900/20">
                      <AlertCircle size={14} className="text-red-500 flex-shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium truncate">{d.title}</p>
                        <p className="text-xs text-red-500">
                          {days < 0 ? `Expired ${Math.abs(days)} days ago` : `Expires in ${days} days`}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </SectionCard>
          )}

          {/* Recent notes */}
          <SectionCard title="Recent Notes" icon={StickyNote} onAction={() => onNavigate('notes')}>
            {notes.length === 0 ? (
              <Empty message="No notes yet." />
            ) : (
              <div className="space-y-2">
                {notes.map((n) => (
                  <div key={n.id} className="px-2 py-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer" onClick={() => onNavigate('notes')}>
                    <div className="flex items-center gap-2">
                      {n.pinned && <span className="text-amber-500 text-xs">★</span>}
                      <p className="text-sm font-medium truncate">{n.title || 'Untitled'}</p>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">{fmtDate(n.updated_at)}</p>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        </div>
      </div>
    </div>
  );
}

const ACCENTS: Record<string, string> = {
  sky: 'bg-sky-50 dark:bg-sky-900/20 text-sky-600 dark:text-sky-400',
  red: 'bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400',
  emerald: 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400',
  amber: 'bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400',
};

function StatCard({ icon: Icon, label, value, accent, onClick }: {
  icon: LucideIcon;
  label: string;
  value: string | number;
  accent: string;
  onClick: () => void;
}) {
  return (
    <button onClick={onClick} className="card card-hover p-4 text-left cursor-pointer group">
      <div className="flex items-center justify-between mb-3">
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${ACCENTS[accent]}`}>
          <Icon size={20} />
        </div>
        <ArrowRight size={16} className="text-slate-300 group-hover:text-slate-500 transition-colors" />
      </div>
      <p className="text-2xl font-bold tracking-tight">{value}</p>
      <p className="text-xs text-slate-500 mt-0.5">{label}</p>
    </button>
  );
}

function SectionCard({ title, icon: Icon, children, onAction }: {
  title: string;
  icon: LucideIcon;
  children: React.ReactNode;
  onAction?: () => void;
}) {
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Icon size={18} />
          <h3 className="font-semibold text-sm">{title}</h3>
        </div>
        {onAction && (
          <button onClick={onAction} className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center gap-1">
            View all <ArrowRight size={12} />
          </button>
        )}
      </div>
      {children}
    </div>
  );
}

function TaskRow({ task, overdue }: { task: Task; overdue?: boolean }) {
  return (
    <div className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
      <div className={`w-2 h-2 rounded-full flex-shrink-0 ${overdue ? 'bg-red-500' : task.priority === 'High' ? 'bg-amber-500' : 'bg-sky-500'}`} />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium truncate">{task.title}</p>
        <p className={`text-xs ${overdue ? 'text-red-500' : 'text-slate-400'}`}>
          {overdue ? relativeDue(task.due_date) : task.due_time || 'All day'}
        </p>
      </div>
      <span className={`badge ${task.status === 'Completed' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>
        {task.status}
      </span>
    </div>
  );
}

function Empty({ message }: { message: string }) {
  return <p className="text-sm text-slate-400 text-center py-6">{message}</p>;
}
