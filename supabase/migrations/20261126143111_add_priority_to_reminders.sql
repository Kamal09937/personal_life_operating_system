/*
# Add priority column to reminders table

Adds a `priority` column to the `reminders` table so reminders can be
classified as Low, Medium, High, or Critical. This enables smart
notification prioritization and critical-information highlighting.

## Changes
- New column: `reminders.priority` (text, default 'Medium', CHECK constraint
  restricting to 'Low', 'Medium', 'High', 'Critical').
- No data loss: existing rows get 'Medium' as the default.

## Security
- No policy changes. Existing RLS policies on `reminders` still apply.
*/

ALTER TABLE reminders
  ADD COLUMN IF NOT EXISTS priority text NOT NULL DEFAULT 'Medium'
  CHECK (priority IN ('Low','Medium','High','Critical'));
