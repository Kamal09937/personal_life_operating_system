# Project memory

## Product intent & audience

- Personal life-management app ("Personal Life OS") on Vite + React with Supabase backend (auth + CRUD via `useCrud` hook); entities: Notes, Tasks, Goals, Expenses, Memory, Documents, Reminders, Calendar events, AI chat messages
- Core promise: proactive alerting so "important" items are never missed (in-app alerts panel, desktop notifications, audio); alerts must be clearable, and clearing persists
- AI Assistant can save conversations; Global Search page exists — saved AI chats are not yet searchable from it
- Reminders support recurring schedules (daily/weekly) but completing one does not schedule the next occurrence
- User requested a full pre-modification audit (architecture, security, a11y, error handling, etc.) with a prioritized report; no functionality may be deleted, no mock data to hide breakage, no unnecessary rewrites

## Brand personality & voice

- Production-grade, feature-rich UI — not cookie-cutter
- Helpful, direct communication about feature behavior and limitations

## Visual design & UX direction

- Tailwind CSS; Lucide React icons (including logos); components under `src/components/`; `@/` alias maps to `src/`
- Notification permission banner sits between header and calendar grid
- Modal save buttons: "Saving..." loading state, disabled during async save, Cancel alongside; disabled until required fields valid (title for most, valid amount for expenses, title/content for notes/memory)
- Unified alerts panel: red-bordered, top-right, sorted by criticality, collapsible; per-alert green checkmark to clear, green clear-all at top, closing (X) clears all
- Sidebar: pulsing red badge on Dashboard + bell buttons; alerts visible from anywhere
- Urgency via color: red = critical/overdue/expired, amber = upcoming/expiring soon
- Calendar is day-grid based; drag-and-drop rescheduling identified as possible enhancement (not built)
- Accessibility is currently effectively absent: no ARIA/roles/accessible names; icon-only buttons, modal focus traps, and `aria-live` regions identified as needed work

## Decisions, constraints & rationale

- Architecture: ~24 source files (App shell, 18 views/components, 11 lib modules), one edge function, 9 migrations, 11 tables
- Security posture: RLS enabled on all tables with owner-scoped policies (security linter: zero findings), but all tables also grant full `anon` access — blocked by policies today, flagged for defense-in-depth revocation; no XSS/injection sinks (no innerHTML/eval)
- Reminder polling hook checks today's events every 30s with a 60s firing window; global `useAlerts` watcher re-checks every 2 min across Tasks (overdue), Events (today), Reminders (overdue), Documents (expired/expiring ≤7 days)
- New important items trigger desktop notification, audio chime (Web Audio API two-tone; urgent tone for critical — no audio files), and toast; clicking a notification focuses the app window
- Notifications/audio only fire while tab is open — accepted limitation; toast fallback when permission denied
- Alert dismissal persists per-user, per-day in DB; auth context gates the reminder/alert system
- Realtime sync: optimistic updates in `useCrud` (instant UI, rollback + error toast on failure) with Supabase realtime subscriptions; publication added via migration
- Documents are link-based (no real file uploads yet)

## Open questions & assumptions

- No background/push notifications when tab closed (assumed acceptable); 30s/2min polling granularity assumed acceptable — both challenged by audit finding 1
- Unknown if users need recurring events or cross-day reminders (checks are today-only)
- Auto-save after inline editing not implemented — manual save pattern; realtime handles cross-tab sync only
- Alert importance rules (priorities, 7-day document window) are heuristics; may need tuning
- Per-day dismissal chosen as the "seen" semantic
- Unresolved: which audit phases the user approves; older roadmap candidates (recurring roll-forward, missed-while-away summary, searchable AI chats, natural-language creation, recurring expenses, DnD calendar, weekly digest, budgets/category alerts, file attachments) remain pending