/*
# Fix security findings on database functions

1. Purpose
   Fixes four security advisor findings:
   - Function `public.auto_confirm_user` has a mutable search_path
   - Function `public.touch_updated_at` has a mutable search_path
   - `public.auto_confirm_user()` can be executed by `anon` via REST RPC
   - `public.auto_confirm_user()` can be executed by `authenticated` via REST RPC

2. Changes
   - Recreate both functions with `SET search_path = pg_catalog, public` so
     the search_path is locked at function level and cannot be hijacked
     by a malicious schema on the caller's search path.
   - REVOKE EXECUTE on both functions FROM `anon`, `authenticated`, and
     `public`. These are trigger functions — they are invoked by the
     database trigger system, not by client RPC calls, so removing
     direct execute grants does not break any application functionality.
     The trigger still fires because trigger execution uses the
     function's own privileges, not the caller's.

3. Security
   - Prevents search_path injection (schema confusion) attacks.
   - Prevents any client (anon or authenticated) from calling these
     functions directly via /rest/v1/rpc/.

4. Notes
   - Idempotent: uses DROP FUNCTION IF EXISTS / CREATE OR REPLACE and
     REVOKE, all safe to re-run.
   - No data is modified or deleted.
*/

-- Fix auto_confirm_user: lock search_path and revoke execute grants
DROP FUNCTION IF EXISTS public.auto_confirm_user() CASCADE;
CREATE OR REPLACE FUNCTION public.auto_confirm_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NEW.email_confirmed_at IS NULL THEN
    NEW.email_confirmed_at = now();
  END IF;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.auto_confirm_user() FROM anon;
REVOKE EXECUTE ON FUNCTION public.auto_confirm_user() FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.auto_confirm_user() FROM public;

-- Re-link the trigger (DROP CASCADE above removed it)
DROP TRIGGER IF EXISTS auto_confirm_user_on_insert ON auth.users;
CREATE TRIGGER auto_confirm_user_on_insert
  BEFORE INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.auto_confirm_user();

-- Fix touch_updated_at: lock search_path and revoke execute grants
DROP FUNCTION IF EXISTS public.touch_updated_at() CASCADE;
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.touch_updated_at() FROM anon;
REVOKE EXECUTE ON FUNCTION public.touch_updated_at() FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.touch_updated_at() FROM public;

-- Re-link all triggers that used touch_updated_at (DROP CASCADE above removed them)
DROP TRIGGER IF EXISTS notes_touch_updated_at ON notes;
CREATE TRIGGER notes_touch_updated_at BEFORE UPDATE ON notes FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS tasks_touch_updated_at ON tasks;
CREATE TRIGGER tasks_touch_updated_at BEFORE UPDATE ON tasks FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS goals_touch_updated_at ON goals;
CREATE TRIGGER goals_touch_updated_at BEFORE UPDATE ON goals FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS documents_touch_updated_at ON documents;
CREATE TRIGGER documents_touch_updated_at BEFORE UPDATE ON documents FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS memories_touch_updated_at ON memories;
CREATE TRIGGER memories_touch_updated_at BEFORE UPDATE ON memories FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
