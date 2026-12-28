ALTER TABLE public.curriculum_courses ADD COLUMN IF NOT EXISTS auto_enroll boolean NOT NULL DEFAULT false;
