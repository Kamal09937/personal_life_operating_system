import { useMemo, useState } from 'react';
import { Plus, Search, Pin, Archive, Trash2, Edit3, Tag } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useCrud } from '@/lib/useCrud';
import type { Note } from '@/lib/types';
import { fmtDate } from '@/lib/helpers';
import { Modal } from '@/components/Modal';
import { EmptyState } from '@/components/Feedback';

const CATEGORIES = ['General', 'Work', 'Personal', 'Ideas', 'Project', 'Journal', 'Reference'];

export function NotesView() {
  const { items: notes, loading, insert, update, remove } = useCrud<Note>('notes', 'updated_at');
  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState('All');
  const [showArchived, setShowArchived] = useState(false);
  const [editing, setEditing] = useState<Note | null>(null);
  const [showForm, setShowForm] = useState(false);

  const filtered = useMemo(() => {
    return notes
      .filter((n) => (showArchived ? n.archived : !n.archived))
      .filter((n) => filterCat === 'All' || n.category === filterCat)
      .filter((n) => {
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q) || n.tags.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
      });
  }, [notes, search, filterCat, showArchived]);

  const openNew = () => { setEditing(null); setShowForm(true); };
  const openEdit = (n: Note) => { setEditing(n); setShowForm(true); };

  const togglePin = async (n: Note) => { await update(n.id, { pinned: !n.pinned }); };
  const toggleArchive = async (n: Note) => { await update(n.id, { archived: !n.archived }); };

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Notes</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Capture ideas, journals, and reference notes</p>
        </div>
        <button onClick={openNew} className="btn-primary">
          <Plus size={16} /> New Note
        </button>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search notes..."
            className="input pl-9"
          />
        </div>
        <select value={filterCat} onChange={(e) => setFilterCat(e.target.value)} className="input sm:w-44">
          <option value="All">All Categories</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <button
          onClick={() => setShowArchived(!showArchived)}
          className={showArchived ? 'btn-primary' : 'btn-secondary'}
        >
          <Archive size={16} /> {showArchived ? 'Archived' : 'Active'}
        </button>
      </div>

      {loading ? (
        <div className="text-center py-12 text-slate-400">Loading...</div>
      ) : filtered.length === 0 ? (
        <EmptyState icon={Tag} title="No notes found" message="Create your first note to get started." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((n) => (
            <div key={n.id} className="card card-hover p-4 flex flex-col group">
              <div className="flex items-start justify-between gap-2 mb-2">
                <h3 className="font-semibold text-sm flex-1 line-clamp-1">{n.title || 'Untitled'}</h3>
                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button onClick={() => togglePin(n)} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800" title={n.pinned ? 'Unpin' : 'Pin'}>
                    <Pin size={14} className={n.pinned ? 'text-amber-500 fill-amber-500' : 'text-slate-400'} />
                  </button>
                  <button onClick={() => openEdit(n)} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800" title="Edit">
                    <Edit3 size={14} className="text-slate-400" />
                  </button>
                  <button onClick={() => remove(n.id)} className="p-1 rounded hover:bg-red-50 dark:hover:bg-red-900/20" title="Delete">
                    <Trash2 size={14} className="text-red-400" />
                  </button>
                </div>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-3 flex-1">{n.content || 'No content'}</p>
              <div className="flex items-center justify-between mt-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <span className="badge bg-sky-50 text-sky-600 dark:bg-sky-900/20 dark:text-sky-400">{n.category}</span>
                <span className="text-[10px] text-slate-400">{fmtDate(n.updated_at)}</span>
              </div>
              {n.tags && (
                <div className="flex flex-wrap gap-1 mt-2">
                  {n.tags.split(',').filter(Boolean).map((tag, i) => (
                    <span key={i} className="badge bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 text-[10px]">#{tag.trim()}</span>
                  ))}
                </div>
              )}
              <button onClick={() => toggleArchive(n)} className="text-[11px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 mt-2 flex items-center gap-1">
                <Archive size={12} /> {n.archived ? 'Unarchive' : 'Archive'}
              </button>
            </div>
          ))}
        </div>
      )}

      {showForm && (
        <NoteForm
          note={editing}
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

function NoteForm({ note, onClose, onSave }: {
  note: Note | null;
  onClose: () => void;
  onSave: (data: Partial<Note>) => Promise<void>;
}) {
  const [title, setTitle] = useState(note?.title ?? '');
  const [content, setContent] = useState(note?.content ?? '');
  const [category, setCategory] = useState(note?.category ?? 'General');
  const [tags, setTags] = useState(note?.tags ?? '');
  const [saving, setSaving] = useState(false);

  const canSave = title.trim().length > 0 || content.trim().length > 0;

  const save = async () => {
    if (!canSave || saving) return;
    setSaving(true);
    try {
      await onSave({ title: title.trim(), content, category, tags: tags.trim() });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={note ? 'Edit Note' : 'New Note'} size="lg">
      <div className="space-y-4">
        <div>
          <label className="label">Title</label>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Note title" className="input" autoFocus />
        </div>
        <div>
          <label className="label">Content</label>
          <textarea value={content} onChange={(e) => setContent(e.target.value)} placeholder="Write your note..." rows={8} className="input resize-y" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Category</label>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="input">
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Tags (comma-separated)</label>
            <input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="idea, project, todo" className="input" />
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button className="btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button className="btn-primary" onClick={save} disabled={saving || !canSave}>
            {saving ? 'Saving...' : note ? 'Save Changes' : 'Create Note'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
