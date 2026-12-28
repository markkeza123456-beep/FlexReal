-- Metadata for reusable curriculum templates.
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS learning_strand text;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS official_code text;
ALTER TABLE public.curricula ADD COLUMN IF NOT EXISTS is_template boolean NOT NULL DEFAULT false;
ALTER TABLE public.curricula ADD COLUMN IF NOT EXISTS source_reference text;
