import { useRef, useState, useEffect } from 'react';
import { Bot, Send, Sparkles, User, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { fmtDate, fmtMoney, todayISO, daysUntil, isOverdue } from '@/lib/helpers';

interface ChatMsg {
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
}

const SUGGESTIONS = [
  'What tasks are due today?',
  'What are my upcoming events?',
  'Show my active goals',
  'What expenses did I make this month?',
  'What deadlines are coming up?',
  'Summarize my productivity this week',
];

export function AiAssistantView() {
  const [messages, setMessages] = useState<ChatMsg[]>([
    { role: 'assistant', content: "Hi! I'm your personal AI assistant. I can answer questions about your tasks, events, goals, expenses, documents, reminders, and notes. Try one of the suggestions below, or ask me anything.", timestamp: Date.now() },
  ]);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, thinking]);

  const send = async (text: string) => {
    const q = text.trim();
    if (!q || thinking) return;

    const userMsg: ChatMsg = { role: 'user', content: q, timestamp: Date.now() };
    setMessages((m) => [...m, userMsg]);
    setInput('');
    setThinking(true);

    try {
      const reply = await processQuery(q);
      setMessages((m) => [...m, { role: 'assistant', content: reply, timestamp: Date.now() }]);
    } catch {
      setMessages((m) => [...m, { role: 'assistant', content: 'Sorry, I ran into a problem processing your request. Please try again.', timestamp: Date.now() }]);
    } finally {
      setThinking(false);
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-3rem)] animate-fade-in">
      <div className="mb-4">
        <h1 className="text-2xl font-bold tracking-tight">AI Assistant</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Ask questions about your tasks, goals, expenses, and more</p>
      </div>

      <div className="card flex-1 flex flex-col overflow-hidden">
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.map((m, i) => (
            <div key={i} className={`flex gap-3 ${m.role === 'user' ? 'flex-row-reverse' : ''}`}>
              <div className={`flex-shrink-0 w-8 h-8 rounded-lg flex items-center justify-center ${m.role === 'user' ? 'bg-slate-200 dark:bg-slate-700' : 'bg-gradient-to-br from-sky-500 to-emerald-500'}`}>
                {m.role === 'user' ? <User size={16} className="text-slate-600 dark:text-slate-300" /> : <Bot size={16} className="text-white" />}
              </div>
              <div className={`max-w-[80%] rounded-2xl px-4 py-3 ${m.role === 'user' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>
                <p className="text-sm whitespace-pre-wrap leading-relaxed">{m.content}</p>
              </div>
            </div>
          ))}
          {thinking && (
            <div className="flex gap-3">
              <div className="flex-shrink-0 w-8 h-8 rounded-lg bg-gradient-to-br from-sky-500 to-emerald-500 flex items-center justify-center">
                <Bot size={16} className="text-white" />
              </div>
              <div className="bg-slate-100 dark:bg-slate-800 rounded-2xl px-4 py-3 flex items-center gap-2">
                <Loader2 size={14} className="animate-spin text-slate-400" />
                <span className="text-sm text-slate-400">Thinking...</span>
              </div>
            </div>
          )}
        </div>

        {messages.length <= 1 && (
          <div className="px-5 pb-3 flex flex-wrap gap-2">
            {SUGGESTIONS.map((s) => (
              <button key={s} onClick={() => send(s)} className="btn-secondary text-xs">
                <Sparkles size={12} /> {s}
              </button>
            ))}
          </div>
        )}

        <div className="border-t border-slate-200 dark:border-slate-800 p-4">
          <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="flex gap-2">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask me anything about your life OS..."
              className="input flex-1"
              disabled={thinking}
            />
            <button type="submit" disabled={thinking || !input.trim()} className="btn-primary">
              <Send size={16} />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

async function processQuery(query: string): Promise<string> {
  const q = query.toLowerCase();

  // Tasks due today
  if (q.includes('task') && (q.includes('today') || q.includes('due'))) {
    const { data } = await supabase.from('tasks').select('*').eq('due_date', todayISO()).neq('status', 'Completed');
    if (!data || data.length === 0) return "You have no tasks due today. Great job staying on top of things!";
    const lines = data.map((t) => `• ${t.title}${t.priority === 'High' ? ' (High priority)' : ''}${t.due_time ? ` at ${t.due_time}` : ''}`);
    return `You have ${data.length} task${data.length > 1 ? 's' : ''} due today:\n\n${lines.join('\n')}`;
  }

  // Overdue tasks
  if (q.includes('overdue') || (q.includes('task') && q.includes('late'))) {
    const { data } = await supabase.from('tasks').select('*').neq('status', 'Completed');
    const overdue = (data ?? []).filter((t) => isOverdue(t.due_date));
    if (overdue.length === 0) return "No overdue tasks. You're all caught up!";
    const lines = overdue.map((t) => `• ${t.title} — was due ${fmtDate(t.due_date)} (${Math.abs(daysUntil(t.due_date)!)} days ago)`);
    return `You have ${overdue.length} overdue task${overdue.length > 1 ? 's' : ''}:\n\n${lines.join('\n')}`;
  }

  // Upcoming events
  if (q.includes('event') || q.includes('calendar') || q.includes('upcoming')) {
    const { data } = await supabase.from('events').select('*').gte('event_date', todayISO()).order('event_date', { ascending: true }).limit(10);
    if (!data || data.length === 0) return "You have no upcoming events scheduled.";
    const lines = data.map((e) => `• ${fmtDate(e.event_date)}${e.start_time ? ` ${e.start_time}` : ''} — ${e.title}`);
    return `Your upcoming events:\n\n${lines.join('\n')}`;
  }

  // Active goals
  if (q.includes('goal')) {
    const { data } = await supabase.from('goals').select('*').eq('status', 'Active');
    if (!data || data.length === 0) return "You don't have any active goals right now. Consider creating one!";
    const lines = data.map((g) => `• ${g.title} — ${g.progress}% complete${g.target_date ? `, target: ${fmtDate(g.target_date)}` : ''}`);
    return `You have ${data.length} active goal${data.length > 1 ? 's' : ''}:\n\n${lines.join('\n')}`;
  }

  // Expenses this month
  if (q.includes('expense') || q.includes('spend') || q.includes('spent')) {
    const monthStart = todayISO().slice(0, 7) + '-01';
    const { data } = await supabase.from('expenses').select('*').gte('expense_date', monthStart).order('expense_date', { ascending: false });
    if (!data || data.length === 0) return "You haven't recorded any expenses this month.";
    const byCur: Record<string, number> = {};
    const byCat: Record<string, Record<string, number>> = {};
    for (const e of data) {
      byCur[e.currency] = (byCur[e.currency] ?? 0) + Number(e.amount);
      const slot = byCat[e.category] ?? {};
      slot[e.currency] = (slot[e.currency] ?? 0) + Number(e.amount);
      byCat[e.category] = slot;
    }
    const totalLabel = Object.entries(byCur).map(([cur, amt]) => fmtMoney(amt, cur)).join(' + ');
    const topCats = Object.entries(byCat)
      .map(([cat, curMap]) => ({ cat, total: Object.values(curMap).reduce((s, v) => s + v, 0) }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 3)
      .map((c) => {
        const curMap = byCat[c.cat];
        const label = Object.entries(curMap).map(([cur, amt]) => fmtMoney(amt, cur)).join(' + ');
        return `• ${c.cat}: ${label}`;
      });
    return `You've spent ${totalLabel} across ${data.length} transaction${data.length > 1 ? 's' : ''} this month.\n\nTop categories:\n${topCats.join('\n')}`;
  }

  // Deadlines coming up
  if (q.includes('deadline') || q.includes('coming up') || q.includes('due soon')) {
    const { data: tasks } = await supabase.from('tasks').select('*').neq('status', 'Completed').not('due_date', 'is', null).order('due_date', { ascending: true }).limit(5);
    const upcoming = (tasks ?? []).filter((t) => { const d = daysUntil(t.due_date); return d !== null && d >= 0 && d <= 14; });
    if (upcoming.length === 0) return "No deadlines coming up in the next two weeks.";
    const lines = upcoming.map((t) => `• ${t.title} — due ${fmtDate(t.due_date)} (${relativeDays(t.due_date)})`);
    return `Upcoming deadlines:\n\n${lines.join('\n')}`;
  }

  // Documents / expiry
  if (q.includes('document') || q.includes('insurance') || q.includes('license') || q.includes('passport') || q.includes('expir')) {
    const { data } = await supabase.from('documents').select('*').eq('archived', false);
    if (!data || data.length === 0) return "You don't have any documents stored.";
    const expiring = data.filter((d) => d.expiry_date && daysUntil(d.expiry_date) !== null && daysUntil(d.expiry_date)! <= 30);
    if (q.includes('expir') || q.includes('insurance') || q.includes('license') || q.includes('passport')) {
      if (expiring.length === 0) return "None of your documents are expiring soon.";
      const lines = expiring.map((d) => `• ${d.title} — ${daysUntil(d.expiry_date)! < 0 ? `expired ${Math.abs(daysUntil(d.expiry_date)!)} days ago` : `expires in ${daysUntil(d.expiry_date)} days (${fmtDate(d.expiry_date)})`}`);
      return `Documents needing attention:\n\n${lines.join('\n')}`;
    }
    const lines = data.slice(0, 8).map((d) => `• ${d.title} (${d.category})${d.expiry_date ? ` — expires ${fmtDate(d.expiry_date)}` : ''}`);
    return `You have ${data.length} document${data.length > 1 ? 's' : ''} stored:\n\n${lines.join('\n')}`;
  }

  // Reminders
  if (q.includes('reminder')) {
    const { data } = await supabase.from('reminders').select('*').eq('completed', false).order('reminder_date', { ascending: true }).limit(10);
    if (!data || data.length === 0) return "You have no pending reminders.";
    const lines = data.map((r) => `• ${r.title} — ${fmtDate(r.reminder_date)}${r.reminder_time ? ` at ${r.reminder_time}` : ''}`);
    return `Your pending reminders:\n\n${lines.join('\n')}`;
  }

  // Notes summary
  if (q.includes('note') || q.includes('summar')) {
    const { data } = await supabase.from('notes').select('*').eq('archived', false).order('updated_at', { ascending: false }).limit(10);
    if (!data || data.length === 0) return "You don't have any notes yet.";
    const lines = data.map((n) => `• ${n.title || 'Untitled'} (${n.category}) — updated ${fmtDate(n.updated_at)}`);
    return `Here are your recent notes:\n\n${lines.join('\n')}`;
  }

  // Productivity summary
  if (q.includes('productivity') || q.includes('week') || q.includes('progress') || q.includes('summary')) {
    const { data: tasks } = await supabase.from('tasks').select('*');
    const { data: goals } = await supabase.from('goals').select('*');
    const { data: expenses } = await supabase.from('expenses').select('*');
    const monthStart = todayISO().slice(0, 7) + '-01';
    const monthExpenses = (expenses ?? []).filter((e) => e.expense_date >= monthStart);
    const totalTasks = tasks?.length ?? 0;
    const completed = (tasks ?? []).filter((t) => t.status === 'Completed').length;
    const activeGoals = (goals ?? []).filter((g) => g.status === 'Active').length;
    const avgProgress = activeGoals > 0 ? Math.round((goals ?? []).filter((g) => g.status === 'Active').reduce((s, g) => s + g.progress, 0) / activeGoals) : 0;
    const spentByCur: Record<string, number> = {};
    for (const e of monthExpenses) spentByCur[e.currency] = (spentByCur[e.currency] ?? 0) + Number(e.amount);
    const spentLabel = Object.entries(spentByCur).map(([cur, amt]) => fmtMoney(amt, cur)).join(' + ');
    return `Here's your productivity overview:\n\n• Tasks: ${completed} of ${totalTasks} completed (${totalTasks > 0 ? Math.round((completed / totalTasks) * 100) : 0}%)\n• Active goals: ${activeGoals} (avg ${avgProgress}% progress)\n• Spending this month: ${spentLabel} across ${monthExpenses.length} transactions`;
  }

  // Create task
  if ((q.includes('create') || q.includes('add') || q.includes('remind')) && q.includes('task')) {
    return "I can help you create tasks! To create a task, go to the Tasks section and click 'New Task'. You can set the title, due date, priority, and category there.\n\nTip: For reminders about document expiry, add a reminder in the Reminders section linked to the expiry date.";
  }

  // Greetings
  if (q.match(/^(hi|hello|hey|greetings)/)) {
    return "Hello! I'm here to help you manage your personal life OS. You can ask me about your tasks, events, goals, expenses, documents, reminders, or notes. What would you like to know?";
  }

  // Help
  if (q.includes('help') || q.includes('what can you do')) {
    return "I can answer questions about your Life OS data. Try asking:\n\n• \"What tasks are due today?\"\n• \"What are my upcoming events?\"\n• \"Show my active goals\"\n• \"What expenses did I make this month?\"\n• \"What deadlines are coming up?\"\n• \"Are any documents expiring soon?\"\n• \"Summarize my productivity this week\"";
  }

  return "I'm not sure how to help with that yet. Try asking about your tasks, events, goals, expenses, documents, reminders, or notes. Type 'help' to see what I can do.";
}

function relativeDays(d: string | null): string {
  const days = daysUntil(d);
  if (days === null) return '';
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  return `in ${days} days`;
}
