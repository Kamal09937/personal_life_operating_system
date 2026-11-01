import { useEffect, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import type { EventItem } from '@/lib/types';

const FIRED_KEY = 'lifeos:fired_reminders';
const POLL_MS = 30_000;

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

function fireNotification(event: EventItem, when: 'now' | 'soon') {
  const body = when === 'now'
    ? `Starting now${event.start_time ? ` at ${event.start_time}` : ''}`
    : `Coming up${event.start_time ? ` at ${event.start_time}` : ''}`;
  const fullBody = event.description ? `${body} — ${event.description}` : body;

  if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
    try {
      new Notification(event.title, { body: fullBody, tag: event.id });
    } catch {
      /* ignore */
    }
  }
}

export function useEventReminders(enabled: boolean) {
  const firedRef = useRef<Record<string, number>>(loadFired());

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;

    const check = async () => {
      const today = new Date().toISOString().slice(0, 10);
      const { data } = await supabase
        .from('events')
        .select('*')
        .eq('event_date', today)
        .order('start_time', { ascending: true });

      if (cancelled || !data) return;

      const now = new Date();
      const nowMinutes = now.getHours() * 60 + now.getMinutes();
      const fired = firedRef.current;

      for (const event of data as EventItem[]) {
        const reminder = event.reminder_time;
        const start = event.start_time;

        if (reminder) {
          const [rh, rm] = reminder.split(':').map(Number);
          const reminderMinutes = rh * 60 + rm;
          const diff = nowMinutes - reminderMinutes;
          if (diff >= 0 && diff < 1) {
            const key = `${event.id}:${today}:reminder`;
            if (!fired[key]) {
              fired[key] = Date.now();
              fireNotification(event, 'soon');
            }
          }
        }

        if (start) {
          const [sh, sm] = start.split(':').map(Number);
          const startMinutes = sh * 60 + sm;
          const diff = nowMinutes - startMinutes;
          if (diff >= 0 && diff < 1) {
            const key = `${event.id}:${today}:start`;
            if (!fired[key]) {
              fired[key] = Date.now();
              fireNotification(event, 'now');
            }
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
  }, [enabled]);
}
