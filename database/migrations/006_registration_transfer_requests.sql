ALTER TABLE public.transcript_requests
    ADD COLUMN IF NOT EXISTS registration_document_id bigint
    REFERENCES public.registration_documents(document_id);
CREATE UNIQUE INDEX IF NOT EXISTS transcript_requests_registration_document_unique
    ON public.transcript_requests(registration_document_id)
    WHERE registration_document_id IS NOT NULL;
