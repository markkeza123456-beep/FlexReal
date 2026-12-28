<?php
if (session_status() !== PHP_SESSION_ACTIVE) session_start();
require_once __DIR__ . '/config/db.php';
require_once __DIR__ . '/transfer_review_auth.php';
if (!canReviewTransfer($conn, (string) ($_SESSION['user_id'] ?? ''), (string) ($_SESSION['role'] ?? ''))) {
    http_response_code(403);
    exit('คุณไม่มีสิทธิ์เข้าถึงระบบเทียบโอนหน่วยกิต');
}
