/*
# Expand currency support to all world currencies

1. Purpose
   Removes the CHECK constraint that limited the `currency` column on
   `expenses` to only 'USD' and 'INR'. Now any valid ISO 4217
   3-letter currency code is accepted.

2. Changes
   - Drop the old CHECK constraint `expenses_currency_check`.
   - Add a new CHECK constraint allowing any 3-uppercase-letter code.

3. Notes
   - Idempotent: uses IF EXISTS on drop.
   - No data is deleted or modified. Existing rows keep their values.
*/

ALTER TABLE expenses DROP CONSTRAINT IF EXISTS expenses_currency_check;

ALTER TABLE expenses ADD CONSTRAINT expenses_currency_check
  CHECK (currency ~ '^[A-Z]{3}$');
