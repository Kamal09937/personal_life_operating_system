import { useEffect, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import type { EventItem } from '@/lib/types';
import { useAuth } from '@/lib/auth';

const FIRED_KEY = 'lifeos:fired_reminders';
const POLL_MS = 30_000;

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
  localStorage.setItem(firedKey, JSON.stringify(pruned));
}

function playAlertSound() {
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
      gain.gain.linearRampToValueAtTime(0.3, now + start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + start + duration);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + duration);
    };

    playTone(880, 0, 0.18);
    playTone(1175, 0.22, 0.25);
  } catch {
    /* ignore */
  }
}

function fireNotification(event: EventItem, when: 'now' | 'soon') {
  const body = when === 'now'
    ? `Starting now${event.start_time ? ` at ${event.start_time}` : ''}`
    : `Coming up${event.start_time ? ` at ${event.start_time}` : ''}`;
  const fullBody = event.description ? `${body} — ${event.description}` : body;

  playAlertSound();

  if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
    try {
      new Notification(event.title, { body: fullBody, tag: event.id });
    } catch {
      /* ignore */
    }
  }
}

export function useEventReminders(enabled: boolean) {
  const { user } = useAuth();
  const userId = user?.id;
  const firedKey = firedKeyFor(userId);
  const firedRef = useRef<Record<string, number>>(loadFired(firedKey));

  useEffect(() => {
    firedRef.current = loadFired(firedKey);
  }, [firedKey]);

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
          // Window must exceed the poll interval: background tabs throttle
          // timers to ~1/min, so a 1-minute window misses and never re-fires
          if (diff >= 0 && diff < POLL_MS / 1000) {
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
          if (diff >= 0 && diff < POLL_MS / 1000) {
            const key = `${event.id}:${today}:start`;
            if (!fired[key]) {
              fired[key] = Date.now();
              fireNotification(event, 'now');
            }
          }
        }
      }

      saveFired(firedKey, fired);
    };

    void check();
    const interval = setInterval(check, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [enabled, firedKey]);
}
