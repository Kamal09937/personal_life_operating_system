import { useEffect, useRef, useState, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import type { Task, EventItem, Reminder, DocumentItem } from '@/lib/types';
import { todayISO, isOverdue, daysUntil } from '@/lib/helpers';
import { useToast } from '@/components/Toast';

const FIRED_KEY = 'lifeos:fired_important_alerts';
const POLL_MS = 120_000;

export interface ImportantAlert {
  key: string;
  title: string;
  body: string;
  severity: 'critical' | 'warning' | 'info';
}

function loadFired(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(FIRED_KEY) ?? '{}');
  } catch {
    return {};
  }
}

function saveFired(map: Record<string, number>) {
  const now = Date.now();
  const pruned: Record<string, number> = {};
  for (const [k, v] of Object.entries(map)) {
    if (now - v < 86_400_000) pruned[k] = v;
  }
  localStorage.setItem(FIRED_KEY, JSON.stringify(pruned));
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
      alerts.push({ key: `reminder-overdue:${r.id}:${today}`, title: `Overdue reminder: ${r.title}`, body: `Was due ${fmtRel(r.reminder_date)}${r.priority === 'Critical' ? ' — CRITICAL' : ''}`, severity: r.priority === 'Critical' ? 'critical' : 'warning' });    }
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
  const firedRef = useRef<Record<string, number>>(loadFired());
  const toast = useToast();
  const [alertCount, setAlertCount] = useState(0);
  const [alerts, setAlerts] = useState<ImportantAlert[]>([]);

  const check = useCallback(async () => {
    if (!enabled) return;
    const today = todayISO();

    const [tasksRes, eventsRes, remindersRes, docsRes] = await Promise.all([
      supabase.from('tasks').select('*'),
      supabase.from('events').select('*').eq('event_date', today),
      supabase.from('reminders').select('*').eq('completed', false),
      supabase.from('documents').select('*').eq('archived', false),
    ]);

    const all = collectAlerts(
      (tasksRes.data ?? []) as Task[],
      (eventsRes.data ?? []) as EventItem[],
      (remindersRes.data ?? []) as Reminder[],
      (docsRes.data ?? []) as DocumentItem[],
    );

    setAlerts(all);
    setAlertCount(all.length);

    const fired = firedRef.current;
    let soundPlayed = false;
    for (const alert of all) {
      if (fired[alert.key]) continue;
      fired[alert.key] = Date.now();
      soundPlayed = true;

      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try {
          new Notification(alert.title, { body: alert.body, tag: alert.key });
        } catch {
          /* ignore */
        }
      }
      toast(alert.severity === 'critical' ? 'error' : 'info', `${alert.title} — ${alert.body}`);
    }
    if (soundPlayed) playAlert(all.some((a) => a.severity === 'critical' && !fired[a.key]) ? 'critical' : 'info');
    saveFired(fired);
  }, [enabled, toast]);

  useEffect(() => {
    if (!enabled) return;
    void check();
    const interval = setInterval(() => { void check(); }, POLL_MS);
    return () => clearInterval(interval);
  }, [check]);

  return { alertCount, alerts, refresh: check };
}
