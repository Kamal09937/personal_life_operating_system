/*
# Create alert_dismissals table for cleared important-item alerts

Lets users clear ("mark as seen") important alerts. A dismissed alert no
longer counts toward the sidebar badge or appears in the alerts panel.

1. New Tables
- `alert_dismissals`
  - `id` (uuid, primary key)
  - `user_id` (uuid, not null, defaults to the authenticated user)
  - `alert_key` (text, not null; stable identifier of the dismissed alert, e.g. "task-overdue:<id>:<date>")
  - `created_at` (timestamptz, default now())
  - UNIQUE (user_id, alert_key) so re-dismissing is idempotent

2. Security
- Enable RLS on `alert_dismissals`.
- Grant SELECT, INSERT, DELETE to `authenticated` only (app requires sign-in).
- Owner-scoped policies: users can only see/insert/delete their own dismissals.

3. Notes
- Alert keys embed the alert's date, so a dismissed alert stays cleared for
  that day; the same item resurfaces on later days if still outstanding.
*/

CREATE TABLE IF NOT EXISTS alert_dismissals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  alert_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, alert_key)
);

ALTER TABLE alert_dismissals ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, DELETE ON alert_dismissals TO authenticated;

DROP POLICY IF EXISTS "select_own_alert_dismissals" ON alert_dismissals;
CREATE POLICY "select_own_alert_dismissals" ON alert_dismissals FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_alert_dismissals" ON alert_dismissals;
CREATE POLICY "insert_own_alert_dismissals" ON alert_dismissals FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_alert_dismissals" ON alert_dismissals;
CREATE POLICY "delete_own_alert_dismissals" ON alert_dismissals FOR DELETE
TO authenticated USING (auth.uid() = user_id);
