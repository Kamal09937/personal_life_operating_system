/*
# Enable Realtime on All Tables

Adds all application tables to the Supabase realtime publication so that
the frontend can subscribe to INSERT / UPDATE / DELETE events and update
the UI instantly without manual refresh.

## Changes
- Adds the following tables to the `supabase_realtime` publication:
  notes, tasks, events, goals, milestones, documents, expenses,
  reminders, memories
- No schema changes, no data changes, no policy changes.
- Safe to re-run (DROP first, then ADD).
*/

DO $$
BEGIN
  -- Drop tables from publication if present (ignore if not)
  BEGIN
    ALTER PUBLICATION supabase_realtime DROP TABLE notes, tasks, events, goals, milestones, documents, expenses, reminders, memories;
  EXCEPTION WHEN OTHERS THEN NULL;
  END;

  -- Add all tables to the realtime publication
  ALTER PUBLICATION supabase_realtime ADD TABLE notes;
  ALTER PUBLICATION supabase_realtime ADD TABLE tasks;
  ALTER PUBLICATION supabase_realtime ADD TABLE events;
  ALTER PUBLICATION supabase_realtime ADD TABLE goals;
  ALTER PUBLICATION supabase_realtime ADD TABLE milestones;
  ALTER PUBLICATION supabase_realtime ADD TABLE documents;
  ALTER PUBLICATION supabase_realtime ADD TABLE expenses;
  ALTER PUBLICATION supabase_realtime ADD TABLE reminders;
  ALTER PUBLICATION supabase_realtime ADD TABLE memories;
END $$;
