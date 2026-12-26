-- Semester placement and selectable course groups from school curriculum structures.
ALTER TABLE public.curricula ADD COLUMN IF NOT EXISTS structure_data jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.curriculum_courses ADD COLUMN IF NOT EXISTS semesters jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.curriculum_courses ADD COLUMN IF NOT EXISTS course_group text;
ALTER TABLE public.curriculum_courses ADD COLUMN IF NOT EXISTS choice_group text;
