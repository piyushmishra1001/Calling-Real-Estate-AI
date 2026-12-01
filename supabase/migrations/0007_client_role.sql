-- Step 1 of 2 for the client portal. Run this file on its own, then run 0008.
-- (A new enum value cannot be used in the same transaction that adds it.)
alter type user_role add value if not exists 'client_viewer';
