# Project memory

## Product intent & audience

- Calendar/event management app with reminder notifications
- Users expect persistence of all event changes (create/edit/delete) and active reminders for upcoming events
- Built on Vite + React with Supabase backend (auth + CRUD)

## Brand personality & voice

- Production-grade, feature-rich UI — not cookie-cutter
- Helpful, direct communication about feature behavior and limitations

## Visual design & UX direction

- Tailwind CSS for styling; Lucide React for icons (including UI elements like banner icons)
- Components organized under `src/components/`; path alias `@/` maps to `src/`
- Calendar view includes a permission prompt banner between header and calendar grid for enabling browser notifications
- Toast-based fallback notifications when browser notifications aren't available/permitted
- Modal save button shows loading state ("Saving...") and disables while async save in progress; disabled until required fields (title) are entered

## Decisions, constraints & rationale

- Event CRUD persists to Supabase via `useCrud` hook
- Reminder system implemented as a polling hook checking today's events every 30 seconds
- Fires notifications at `reminder_time` (if set) and again at event start time
- Browser notifications require explicit user permission via in-app banner ("Enable" button)
- Audio alert plays alongside browser notification — two-tone sound using Web Audio API (no audio files needed)
- Notifications + audio only fire while app tab is open — known limitation
- `reminder_time` field on events controls early notification timing
- Auth context gates reminder system (runs while signed in)
- Form save flow: `onSave` must be properly awaited; modal closes only after save completes; button disabled during save to prevent double-click race conditions

## Open questions & assumptions

- No background/push notifications when tab is closed (assumed acceptable for current scope)
- Polling interval (30s) may miss exact-second timing; assumed acceptable
- Unknown if users need recurring event support or cross-day reminders (currently only checks today's events)
- Web Audio API requires user interaction gesture before first playback in some browsers (assumed acceptable since notification permission implies prior interaction)