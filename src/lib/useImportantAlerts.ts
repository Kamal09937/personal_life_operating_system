import { useEffect, useRef, useState, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import type { Task, EventItem, Reminder, DocumentItem } from '@/lib/types';
import { todayISO, isOverdue, daysUntil } from '@/lib/helpers';
import { useToast } from '@/components/Toast';
import { useAuth } from '@/lib/auth';

const FIRED_KEY = 'lifeos:fired_important_alerts';
const POLL_MS = 120_000;

export interface ImportantAlert {
  key: string;
  title: string;
  body: string;
  severity: 'critical' | 'warning' | 'info';
}

// Fired-keys are scoped per signed-in user so accounts sharing a browser
// don't suppress each other's alerts.
function firedKeyFor(userId: string | undefined): string {
  return userId ? `${FIRED_KEY}:${userId}` : FIRED_KEY;
}

function loadFired(key: string): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '{}');
  } catch {
    return {};
  }
}

function saveFired(key: string, map: Record<string, number>) {
  const now = Date.now();
  const pruned: Record<string, number> = {};
  for (const [k, v] of Object.entries(map)) {
    if (now - v < 86_400_000) pruned[k] = v;
  }
  localStorage.setItem(key, JSON.stringify(pruned));
}

function fmtRel(date: string): string {
  const days = daysUntil(date);
  if (days === null) return date;
  if (days === 0) return 'today';
  if (days === -1) return 'yesterday';
  if (days < 0) return `${Math.abs(days)} days ago`;
  return `in ${days} days`;
}

function collectAlerts(tasks: Task[], events: EventItem[], reminders: Reminder[], documents: DocumentItem[]): ImportantAlert[] {
  const today = todayISO();
  const alerts: ImportantAlert[] = [];

  for (const t of tasks) {
    if (t.status === 'Completed') continue;
    if (isOverdue(t.due_date)) {
      const days = Math.abs(daysUntil(t.due_date)!);
      alerts.push({ key: `task-overdue:${t.id}:${today}`, title: `Overdue task: ${t.title}`, body: `Was due ${days === 0 ? 'today' : `${days} day${days !== 1 ? 's' : ''} ago`} — priority ${t.priority}`, severity: t.priority === 'High' ? 'critical' : 'warning' });
    } else if (t.due_date === today && t.priority === 'High') {
      alerts.push({ key: `task-today:${t.id}:${today}`, title: `High-priority task due today: ${t.title}`, body: 'Due today — don\u2019t let it slip.', severity: 'critical' });
    } else if (t.due_date === today) {
      alerts.push({ key: `task-today:${t.id}:${today}`, title: `Task due today: ${t.title}`, body: `Priority ${t.priority}${t.due_time ? ` at ${t.due_time}` : ''}`, severity: 'info' });
    }
  }

  for (const e of events) {
    if (e.event_date === today) {
      alerts.push({ key: `event-today:${e.id}:${today}`, title: `Event today: ${e.title}`, body: `${e.start_time ? `Starts at ${e.start_time}` : 'All day'}${e.description ? ` — ${e.description.slice(0, 80)}` : ''}`, severity: e.start_time ? 'warning' : 'info' });
    }
  }

  for (const r of reminders) {
    if (r.completed) continue;
    if (isOverdue(r.reminder_date)) {
      alerts.push({ key: `reminder-overdue:${r.id}:${today}`, title: `Overdue reminder: ${r.title}`, body: `Was due ${fmtRel(r.reminder_date)}${r.priority === 'Critical' ? ' — CRITICAL' : ''}`, severity: r.priority === 'Critical' ? 'critical' : 'warning' });
    }
  }

  for (const d of documents) {
    if (d.archived || !d.expiry_date) continue;
    const days = daysUntil(d.expiry_date);
    if (days !== null && days < 0) {
      alerts.push({ key: `doc-expired:${d.id}:${today}`, title: `Expired document: ${d.title}`, body: `Expired ${Math.abs(days)} day${Math.abs(days) !== 1 ? 's' : ''} ago — renew it soon.`, severity: 'critical' });
    } else if (days !== null && days <= 7) {
      alerts.push({ key: `doc-expiring:${d.id}:${today}`, title: `Document expiring soon: ${d.title}`, body: `Expires ${days === 0 ? 'today' : `in ${days} day${days !== 1 ? 's' : ''}`}.`, severity: 'warning' });
    }
  }

  return alerts;
}

function playAlert(severity: ImportantAlert['severity']) {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const playTone = (freq: number, start: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, now + start);
      gain.gain.linearRampToValueAtTime(0.25, now + start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + start + duration);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + duration);
    };
    if (severity === 'critical') {
      playTone(880, 0, 0.15);
      playTone(880, 0.2, 0.15);
      playTone(1175, 0.4, 0.25);
    } else {
      playTone(880, 0, 0.18);
      playTone(1175, 0.22, 0.25);
    }
  } catch {
    /* ignore */
  }
}

export function useImportantAlerts(enabled: boolean) {
  const { user } = useAuth();
  const userId = user?.id;
  const firedKey = firedKeyFor(userId);
  const firedRef = useRef<Record<string, number>>(loadFired(firedKey));
  const toast = useToast();
  const [allAlerts, setAllAlerts] = useState<ImportantAlert[]>([]);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());

  useEffect(() => {
    firedRef.current = loadFired(firedKey);
  }, [firedKey]);

  const loadDismissals = useCallback(async () => {
    const { data, error } = await supabase.from('alert_dismissals').select('alert_key');
    if (!error && data) {
      setDismissed(new Set((data as { alert_key: string }[]).map((d) => d.alert_key)));
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    void loadDismissals();
  }, [enabled, loadDismissals]);

  const check = useCallback(async () => {
    if (!enabled) return;
    const today = todayISO();

    const [tasksRes, eventsRes, remindersRes, docsRes] = await Promise.all([
      supabase.from('tasks').select('*'),
      supabase.from('events').select('*').eq('event_date', today),
      supabase.from('reminders').select('*').eq('completed', false),
      supabase.from('documents').select('*').eq('archived', false),
    ]);

    const collected = collectAlerts(
      (tasksRes.data ?? []) as Task[],
      (eventsRes.data ?? []) as EventItem[],
      (remindersRes.data ?? []) as Reminder[],
      (docsRes.data ?? []) as DocumentItem[],
    );

    setAllAlerts(collected);

    const fired = firedRef.current;
    let anyFired = false;
    let hasCritical = false;
    for (const alert of collected) {
      if (fired[alert.key]) continue;
      fired[alert.key] = Date.now();
      anyFired = true;
      if (alert.severity === 'critical') hasCritical = true;

      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try {
          const n = new Notification(alert.title, { body: alert.body, tag: alert.key });
          n.onclick = () => { window.focus(); n.close(); };
        } catch {
          /* ignore */
        }
      }
    }
    if (anyFired) playAlert(hasCritical ? 'critical' : 'info');
    saveFired(firedKey, fired);
  }, [enabled, firedKey]);

  useEffect(() => {
    if (!enabled) return;
    void check();
    const interval = setInterval(() => { void check(); }, POLL_MS);
    return () => clearInterval(interval);
  }, [check]);

  const dismiss = useCallback(async (alert: ImportantAlert) => {
    setDismissed((prev) => {
      const next = new Set(prev);
      next.add(alert.key);
      return next;
    });
    const { error } = await supabase
      .from('alert_dismissals')
      .insert({ alert_key: alert.key });
    if (error && error.code !== '23505') {
      toast('error', 'Failed to save cleared alert.');
    }
  }, [toast]);

  const activeAlerts = allAlerts.filter((a) => !dismissed.has(a.key));

  return { alertCount: activeAlerts.length, alerts: activeAlerts, refresh: check, dismiss };
}
