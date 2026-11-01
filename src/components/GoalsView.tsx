import { useEffect, useState } from 'react';
import { Plus, Trash2, Edit3, Target, Milestone, CheckCircle2, Circle } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useCrud } from '@/lib/useCrud';
import type { Goal, Milestone as MilestoneType, Priority, GoalStatus } from '@/lib/types';
import { fmtDate, daysUntil, todayISO } from '@/lib/helpers';
import { Modal } from '@/components/Modal';
import { EmptyState } from '@/components/Feedback';

const PRIORITIES: Priority[] = ['Low', 'Medium', 'High'];
const STATUSES: GoalStatus[] = ['Active', 'On Hold', 'Completed'];

const PRIORITY_COLORS: Record<Priority, string> = {
  Low: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  Medium: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
  High: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400',
};

export function GoalsView() {
  const { items: goals, loading, insert, update, remove } = useCrud<Goal>('goals', 'created_at');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Goal | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [milestones, setMilestones] = useState<Record<string, MilestoneType[]>>({});
  const [newMilestone, setNewMilestone] = useState('');

  useEffect(() => {
    (async () => {
      if (goals.length === 0) return;
      const ids = goals.map((g) => g.id);
      const { data } = await supabase.from('milestones').select('*').in('goal_id', ids).order('created_at', { ascending: true });
      const map: Record<string, MilestoneType[]> = {};
      for (const m of (data ?? [])) {
        if (!map[m.goal_id]) map[m.goal_id] = [];
        map[m.goal_id].push(m);
      }
      setMilestones(map);
    })();
  }, [goals]);

  const toggleExpand = (id: string) => setExpandedId(expandedId === id ? null : id);

  const addMilestone = async (goalId: string) => {
    if (!newMilestone.trim()) return;
    const { data } = await supabase.from('milestones').insert({ goal_id: goalId, title: newMilestone.trim() }).select().maybeSingle();
    if (data) {
      setMilestones((m) => ({ ...m, [goalId]: [...(m[goalId] ?? []), data as MilestoneType] }));
      setNewMilestone('');
    }
  };

  const toggleMilestone = async (m: MilestoneType, goalId: string) => {
    const { data } = await supabase.from('milestones').update({ done: !m.done }).eq('id', m.id).select().maybeSingle();
    if (data) {
      setMilestones((prev) => ({
        ...prev,
        [goalId]: (prev[goalId] ?? []).map((x) => (x.id === m.id ? data as MilestoneType : x)),
      }));
      const goalMs = (milestones[goalId] ?? []);
      const doneCount = goalMs.filter((x) => x.id !== m.id && x.done).length + (m.done ? 0 : 1);
      const total = goalMs.length;
      if (total > 0) {
        const newProgress = Math.round((doneCount / total) * 100);
        await update(goalId, { progress: newProgress });
      }
    }
  };

  const deleteMilestone = async (mId: string, goalId: string) => {
    await supabase.from('milestones').delete().eq('id', mId);
    setMilestones((prev) => ({ ...prev, [goalId]: (prev[goalId] ?? []).filter((x) => x.id !== mId) }));
  };

  const openNew = () => { setEditing(null); setShowForm(true); };
  const openEdit = (g: Goal) => { setEditing(g); setShowForm(true); };

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Goals</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Track long-term goals, milestones, and progress</p>
        </div>
        <button onClick={openNew} className="btn-primary">
          <Plus size={16} /> New Goal
        </button>
      </div>

      {loading ? (
        <div className="text-center py-12 text-slate-400">Loading...</div>
      ) : goals.length === 0 ? (
        <EmptyState icon={Target} title="No goals yet" message="Create a goal to start tracking your progress." />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {goals.map((g) => {
            const expanded = expandedId === g.id;
            const ms = milestones[g.id] ?? [];
            const daysLeft = daysUntil(g.target_date);
            return (
              <div key={g.id} className="card p-5 group">
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold text-base">{g.title}</h3>
                    {g.description && <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">{g.description}</p>}
                  </div>
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0">
                    <button onClick={() => openEdit(g)} className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800">
                      <Edit3 size={14} className="text-slate-400" />
                    </button>
                    <button onClick={() => remove(g.id)} className="p-1.5 rounded hover:bg-red-50 dark:hover:bg-red-900/20">
                      <Trash2 size={14} className="text-red-400" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2 mb-3 flex-wrap">
                  <span className={`badge ${PRIORITY_COLORS[g.priority]}`}>{g.priority}</span>
                  <span className={`badge ${g.status === 'Active' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400' : g.status === 'Completed' ? 'bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-400' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'}`}>{g.status}</span>
                  {g.target_date && (
                    <span className="text-[11px] text-slate-400">
                      Target: {fmtDate(g.target_date)}
                      {daysLeft !== null && g.status !== 'Completed' && (daysLeft < 0 ? ` · ${Math.abs(daysLeft)} days overdue` : ` · ${daysLeft} days left`)}
                    </span>
                  )}
                </div>

                {/* Progress bar */}
                <div className="mb-3">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-medium text-slate-500">Progress</span>
                    <span className="text-xs font-bold">{g.progress}%</span>
                  </div>
                  <div className="h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-emerald-500 to-sky-500 rounded-full transition-all duration-500"
                      style={{ width: `${g.progress}%` }}
                    />
                  </div>
                </div>

                <button onClick={() => toggleExpand(g.id)} className="text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 flex items-center gap-1">
                  <Milestone size={13} /> {ms.length} milestone{ms.length !== 1 ? 's' : ''} {expanded ? '▲' : '▼'}
                </button>

                {expanded && (
                  <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5 animate-fade-in">
                    {ms.map((m) => (
                      <div key={m.id} className="flex items-center gap-2 group/ms">
                        <button onClick={() => toggleMilestone(m, g.id)}>
                          {m.done ? <CheckCircle2 size={16} className="text-emerald-500" /> : <Circle size={16} className="text-slate-300 dark:text-slate-600" />}
                        </button>
                        <span className={`text-sm flex-1 ${m.done ? 'line-through text-slate-400' : ''}`}>{m.title}</span>
                        <button onClick={() => deleteMilestone(m.id, g.id)} className="opacity-0 group-hover/ms:opacity-100 transition-opacity">
                          <Trash2 size={12} className="text-red-400" />
                        </button>
                      </div>
                    ))}
                    <div className="flex gap-2 mt-2">
                      <input
                        value={newMilestone}
                        onChange={(e) => setNewMilestone(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') addMilestone(g.id); }}
                        placeholder="Add milestone..."
                        className="input text-sm py-1.5"
                      />
                      <button onClick={() => addMilestone(g.id)} className="btn-secondary text-xs px-3">Add</button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {showForm && (
        <GoalForm
          goal={editing}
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

function GoalForm({ goal, onClose, onSave }: {
  goal: Goal | null;
  onClose: () => void;
  onSave: (data: Partial<Goal>) => Promise<void>;
}) {
  const [title, setTitle] = useState(goal?.title ?? '');
  const [description, setDescription] = useState(goal?.description ?? '');
  const [startDate, setStartDate] = useState(goal?.start_date ?? todayISO());
  const [targetDate, setTargetDate] = useState(goal?.target_date ?? '');
  const [progress, setProgress] = useState(goal?.progress ?? 0);
  const [priority, setPriority] = useState<Priority>(goal?.priority ?? 'Medium');
  const [status, setStatus] = useState<GoalStatus>(goal?.status ?? 'Active');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!title.trim() || saving) return;
    setSaving(true);
    try {
      await onSave({
        title: title.trim(),
        description: description.trim(),
        start_date: startDate,
        target_date: targetDate || null,
        progress: status === 'Completed' ? 100 : progress,
        priority, status,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={goal ? 'Edit Goal' : 'New Goal'} size="lg">
      <div className="space-y-4">
        <div>
          <label className="label">Title</label>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What do you want to achieve?" className="input" autoFocus />
        </div>
        <div>
          <label className="label">Description</label>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe your goal..." rows={3} className="input resize-y" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Start Date</label>
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="input" />
          </div>
          <div>
            <label className="label">Target Date</label>
            <input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} className="input" />
          </div>
          <div>
            <label className="label">Priority</label>
            <select value={priority} onChange={(e) => setPriority(e.target.value as Priority)} className="input">
              {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Status</label>
            <select value={status} onChange={(e) => setStatus(e.target.value as GoalStatus)} className="input">
              {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
        </div>
        <div>
          <label className="label">Progress: {progress}%</label>
          <input type="range" min="0" max="100" value={progress} onChange={(e) => setProgress(Number(e.target.value))} className="w-full accent-emerald-500" />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button className="btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button className="btn-primary" onClick={save} disabled={saving || !title.trim()}>
            {saving ? 'Saving...' : goal ? 'Save Changes' : 'Create Goal'}
          </button>
        </div>
      </div>
    </Modal>
  );
}


