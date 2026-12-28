ALTER TABLE public.student_curricula ADD COLUMN IF NOT EXISTS confirmed_by text REFERENCES public.users(user_id) ON DELETE SET NULL;
ALTER TABLE public.student_curricula ADD COLUMN IF NOT EXISTS confirmed_at timestamptz;
ALTER TABLE public.student_curricula ADD COLUMN IF NOT EXISTS qualification_review_note text;
