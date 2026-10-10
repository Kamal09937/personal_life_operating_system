import { useRef, useState, useEffect } from 'react';
import { Bot, Send, Sparkles, User, Loader2, ArrowRight, Calendar, CheckSquare, Target, Wallet, FileText, Bell, StickyNote, Brain, LayoutDashboard } from 'lucide-react';
import { processQuery, type AiResult, type AiAction } from '@/lib/aiEngine';
import type { ViewKey } from '@/lib/types';

interface ChatMsg {
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  actions?: AiAction[];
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

interface AiAssistantViewProps {
  onNavigate?: (view: ViewKey) => void;
}

export function AiAssistantView({ onNavigate }: AiAssistantViewProps) {
  const [messages, setMessages] = useState<ChatMsg[]>([
    { role: 'assistant', content: "Hi! I'm your personal AI assistant. I can answer questions about your tasks, events, goals, expenses, documents, reminders, notes, and memories. I understand natural language and dates — try \"What events do I have this week?\" or \"Show me overdue tasks\". What would you like to know?", timestamp: Date.now() },
  ]);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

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
      const result: AiResult = await processQuery(q);
      setMessages((m) => [...m, { role: 'assistant', content: result.text, timestamp: Date.now(), actions: result.actions }]);
    } catch {
      setMessages((m) => [...m, { role: 'assistant', content: 'Sorry, I ran into a problem processing your request. Please try again.', timestamp: Date.now() }]);
    } finally {
      setThinking(false);
      setTimeout(() => inputRef.current?.focus(), 100);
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
      </div>

      <div className="card flex-1 flex flex-col overflow-hidden">
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.map((m, i) => (
            <div key={i} className={`flex gap-3 ${m.role === 'user' ? 'flex-row-reverse' : ''} animate-fade-in`}>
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
        </div>

        {messages.length <= 1 && (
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
    </div>
  );
}
