# Project memory

## Product intent & audience

- Personal life-management app on Vite + React with Supabase backend (auth + CRUD via `useCrud` hook); entities: Notes, Tasks, Goals, Expenses, Memory, Documents, Reminders, Calendar events
- Proactive alerting for "important" items (in-app alerts panel, desktop notifications, audio); alerts must be clearable, and clearing persists
- App also includes an AI Assistant that can save conversations and a Global Search page; saved AI chats are currently not searchable from Global Search
- Reminders support recurring schedules (daily/weekly) but completing one does not yet schedule the next occurrence

## Brand personality & voice

- Production-grade, feature-rich UI — not cookie-cutter
- Helpful, direct communication about feature behavior and limitations

## Visual design & UX direction

- Tailwind CSS; Lucide React icons (including banners/logos); components under `src/components/`; `@/` alias maps to `src/`
- Notification permission banner sits between header and calendar grid
- Modal save buttons: "Saving..." loading state, disabled during async save, Cancel alongside; disabled until required fields valid (title for most, valid amount for expenses, title/content for notes/memory)
- Unified alerts panel: red-bordered, top-right, sorted by criticality, collapsible; per-alert green checkmark to clear, green clear-all at top, closing (X) clears all
- Sidebar: pulsing red badge on Dashboard button + bell button; alerts visible from anywhere
- Urgency via color: red = critical/overdue/expired, amber = upcoming/expiring soon
- Calendar is day-grid based; drag-and-drop rescheduling identified as a possible enhancement (not built)

## Decisions, constraints & rationale

- Reminder polling hook checks today's events every 30s; fires at `reminder_time` and event start. Global `useAlerts` watcher re-checks every 2 minutes across Tasks (overdue), Events (today), Reminders (overdue), Documents (expired/expiring ≤7 days)
- New important items trigger desktop notification, audio chime (Web Audio API two-tone; urgent tone for critical — no audio files), and toast; clicking a notification focuses the app window. Audio assumed safe due to prior permission-banner gesture
- Notifications/audio only fire while tab is open — accepted limitation; toast fallback when permission denied
- Alert dismissal persists per-user, per-day (items resurface next day); auth context gates the reminder/alert system
- Realtime sync: optimistic updates in `useCrud` (instant UI, rollback + error toast on failure) with Supabase realtime subscriptions on all tables; publication added via migration
- Intermittent preview→DB proxy errors are transient; rollback/error handling recovers gracefully — no code change needed
- Documents are link-based (no real file uploads yet)
- Improvement roadmap proposed to user (pending decision): recommended starting with recurring-reminder roll-forward and a "missed while away" alerts summary; other candidates: searchable AI chat history, natural-language item creation via AI Assistant, recurring expenses, drag-and-drop calendar rescheduling, weekly digest, expense budgets with category alerts, file attachments for documents

## Open questions & assumptions

- No background/push notifications when tab closed (assumed acceptable)
- 30s/2min polling timing granularity assumed acceptable
- Unknown if users need recurring events or cross-day reminders (checks are today-only)
- Auto-save after inline editing not implemented — manual save pattern; realtime handles cross-tab sync only
- Alert importance rules (priorities, 7-day document window) are heuristics; may need tuning
- Per-day dismissal chosen as the "seen" semantic
- Which roadmap improvements the user wants implemented is unresolved; recurring roll-forward + missed-alerts summary recommended first