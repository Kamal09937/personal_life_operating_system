/*
# Add currency column to expenses table

1. Purpose
   Allows each expense to be tracked in either USD ($) or Indian Rupees (₹).
   Existing expenses default to USD so nothing changes for current data.

2. Changes
   - Add `currency` column (text, NOT NULL, DEFAULT 'USD') to `expenses`.
   - CHECK constraint limits values to 'USD' and 'INR'.

3. Notes
   - Idempotent: uses IF NOT EXISTS via DO block.
   - No data is deleted or modified. Existing rows get 'USD' by default.
*/

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'expenses' AND column_name = 'currency'
  ) THEN
    ALTER TABLE expenses ADD COLUMN currency text NOT NULL DEFAULT 'USD' CHECK (currency IN ('USD', 'INR'));
  END IF;
END $$;
