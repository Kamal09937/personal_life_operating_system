import { useMemo, useState } from 'react';
import { Plus, Search, Trash2, Edit3, CheckCircle2, Circle, Clock, AlertCircle, type LucideIcon } from 'lucide-react';
import { useCrud } from '@/lib/useCrud';
import type { Task, Priority, TaskStatus, Recurring } from '@/lib/types';
import { fmtDate, relativeDue, isOverdue, todayISO } from '@/lib/helpers';
import { Modal } from '@/components/Modal';
import { EmptyState } from '@/components/Feedback';

const PRIORITIES: Priority[] = ['Low', 'Medium', 'High'];
const STATUSES: TaskStatus[] = ['Pending', 'In Progress', 'Completed'];
const RECURRING: Recurring[] = ['None', 'Daily', 'Weekly', 'Monthly', 'Yearly'];
const CATEGORIES = ['General', 'Work', 'Personal', 'Health', 'Finance', 'Home', 'Learning'];

const PRIORITY_COLORS: Record<Priority, string> = {
  Low: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  Medium: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
  High: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400',
};

const STATUS_ICONS: Record<TaskStatus, LucideIcon> = {
  Pending: Circle,
  'In Progress': Clock,
  Completed: CheckCircle2,
};

export function TasksView() {
  const { items: tasks, loading, insert, update, remove } = useCrud<Task>('tasks', 'due_date');
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<'All' | TaskStatus>('All');
  const [filterPriority, setFilterPriority] = useState<'All' | Priority>('All');
  const [sortBy, setSortBy] = useState<'due' | 'priority' | 'created'>('due');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);

  const filtered = useMemo(() => {
    let list = tasks
      .filter((t) => filterStatus === 'All' || t.status === filterStatus)
      .filter((t) => filterPriority === 'All' || t.priority === filterPriority)
      .filter((t) => {
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return t.title.toLowerCase().includes(q) || t.description.toLowerCase().includes(q) || t.category.toLowerCase().includes(q);
      });

    const priOrder: Record<Priority, number> = { High: 0, Medium: 1, Low: 2 };
    list = [...list].sort((a, b) => {
      if (sortBy === 'priority') return priOrder[a.priority] - priOrder[b.priority];
      if (sortBy === 'created') return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      const aDue = a.due_date ?? '9999-12-31';
      const bDue = b.due_date ?? '9999-12-31';
      return aDue.localeCompare(bDue);
    });
    return list;
  }, [tasks, search, filterStatus, filterPriority, sortBy]);

  const openNew = () => { setEditing(null); setShowForm(true); };
  const openEdit = (t: Task) => { setEditing(t); setShowForm(true); };

  const cycleStatus = async (t: Task) => {
    const idx = STATUSES.indexOf(t.status);
    const next = STATUSES[(idx + 1) % STATUSES.length];
    await update(t.id, { status: next });
  };

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Tasks</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Manage your to-dos, deadlines, and recurring tasks</p>
        </div>
        <button onClick={openNew} className="btn-primary">
          <Plus size={16} /> New Task
        </button>
      </div>

      <div className="flex flex-col lg:flex-row gap-3 flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search tasks..." className="input pl-9" />
        </div>
        <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value as 'All' | TaskStatus)} className="input lg:w-40">
          <option value="All">All Status</option>
          {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select value={filterPriority} onChange={(e) => setFilterPriority(e.target.value as 'All' | Priority)} className="input lg:w-40">
          <option value="All">All Priority</option>
          {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
        <select value={sortBy} onChange={(e) => setSortBy(e.target.value as 'due' | 'priority' | 'created')} className="input lg:w-40">
          <option value="due">Sort: Due Date</option>
          <option value="priority">Sort: Priority</option>
          <option value="created">Sort: Newest</option>
        </select>
      </div>

      {loading ? (
        <div className="text-center py-12 text-slate-400">Loading...</div>
      ) : filtered.length === 0 ? (
        <EmptyState icon={CheckCircle2} title="No tasks found" message="Add a task to start managing your to-dos." />
      ) : (
        <div className="card overflow-hidden">
          {filtered.map((t) => {
            const StatusIcon = STATUS_ICONS[t.status];
            const overdue = t.status !== 'Completed' && isOverdue(t.due_date);
            return (
              <div key={t.id} className="table-row flex items-center gap-4 px-5 py-5 group">
                <button onClick={() => cycleStatus(t)} className="flex-shrink-0">
                  <StatusIcon size={20} className={
                    t.status === 'Completed' ? 'text-emerald-500' :
                    t.status === 'In Progress' ? 'text-sky-500' :
                    overdue ? 'text-red-500' : 'text-slate-300 dark:text-slate-600'
                  } />
                </button>
                <div className="flex-1 min-w-0 flex flex-col items-center text-center">
                  <div className="flex items-center justify-center gap-2 max-w-full">
                    <p className={`text-base font-medium leading-6 truncate ${t.status === 'Completed' ? 'line-through text-slate-400' : ''}`}>{t.title}</p>
                    {overdue && <AlertCircle size={14} className="text-red-500 flex-shrink-0" />}
                  </div>
                  {t.description && <p className="text-sm leading-5 text-slate-400 truncate mt-1 max-w-full">{t.description}</p>}
                  <div className="flex items-center justify-center gap-2 mt-2 flex-wrap">
                    <span className={`badge ${PRIORITY_COLORS[t.priority]}`}>{t.priority}</span>
                    <span className="badge bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">{t.category}</span>
                    {t.due_date && (
                      <span className={`text-[11px] ${overdue ? 'text-red-500 font-medium' : 'text-slate-400'}`}>
                        {fmtDate(t.due_date)} · {relativeDue(t.due_date)}
                      </span>
                    )}
                    {t.recurring !== 'None' && <span className="text-[11px] text-sky-500">↻ {t.recurring}</span>}
                  </div>
                </div>
                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0">
                  <button onClick={() => openEdit(t)} className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800" title="Edit">
                    <Edit3 size={14} className="text-slate-400" />
                  </button>
                  <button onClick={() => remove(t.id)} className="p-1.5 rounded hover:bg-red-50 dark:hover:bg-red-900/20" title="Delete">
                    <Trash2 size={14} className="text-red-400" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showForm && (
        <TaskForm
          task={editing}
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

function TaskForm({ task, onClose, onSave }: {
  task: Task | null;
  onClose: () => void;
  onSave: (data: Partial<Task>) => Promise<void>;
}) {
  const [title, setTitle] = useState(task?.title ?? '');
  const [description, setDescription] = useState(task?.description ?? '');
  const [priority, setPriority] = useState<Priority>(task?.priority ?? 'Medium');
  const [status, setStatus] = useState<TaskStatus>(task?.status ?? 'Pending');
  const [dueDate, setDueDate] = useState(task?.due_date ?? '');
  const [dueTime, setDueTime] = useState(task?.due_time ?? '');
  const [recurring, setRecurring] = useState<Recurring>(task?.recurring ?? 'None');
  const [category, setCategory] = useState(task?.category ?? 'General');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!title.trim() || saving) return;
    setSaving(true);
    try {
      await onSave({
        title: title.trim(),
        description: description.trim(),
        priority, status,
        due_date: dueDate || null,
        due_time: dueTime || null,
        recurring, category,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={task ? 'Edit Task' : 'New Task'} size="lg">
      <div className="space-y-4">
        <div>
          <label className="label">Title</label>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What needs to be done?" className="input" autoFocus />
        </div>
        <div>
          <label className="label">Description</label>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Add details..." rows={3} className="input resize-y" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Priority</label>
            <select value={priority} onChange={(e) => setPriority(e.target.value as Priority)} className="input">
              {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Status</label>
            <select value={status} onChange={(e) => setStatus(e.target.value as TaskStatus)} className="input">
              {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Due Date</label>
            <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="input" />
          </div>
          <div>
            <label className="label">Due Time</label>
            <input type="time" value={dueTime} onChange={(e) => setDueTime(e.target.value)} className="input" />
          </div>
          <div>
            <label className="label">Category</label>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="input">
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Recurring</label>
            <select value={recurring} onChange={(e) => setRecurring(e.target.value as Recurring)} className="input">
              {RECURRING.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button className="btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button className="btn-primary" onClick={save} disabled={saving || !title.trim()}>
            {saving ? 'Saving...' : task ? 'Save Changes' : 'Create Task'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
