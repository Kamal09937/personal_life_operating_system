import { supabase } from '@/lib/supabase';
import { fmtDate, fmtMoney, todayISO, daysUntil, isOverdue, relativeDue } from '@/lib/helpers';
import type { ViewKey } from '@/lib/types';

export interface AiResult {
  text: string;
  actions?: AiAction[];
}

export interface AiAction {
  label: string;
  view: ViewKey;
}

interface Intent {
  category: string;
  subIntent?: string;
  dateRange?: { start: string; end: string; label: string };
  entity?: string;
  filters?: Record<string, string>;
}

const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTH_NAMES = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

function addDays(iso: string, n: number): string {
  const d = new Date(iso + 'T00:00:00');
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

function startOfWeek(): string {
  const d = new Date();
  const day = d.getDay();
  d.setDate(d.getDate() - day);
  return d.toISOString().slice(0, 10);
}

function endOfWeek(): string {
  return addDays(startOfWeek(), 6);
}

function startOfMonthISO(): string {
  return todayISO().slice(0, 7) + '-01';
}

function endOfMonthISO(): string {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).toISOString().slice(0, 10);
}

function parseDateRange(q: string): { start: string; end: string; label: string } | null {
  const today = todayISO();
  const sWeek = startOfWeek();
  const eWeek = endOfWeek();
  const sMonth = startOfMonthISO();
  const eMonth = endOfMonthISO();

  if (q.includes('today')) return { start: today, end: today, label: 'today' };
  if (q.includes('tomorrow')) return { start: addDays(today, 1), end: addDays(today, 1), label: 'tomorrow' };
  if (q.includes('this week') || q.includes('this week')) return { start: sWeek, end: eWeek, label: 'this week' };
  if (q.includes('next week')) return { start: addDays(sWeek, 7), end: addDays(eWeek, 7), label: 'next week' };
  if (q.includes('this month')) return { start: sMonth, end: eMonth, label: 'this month' };
  if (q.includes('last month')) {
    const d = new Date();
    const lmStart = new Date(d.getFullYear(), d.getMonth() - 1, 1).toISOString().slice(0, 10);
    const lmEnd = new Date(d.getFullYear(), d.getMonth(), 0).toISOString().slice(0, 10);
    return { start: lmStart, end: lmEnd, label: 'last month' };
  }
  if (q.includes('next month')) {
    const d = new Date();
    const nmStart = new Date(d.getFullYear(), d.getMonth() + 1, 1).toISOString().slice(0, 10);
    const nmEnd = new Date(d.getFullYear(), d.getMonth() + 2, 0).toISOString().slice(0, 10);
    return { start: nmStart, end: nmEnd, label: 'next month' };
  }
  if (q.includes('yesterday')) return { start: addDays(today, -1), end: addDays(today, -1), label: 'yesterday' };

  for (let i = 0; i < DAY_NAMES.length; i++) {
    if (q.includes(DAY_NAMES[i])) {
      const d = new Date();
      const diff = (i - d.getDay() + 7) % 7;
      const target = addDays(today, diff === 0 ? 7 : diff);
      return { start: target, end: target, label: DAY_NAMES[i] };
    }
  }

  for (let i = 0; i < MONTH_NAMES.length; i++) {
    if (q.includes(MONTH_NAMES[i])) {
      const d = new Date();
      const year = q.includes(String(d.getFullYear() + 1)) ? d.getFullYear() + 1 : d.getFullYear();
      const mStart = new Date(year, i, 1).toISOString().slice(0, 10);
      const mEnd = new Date(year, i + 1, 0).toISOString().slice(0, 10);
      return { start: mStart, end: mEnd, label: `${MONTH_NAMES[i]} ${year}` };
    }
  }

  const inDaysMatch = q.match(/in (\d+) days?/);
  if (inDaysMatch) {
    const n = parseInt(inDaysMatch[1], 10);
    const target = addDays(today, n);
    return { start: target, end: target, label: `in ${n} days` };
  }

  const dateMatch = q.match(/(\d{4}-\d{2}-\d{2})/);
  if (dateMatch) {
    return { start: dateMatch[1], end: dateMatch[1], label: fmtDate(dateMatch[1]) };
  }

  return null;
}

function detectIntent(q: string): Intent {
  // Event/calendar
  if (q.includes('event') || q.includes('calendar') || q.includes('schedule') || q.includes('appointment') || q.includes('meeting')) {
    const range = parseDateRange(q);
    if (q.includes('today') || q.includes('tomorrow') || q.includes('this week') || q.includes('next week') || q.includes('this month') || q.includes('next month') || range) {
      return { category: 'events', subIntent: 'range', dateRange: range ?? undefined };
    }
    if (q.includes('upcoming') || q.includes('coming') || q.includes('next')) {
      return { category: 'events', subIntent: 'upcoming' };
    }
    if (q.includes('past') || q.includes('previous') || q.includes('history')) {
      return { category: 'events', subIntent: 'past' };
    }
    return { category: 'events', subIntent: 'upcoming' };
  }

  // Tasks
  if (q.includes('task') || q.includes('to-do') || q.includes('todo') || q.includes('to do')) {
    const range = parseDateRange(q);
    if (q.includes('overdue') || q.includes('late')) return { category: 'tasks', subIntent: 'overdue' };
    if (q.includes('completed') || q.includes('done') || q.includes('finished')) return { category: 'tasks', subIntent: 'completed' };
    if (q.includes('high priority') || q.includes('urgent') || q.includes('important')) return { category: 'tasks', subIntent: 'highPriority' };
    if (q.includes('in progress') || q.includes('working on')) return { category: 'tasks', subIntent: 'inProgress' };
    if (q.includes('recurring') || q.includes('repeat')) return { category: 'tasks', subIntent: 'recurring' };
    if (range) return { category: 'tasks', subIntent: 'range', dateRange: range };
    if (q.includes('today') || q.includes('due')) return { category: 'tasks', subIntent: 'dueToday' };
    if (q.includes('upcoming') || q.includes('coming') || q.includes('soon')) return { category: 'tasks', subIntent: 'upcoming' };
    if (q.includes('create') || q.includes('add') || q.includes('new')) return { category: 'tasks', subIntent: 'create' };
    return { category: 'tasks', subIntent: 'all' };
  }

  // Goals
  if (q.includes('goal') || q.includes('target') || q.includes('milestone')) {
    if (q.includes('completed') || q.includes('done') || q.includes('achieved')) return { category: 'goals', subIntent: 'completed' };
    if (q.includes('on hold') || q.includes('paused')) return { category: 'goals', subIntent: 'onHold' };
    if (q.includes('progress') || q.includes('milestone')) return { category: 'goals', subIntent: 'progress' };
    return { category: 'goals', subIntent: 'active' };
  }

  // Expenses
  if (q.includes('expense') || q.includes('spend') || q.includes('spent') || q.includes('cost') || q.includes('money') || q.includes('budget') || q.includes('payment') || q.includes('transaction')) {
    const range = parseDateRange(q);
    if (q.includes('category') || q.includes('breakdown')) return { category: 'expenses', subIntent: 'breakdown', dateRange: range ?? undefined };
    if (q.includes('trend') || q.includes('compare') || q.includes('comparison')) return { category: 'expenses', subIntent: 'trend' };
    if (range) return { category: 'expenses', subIntent: 'range', dateRange: range };
    if (q.includes('last month')) return { category: 'expenses', subIntent: 'lastMonth' };
    return { category: 'expenses', subIntent: 'thisMonth' };
  }

  // Documents
  if (q.includes('document') || q.includes('insurance') || q.includes('license') || q.includes('passport') || q.includes('certificate') || q.includes('expir')) {
    if (q.includes('expir') || q.includes('renew') || q.includes('soon')) return { category: 'documents', subIntent: 'expiring' };
    if (q.includes('archived') || q.includes('old')) return { category: 'documents', subIntent: 'archived' };
    return { category: 'documents', subIntent: 'all' };
  }

  // Reminders
  if (q.includes('reminder') || q.includes('remind')) {
    const range = parseDateRange(q);
    if (q.includes('completed') || q.includes('done')) return { category: 'reminders', subIntent: 'completed' };
    if (range) return { category: 'reminders', subIntent: 'range', dateRange: range };
    return { category: 'reminders', subIntent: 'pending' };
  }

  // Notes
  if (q.includes('note') || q.includes('journal') || q.includes('idea')) {
    if (q.includes('archived')) return { category: 'notes', subIntent: 'archived' };
    if (q.includes('pinned') || q.includes('important')) return { category: 'notes', subIntent: 'pinned' };
    if (q.includes('tag')) return { category: 'notes', subIntent: 'tagged' };
    return { category: 'notes', subIntent: 'recent' };
  }

  // Memory
  if (q.includes('memory') || q.includes('remember') || q.includes('stored info')) {
    if (q.includes('archived')) return { category: 'memory', subIntent: 'archived' };
    if (q.includes('pinned')) return { category: 'memory', subIntent: 'pinned' };
    return { category: 'memory', subIntent: 'all' };
  }

  // Productivity / overview / dashboard
  if (q.includes('productivity') || q.includes('overview') || q.includes('dashboard') || q.includes('summar') || q.includes('how am i') || q.includes('progress') || q.includes('week in review') || q.includes('status')) {
    return { category: 'overview' };
  }

  // What's happening / what do I have
  if (q.includes('what') && (q.includes('happening') || q.includes('have') || q.includes('coming') || q.includes('going on'))) {
    return { category: 'whatsHappening' };
  }

  // Search across everything
  if (q.includes('search') || q.includes('find') || q.includes('where') || q.includes('look up')) {
    return { category: 'search', entity: q };
  }

  return { category: 'unknown' };
}

async function fetchTasks(filters?: Record<string, string>) {
  let query = supabase.from('tasks').select('*');
  if (filters?.status) query = query.eq('status', filters.status);
  if (filters?.priority) query = query.eq('priority', filters.priority);
  const { data, error } = await query.order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

async function fetchEvents() {
  const { data, error } = await supabase.from('events').select('*');
  if (error) throw error;
  return data ?? [];
}

async function fetchGoals() {
  const { data, error } = await supabase.from('goals').select('*');
  if (error) throw error;
  return data ?? [];
}

async function fetchExpenses() {
  const { data, error } = await supabase.from('expenses').select('*');
  if (error) throw error;
  return data ?? [];
}

async function fetchDocuments() {
  const { data, error } = await supabase.from('documents').select('*');
  if (error) throw error;
  return data ?? [];
}

async function fetchReminders() {
  const { data, error } = await supabase.from('reminders').select('*');
  if (error) throw error;
  return data ?? [];
}

async function fetchNotes() {
  const { data, error } = await supabase.from('notes').select('*');
  if (error) throw error;
  return data ?? [];
}

async function fetchMemory() {
  const { data, error } = await supabase.from('memory').select('*');
  if (error) throw error;
  return data ?? [];
}

function relativeDaysLabel(d: string | null): string {
  const days = daysUntil(d);
  if (days === null) return '';
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days === -1) return 'yesterday';
  if (days < 0) return `${Math.abs(days)} days ago`;
  return `in ${days} days`;
}

function summarizeExpensesByCurrency(expenses: any[]): Record<string, number> {
  const byCur: Record<string, number> = {};
  for (const e of expenses) byCur[e.currency] = (byCur[e.currency] ?? 0) + Number(e.amount);
  return byCur;
}

function summarizeExpensesByCategory(expenses: any[]): { category: string; total: number; byCur: Record<string, number> }[] {
  const byCat: Record<string, Record<string, number>> = {};
  for (const e of expenses) {
    const slot = byCat[e.category] ?? {};
    slot[e.currency] = (slot[e.currency] ?? 0) + Number(e.amount);
    byCat[e.category] = slot;
  }
  return Object.entries(byCat)
    .map(([category, curMap]) => ({
      category,
      total: Object.values(curMap).reduce((s, v) => s + v, 0),
      byCur: curMap,
    }))
    .sort((a, b) => b.total - a.total);
}

function moneyLabel(byCur: Record<string, number>): string {
  return Object.entries(byCur).map(([cur, amt]) => fmtMoney(amt, cur)).join(' + ');
}

async function handleEvents(intent: Intent): Promise<AiResult> {
  const events = await fetchEvents();

  if (intent.subIntent === 'past') {
    const past = events.filter((e) => e.event_date < todayISO()).sort((a, b) => b.event_date.localeCompare(a.event_date)).slice(0, 10);
    if (past.length === 0) return { text: "You have no past events recorded." };
    const lines = past.map((e) => `• ${fmtDate(e.event_date)}${e.start_time ? ` ${e.start_time}` : ''} — ${e.title}${e.description ? `: ${e.description.slice(0, 60)}` : ''}`);
    return { text: `Your recent past events:\n\n${lines.join('\n')}` };
  }

  if (intent.subIntent === 'range' && intent.dateRange) {
    const { start, end, label } = intent.dateRange;
    const inRange = events.filter((e) => e.event_date >= start && e.event_date <= end).sort((a, b) => a.event_date.localeCompare(b.event_date));
    if (inRange.length === 0) return { text: `You have no events scheduled for ${label}.` };
    const lines = inRange.map((e) => `• ${fmtDate(e.event_date)}${e.start_time ? ` at ${e.start_time}` : ''}${e.end_time ? `–${e.end_time}` : ''} — ${e.title}${e.description ? `\n   ${e.description.slice(0, 80)}` : ''}${e.recurring !== 'None' ? ` (recurring ${e.recurring.toLowerCase()})` : ''}`);
    return { text: `Events for ${label} (${inRange.length}):\n\n${lines.join('\n')}`, actions: [{ label: 'Open Calendar', view: 'calendar' }] };
  }

  // upcoming (default)
  const today = todayISO();
  const upcoming = events.filter((e) => e.event_date >= today).sort((a, b) => a.event_date.localeCompare(b.event_date)).slice(0, 15);
  if (upcoming.length === 0) return { text: "You have no upcoming events scheduled.", actions: [{ label: 'Add Event', view: 'calendar' }] };

  const lines = upcoming.map((e) => {
    const days = daysUntil(e.event_date);
    const when = days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : fmtDate(e.event_date);
    const time = e.start_time ? ` at ${e.start_time}${e.end_time ? `–${e.end_time}` : ''}` : '';
    const recurring = e.recurring !== 'None' ? ` [${e.recurring}]` : '';
    return `• ${when}${time} — ${e.title}${recurring}`;
  });
  return { text: `Your upcoming events (${upcoming.length}):\n\n${lines.join('\n')}`, actions: [{ label: 'Open Calendar', view: 'calendar' }] };
}

async function handleTasks(intent: Intent): Promise<AiResult> {
  const tasks = await fetchTasks();

  if (intent.subIntent === 'create') {
    return { text: "To create a new task, go to the Tasks section and click 'New Task'. You can set the title, description, due date, priority, status, category, and recurrence.\n\nTip: Use high priority for urgent items, and set a recurring schedule for things you do regularly.", actions: [{ label: 'Go to Tasks', view: 'tasks' }] };
  }

  if (intent.subIntent === 'overdue') {
    const overdue = tasks.filter((t) => t.status !== 'Completed' && isOverdue(t.due_date));
    if (overdue.length === 0) return { text: "No overdue tasks. You're all caught up!" };
    const lines = overdue.sort((a, b) => (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999')).map((t) => {
      const days = daysUntil(t.due_date)!;
      return `• ${t.title} — was due ${fmtDate(t.due_date)} (${Math.abs(days)} day${Math.abs(days) !== 1 ? 's' : ''} ago) [${t.priority}]`;
    });
    return { text: `You have ${overdue.length} overdue task${overdue.length > 1 ? 's' : ''}:\n\n${lines.join('\n')}`, actions: [{ label: 'Go to Tasks', view: 'tasks' }] };
  }

  if (intent.subIntent === 'completed') {
    const done = tasks.filter((t) => t.status === 'Completed');
    if (done.length === 0) return { text: "You haven't completed any tasks yet. Get started!" };
    const lines = done.slice(0, 10).map((t) => `• ${t.title}${t.completed_at ? ` — completed ${fmtDate(t.updated_at)}` : ''}`);
    return { text: `You've completed ${done.length} task${done.length > 1 ? 's' : ''}:\n\n${lines.join('\n')}`, actions: [{ label: 'Go to Tasks', view: 'tasks' }] };
  }

  if (intent.subIntent === 'highPriority') {
    const high = tasks.filter((t) => t.priority === 'High' && t.status !== 'Completed');
    if (high.length === 0) return { text: "No high-priority pending tasks. Everything's manageable!" };
    const lines = high.map((t) => `• ${t.title}${t.due_date ? ` — due ${fmtDate(t.due_date)}` : ''} [${t.status}]`);
    return { text: `You have ${high.length} high-priority task${high.length > 1 ? 's' : ''}:\n\n${lines.join('\n')}`, actions: [{ label: 'Go to Tasks', view: 'tasks' }] };
  }

  if (intent.subIntent === 'inProgress') {
    const ip = tasks.filter((t) => t.status === 'In Progress');
    if (ip.length === 0) return { text: "No tasks currently in progress." };
    const lines = ip.map((t) => `• ${t.title}${t.due_date ? ` — due ${fmtDate(t.due_date)}` : ''}`);
    return { text: `Tasks in progress (${ip.length}):\n\n${lines.join('\n')}`, actions: [{ label: 'Go to Tasks', view: 'tasks' }] };
  }

  if (intent.subIntent === 'recurring') {
    const rec = tasks.filter((t) => t.recurring !== 'None' && t.status !== 'Completed');
    if (rec.length === 0) return { text: "You have no recurring tasks set up." };
    const lines = rec.map((t) => `• ${t.title} [${t.recurring}]${t.due_date ? ` — next: ${fmtDate(t.due_date)}` : ''}`);
    return { text: `Your recurring tasks (${rec.length}):\n\n${lines.join('\n')}`, actions: [{ label: 'Go to Tasks', view: 'tasks' }] };
  }

  if (intent.subIntent === 'range' && intent.dateRange) {
    const { start, end, label } = intent.dateRange;
    const inRange = tasks.filter((t) => t.due_date && t.due_date >= start && t.due_date <= end && t.status !== 'Completed').sort((a, b) => (a.due_date ?? '').localeCompare(b.due_date ?? ''));
    if (inRange.length === 0) return { text: `No tasks due ${label}.` };
    const lines = inRange.map((t) => `• ${t.title} — ${fmtDate(t.due_date)} [${t.priority}, ${t.category}]`);
    return { text: `Tasks due ${label} (${inRange.length}):\n\n${lines.join('\n')}`, actions: [{ label: 'Go to Tasks', view: 'tasks' }] };
  }

  if (intent.subIntent === 'dueToday') {
    const today = todayISO();
    const due = tasks.filter((t) => t.due_date === today && t.status !== 'Completed');
    if (due.length === 0) return { text: "You have no tasks due today. Great job staying on top of things!" };
    const lines = due.map((t) => `• ${t.title}${t.due_time ? ` at ${t.due_time}` : ''} [${t.priority}]${t.status === 'In Progress' ? ' (in progress)' : ''}`);
    return { text: `You have ${due.length} task${due.length > 1 ? 's' : ''} due today:\n\n${lines.join('\n')}`, actions: [{ label: 'Go to Tasks', view: 'tasks' }] };
  }

  if (intent.subIntent === 'upcoming') {
    const today = todayISO();
    const upcoming = tasks.filter((t) => t.due_date && t.due_date >= today && t.status !== 'Completed').sort((a, b) => (a.due_date ?? '').localeCompare(b.due_date ?? '')).slice(0, 10);
    if (upcoming.length === 0) return { text: "No upcoming tasks with due dates." };
    const lines = upcoming.map((t) => `• ${t.title} — ${fmtDate(t.due_date)} (${relativeDaysLabel(t.due_date)}) [${t.priority}]`);
    return { text: `Upcoming tasks (${upcoming.length}):\n\n${lines.join('\n')}`, actions: [{ label: 'Go to Tasks', view: 'tasks' }] };
  }

  // all
  const pending = tasks.filter((t) => t.status !== 'Completed');
  const inProgress = tasks.filter((t) => t.status === 'In Progress');
  const completed = tasks.filter((t) => t.status === 'Completed');
  const overdue = pending.filter((t) => isOverdue(t.due_date));
  const highPri = pending.filter((t) => t.priority === 'High');

  let summary = `Here's your task overview:\n\n`;
  summary += `• Total: ${tasks.length}\n`;
  summary += `• Pending: ${pending.length}\n`;
  summary += `• In Progress: ${inProgress.length}\n`;
  summary += `• Completed: ${completed.length}\n`;
  if (overdue.length > 0) summary += `• Overdue: ${overdue.length}\n`;
  if (highPri.length > 0) summary += `• High Priority: ${highPri.length}\n`;

  if (overdue.length > 0) {
    summary += `\nNeeds attention:\n`;
    summary += overdue.slice(0, 5).map((t) => `• ${t.title} — overdue by ${Math.abs(daysUntil(t.due_date)!)} days`).join('\n');
  }
  return { text: summary, actions: [{ label: 'Go to Tasks', view: 'tasks' }] };
}

async function handleGoals(intent: Intent): Promise<AiResult> {
  const goals = await fetchGoals();

  if (intent.subIntent === 'completed') {
    const done = goals.filter((g) => g.status === 'Completed');
    if (done.length === 0) return { text: "You haven't completed any goals yet. Keep pushing!" };
    const lines = done.map((g) => `• ${g.title} — 100% complete${g.target_date ? ` (target was ${fmtDate(g.target_date)})` : ''}`);
    return { text: `Completed goals (${done.length}):\n\n${lines.join('\n')}`, actions: [{ label: 'Go to Goals', view: 'goals' }] };
  }

  if (intent.subIntent === 'onHold') {
    const held = goals.filter((g) => g.status === 'On Hold');
    if (held.length === 0) return { text: "You have no goals on hold." };
    const lines = held.map((g) => `• ${g.title} — ${g.progress}% complete${g.target_date ? ` (target: ${fmtDate(g.target_date)})` : ''}`);
    return { text: `Goals on hold (${held.length}):\n\n${lines.join('\n')}`, actions: [{ label: 'Go to Goals', view: 'goals' }] };
  }

  if (intent.subIntent === 'progress') {
    const active = goals.filter((g) => g.status === 'Active');
    if (active.length === 0) return { text: "You have no active goals to show progress for." };
    const lines = active.map((g) => {
      const bar = '█'.repeat(Math.round(g.progress / 10)) + '░'.repeat(10 - Math.round(g.progress / 10));
      const daysLeft = g.target_date ? daysUntil(g.target_date) : null;
      const dl = daysLeft !== null ? ` · ${daysLeft < 0 ? `${Math.abs(daysLeft)} days overdue` : `${daysLeft} days left`}` : '';
      return `• ${g.title}\n  [${bar}] ${g.progress}%${dl}`;
    });
    return { text: `Goal progress:\n\n${lines.join('\n')}`, actions: [{ label: 'Go to Goals', view: 'goals' }] };
  }

  // active
  const active = goals.filter((g) => g.status === 'Active');
  if (active.length === 0) return { text: "You don't have any active goals right now. Consider creating one!", actions: [{ label: 'Create Goal', view: 'goals' }] };
  const lines = active.map((g) => {
    const daysLeft = g.target_date ? daysUntil(g.target_date) : null;
    const dl = daysLeft !== null ? (daysLeft < 0 ? ` · ${Math.abs(daysLeft)} days overdue!` : ` · ${daysLeft} days left`) : '';
    return `• ${g.title} — ${g.progress}% complete${dl}`;
  });
  return { text: `You have ${active.length} active goal${active.length > 1 ? 's' : ''}:\n\n${lines.join('\n')}`, actions: [{ label: 'Go to Goals', view: 'goals' }] };
}

async function handleExpenses(intent: Intent): Promise<AiResult> {
  const expenses = await fetchExpenses();

  if (intent.subIntent === 'trend') {
    const thisMonth = expenses.filter((e) => e.expense_date >= startOfMonthISO());
    const lastMonthStart = new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1).toISOString().slice(0, 10);
    const lastMonthEnd = new Date(new Date().getFullYear(), new Date().getMonth(), 0).toISOString().slice(0, 10);
    const lastMonth = expenses.filter((e) => e.expense_date >= lastMonthStart && e.expense_date <= lastMonthEnd);

    const thisByCur = summarizeExpensesByCurrency(thisMonth);
    const lastByCur = summarizeExpensesByCurrency(lastMonth);

    let text = `Expense trend comparison:\n\n`;
    text += `This month: ${moneyLabel(thisByCur) || '—'} across ${thisMonth.length} transactions\n`;
    text += `Last month: ${moneyLabel(lastByCur) || '—'} across ${lastMonth.length} transactions\n`;

    const usdThis = thisByCur['USD'] ?? 0;
    const usdLast = lastByCur['USD'] ?? 0;
    if (usdLast > 0 && usdThis > 0) {
      const pct = Math.round(((usdThis - usdLast) / usdLast) * 100);
      text += `\n${pct > 0 ? '↑' : '↓'} ${Math.abs(pct)}% change from last month`;
    }

    const thisCats = summarizeExpensesByCategory(thisMonth).slice(0, 3);
    if (thisCats.length > 0) {
      text += `\n\nTop categories this month:\n`;
      text += thisCats.map((c) => `• ${c.category}: ${moneyLabel(c.byCur)}`).join('\n');
    }
    return { text, actions: [{ label: 'Go to Expenses', view: 'expenses' }] };
  }

  let filtered = expenses;
  let rangeLabel = 'this month';

  if (intent.subIntent === 'range' && intent.dateRange) {
    const { start, end, label } = intent.dateRange;
    filtered = expenses.filter((e) => e.expense_date >= start && e.expense_date <= end);
    rangeLabel = label;
  } else if (intent.subIntent === 'lastMonth') {
    const lmStart = new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1).toISOString().slice(0, 10);
    const lmEnd = new Date(new Date().getFullYear(), new Date().getMonth(), 0).toISOString().slice(0, 10);
    filtered = expenses.filter((e) => e.expense_date >= lmStart && e.expense_date <= lmEnd);
    rangeLabel = 'last month';
  } else {
    filtered = expenses.filter((e) => e.expense_date >= startOfMonthISO());
  }

  if (filtered.length === 0) return { text: `You haven't recorded any expenses for ${rangeLabel}.`, actions: [{ label: 'Add Expense', view: 'expenses' }] };

  const byCur = summarizeExpensesByCurrency(filtered);
  const totalLabel = moneyLabel(byCur);

  if (intent.subIntent === 'breakdown') {
    const cats = summarizeExpensesByCategory(filtered);
    let text = `Expense breakdown for ${rangeLabel}:\n\nTotal: ${totalLabel} across ${filtered.length} transactions\n\nBy category:\n`;
    text += cats.map((c, i) => {
      const pct = Math.round((c.total / filtered.reduce((s, e) => s + Number(e.amount), 0)) * 100);
      return `• ${c.category}: ${moneyLabel(c.byCur)} (${pct}%)`;
    }).join('\n');

    const methods: Record<string, number> = {};
    for (const e of filtered) methods[e.payment_method] = (methods[e.payment_method] ?? 0) + 1;
    text += `\n\nBy payment method:\n`;
    text += Object.entries(methods).sort((a, b) => b[1] - a[1]).map(([m, c]) => `• ${m}: ${c} transaction${c !== 1 ? 's' : ''}`).join('\n');

    return { text, actions: [{ label: 'Go to Expenses', view: 'expenses' }] };
  }

  const cats = summarizeExpensesByCategory(filtered).slice(0, 5);
  let text = `You've spent ${totalLabel} across ${filtered.length} transaction${filtered.length > 1 ? 's' : ''} ${rangeLabel}.\n\n`;
  text += `Top categories:\n`;
  text += cats.map((c) => `• ${c.category}: ${moneyLabel(c.byCur)}`).join('\n');

  const recent = [...filtered].sort((a, b) => b.expense_date.localeCompare(a.expense_date)).slice(0, 3);
  if (recent.length > 0) {
    text += `\n\nRecent transactions:\n`;
    text += recent.map((e) => `• ${fmtDate(e.expense_date)}: ${e.description || e.category} — ${fmtMoney(Number(e.amount), e.currency)}`).join('\n');
  }

  return { text, actions: [{ label: 'Go to Expenses', view: 'expenses' }] };
}

async function handleDocuments(intent: Intent): Promise<AiResult> {
  const docs = await fetchDocuments();

  if (intent.subIntent === 'expiring') {
    const active = docs.filter((d) => !d.archived);
    const expiring = active.filter((d) => {
      if (!d.expiry_date) return false;
      const days = daysUntil(d.expiry_date);
      return days !== null && days <= 60;
    }).sort((a, b) => (a.expiry_date ?? '9999').localeCompare(b.expiry_date ?? '9999'));

    if (expiring.length === 0) return { text: "None of your documents are expiring in the next 60 days." };

    const lines = expiring.map((d) => {
      const days = daysUntil(d.expiry_date)!;
      const status = days < 0 ? `EXPIRED ${Math.abs(days)} days ago` : days === 0 ? 'expires TODAY' : `expires in ${days} days`;
      return `• ${d.title} (${d.category}) — ${status}`;
    });
    const expired = expiring.filter((d) => daysUntil(d.expiry_date)! < 0);
    let text = `Documents needing attention (${expiring.length}):\n\n${lines.join('\n')}`;
    if (expired.length > 0) text += `\n\n⚠️ ${expired.length} document${expired.length > 1 ? 's' : ''} already expired!`;
    return { text, actions: [{ label: 'Go to Documents', view: 'documents' }] };
  }

  if (intent.subIntent === 'archived') {
    const archived = docs.filter((d) => d.archived);
    if (archived.length === 0) return { text: "You have no archived documents." };
    const lines = archived.map((d) => `• ${d.title} (${d.category})`);
    return { text: `Archived documents (${archived.length}):\n\n${lines.join('\n')}`, actions: [{ label: 'Go to Documents', view: 'documents' }] };
  }

  const active = docs.filter((d) => !d.archived);
  if (active.length === 0) return { text: "You don't have any documents stored.", actions: [{ label: 'Add Document', view: 'documents' }] };

  const byCat: Record<string, number> = {};
  for (const d of active) byCat[d.category] = (byCat[d.category] ?? 0) + 1;

  const lines = active.slice(0, 10).map((d) => {
    const exp = d.expiry_date ? (() => {
      const days = daysUntil(d.expiry_date);
      return days !== null && days <= 30 ? ` — ⚠️ expires ${fmtDate(d.expiry_date)}` : ` — expires ${fmtDate(d.expiry_date)}`;
    })() : '';
    return `• ${d.title} (${d.category})${exp}`;
  });

  let text = `You have ${active.length} active document${active.length > 1 ? 's' : ''}:\n\n${lines.join('\n')}`;
  text += `\n\nBy category: ${Object.entries(byCat).map(([c, n]) => `${c} (${n})`).join(', ')}`;
  return { text, actions: [{ label: 'Go to Documents', view: 'documents' }] };
}

async function handleReminders(intent: Intent): Promise<AiResult> {
  const reminders = await fetchReminders();

  if (intent.subIntent === 'completed') {
    const done = reminders.filter((r) => r.completed);
    if (done.length === 0) return { text: "You have no completed reminders." };
    const lines = done.slice(0, 10).map((r) => `• ${r.title} — ${fmtDate(r.reminder_date)}`);
    return { text: `Completed reminders (${done.length}):\n\n${lines.join('\n')}` };
  }

  if (intent.subIntent === 'range' && intent.dateRange) {
    const { start, end, label } = intent.dateRange;
    const inRange = reminders.filter((r) => !r.completed && r.reminder_date >= start && r.reminder_date <= end).sort((a, b) => a.reminder_date.localeCompare(b.reminder_date));
    if (inRange.length === 0) return { text: `No reminders for ${label}.` };
    const lines = inRange.map((r) => `• ${r.title} — ${fmtDate(r.reminder_date)}${r.reminder_time ? ` at ${r.reminder_time}` : ''}${r.recurring !== 'None' ? ` [${r.recurring}]` : ''}`);
    return { text: `Reminders for ${label} (${inRange.length}):\n\n${lines.join('\n')}`, actions: [{ label: 'Go to Reminders', view: 'reminders' }] };
  }

  const pending = reminders.filter((r) => !r.completed).sort((a, b) => a.reminder_date.localeCompare(b.reminder_date));
  if (pending.length === 0) return { text: "You have no pending reminders.", actions: [{ label: 'Add Reminder', view: 'reminders' }] };

  const overdue = pending.filter((r) => isOverdue(r.reminder_date));
  const todayRem = pending.filter((r) => r.reminder_date === todayISO());
  const upcoming = pending.filter((r) => r.reminder_date > todayISO());

  let text = '';
  if (overdue.length > 0) {
    text += `Overdue reminders (${overdue.length}):\n`;
    text += overdue.slice(0, 5).map((r) => `• ${r.title} — was ${fmtDate(r.reminder_date)}`).join('\n');
    text += '\n\n';
  }
  if (todayRem.length > 0) {
    text += `Today:\n`;
    text += todayRem.map((r) => `• ${r.title}${r.reminder_time ? ` at ${r.reminder_time}` : ''}`).join('\n');
    text += '\n\n';
  }
  if (upcoming.length > 0) {
    text += `Upcoming:\n`;
    text += upcoming.slice(0, 8).map((r) => `• ${r.title} — ${fmtDate(r.reminder_date)} (${relativeDaysLabel(r.reminder_date)})${r.reminder_time ? ` at ${r.reminder_time}` : ''}`).join('\n');
  }
  if (!text) text = "You have no pending reminders.";

  return { text: text.trim(), actions: [{ label: 'Go to Reminders', view: 'reminders' }] };
}

async function handleNotes(intent: Intent): Promise<AiResult> {
  const notes = await fetchNotes();

  if (intent.subIntent === 'archived') {
    const archived = notes.filter((n) => n.archived);
    if (archived.length === 0) return { text: "You have no archived notes." };
    const lines = archived.slice(0, 10).map((n) => `• ${n.title || 'Untitled'} (${n.category}) — updated ${fmtDate(n.updated_at)}`);
    return { text: `Archived notes (${archived.length}):\n\n${lines.join('\n')}`, actions: [{ label: 'Go to Notes', view: 'notes' }] };
  }

  if (intent.subIntent === 'pinned') {
    const pinned = notes.filter((n) => n.pinned && !n.archived);
    if (pinned.length === 0) return { text: "You have no pinned notes." };
    const lines = pinned.map((n) => `• ${n.title || 'Untitled'} (${n.category})\n  ${n.content.slice(0, 100)}`);
    return { text: `Pinned notes (${pinned.length}):\n\n${lines.join('\n')}`, actions: [{ label: 'Go to Notes', view: 'notes' }] };
  }

  if (intent.subIntent === 'tagged') {
    const active = notes.filter((n) => !n.archived && n.tags);
    if (active.length === 0) return { text: "You have no notes with tags." };
    const tagSet: Record<string, number> = {};
    for (const n of active) {
      for (const tag of n.tags.split(',').filter(Boolean)) {
        const t = tag.trim().toLowerCase();
        tagSet[t] = (tagSet[t] ?? 0) + 1;
      }
    }
    const topTags = Object.entries(tagSet).sort((a, b) => b[1] - a[1]).slice(0, 10);
    return { text: `Your note tags:\n\n${topTags.map(([t, c]) => `• #${t} (${c} note${c !== 1 ? 's' : ''})`).join('\n')}`, actions: [{ label: 'Go to Notes', view: 'notes' }] };
  }

  const active = notes.filter((n) => !n.archived).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  if (active.length === 0) return { text: "You don't have any notes yet.", actions: [{ label: 'Create Note', view: 'notes' }] };

  const lines = active.slice(0, 10).map((n) => {
    const tags = n.tags ? ` #${n.tags.split(',').filter(Boolean).map((tag: string) => tag.trim()).join(' #')}` : '';
    return `• ${n.title || 'Untitled'} (${n.category}) — updated ${fmtDate(n.updated_at)}${n.pinned ? ' [pinned]' : ''}${tags}`;
  });
  return { text: `Your recent notes (${active.length}):\n\n${lines.join('\n')}`, actions: [{ label: 'Go to Notes', view: 'notes' }] };
}

async function handleMemory(intent: Intent): Promise<AiResult> {
  const memories = await fetchMemory();

  if (intent.subIntent === 'archived') {
    const archived = memories.filter((m) => m.archived);
    if (archived.length === 0) return { text: "You have no archived memories." };
    const lines = archived.slice(0, 10).map((m) => `• ${m.title} (${m.category})`);
    return { text: `Archived memories (${archived.length}):\n\n${lines.join('\n')}`, actions: [{ label: 'Go to Memory', view: 'memory' }] };
  }

  if (intent.subIntent === 'pinned') {
    const pinned = memories.filter((m) => m.pinned && !m.archived);
    if (pinned.length === 0) return { text: "You have no pinned memories." };
    const lines = pinned.map((m) => `• ${m.title} (${m.category})\n  ${m.content.slice(0, 120)}`);
    return { text: `Pinned memories (${pinned.length}):\n\n${lines.join('\n')}`, actions: [{ label: 'Go to Memory', view: 'memory' }] };
  }

  const active = memories.filter((m) => !m.archived);
  if (active.length === 0) return { text: "You don't have any stored memories yet.", actions: [{ label: 'Add Memory', view: 'memory' }] };

  const byCat: Record<string, number> = {};
  for (const m of active) byCat[m.category] = (byCat[m.category] ?? 0) + 1;

  const lines = active.slice(0, 10).map((m) => `• ${m.title} (${m.category})${m.pinned ? ' [pinned]' : ''}`);
  let text = `You have ${active.length} stored memor${active.length > 1 ? 'ies' : 'y'}:\n\n${lines.join('\n')}`;
  text += `\n\nBy category: ${Object.entries(byCat).map(([c, n]) => `${c} (${n})`).join(', ')}`;
  return { text, actions: [{ label: 'Go to Memory', view: 'memory' }] };
}

async function handleOverview(): Promise<AiResult> {
  const [tasks, goals, events, expenses, reminders, documents] = await Promise.all([
    fetchTasks(),
    fetchGoals(),
    fetchEvents(),
    fetchExpenses(),
    fetchReminders(),
    fetchDocuments(),
  ]);

  const today = todayISO();
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.status === 'Completed').length;
  const pendingTasks = tasks.filter((t) => t.status === 'Pending').length;
  const inProgressTasks = tasks.filter((t) => t.status === 'In Progress').length;
  const overdueTasks = tasks.filter((t) => t.status !== 'Completed' && isOverdue(t.due_date));
  const tasksToday = tasks.filter((t) => t.due_date === today && t.status !== 'Completed');

  const activeGoals = goals.filter((g) => g.status === 'Active');
  const avgProgress = activeGoals.length > 0 ? Math.round(activeGoals.reduce((s, g) => s + g.progress, 0) / activeGoals.length) : 0;
  const goalsCompleted = goals.filter((g) => g.status === 'Completed').length;

  const upcomingEvents = events.filter((e) => e.event_date >= today).sort((a, b) => a.event_date.localeCompare(b.event_date));
  const eventsToday = upcomingEvents.filter((e) => e.event_date === today);

  const monthExpenses = expenses.filter((e) => e.expense_date >= startOfMonthISO());
  const spentByCur = summarizeExpensesByCurrency(monthExpenses);

  const pendingReminders = reminders.filter((r) => !r.completed);
  const overdueReminders = pendingReminders.filter((r) => isOverdue(r.reminder_date));

  const expiringDocs = documents.filter((d) => {
    if (!d.expiry_date || d.archived) return false;
    const days = daysUntil(d.expiry_date);
    return days !== null && days <= 30;
  });

  let text = `Here's your complete overview:\n\n`;

  text += `── Tasks ──\n`;
  text += `• ${completedTasks}/${totalTasks} completed (${totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0}%)`;
  text += ` · ${pendingTasks} pending · ${inProgressTasks} in progress\n`;
  if (overdueTasks.length > 0) text += `• ⚠️ ${overdueTasks.length} overdue\n`;
  if (tasksToday.length > 0) text += `• ${tasksToday.length} due today\n`;

  text += `\n── Goals ──\n`;
  text += `• ${activeGoals.length} active · ${goalsCompleted} completed\n`;
  if (activeGoals.length > 0) text += `• Average progress: ${avgProgress}%\n`;

  text += `\n── Events ──\n`;
  if (eventsToday.length > 0) {
    text += `• ${eventsToday.length} event${eventsToday.length > 1 ? 's' : ''} today:\n`;
    text += eventsToday.map((e) => `  - ${e.title}${e.start_time ? ` at ${e.start_time}` : ''}`).join('\n') + '\n';
  } else {
    text += `• No events today\n`;
  }
  if (upcomingEvents.length > 0) text += `• ${upcomingEvents.length} upcoming total\n`;

  text += `\n── Expenses ──\n`;
  text += `• ${moneyLabel(spentByCur) || '—'} this month across ${monthExpenses.length} transactions\n`;

  text += `\n── Reminders ──\n`;
  text += `• ${pendingReminders.length} pending`;
  if (overdueReminders.length > 0) text += ` · ⚠️ ${overdueReminders.length} overdue`;
  text += '\n';

  if (expiringDocs.length > 0) {
    text += `\n── Documents ──\n`;
    text += `• ⚠️ ${expiringDocs.length} document${expiringDocs.length > 1 ? 's' : ''} expiring soon\n`;
  }

  return { text: text.trim(), actions: [{ label: 'Dashboard', view: 'dashboard' }] };
}

async function handleWhatsHappening(): Promise<AiResult> {
  const [tasks, events, reminders] = await Promise.all([
    fetchTasks(),
    fetchEvents(),
    fetchReminders(),
  ]);

  const today = todayISO();
  const tomorrow = addDays(today, 1);
  const eow = endOfWeek();

  let text = `Here's what's happening:\n\n`;

  const eventsToday = events.filter((e) => e.event_date === today);
  const eventsTomorrow = events.filter((e) => e.event_date === tomorrow);
  const eventsWeek = events.filter((e) => e.event_date > today && e.event_date <= eow);

  if (eventsToday.length > 0) {
    text += `📅 Today's events:\n`;
    text += eventsToday.map((e) => `• ${e.title}${e.start_time ? ` at ${e.start_time}` : ''}`).join('\n') + '\n\n';
  }
  if (eventsTomorrow.length > 0) {
    text += `📅 Tomorrow:\n`;
    text += eventsTomorrow.map((e) => `• ${e.title}${e.start_time ? ` at ${e.start_time}` : ''}`).join('\n') + '\n\n';
  }
  if (eventsWeek.length > 0) {
    text += `📅 Later this week:\n`;
    text += eventsWeek.slice(0, 5).map((e) => `• ${fmtDate(e.event_date)} — ${e.title}`).join('\n') + '\n\n';
  }

  const tasksToday = tasks.filter((t) => t.due_date === today && t.status !== 'Completed');
  if (tasksToday.length > 0) {
    text += `✅ Tasks due today:\n`;
    text += tasksToday.map((t) => `• ${t.title} [${t.priority}]`).join('\n') + '\n\n';
  }

  const overdue = tasks.filter((t) => t.status !== 'Completed' && isOverdue(t.due_date));
  if (overdue.length > 0) {
    text += `⚠️ Overdue tasks (${overdue.length}):\n`;
    text += overdue.slice(0, 5).map((t) => `• ${t.title} — ${relativeDue(t.due_date)}`).join('\n') + '\n\n';
  }

  const remToday = reminders.filter((r) => !r.completed && r.reminder_date === today);
  if (remToday.length > 0) {
    text += `🔔 Reminders today:\n`;
    text += remToday.map((r) => `• ${r.title}${r.reminder_time ? ` at ${r.reminder_time}` : ''}`).join('\n') + '\n\n';
  }

  if (eventsToday.length === 0 && eventsTomorrow.length === 0 && eventsWeek.length === 0 && tasksToday.length === 0 && overdue.length === 0 && remToday.length === 0) {
    return { text: "Nothing urgent on your plate! You have no tasks due today, no events scheduled, and no reminders. Enjoy the breather — or use this time to plan ahead." };
  }

  return { text: text.trim() };
}

async function handleSearch(query: string): Promise<AiResult> {
  const searchTerm = query.replace(/^(search|find|where|look up|show me)\s*(for|about|is|are)?\s*/i, '').trim();
  if (!searchTerm) return { text: "What would you like me to search for? Try 'find budget' or 'search for meeting'." };

  const lower = searchTerm.toLowerCase();
  const results: string[] = [];

  const [tasks, events, goals, notes, expenses, reminders, memories, documents] = await Promise.all([
    fetchTasks(),
    fetchEvents(),
    fetchGoals(),
    fetchNotes(),
    fetchExpenses(),
    fetchReminders(),
    fetchMemory(),
    fetchDocuments(),
  ]);

  const taskMatches = tasks.filter((t) => t.title.toLowerCase().includes(lower) || t.description.toLowerCase().includes(lower) || t.category.toLowerCase().includes(lower));
  if (taskMatches.length > 0) {
    results.push(`Tasks (${taskMatches.length}):\n${taskMatches.slice(0, 5).map((t) => `• ${t.title} [${t.status}]${t.due_date ? ` — due ${fmtDate(t.due_date)}` : ''}`).join('\n')}`);
  }

  const eventMatches = events.filter((e) => e.title.toLowerCase().includes(lower) || e.description.toLowerCase().includes(lower));
  if (eventMatches.length > 0) {
    results.push(`Events (${eventMatches.length}):\n${eventMatches.slice(0, 5).map((e) => `• ${fmtDate(e.event_date)} — ${e.title}`).join('\n')}`);
  }

  const goalMatches = goals.filter((g) => g.title.toLowerCase().includes(lower) || g.description.toLowerCase().includes(lower));
  if (goalMatches.length > 0) {
    results.push(`Goals (${goalMatches.length}):\n${goalMatches.slice(0, 5).map((g) => `• ${g.title} — ${g.progress}% [${g.status}]`).join('\n')}`);
  }

  const noteMatches = notes.filter((n) => n.title.toLowerCase().includes(lower) || n.content.toLowerCase().includes(lower) || n.tags.toLowerCase().includes(lower));
  if (noteMatches.length > 0) {
    results.push(`Notes (${noteMatches.length}):\n${noteMatches.slice(0, 5).map((n) => `• ${n.title || 'Untitled'} (${n.category})`).join('\n')}`);
  }

  const expMatches = expenses.filter((e) => e.description.toLowerCase().includes(lower) || e.category.toLowerCase().includes(lower));
  if (expMatches.length > 0) {
    results.push(`Expenses (${expMatches.length}):\n${expMatches.slice(0, 5).map((e) => `• ${fmtDate(e.expense_date)}: ${e.description || e.category} — ${fmtMoney(Number(e.amount), e.currency)}`).join('\n')}`);
  }

  const remMatches = reminders.filter((r) => r.title.toLowerCase().includes(lower) || r.description.toLowerCase().includes(lower));
  if (remMatches.length > 0) {
    results.push(`Reminders (${remMatches.length}):\n${remMatches.slice(0, 5).map((r) => `• ${r.title} — ${fmtDate(r.reminder_date)}`).join('\n')}`);
  }

  const memMatches = memories.filter((m) => m.title.toLowerCase().includes(lower) || m.content.toLowerCase().includes(lower) || m.category.toLowerCase().includes(lower));
  if (memMatches.length > 0) {
    results.push(`Memories (${memMatches.length}):\n${memMatches.slice(0, 5).map((m) => `• ${m.title} (${m.category})`).join('\n')}`);
  }

  const docMatches = documents.filter((d) => d.title.toLowerCase().includes(lower) || d.category.toLowerCase().includes(lower) || d.tags.toLowerCase().includes(lower));
  if (docMatches.length > 0) {
    results.push(`Documents (${docMatches.length}):\n${docMatches.slice(0, 5).map((d) => `• ${d.title} (${d.category})`).join('\n')}`);
  }

  if (results.length === 0) return { text: `No results found for "${searchTerm}" across your tasks, events, goals, notes, expenses, reminders, memories, or documents.` };

  return { text: `Search results for "${searchTerm}":\n\n${results.join('\n\n')}` };
}

export async function processQuery(query: string): Promise<AiResult> {
  const q = query.toLowerCase().trim();

  if (q.match(/^(hi|hello|hey|greetings|good morning|good evening|good afternoon)/)) {
    return { text: "Hello! I'm your personal AI assistant. I can answer questions about your tasks, events, goals, expenses, documents, reminders, notes, and memories. I can also search across everything and give you a complete overview. What would you like to know?" };
  }

  if (q.includes('help') || q.includes('what can you do') || q.includes('what do you do')) {
    return { text: `I can help you with:\n\n📅 Events — "What events do I have this week?" or "What's on my calendar tomorrow?"\n✅ Tasks — "What tasks are due today?" or "Show me overdue tasks" or "What are my high priority tasks?"\n🎯 Goals — "Show my active goals" or "What's my goal progress?"\n💰 Expenses — "What did I spend this month?" or "Show expense breakdown" or "Compare expenses this month vs last"\n📄 Documents — "Are any documents expiring soon?"\n🔔 Reminders — "What reminders do I have?"\n📝 Notes — "Show my recent notes" or "What are my pinned notes?"\n🧠 Memory — "What have I stored in memory?"\n🔍 Search — "Find meeting" or "Search for budget"\n📊 Overview — "Give me an overview" or "What's happening?" or "Summarize my week"\n\nI understand natural language and dates like "today", "this week", "next month", "Monday", "October", etc.` };
  }

  if (q.includes('thank')) {
    return { text: "You're welcome! Let me know if you need anything else." };
  }

  const intent = detectIntent(q);

  switch (intent.category) {
    case 'events': return handleEvents(intent);
    case 'tasks': return handleTasks(intent);
    case 'goals': return handleGoals(intent);
    case 'expenses': return handleExpenses(intent);
    case 'documents': return handleDocuments(intent);
    case 'reminders': return handleReminders(intent);
    case 'notes': return handleNotes(intent);
    case 'memory': return handleMemory(intent);
    case 'overview': return handleOverview();
    case 'whatsHappening': return handleWhatsHappening();
    case 'search': return handleSearch(query);
    default:
      return { text: "I'm not sure how to help with that yet. I can answer questions about your tasks, events, goals, expenses, documents, reminders, notes, and memories. I can also search across everything — try 'find meeting' or 'what's happening this week?' Type 'help' to see everything I can do." };
  }
}
