-- PostgreSQL / Supabase. Run as the database owner before deploying.
-- Resolve duplicate emails reported by the preflight query before retrying.
-- This migration preserves users.user_id and existing profile email columns.
BEGIN;

LOCK TABLE public.students, public.teachers, public.parents, public.staff
    IN SHARE ROW EXCLUSIVE MODE;

DO $$
BEGIN
    IF EXISTS (
        SELECT lower(btrim(email))
        FROM (
            SELECT email FROM public.students
            UNION ALL SELECT email FROM public.teachers
            UNION ALL SELECT email FROM public.parents
            UNION ALL SELECT email FROM public.staff
        ) profiles
        WHERE nullif(btrim(email), '') IS NOT NULL
        GROUP BY lower(btrim(email)) HAVING count(*) > 1
    ) THEN
        RAISE EXCEPTION 'Duplicate profile emails; resolve duplicates before migration';
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.login_email_registry (
    email text PRIMARY KEY CHECK (email = lower(btrim(email)) AND email <> ''),
    user_id text NOT NULL UNIQUE REFERENCES public.users(user_id) ON DELETE CASCADE
);

-- Restrict direct access through Supabase's public API.
ALTER TABLE public.login_email_registry ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.login_email_registry FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.sync_login_email_registry()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public AS $$
DECLARE
    normalized_email text;
BEGIN
    IF TG_OP = 'DELETE' THEN
        DELETE FROM public.login_email_registry WHERE user_id = OLD.user_id::text;
        RETURN OLD;
    END IF;
    IF TG_OP = 'UPDATE' AND OLD.user_id IS DISTINCT FROM NEW.user_id THEN
        DELETE FROM public.login_email_registry WHERE user_id = OLD.user_id::text;
    END IF;
    normalized_email := nullif(lower(btrim(NEW.email)), '');
    DELETE FROM public.login_email_registry WHERE user_id = NEW.user_id::text;
    IF normalized_email IS NOT NULL THEN
        INSERT INTO public.login_email_registry(email, user_id)
        VALUES (normalized_email, NEW.user_id::text);
    END IF;
    RETURN NEW;
END $$;

-- Rebuild while profile writes are locked.
DELETE FROM public.login_email_registry;
INSERT INTO public.login_email_registry(email, user_id)
SELECT lower(btrim(email)), user_id::text FROM (
    SELECT email, user_id FROM public.students
    UNION ALL SELECT email, user_id FROM public.teachers
    UNION ALL SELECT email, user_id FROM public.parents
    UNION ALL SELECT email, user_id FROM public.staff
) profiles WHERE nullif(btrim(email), '') IS NOT NULL;

DO $$
DECLARE profile_table text;
BEGIN
    FOREACH profile_table IN ARRAY ARRAY['students', 'teachers', 'parents', 'staff'] LOOP
        EXECUTE format('DROP TRIGGER IF EXISTS sync_login_email ON public.%I', profile_table);
        EXECUTE format('CREATE TRIGGER sync_login_email AFTER INSERT OR UPDATE OF email, user_id OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.sync_login_email_registry()', profile_table);
    END LOOP;
END $$;

COMMIT;

-- Accounts without an email cannot sign in until a valid email is added
-- to their profile. Inspect them with:
-- SELECT user_id, role FROM public.users u
-- WHERE NOT EXISTS (SELECT 1 FROM public.login_email_registry r WHERE r.user_id = u.user_id::text);
