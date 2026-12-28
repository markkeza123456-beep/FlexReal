ALTER TABLE public.curricula ADD COLUMN IF NOT EXISTS elective_rules jsonb NOT NULL DEFAULT '[]'::jsonb;
CREATE TABLE IF NOT EXISTS public.student_elective_choices (
    student_id text NOT NULL REFERENCES public.students(user_id) ON DELETE CASCADE,
    curriculum_id bigint NOT NULL REFERENCES public.curricula(curriculum_id) ON DELETE CASCADE,
    rule_key text NOT NULL,
    course_ids jsonb NOT NULL,
    selected_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (student_id,curriculum_id,rule_key)
);
