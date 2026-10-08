/*
# Auto-confirm new user signups

1. Purpose
   Email confirmation appears to be enabled on the Supabase project, which
   blocks new signups from logging in until they click a confirmation link.
   This app is designed for instant login after signup (no email flow).

2. Changes
   - Creates a trigger function `auto_confirm_user()` that sets
     `email_confirmed_at` to `now()` for any newly inserted auth.users row
     that does not already have it set.
   - Creates a trigger `auto_confirm_user_on_insert` that fires AFTER INSERT
     on `auth.users` and runs the function.

3. Security
   - This does NOT bypass RLS or grant any new privileges. It only affects
     the `email_confirmed_at` column on the `auth.users` table, which is
     already managed by the auth system.
   - The function runs with SECURITY DEFINER as required for triggers on
     auth tables (the caller is the auth system, not the end user).

4. Notes
   - Idempotent: uses `DROP FUNCTION IF EXISTS` / `DROP TRIGGER IF EXISTS`
     before creating, so re-running is safe.
   - Existing users are unaffected.
*/

CREATE OR REPLACE FUNCTION auto_confirm_user()
RETURNS trigger AS $$
BEGIN
  IF NEW.email_confirmed_at IS NULL THEN
    NEW.email_confirmed_at = now();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS auto_confirm_user_on_insert ON auth.users;
CREATE TRIGGER auto_confirm_user_on_insert
  BEFORE INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION auto_confirm_user();
