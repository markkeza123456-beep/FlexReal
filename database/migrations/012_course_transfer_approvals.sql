CREATE TABLE IF NOT EXISTS public.course_transfer_approvals (
 student_id text NOT NULL REFERENCES public.students(user_id) ON DELETE CASCADE,
 course_id bigint NOT NULL REFERENCES public.courses(course_id),
 request_id bigint NOT NULL REFERENCES public.transcript_requests(request_id),
 credits numeric NOT NULL CHECK (credits >= 0),
 approved_by text REFERENCES public.users(user_id) ON DELETE SET NULL,
 approved_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(student_id,course_id)
);
