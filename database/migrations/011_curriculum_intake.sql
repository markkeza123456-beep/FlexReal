ALTER TABLE public.curricula ADD COLUMN IF NOT EXISTS accepting_students boolean NOT NULL DEFAULT false;
UPDATE public.curricula SET accepting_students=true
 WHERE code='LIVE-TUP2568-7' AND NOT is_template AND status='active';
