import { useMemo, useState } from 'react';
import { Plus, Search, Trash2, Edit3, Bell, BellRing, CheckCircle2, Circle, RotateCw, AlertTriangle, Zap } from 'lucide-react';
import { useCrud } from '@/lib/useCrud';
import type { Reminder, Recurring, ReminderPriority } from '@/lib/types';
import { fmtDate, daysUntil, todayISO } from '@/lib/helpers';
import { classifyUrgency, hasActionKeywords, type ReminderUrgency } from '@/lib/useSmartReminders';
import { Modal } from '@/components/Modal';
import { EmptyState } from '@/components/Feedback';

const RECURRING: Recurring[] = ['None', 'Daily', 'Weekly', 'Monthly', 'Yearly'];
const PRIORITIES: ReminderPriority[] = ['Low', 'Medium', 'High', 'Critical'];

const PRIORITY_STYLES: Record<ReminderPriority, { badge: string; ring: string; bg: string; icon: string }> = {
  Critical: {
    badge: 'bg-red-500 text-white',
    ring: 'ring-2 ring-red-400 dark:ring-red-500/50',
    bg: 'bg-red-50 dark:bg-red-900/20',
    icon: 'text-red-500',
  },
  High: {
    badge: 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-400',
    ring: 'ring-1 ring-orange-200 dark:ring-orange-900/40',
    bg: 'bg-orange-50 dark:bg-orange-900/15',
    icon: 'text-orange-500',
  },
  Medium: {
    badge: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
    ring: '',
    bg: 'bg-slate-100 dark:bg-slate-800',
    icon: 'text-amber-500',
  },
  Low: {
    badge: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
    ring: '',
    bg: 'bg-slate-100 dark:bg-slate-800',
    icon: 'text-slate-400',
  },
};

export function RemindersView() {
  const { items: reminders, loading, insert, update, remove } = useCrud<Reminder>('reminders', 'reminder_date');
  const [search, setSearch] = useState('');
  const [showCompleted, setShowCompleted] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Reminder | null>(null);
  const [filterPriority, setFilterPriority] = useState<'All' | ReminderPriority>('All');

  const filtered = useMemo(() => {
    return reminders
      .filter((r) => (showCompleted ? r.completed : !r.completed))
      .filter((r) => filterPriority === 'All' || r.priority === filterPriority)
      .filter((r) => {
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return r.title.toLowerCase().includes(q) || r.description.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        // Critical/reminders due today sort first
        const urgencyOrder: Record<ReminderUrgency, number> = { critical: 0, high: 1, normal: 2 };
        const au = urgencyOrder[classifyUrgency(a)];
        const bu = urgencyOrder[classifyUrgency(b)];
        if (au !== bu) return au - bu;
        return a.reminder_date.localeCompare(b.reminder_date);
      });
  }, [reminders, search, showCompleted, filterPriority]);

  const openNew = () => { setEditing(null); setShowForm(true); };
  const openEdit = (r: Reminder) => { setEditing(r); setShowForm(true); };

  const toggleComplete = async (r: Reminder) => { await update(r.id, { completed: !r.completed }); };

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Reminders</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Never forget important dates and recurring tasks</p>
        </div>
        <button onClick={openNew} className="btn-primary">
          <Plus size={16} /> New Reminder
        </button>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search reminders..." className="input pl-9" />
        </div>
        <select value={filterPriority} onChange={(e) => setFilterPriority(e.target.value as 'All' | ReminderPriority)} className="input sm:w-40">
          <option value="All">All Priorities</option>
          {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
        <button onClick={() => setShowCompleted(!showCompleted)} className={showCompleted ? 'btn-primary' : 'btn-secondary'}>
          {showCompleted ? 'Completed' : 'Active'}
        </button>
      </div>

      {loading ? (
        <div className="text-center py-12 text-slate-400">Loading...</div>
      ) : filtered.length === 0 ? (
        <EmptyState icon={Bell} title="No reminders found" message="Create a reminder to get notified about important dates." />
      ) : (
        <div className="space-y-2">
          {filtered.map((r) => {
            const days = daysUntil(r.reminder_date);
            const isDue = days !== null && days <= 0 && !r.completed;
            const isSoon = days !== null && days > 0 && days <= 3 && !r.completed;
            const urgency = classifyUrgency(r);
            const hasAction = hasActionKeywords(r);
            const isCritical = urgency === 'critical';
            const isHighUrgency = urgency === 'high';
            const pStyle = PRIORITY_STYLES[r.priority];
            return (
              <div key={r.id} className={`card p-4 flex items-center gap-3 group transition-all ${isDue ? pStyle.ring : isHighUrgency ? pStyle.ring : ''} ${isCritical && !r.completed ? 'border-red-300 dark:border-red-800/60' : ''}`}>
                <button onClick={() => toggleComplete(r)} className="flex-shrink-0">
                  {r.completed ? <CheckCircle2 size={20} className="text-emerald-500" /> : <Circle size={20} className="text-slate-300 dark:text-slate-600" />}
                </button>
                <div className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 ${isDue ? 'bg-red-100 dark:bg-red-900/30' : isSoon ? 'bg-amber-100 dark:bg-amber-900/30' : pStyle.bg}`}>
                  {isCritical && !r.completed ? <AlertTriangle size={18} className="text-red-500" /> : isDue ? <BellRing size={18} className="text-red-500" /> : isHighUrgency ? <Zap size={18} className="text-orange-500" /> : <Bell size={18} className={isSoon ? 'text-amber-500' : 'text-slate-400'} />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className={`text-sm font-medium truncate ${r.completed ? 'line-through text-slate-400' : ''} ${isCritical && !r.completed ? 'text-red-600 dark:text-red-400' : ''}`}>{r.title}</p>
                    {!r.completed && <span className={`badge text-[10px] px-1.5 py-0.5 ${pStyle.badge}`}>{r.priority}</span>}
                    {r.recurring !== 'None' && <RotateCw size={12} className="text-sky-500 flex-shrink-0" />}
                    {hasAction && !r.completed && (
                      <span className="badge bg-blue-50 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400 text-[10px] px-1.5 py-0.5 flex items-center gap-0.5">
                        <Zap size={9} /> Action needed
                      </span>
                    )}
                  </div>
                  {r.description && <p className="text-xs text-slate-400 truncate mt-0.5">{r.description}</p>}
                  <div className="flex items-center gap-2 mt-1">
                    <span className={`text-xs ${isDue ? 'text-red-500 font-medium' : isSoon ? 'text-amber-500' : 'text-slate-400'}`}>
                      {fmtDate(r.reminder_date)} {r.reminder_time ? `at ${r.reminder_time}` : ''}
                      {!r.completed && days !== null && (days < 0 ? ` · ${Math.abs(days)} days ago` : days === 0 ? ' · Today' : ` · In ${days} days`)}
                    </span>
                    {r.recurring !== 'None' && <span className="text-[11px] text-sky-500">↻ {r.recurring}</span>}
                  </div>
                </div>
                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0">
                  <button onClick={() => openEdit(r)} className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800">
                    <Edit3 size={14} className="text-slate-400" />
                  </button>
                  <button onClick={() => remove(r.id)} className="p-1.5 rounded hover:bg-red-50 dark:hover:bg-red-900/20">
                    <Trash2 size={14} className="text-red-400" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showForm && (
        <ReminderForm
          reminder={editing}
          onClose={() => setShowForm(false)}
          onSave={async (data) => {
            if (editing) await update(editing.id, data);
            else await insert(data);
            setShowForm(false);
          }}
        />
      )}
    </div>
  );
}

function ReminderForm({ reminder, onClose, onSave }: {
  reminder: Reminder | null;
  onClose: () => void;
  onSave: (data: Partial<Reminder>) => Promise<void>;
}) {
  const [title, setTitle] = useState(reminder?.title ?? '');
  const [description, setDescription] = useState(reminder?.description ?? '');
  const [reminderDate, setReminderDate] = useState(reminder?.reminder_date ?? todayISO());
  const [reminderTime, setReminderTime] = useState(reminder?.reminder_time ?? '');
  const [recurring, setRecurring] = useState<Recurring>(reminder?.recurring ?? 'None');
  const [priority, setPriority] = useState<ReminderPriority>(reminder?.priority ?? 'Medium');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!title.trim() || saving) return;
    setSaving(true);
    try {
      await onSave({
        title: title.trim(),
        description: description.trim(),
        reminder_date: reminderDate,
        reminder_time: reminderTime || null,
        recurring,
        priority,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={reminder ? 'Edit Reminder' : 'New Reminder'} size="md">
      <div className="space-y-4">
        <div>
          <label className="label">Title</label>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What do you need to remember?" className="input" autoFocus />
        </div>
        <div>
          <label className="label">Description</label>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Add details..." rows={2} className="input resize-y" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Date</label>
            <input type="date" value={reminderDate} onChange={(e) => setReminderDate(e.target.value)} className="input" />
          </div>
          <div>
            <label className="label">Time</label>
            <input type="time" value={reminderTime} onChange={(e) => setReminderTime(e.target.value)} className="input" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Recurring</label>
            <select value={recurring} onChange={(e) => setRecurring(e.target.value as Recurring)} className="input">
              {RECURRING.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Priority</label>
            <select value={priority} onChange={(e) => setPriority(e.target.value as ReminderPriority)} className="input">
              {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button className="btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button className="btn-primary" onClick={save} disabled={saving || !title.trim()}>
            {saving ? 'Saving...' : reminder ? 'Save Changes' : 'Create Reminder'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
