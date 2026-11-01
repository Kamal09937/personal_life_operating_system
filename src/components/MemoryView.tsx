import { useMemo, useState } from 'react';
import { Plus, Search, Pin, Archive, Trash2, Edit3, Brain } from 'lucide-react';
import { useCrud } from '@/lib/useCrud';
import type { Memory } from '@/lib/types';
import { fmtDate } from '@/lib/helpers';
import { Modal } from '@/components/Modal';
import { EmptyState } from '@/components/Feedback';

const CATEGORIES = ['General', 'Facts', 'Preferences', 'Ideas', 'Plans', 'Projects', 'Important Dates', 'Knowledge', 'Contacts'];

export function MemoryView() {
  const { items: memories, loading, insert, update, remove } = useCrud<Memory>('memories', 'updated_at');
  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState('All');
  const [showArchived, setShowArchived] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Memory | null>(null);

  const filtered = useMemo(() => {
    return memories
      .filter((m) => (showArchived ? m.archived : !m.archived))
      .filter((m) => filterCat === 'All' || m.category === filterCat)
      .filter((m) => {
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return m.title.toLowerCase().includes(q) || m.content.toLowerCase().includes(q) || m.category.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
      });
  }, [memories, search, filterCat, showArchived]);

  const openNew = () => { setEditing(null); setShowForm(true); };
  const openEdit = (m: Memory) => { setEditing(m); setShowForm(true); };
  const togglePin = async (m: Memory) => { await update(m.id, { pinned: !m.pinned }); };
  const toggleArchive = async (m: Memory) => { await update(m.id, { archived: !m.archived }); };

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Personal Memory</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Store facts, ideas, and knowledge the AI assistant can use</p>
        </div>
        <button onClick={openNew} className="btn-primary">
          <Plus size={16} /> New Memory
        </button>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search memories..." className="input pl-9" />
        </div>
        <select value={filterCat} onChange={(e) => setFilterCat(e.target.value)} className="input sm:w-44">
          <option value="All">All Categories</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <button onClick={() => setShowArchived(!showArchived)} className={showArchived ? 'btn-primary' : 'btn-secondary'}>
          <Archive size={16} /> {showArchived ? 'Archived' : 'Active'}
        </button>
      </div>

      {loading ? (
        <div className="text-center py-12 text-slate-400">Loading...</div>
      ) : filtered.length === 0 ? (
        <EmptyState icon={Brain} title="No memories stored" message="Save important facts, ideas, and preferences here." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((m) => (
            <div key={m.id} className="card card-hover p-4 group">
              <div className="flex items-start justify-between gap-2 mb-2">
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  {m.pinned && <Pin size={14} className="text-amber-500 fill-amber-500 flex-shrink-0" />}
                  <h3 className="font-semibold text-sm truncate">{m.title}</h3>
                </div>
                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0">
                  <button onClick={() => togglePin(m)} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800">
                    <Pin size={14} className={m.pinned ? 'text-amber-500 fill-amber-500' : 'text-slate-400'} />
                  </button>
                  <button onClick={() => openEdit(m)} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800">
                    <Edit3 size={14} className="text-slate-400" />
                  </button>
                  <button onClick={() => remove(m.id)} className="p-1 rounded hover:bg-red-50 dark:hover:bg-red-900/20">
                    <Trash2 size={14} className="text-red-400" />
                  </button>
                </div>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-3 whitespace-pre-wrap">{m.content}</p>
              <div className="flex items-center justify-between mt-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <span className="badge bg-emerald-50 text-emerald-600 dark:bg-emerald-900/20 dark:text-emerald-400">{m.category}</span>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-slate-400">{fmtDate(m.updated_at)}</span>
                  <button onClick={() => toggleArchive(m)} className="text-[11px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center gap-1">
                    <Archive size={11} /> {m.archived ? 'Unarchive' : 'Archive'}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {showForm && (
        <MemoryForm
          memory={editing}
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

function MemoryForm({ memory, onClose, onSave }: {
  memory: Memory | null;
  onClose: () => void;
  onSave: (data: Partial<Memory>) => Promise<void>;
}) {
  const [title, setTitle] = useState(memory?.title ?? '');
  const [content, setContent] = useState(memory?.content ?? '');
  const [category, setCategory] = useState(memory?.category ?? 'General');
  const [saving, setSaving] = useState(false);

  const canSave = title.trim().length > 0 || content.trim().length > 0;

  const save = async () => {
    if (!canSave || saving) return;
    setSaving(true);
    try {
      await onSave({ title: title.trim(), content: content.trim(), category });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={memory ? 'Edit Memory' : 'New Memory'} size="lg">
      <div className="space-y-4">
        <div>
          <label className="label">Title</label>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. My preferred work hours" className="input" autoFocus />
        </div>
        <div>
          <label className="label">Content</label>
          <textarea value={content} onChange={(e) => setContent(e.target.value)} placeholder="Store any useful information..." rows={6} className="input resize-y" />
        </div>
        <div>
          <label className="label">Category</label>
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="input">
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button className="btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button className="btn-primary" onClick={save} disabled={saving || !canSave}>
            {saving ? 'Saving...' : memory ? 'Save Changes' : 'Save Memory'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
