ALTER TABLE public.students ADD COLUMN IF NOT EXISTS preferred_curriculum_id bigint REFERENCES public.curricula(curriculum_id) ON DELETE SET NULL;
