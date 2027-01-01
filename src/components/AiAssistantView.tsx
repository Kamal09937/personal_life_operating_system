import { useRef, useState, useEffect, useCallback } from 'react';
import { Bot, Send, Sparkles, User, Loader2, ArrowRight, Calendar, CheckSquare, Target, Wallet, FileText, Bell, StickyNote, Brain, LayoutDashboard, Trash2, Eraser } from 'lucide-react';
import { processQuery, type AiResult, type AiAction } from '@/lib/aiEngine';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/components/Toast';
import { Modal } from '@/components/Modal';
import type { ViewKey } from '@/lib/types';

interface ChatMsg {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  actions?: AiAction[];
}

interface DbChatMsg {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  actions: AiAction[] | null;
  created_at: string;
}

const SUGGESTIONS = [
  { icon: LayoutDashboard, text: "What's happening today?" },
  { icon: Calendar, text: 'What events do I have this week?' },
  { icon: CheckSquare, text: 'What tasks are due today?' },
  { icon: CheckSquare, text: 'Show me overdue tasks' },
  { icon: Target, text: 'Show my active goals' },
  { icon: Wallet, text: 'What did I spend this month?' },
  { icon: Wallet, text: 'Compare expenses this month vs last' },
  { icon: FileText, text: 'Are any documents expiring soon?' },
  { icon: Bell, text: 'What reminders do I have?' },
  { icon: StickyNote, text: 'Show my pinned notes' },
  { icon: Brain, text: 'What have I stored in memory?' },
  { icon: Sparkles, text: 'Give me a full overview' },
];

const QUICK_ACTIONS = [
  { icon: LayoutDashboard, text: "What's happening?", color: 'text-sky-500' },
  { icon: Calendar, text: 'Today\'s events', color: 'text-emerald-500' },
  { icon: CheckSquare, text: 'Overdue tasks', color: 'text-red-500' },
  { icon: Wallet, text: 'Monthly spending', color: 'text-amber-500' },
  { icon: Target, text: 'Goal progress', color: 'text-violet-500' },
  { icon: FileText, text: 'Expiring docs', color: 'text-orange-500' },
];

const GREETING = "Hi! I'm your personal AI assistant. I can answer questions about your tasks, events, goals, expenses, documents, reminders, notes, and memories. I understand natural language and dates — try \"What events do I have this week?\" or \"Show me overdue tasks\". What would you like to know?";

interface AiAssistantViewProps {
  onNavigate?: (view: ViewKey) => void;
}

export function AiAssistantView({ onNavigate }: AiAssistantViewProps) {
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [loading, setLoading] = useState(true);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [clearAllOpen, setClearAllOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const toast = useToast();

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, thinking]);

  const loadMessages = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('ai_messages')
      .select('*')
      .order('created_at', { ascending: true });
    if (error) {
      toast('error', 'Failed to load chat history.');
    } else {
      const rows = (data ?? []) as DbChatMsg[];
      setMessages(rows.length === 0
        ? [{ id: 'greeting', role: 'assistant', content: GREETING, timestamp: Date.now() }]
        : rows.map((r) => ({ id: r.id, role: r.role, content: r.content, timestamp: new Date(r.created_at).getTime(), actions: r.actions ?? undefined })));
    }
    setLoading(false);
  }, [toast]);

  useEffect(() => { void loadMessages(); }, [loadMessages]);

  const saveMessage = async (msg: Omit<ChatMsg, 'id' | 'timestamp'>): Promise<string | null> => {
    const { data, error } = await supabase
      .from('ai_messages')
      .insert({ role: msg.role, content: msg.content, actions: msg.actions ?? null })
      .select('id')
      .maybeSingle();
    if (error || !data) {
      toast('error', 'Failed to save message. It may disappear on refresh.');
      return null;
    }
    return data.id;
  };

  const send = async (text: string) => {
    const q = text.trim();
    if (!q || thinking) return;

    const userMsg: ChatMsg = { id: `tmp-u-${Date.now()}`, role: 'user', content: q, timestamp: Date.now() };
    setMessages((m) => [...m, userMsg]);
    setInput('');
    setThinking(true);

    try {
      const result: AiResult = await processQuery(q);
      const assistantMsg: ChatMsg = { id: `tmp-a-${Date.now()}`, role: 'assistant', content: result.text, timestamp: Date.now(), actions: result.actions };
      setMessages((m) => [...m, assistantMsg]);
      // Persist sequentially so created_at order matches conversation order on reload
      const userSaved = await saveMessage({ role: 'user', content: q });
      const assistantSaved = await saveMessage({ role: 'assistant', content: result.text, actions: result.actions });
      // Swap temp ids for real db ids so delete/clear behaves correctly
      setMessages((m) => m.map((x) => {
        if (userSaved && x.id === userMsg.id) return { ...x, id: userSaved };
        if (assistantSaved && x.id === assistantMsg.id) return { ...x, id: assistantSaved };
        return x;
      }));
    } catch {
      const errMsg: ChatMsg = { id: `tmp-e-${Date.now()}`, role: 'assistant', content: 'Sorry, I ran into a problem processing your request. Please try again.', timestamp: Date.now() };
      setMessages((m) => [...m, errMsg]);
    } finally {
      setThinking(false);
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  };

  const deleteMessage = async (id: string) => {
    if (id.startsWith('tmp-')) {
      // Not yet persisted (or greeting) — remove locally only
      setMessages((m) => m.filter((x) => x.id !== id));
      return;
    }
    const prev = messages;
    setMessages((m) => m.filter((x) => x.id !== id));
    const { error } = await supabase.from('ai_messages').delete().eq('id', id);
    if (error) {
      setMessages(prev);
      toast('error', 'Failed to delete message.');
    } else {
      toast('success', 'Message deleted.');
    }
  };

  const clearAll = async () => {
    setClearing(true);
    const { error } = await supabase.from('ai_messages').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    setClearing(false);
    if (error) {
      toast('error', 'Failed to clear chat history.');
    } else {
      setMessages([{ id: 'greeting', role: 'assistant', content: GREETING, timestamp: Date.now() }]);
      setClearAllOpen(false);
      toast('success', 'Chat history cleared.');
    }
  };

  const handleAction = (action: AiAction) => {
    if (onNavigate) onNavigate(action.view);
  };

  return (
    <div className="flex flex-col h-[calc(100vh-3rem)] animate-fade-in">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            AI Assistant
            <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full bg-gradient-to-r from-sky-500/10 to-emerald-500/10 text-sky-600 dark:text-sky-400">
              <Sparkles size={11} /> Advanced
            </span>
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Ask about your tasks, events, goals, expenses, documents, reminders, notes & memories</p>
        </div>
        {messages.length > 1 && (
          <button onClick={() => setClearAllOpen(true)} className="btn-secondary flex items-center gap-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20">
            <Eraser size={14} /> Clear All
          </button>
        )}
      </div>

      <div className="card flex-1 flex flex-col overflow-hidden">
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-5 space-y-4">
          {loading ? (
            <div className="flex items-center justify-center py-12 text-slate-400 gap-2">
              <Loader2 size={16} className="animate-spin" /> Loading chat...
            </div>
          ) : (
            <>
            {messages.map((m) => (
              <div key={m.id} className={`flex gap-3 group ${m.role === 'user' ? 'flex-row-reverse' : ''} animate-fade-in`}>
                <div className={`flex-shrink-0 w-8 h-8 rounded-lg flex items-center justify-center ${m.role === 'user' ? 'bg-slate-200 dark:bg-slate-700' : 'bg-gradient-to-br from-sky-500 to-emerald-500'}`}>
                  {m.role === 'user' ? <User size={16} className="text-slate-600 dark:text-slate-300" /> : <Bot size={16} className="text-white" />}
                </div>
                <div className={`max-w-[80%] ${m.role === 'user' ? '' : 'w-full max-w-[85%]'}`}>
                  <div className={`rounded-2xl px-4 py-3 ${m.role === 'user' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>
                    <p className="text-sm whitespace-pre-wrap leading-relaxed">{m.content}</p>
                  </div>
                  {m.actions && m.actions.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-2">
                      {m.actions.map((a, j) => (
                        <button
                          key={j}
                          onClick={() => handleAction(a)}
                          className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 hover:border-sky-400 dark:hover:border-sky-500 hover:text-sky-600 dark:hover:text-sky-400 transition-colors"
                        >
                          {a.label} <ArrowRight size={12} />
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="flex justify-end mt-1">
                    <button
                      onClick={() => deleteMessage(m.id)}
                      title="Delete message"
                      className="p-1 rounded opacity-0 group-hover:opacity-100 hover:bg-red-50 dark:hover:bg-red-900/20 transition-opacity"
                    >
                      <Trash2 size={13} className="text-red-400" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
            {thinking && (
              <div className="flex gap-3 animate-fade-in">
                <div className="flex-shrink-0 w-8 h-8 rounded-lg bg-gradient-to-br from-sky-500 to-emerald-500 flex items-center justify-center">
                  <Bot size={16} className="text-white" />
                </div>
                <div className="bg-slate-100 dark:bg-slate-800 rounded-2xl px-4 py-3 flex items-center gap-2">
                  <Loader2 size={14} className="animate-spin text-slate-400" />
                  <span className="text-sm text-slate-400">Analyzing your data...</span>
                </div>
              </div>
            )}
            </>
          )}
        </div>

        {messages.length <= 1 && !loading && (
          <div className="px-5 pb-3 space-y-3">
            <div className="flex flex-wrap gap-2">
              {QUICK_ACTIONS.map((a) => {
                const Icon = a.icon;
                return (
                  <button
                    key={a.text}
                    onClick={() => send(a.text)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg bg-white dark:bg-slate-700/50 border border-slate-200 dark:border-slate-600 hover:border-slate-300 dark:hover:border-slate-500 transition-all hover:scale-[1.02]"
                  >
                    <Icon size={13} className={a.color} /> {a.text}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => {
                const Icon = s.icon;
                return (
                  <button
                    key={s.text}
                    onClick={() => send(s.text)}
                    className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/50 transition-colors"
                  >
                    <Icon size={12} className="text-slate-400" /> {s.text}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="border-t border-slate-200 dark:border-slate-800 p-4">
          <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="flex gap-2">
            <input
              ref={inputRef}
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

      {clearAllOpen && (
        <Modal open onClose={() => setClearAllOpen(false)} title="Clear Chat History" size="sm">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            This will permanently delete all saved messages in this conversation. This cannot be undone.
          </p>
          <div className="flex justify-end gap-2 pt-4">
            <button className="btn-secondary" onClick={() => setClearAllOpen(false)} disabled={clearing}>Cancel</button>
            <button className="btn-primary bg-red-500 hover:bg-red-600" onClick={clearAll} disabled={clearing}>
              {clearing ? 'Clearing...' : 'Delete Everything'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
