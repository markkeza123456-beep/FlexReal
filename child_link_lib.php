<?php
function ensureChildLinkRequests(PDO $conn): void
{
    $conn->exec("CREATE TABLE IF NOT EXISTS public.child_link_requests (
        request_id BIGSERIAL PRIMARY KEY,
        parent_id TEXT NOT NULL,
        student_id TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        reviewed_at TIMESTAMPTZ
    )");
    $conn->exec("CREATE UNIQUE INDEX IF NOT EXISTS child_link_one_pending ON public.child_link_requests(student_id) WHERE status = 'pending'");
}

function createChildLinkRequest(PDO $conn, string $parentId, string $studentId): void
{
    $conn->prepare("INSERT INTO public.child_link_requests (parent_id, student_id) VALUES (?, ?)")
        ->execute([$parentId, $studentId]);
}
