-- Address collection has been removed from registration and profile screens.
-- Drop the stored address records and the table that held them.
BEGIN;
DROP TABLE IF EXISTS public.user_addresses;
COMMIT;
