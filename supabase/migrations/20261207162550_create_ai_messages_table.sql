/*
# Create ai_messages table for saved AI chat history

1. New Tables
- `ai_messages`
  - `id` (uuid, primary key)
  - `user_id` (uuid, not null, defaults to the authenticated user)
  - `role` (text, not null; 'user' or 'assistant')
  - `content` (text, not null)
  - `actions` (jsonb, nullable; navigation action buttons attached to assistant messages)
  - `created_at` (timestamptz, default now())

2. Security
- Enable RLS on `ai_messages`.
- Grant SELECT, INSERT, DELETE to `authenticated` only (app requires sign-in; no UPDATE needed since chats are append/delete).
- Owner-scoped policies: each authenticated user can only read/insert/delete their own messages.

3. Notes
- No UPDATE grant or policy: messages are immutable once written; deletion is per-message.
- `actions` stores the array of quick-link buttons rendered under assistant replies.
*/

CREATE TABLE IF NOT EXISTS ai_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user','assistant')),
  content text NOT NULL,
  actions jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE ai_messages ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, DELETE ON ai_messages TO authenticated;

DROP POLICY IF EXISTS "select_own_ai_messages" ON ai_messages;
CREATE POLICY "select_own_ai_messages" ON ai_messages FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_ai_messages" ON ai_messages;
CREATE POLICY "insert_own_ai_messages" ON ai_messages FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_ai_messages" ON ai_messages;
CREATE POLICY "delete_own_ai_messages" ON ai_messages FOR DELETE
TO authenticated USING (auth.uid() = user_id);
