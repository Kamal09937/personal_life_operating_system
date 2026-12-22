import { useMemo, useState, useEffect } from 'react';
import { Plus, Search, Trash2, Edit3, FileText, Archive, ExternalLink, AlertCircle, Link2, Loader2 } from 'lucide-react';
import { useCrud } from '@/lib/useCrud';
import type { DocumentItem } from '@/lib/types';
import { fmtDate, daysUntil } from '@/lib/helpers';
import { Modal } from '@/components/Modal';
import { EmptyState } from '@/components/Feedback';
import { supabase } from '@/lib/supabase';

const CATEGORIES = ['General', 'ID Document', 'License', 'Certificate', 'Insurance', 'Contract', 'Passport', 'Medical', 'Tax', 'Other'];

export function DocumentsView() {
  const { items: documents, loading, insert, update, remove } = useCrud<DocumentItem>('documents', 'updated_at');
  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState('All');
  const [showArchived, setShowArchived] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<DocumentItem | null>(null);

  const filtered = useMemo(() => {
    return documents
      .filter((d) => (showArchived ? d.archived : !d.archived))
      .filter((d) => filterCat === 'All' || d.category === filterCat)
      .filter((d) => {
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return d.title.toLowerCase().includes(q) || d.tags.toLowerCase().includes(q) || d.category.toLowerCase().includes(q);
      });
  }, [documents, search, filterCat, showArchived]);

  const openNew = () => { setEditing(null); setShowForm(true); };
  const openEdit = (d: DocumentItem) => { setEditing(d); setShowForm(true); };

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Documents</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Track important documents and expiry dates</p>
        </div>
        <button onClick={openNew} className="btn-primary">
          <Plus size={16} /> New Document
        </button>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search documents..." className="input pl-9" />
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
        <EmptyState icon={FileText} title="No documents found" message="Add a document to start tracking your important files." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((d) => {
            const days = daysUntil(d.expiry_date);
            const expiring = days !== null && days <= 30;
            const expired = days !== null && days < 0;
            return (
              <div key={d.id} className="card card-hover p-4 group">
                <div className="flex items-start gap-3 mb-3">
                  <div className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 ${expired ? 'bg-red-100 dark:bg-red-900/30' : expiring ? 'bg-amber-100 dark:bg-amber-900/30' : 'bg-sky-50 dark:bg-sky-900/20'}`}>
                    <FileText size={18} className={expired ? 'text-red-500' : expiring ? 'text-amber-500' : 'text-sky-500'} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold text-sm truncate">{d.title}</h3>
                    <p className="text-xs text-slate-400">{d.category}</p>
                  </div>
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0">
                    <button onClick={() => openEdit(d)} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800">
                      <Edit3 size={14} className="text-slate-400" />
                    </button>
                    <button onClick={() => remove(d.id)} className="p-1 rounded hover:bg-red-50 dark:hover:bg-red-900/20">
                      <Trash2 size={14} className="text-red-400" />
                    </button>
                  </div>
                </div>

                {d.tags && (
                  <div className="flex flex-wrap gap-1 mb-2">
                    {d.tags.split(',').filter(Boolean).map((tag, i) => (
                      <span key={i} className="badge bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 text-[10px]">#{tag.trim()}</span>
                    ))}
                  </div>
                )}

                {d.expiry_date && (
                  <div className={`flex items-center gap-1.5 text-xs mt-2 ${expired ? 'text-red-500' : expiring ? 'text-amber-500' : 'text-slate-400'}`}>
                    <AlertCircle size={12} />
                    {expired ? `Expired ${fmtDate(d.expiry_date)}` : `Expires ${fmtDate(d.expiry_date)} (${days} days)`}
                  </div>
                )}

                <div className="flex items-center justify-between mt-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <span className="text-[10px] text-slate-400">Updated {fmtDate(d.updated_at)}</span>
                  <div className="flex items-center gap-1">
                    {d.file_path && (
                      <a href={d.file_path} target="_blank" rel="noopener noreferrer" className="text-[11px] text-sky-500 hover:underline flex items-center gap-1">
                        <ExternalLink size={11} /> Open
                      </a>
                    )}
                    <button onClick={() => update(d.id, { archived: !d.archived })} className="text-[11px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center gap-1 ml-2">
                      <Archive size={11} /> {d.archived ? 'Unarchive' : 'Archive'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showForm && (
        <DocumentForm
          doc={editing}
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

function DocumentForm({ doc, onClose, onSave }: {
  doc: DocumentItem | null;
  onClose: () => void;
  onSave: (data: Partial<DocumentItem>) => Promise<void>;
}) {
  const [title, setTitle] = useState(doc?.title ?? '');
  const [filePath, setFilePath] = useState(doc?.file_path ?? '');
  const [category, setCategory] = useState(doc?.category ?? 'General');
  const [tags, setTags] = useState(doc?.tags ?? '');
  const [expiryDate, setExpiryDate] = useState(doc?.expiry_date ?? '');
  const [saving, setSaving] = useState(false);
  const [fetchingTitle, setFetchingTitle] = useState(false);
  const [titleFetched, setTitleFetched] = useState(false);
  const [userEditedTitle, setUserEditedTitle] = useState(false);
  const [mediaType, setMediaType] = useState<string | null>(null);

  const fallbackTitle = (url: string): string => {
    try {
      const parsed = new URL(url);
      const host = parsed.hostname.replace(/^www\./, '');
      // Use the last two labels as the site name (handles co.uk-style correctly enough for a label)
      const labels = host.split('.');
      const site = labels.length > 2 ? labels[labels.length - 2] : labels[0];
      const label = site.charAt(0).toUpperCase() + site.slice(1);
      const path = parsed.pathname.replace(/\/+$/g, '').split('/').filter(Boolean)[0] ?? '';
      return path ? `${label} — ${path}` : label;
    } catch {
      return '';
    }
  };

  useEffect(() => {
    const url = filePath.trim();
    if (titleFetched || userEditedTitle) return;
    if (!url || !/^https?:\/\/\S+$/i.test(url)) return;

    const controller = new AbortController();
    setFetchingTitle(true);
    const timer = setTimeout(async () => {
      try {
        const { data, error } = await supabase.functions.invoke('fetch-url-title', {
          body: { url },
        });
        if (controller.signal.aborted) return;
        const fetched = !error && data?.title ? String(data.title) : '';
        // Always write a title: the page's real title, or the site's name as fallback
        const fallback = fetched || fallbackTitle(url);
        setTitle(fallback);
        setMediaType(!error && data?.mediaType ? String(data.mediaType) : null);
        setTitleFetched(true);
      } catch {
        if (!controller.signal.aborted) {
          setTitle(fallbackTitle(url));
          setTitleFetched(true);
        }
      } finally {
        if (!controller.signal.aborted) setFetchingTitle(false);
      }
    }, 600);

    return () => {
      controller.abort();
      clearTimeout(timer);
      setFetchingTitle(false);
    };
  }, [filePath, titleFetched, userEditedTitle]);

  const save = async () => {
    if (!title.trim() || saving) return;
    setSaving(true);
    try {
      await onSave({
        title: title.trim(),
        file_path: filePath.trim(),
        category,
        tags: tags.trim(),
        expiry_date: expiryDate || null,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={doc ? 'Edit Document' : 'New Document'} size="lg">
      <div className="space-y-4">
        <div>
          <label className="label">Title</label>
          <div className="relative">
            <input value={title} onChange={(e) => { setTitle(e.target.value); setUserEditedTitle(true); }} placeholder="e.g. Driver's License" className="input pr-9" autoFocus />
            {fetchingTitle && <Loader2 size={14} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-sky-500" />}
          </div>
        </div>
        <div>
          <label className="label">File Link (URL or path)</label>
          <div className="relative">
            <Link2 size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={filePath} onChange={(e) => { setFilePath(e.target.value); setTitleFetched(false); setUserEditedTitle(false); }} placeholder="https://... — the title fills in automatically" className="input pl-9" />
          </div>
          {fetchingTitle && <p className="text-[11px] text-sky-500 mt-1">Fetching page title…</p>}
          {!fetchingTitle && titleFetched && filePath.trim() && /^https?:\/\/\S+$/i.test(filePath.trim()) && (
            <p className="text-[11px] text-emerald-500 mt-1">
              {mediaType && mediaType !== 'Page' ? `Detected ${mediaType.toLowerCase()} — title filled in automatically.` : 'Title filled in automatically — edit it if you prefer a different name.'}
            </p>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Category</label>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="input">
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Expiry Date</label>
            <input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className="input" />
          </div>
        </div>
        <div>
          <label className="label">Tags (comma-separated)</label>
          <input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="important, personal" className="input" />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button className="btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button className="btn-primary" onClick={save} disabled={saving || !title.trim()}>
            {saving ? 'Saving...' : doc ? 'Save Changes' : 'Add Document'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
