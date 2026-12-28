<?php
declare(strict_types=1);

/** Transfer review is available to active staff and teachers. */
function canReviewTransfer(PDO $conn, string $userId, string $role): bool
{
    if ($userId === '' || !in_array($role, ['staff', 'teacher'], true)) return false;
    $stmt = $conn->prepare("SELECT 1 FROM public.users WHERE user_id=? AND role=? AND account_status='active'");
    $stmt->execute([$userId, $role]);
    return $stmt->fetchColumn() !== false;
}
