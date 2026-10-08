import { useState } from 'react';
import { Search as SearchIcon, StickyNote, CheckSquare, Calendar, Target, FileText, Wallet, Bell, ArrowRight, type LucideIcon } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { ViewKey } from '@/lib/types';
import { fmtDate, fmtMoney } from '@/lib/helpers';

interface SearchResult {
  type: string;
  id: string;
  title: string;
  subtitle: string;
  view: ViewKey;
}

const TYPE_META: Record<string, { label: string; icon: LucideIcon; color: string }> = {
  Notes: { label: 'Notes', icon: StickyNote, color: 'text-amber-500' },
  Tasks: { label: 'Tasks', icon: CheckSquare, color: 'text-sky-500' },
  Events: { label: 'Calendar', icon: Calendar, color: 'text-purple-500' },
  Goals: { label: 'Goals', icon: Target, color: 'text-emerald-500' },
  Documents: { label: 'Documents', icon: FileText, color: 'text-rose-500' },
  Expenses: { label: 'Expenses', icon: Wallet, color: 'text-orange-500' },
  Reminders: { label: 'Reminders', icon: Bell, color: 'text-teal-500' },
};

export function SearchView({ onNavigate }: { onNavigate: (v: ViewKey) => void }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  const doSearch = async () => {
    const q = query.trim();
    if (!q) { setResults([]); setSearched(false); return; }
    setLoading(true);
    setSearched(true);

    const ilike = `%${q}%`;
    const [notes, tasks, events, goals, documents, expenses, reminders] = await Promise.all([
      supabase.from('notes').select('id, title, content, category').or(`title.ilike.${ilike},content.ilike.${ilike},tags.ilike.${ilike},category.ilike.${ilike}`).limit(10),
      supabase.from('tasks').select('id, title, description, category, status').or(`title.ilike.${ilike},description.ilike.${ilike},category.ilike.${ilike}`).limit(10),
      supabase.from('events').select('id, title, description, event_date').or(`title.ilike.${ilike},description.ilike.${ilike}`).limit(10),
      supabase.from('goals').select('id, title, description, status').or(`title.ilike.${ilike},description.ilike.${ilike}`).limit(10),
      supabase.from('documents').select('id, title, category, tags').or(`title.ilike.${ilike},tags.ilike.${ilike},category.ilike.${ilike}`).limit(10),
      supabase.from('expenses').select('id, description, category, amount, currency, expense_date').or(`description.ilike.${ilike},category.ilike.${ilike}`).limit(10),
      supabase.from('reminders').select('id, title, description, reminder_date').or(`title.ilike.${ilike},description.ilike.${ilike}`).limit(10),
    ]);

    const all: SearchResult[] = [];
    for (const n of (notes.data ?? [])) all.push({ type: 'Notes', id: n.id, title: n.title || 'Untitled', subtitle: n.content?.slice(0, 80) || n.category, view: 'notes' });
    for (const t of (tasks.data ?? [])) all.push({ type: 'Tasks', id: t.id, title: t.title, subtitle: `${t.status} · ${t.category}`, view: 'tasks' });
    for (const e of (events.data ?? [])) all.push({ type: 'Events', id: e.id, title: e.title, subtitle: fmtDate(e.event_date), view: 'calendar' });
    for (const g of (goals.data ?? [])) all.push({ type: 'Goals', id: g.id, title: g.title, subtitle: g.status, view: 'goals' });
    for (const d of (documents.data ?? [])) all.push({ type: 'Documents', id: d.id, title: d.title, subtitle: d.category, view: 'documents' });
    for (const ex of (expenses.data ?? [])) all.push({ type: 'Expenses', id: ex.id, title: ex.description || ex.category, subtitle: `${fmtMoney(Number(ex.amount), ex.currency)} · ${fmtDate(ex.expense_date)}`, view: 'expenses' });
    for (const r of (reminders.data ?? [])) all.push({ type: 'Reminders', id: r.id, title: r.title, subtitle: fmtDate(r.reminder_date), view: 'reminders' });

    setResults(all);
    setLoading(false);
  };

  const grouped = results.reduce<Record<string, SearchResult[]>>((acc, r) => {
    if (!acc[r.type]) acc[r.type] = [];
    acc[r.type].push(r);
    return acc;
  }, {});

  return (
    <div className="space-y-5 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Global Search</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Search across all your notes, tasks, events, goals, documents, expenses, and reminders</p>
      </div>

      <div className="relative">
        <SearchIcon size={20} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') doSearch(); }}
          placeholder="Type a keyword and press Enter..."
          className="input pl-12 py-3 text-base"
          autoFocus
        />
      </div>

      {loading && <p className="text-sm text-slate-400 text-center py-8">Searching...</p>}

      {!loading && searched && results.length === 0 && (
        <div className="card p-12 text-center">
          <SearchIcon size={32} className="text-slate-300 mx-auto mb-3" />
          <p className="text-sm text-slate-400">No results found for "{query}"</p>
        </div>
      )}

      {!loading && Object.keys(grouped).length > 0 && (
        <div className="space-y-5">
          <p className="text-sm text-slate-500">{results.length} result{results.length !== 1 ? 's' : ''} found</p>
          {Object.entries(grouped).map(([type, items]) => {
            const meta = TYPE_META[type];
            const Icon = meta?.icon ?? SearchIcon;
            return (
              <div key={type} className="card p-4">
                <div className="flex items-center gap-2 mb-3">
                  <Icon size={16} className={meta?.color} />
                  <h3 className="font-semibold text-sm">{meta?.label ?? type}</h3>
                  <span className="text-xs text-slate-400">({items.length})</span>
                </div>
                <div className="space-y-1">
                  {items.map((r) => (
                    <button
                      key={r.id}
                      onClick={() => onNavigate(r.view)}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors group text-left"
                    >
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{r.title}</p>
                        <p className="text-xs text-slate-400 truncate">{r.subtitle}</p>
                      </div>
                      <ArrowRight size={14} className="text-slate-300 group-hover:text-slate-500 flex-shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
