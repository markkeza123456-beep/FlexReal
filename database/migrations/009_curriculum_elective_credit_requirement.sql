ALTER TABLE public.curricula
    ADD COLUMN IF NOT EXISTS elective_credit_requirement numeric(6,2) NOT NULL DEFAULT 21;

ALTER TABLE public.curricula
    DROP CONSTRAINT IF EXISTS curricula_elective_credit_requirement_nonnegative;

ALTER TABLE public.curricula
    ADD CONSTRAINT curricula_elective_credit_requirement_nonnegative
    CHECK (elective_credit_requirement >= 0);
