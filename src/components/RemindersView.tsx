import { useMemo, useState } from 'react';
import { Plus, Search, Trash2, Edit3, Bell, BellRing, CheckCircle2, Circle, RotateCw } from 'lucide-react';
import { useCrud } from '@/lib/useCrud';
import type { Reminder, Recurring } from '@/lib/types';
import { fmtDate, daysUntil, todayISO } from '@/lib/helpers';
import { Modal } from '@/components/Modal';
import { EmptyState } from '@/components/Feedback';

const RECURRING: Recurring[] = ['None', 'Daily', 'Weekly', 'Monthly', 'Yearly'];

export function RemindersView() {
  const { items: reminders, loading, insert, update, remove } = useCrud<Reminder>('reminders', 'reminder_date');
  const [search, setSearch] = useState('');
  const [showCompleted, setShowCompleted] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Reminder | null>(null);

  const filtered = useMemo(() => {
    return reminders
      .filter((r) => (showCompleted ? r.completed : !r.completed))
      .filter((r) => {
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return r.title.toLowerCase().includes(q) || r.description.toLowerCase().includes(q);
      })
      .sort((a, b) => a.reminder_date.localeCompare(b.reminder_date));
  }, [reminders, search, showCompleted]);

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
            return (
              <div key={r.id} className={`card p-4 flex items-center gap-3 group ${isDue ? 'ring-2 ring-red-200 dark:ring-red-900/40' : ''}`}>
                <button onClick={() => toggleComplete(r)} className="flex-shrink-0">
                  {r.completed ? <CheckCircle2 size={20} className="text-emerald-500" /> : <Circle size={20} className="text-slate-300 dark:text-slate-600" />}
                </button>
                <div className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 ${isDue ? 'bg-red-100 dark:bg-red-900/30' : isSoon ? 'bg-amber-100 dark:bg-amber-900/30' : 'bg-slate-100 dark:bg-slate-800'}`}>
                  {isDue ? <BellRing size={18} className="text-red-500" /> : <Bell size={18} className={isSoon ? 'text-amber-500' : 'text-slate-400'} />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className={`text-sm font-medium truncate ${r.completed ? 'line-through text-slate-400' : ''}`}>{r.title}</p>
                    {r.recurring !== 'None' && <RotateCw size={12} className="text-sky-500 flex-shrink-0" />}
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
        <div>
          <label className="label">Recurring</label>
          <select value={recurring} onChange={(e) => setRecurring(e.target.value as Recurring)} className="input">
            {RECURRING.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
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
