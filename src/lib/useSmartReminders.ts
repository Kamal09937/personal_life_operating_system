import { useEffect, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import type { Reminder, ReminderPriority } from '@/lib/types';
import { useToast } from '@/components/Toast';

const FIRED_KEY = 'lifeos:fired_smart_reminders';
const POLL_MS = 30_000;

// Keywords that indicate urgency / important detail / action needed
const CRITICAL_KEYWORDS = [
  'deadline', 'urgent', 'asap', 'important', 'critical', 'action required',
  'pay', 'bill', 'renew', 'expire', 'submit', 'apply', 'confirm', 'cancel',
  'appointment', 'interview', 'exam', 'meeting', 'deadline', 'due',
  'overdue', 'final', 'last chance', 'reminder', 'don\'t forget', 'must',
];

const ACTION_KEYWORDS = [
  'call', 'email', 'send', 'submit', 'pay', 'book', 'schedule', 'confirm',
  'renew', 'cancel', 'register', 'apply', 'sign', 'review', 'approve',
  'complete', 'finish', 'reply', 'respond', 'update', 'remind',
];

type ReminderUrgency = 'critical' | 'high' | 'normal';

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

function classifyUrgency(reminder: Reminder): ReminderUrgency {
  const text = `${reminder.title} ${reminder.description}`.toLowerCase();

  if (reminder.priority === 'Critical') return 'critical';
  if (CRITICAL_KEYWORDS.some((kw) => text.includes(kw))) return 'critical';
  if (reminder.priority === 'High') return 'high';
  return 'normal';
}

function hasActionKeywords(reminder: Reminder): boolean {
  const text = `${reminder.title} ${reminder.description}`.toLowerCase();
  return ACTION_KEYWORDS.some((kw) => text.includes(kw));
}

function playAlertSound(urgency: ReminderUrgency) {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playTone = (freq: number, start: number, duration: number, vol = 0.3) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = urgency === 'critical' ? 'square' : 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, now + start);
      gain.gain.linearRampToValueAtTime(vol, now + start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + start + duration);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + duration);
    };

    if (urgency === 'critical') {
      // Three urgent tones
      playTone(880, 0, 0.15, 0.35);
      playTone(880, 0.2, 0.15, 0.35);
      playTone(1175, 0.4, 0.25, 0.35);
    } else {
      // Standard two-tone
      playTone(880, 0, 0.18);
      playTone(1175, 0.22, 0.25);
    }
  } catch {
    /* ignore */
  }
}

function fireNotification(reminder: Reminder, urgency: ReminderUrgency, toastFn: (type: 'success' | 'error' | 'info', message: string) => void) {
  const urgencyLabel = urgency === 'critical' ? 'CRITICAL' : urgency === 'high' ? 'High Priority' : '';
  const hasAction = hasActionKeywords(reminder);
  const timeLabel = reminder.reminder_time ? ` at ${reminder.reminder_time}` : '';

  const parts: string[] = [];
  if (urgencyLabel) parts.push(urgencyLabel);
  parts.push(reminder.description || reminder.title);
  if (hasAction) parts.push('— Action needed');
  const body = parts.join(' ');

  playAlertSound(urgency);

  if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
    try {
      new Notification(reminder.title, { body, tag: `reminder-${reminder.id}` });
    } catch {
      /* ignore */
    }
  }

  // Always show toast as a fallback / additional alert
  const toastType = urgency === 'critical' ? 'error' : 'info';
  const prefix = urgency === 'critical' ? 'Critical reminder' : urgency === 'high' ? 'High-priority reminder' : 'Reminder';
  toastFn(toastType, `${prefix}: ${reminder.title}${timeLabel}${hasAction ? ' — action needed' : ''}`);
}

export function useSmartReminders(enabled: boolean) {
  const firedRef = useRef<Record<string, number>>(loadFired());
  const toast = useToast();

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;

    const check = async () => {
      const today = new Date().toISOString().slice(0, 10);
      const { data } = await supabase
        .from('reminders')
        .select('*')
        .eq('reminder_date', today)
        .eq('completed', false);

      if (cancelled || !data) return;

      const now = new Date();
      const nowMinutes = now.getHours() * 60 + now.getMinutes();
      const fired = firedRef.current;

      for (const reminder of data as Reminder[]) {
        const time = reminder.reminder_time;
        if (!time) {
          // No specific time — fire once for due-today reminders (on first check of the day)
          const key = `${reminder.id}:${today}`;
          if (!fired[key]) {
            fired[key] = Date.now();
            const urgency = classifyUrgency(reminder);
            fireNotification(reminder, urgency, toast);
          }
          continue;
        }

        const [h, m] = time.split(':').map(Number);
        const reminderMinutes = h * 60 + m;
        const diff = nowMinutes - reminderMinutes;

        if (diff >= 0 && diff < 1) {
          const key = `${reminder.id}:${today}:timed`;
          if (!fired[key]) {
            fired[key] = Date.now();
            const urgency = classifyUrgency(reminder);
            fireNotification(reminder, urgency, toast);
          }
        }
      }

      saveFired(fired);
    };

    void check();
    const interval = setInterval(check, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [enabled, toast]);
}

export { classifyUrgency, hasActionKeywords, CRITICAL_KEYWORDS, ACTION_KEYWORDS };
export type { ReminderUrgency };
