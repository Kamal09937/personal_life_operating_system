import { useMemo, useState } from 'react';
import { Plus, Search, Trash2, Edit3, Wallet, TrendingDown } from 'lucide-react';
import { useCrud } from '@/lib/useCrud';
import type { Expense, PaymentMethod } from '@/lib/types';
import { fmtDate, fmtMoney, monthKey, monthLabel, todayISO } from '@/lib/helpers';
import { CURRENCIES, currencyLabel } from '@/lib/currencies';
import { Modal } from '@/components/Modal';
import { EmptyState } from '@/components/Feedback';

const CATEGORIES = ['General', 'Food', 'Transport', 'Housing', 'Utilities', 'Health', 'Entertainment', 'Shopping', 'Education', 'Travel', 'Other'];
const METHODS: PaymentMethod[] = ['Cash', 'Credit Card', 'Debit Card', 'Bank Transfer', 'Mobile Payment', 'Other'];

const CAT_COLORS: Record<string, string> = {
  Food: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400',
  Transport: 'bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-400',
  Housing: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400',
  Utilities: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
  Health: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400',
  Entertainment: 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400',
  Shopping: 'bg-pink-100 text-pink-700 dark:bg-pink-900/30 dark:text-pink-400',
  Education: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400',
  Travel: 'bg-teal-100 text-teal-700 dark:bg-teal-900/30 dark:text-teal-400',
  General: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  Other: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
};

export function ExpensesView() {
  const { items: expenses, loading, insert, update, remove } = useCrud<Expense>('expenses', 'expense_date');
  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState('All');
  const [viewMonth, setViewMonth] = useState(new Date());
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);

  const monthExpenses = useMemo(() => {
    const key = monthKey(viewMonth);
    return expenses
      .filter((e) => monthKey(e.expense_date) === key)
      .filter((e) => filterCat === 'All' || e.category === filterCat)
      .filter((e) => {
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return e.description.toLowerCase().includes(q) || e.category.toLowerCase().includes(q) || e.payment_method.toLowerCase().includes(q);
      });
  }, [expenses, viewMonth, filterCat, search]);

  const totalByCurrency = useMemo(() => {
    const map: Record<string, number> = {};
    for (const e of monthExpenses) {
      map[e.currency] = (map[e.currency] ?? 0) + Number(e.amount);
    }
    return Object.entries(map);
  }, [monthExpenses]);

  const byCategory = useMemo(() => {
    const map: Record<string, Record<string, number>> = {};
    const key = monthKey(viewMonth);
    for (const e of expenses.filter((x) => monthKey(x.expense_date) === key)) {
      const slot = map[e.category] ?? {};
      slot[e.currency] = (slot[e.currency] ?? 0) + Number(e.amount);
      map[e.category] = slot;
    }
    return Object.entries(map)
      .map(([cat, curMap]) => ({
        cat,
        curMap,
        total: Object.values(curMap).reduce((s, v) => s + v, 0),
      }))
      .sort((a, b) => b.total - a.total);
  }, [expenses, viewMonth]);

  const maxCat = byCategory.length > 0 ? byCategory[0].total : 0;

  const formatCategoryAmount = (curMap: Record<string, number>): string =>
    Object.entries(curMap).map(([cur, amt]) => fmtMoney(amt, cur)).join(' + ');

  const prevMonth = () => setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() - 1, 1));
  const nextMonth = () => setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 1));
  const goToday = () => setViewMonth(new Date());

  const openNew = () => { setEditing(null); setShowForm(true); };
  const openEdit = (e: Expense) => { setEditing(e); setShowForm(true); };

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Expenses</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Track spending and view monthly summaries</p>
        </div>
        <button onClick={openNew} className="btn-primary">
          <Plus size={16} /> New Expense
        </button>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="card p-5 lg:col-span-1">
          <div className="flex items-center gap-2 mb-3">
            <Wallet size={18} className="text-amber-500" />
            <h3 className="font-semibold text-sm">{monthLabel(viewMonth)}</h3>
          </div>
          <div className="flex items-center justify-between mb-4">
            <div>
              {totalByCurrency.length === 0 ? (
                <p className="text-3xl font-bold">{fmtMoney(0)}</p>
              ) : (
                <div className="space-y-0.5">
                  {totalByCurrency.map(([cur, amt]) => (
                    <p key={cur} className="text-3xl font-bold tabular-nums">{fmtMoney(amt, cur)}</p>
                  ))}
                </div>
              )}
              <p className="text-xs text-slate-400 mt-0.5">Total spent</p>
            </div>
            <div className="flex items-center gap-1">
              <button onClick={prevMonth} className="btn-ghost p-1.5">‹</button>
              <button onClick={goToday} className="btn-secondary text-xs px-2.5">Now</button>
              <button onClick={nextMonth} className="btn-ghost p-1.5">›</button>
            </div>
          </div>
          <p className="text-xs text-slate-400">{monthExpenses.length} transaction{monthExpenses.length !== 1 ? 's' : ''}</p>
        </div>

        <div className="card p-5 lg:col-span-2">
          <div className="flex items-center gap-2 mb-3">
            <TrendingDown size={18} className="text-sky-500" />
            <h3 className="font-semibold text-sm">By Category</h3>
          </div>
          {byCategory.length === 0 ? (
            <p className="text-sm text-slate-400 py-4">No expenses this month.</p>
          ) : (
            <div className="space-y-2">
              {byCategory.slice(0, 6).map((c) => (
                <div key={c.cat}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-medium">{c.cat}</span>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {formatCategoryAmount(c.curMap)}
                    </span>
                  </div>
                  <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div className="h-full bg-gradient-to-r from-amber-500 to-orange-500 rounded-full" style={{ width: `${maxCat > 0 ? (c.total / maxCat) * 100 : 0}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search expenses..." className="input pl-9" />
        </div>
        <select value={filterCat} onChange={(e) => setFilterCat(e.target.value)} className="input sm:w-44">
          <option value="All">All Categories</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>

      {/* Transactions */}
      {loading ? (
        <div className="text-center py-12 text-slate-400">Loading...</div>
      ) : monthExpenses.length === 0 ? (
        <EmptyState icon={Wallet} title="No expenses found" message="Add an expense to start tracking your spending." />
      ) : (
        <div className="card overflow-hidden">
          {monthExpenses.map((e) => (
            <div key={e.id} className="table-row flex items-center gap-3 px-4 py-3 group">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-medium truncate">{e.description || e.category}</p>
                  <span className={`badge ${CAT_COLORS[e.category] ?? CAT_COLORS.General} text-[10px]`}>{e.category}</span>
                </div>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-xs text-slate-400">{fmtDate(e.expense_date)}</span>
                  <span className="text-xs text-slate-400">·</span>
                  <span className="text-xs text-slate-400">{e.payment_method}</span>
                </div>
              </div>
              <span className="text-sm font-bold tabular-nums">{fmtMoney(Number(e.amount), e.currency)}</span>
              <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0">
                <button onClick={() => openEdit(e)} className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800">
                  <Edit3 size={14} className="text-slate-400" />
                </button>
                <button onClick={() => remove(e.id)} className="p-1.5 rounded hover:bg-red-50 dark:hover:bg-red-900/20">
                  <Trash2 size={14} className="text-red-400" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {showForm && (
        <ExpenseForm
          expense={editing}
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

function ExpenseForm({ expense, onClose, onSave }: {
  expense: Expense | null;
  onClose: () => void;
  onSave: (data: Partial<Expense>) => Promise<void>;
}) {
  const [amount, setAmount] = useState(expense ? String(expense.amount) : '');
  const [currency, setCurrency] = useState<string>(expense?.currency ?? 'USD');
  const [category, setCategory] = useState(expense?.category ?? 'General');
  const [description, setDescription] = useState(expense?.description ?? '');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(expense?.payment_method ?? 'Cash');
  const [expenseDate, setExpenseDate] = useState(expense?.expense_date ?? todayISO());
  const [saving, setSaving] = useState(false);

  const amt = parseFloat(amount);
  const canSave = !isNaN(amt) && amt > 0;

  const save = async () => {
    if (!canSave || saving) return;
    setSaving(true);
    try {
      await onSave({
        amount: amt,
        currency,
        category,
        description: description.trim(),
        payment_method: paymentMethod,
        expense_date: expenseDate,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={expense ? 'Edit Expense' : 'New Expense'} size="md">
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Amount</label>
            <input type="number" step="0.01" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" className="input" autoFocus />
          </div>
          <div>
            <label className="label">Currency</label>
            <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="input">
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>{currencyLabel(c.code)}</option>
              ))}
            </select>
          </div>
        </div>
        <div>
          <label className="label">Description</label>
          <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What was this for?" className="input" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Category</label>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="input">
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Payment Method</label>
            <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)} className="input">
              {METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
        </div>
        <div>
          <label className="label">Date</label>
          <input type="date" value={expenseDate} onChange={(e) => setExpenseDate(e.target.value)} className="input" />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button className="btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button className="btn-primary" onClick={save} disabled={saving || !canSave}>
            {saving ? 'Saving...' : expense ? 'Save Changes' : 'Add Expense'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
