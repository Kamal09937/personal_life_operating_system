# Project memory

## Product intent & audience

- Calendar/event management app with reminder notifications; users expect persistence of all event changes and active reminders for upcoming events
- Built on Vite + React with Supabase backend (auth + CRUD)
- Multiple entity types: Notes, Tasks, Goals, Expenses, Memory, Documents, Reminders, Calendar events
- Users want proactive alerting for "important" items, both in-app and as desktop notifications; alerts must be clearable (clicking/seeing one clears its mark)

## Brand personality & voice

- Production-grade, feature-rich UI — not cookie-cutter
- Helpful, direct communication about feature behavior and limitations

## Visual design & UX direction

- Tailwind CSS; Lucide React icons (including banners/logos); components under `src/components/`; `@/` alias maps to `src/`
- Calendar view has a notification permission prompt banner between header and calendar grid
- Modal save buttons show loading state ("Saving..."), disable (+ Cancel) during async save; disabled until required fields are filled (title for most forms, valid amount for expenses, title/content for notes/memory)
- Unified alerts panel: red-bordered panel in top-right, lists important items sorted by criticality, collapsible/dismissible
- Sidebar shows pulsing red badge counter on Dashboard button plus bell button; alerts visible from anywhere in app
- Urgency conveyed via color (red = critical/overdue/expired, amber = upcoming/expiring soon)
- Alert rows clear individually via a green checkmark on hover; green "clear all" checkmark at panel top; closing the panel (X) also clears all

## Decisions, constraints & rationale

- Event CRUD persists to Supabase via `useCrud` hook
- Unified save pattern across all forms: awaited `onSave`, saving state, buttons disabled to prevent double-click races; success toast via `useCrud`
- Reminder system: polling hook checks today's events every 30s; fires notifications at `reminder_time` (if set) and at event start
- Browser notifications need explicit permission via in-app banner; toast fallback when unavailable/denied
- Audio alert via Web Audio API (two-tone; distinct urgent tone for critical alerts) — no audio files; requires prior user gesture (assumed satisfied by permission interaction)
- Notifications + audio only fire while app tab is open — accepted limitation
- Auth context gates reminder/alert system (runs only while signed in); alerts are per-user
- **Global important-item alerts (`useAlerts` watcher):** re-checks every 2 minutes across Tasks (overdue — red for high priority, due-today), Events (today), Reminders (overdue, extra urgency for critical), Documents (expired red, expiring ≤7 days amber)
- New important item triggers: desktop notification (if permitted), audio chime (urgent tone for critical), and toast
- **Clearable alerts:** `useAlerts` supports dismissing individual alerts and clear-all; dismissal persists to the database so a cleared alert stays cleared across refreshes/reopens; dismissals are per-day, so still-outstanding items resurface the next day
- Clicking a desktop notification focuses/brings the app window to the foreground
- **Realtime sync:** `useCrud` uses optimistic updates (instant UI, rollback on failure) with Supabase realtime subscriptions on all tables (notes, tasks, events, goals, milestones, documents, expenses, reminders, memories); publication added via migration
- Optimistic pattern: insert prepends, update patches in place, delete removes immediately; failed writes revert with error toast
- Intermittent preview→DB proxy errors are transient network hiccups; app's rollback/error handling recovers gracefully — no code change needed

## Open questions & assumptions

- No background/push notifications when tab closed (assumed acceptable)
- 30s reminder polling may miss exact-second timing; 2-min alert polling delays awareness of newly important items slightly — assumed acceptable
- Unknown if users need recurring events or cross-day reminders (alerts/reminders currently check today's items only)
- Auto-save after inline editing not implemented — manual save button pattern; realtime handles cross-tab sync only
- Alert importance rules (priorities, 7-day document window) are heuristic; may need tuning based on user feedback
- Per-day alert dismissal chosen as the "seen" semantic (rather than permanent dismissal) — assumed to match user expectation of "cleared when seen"