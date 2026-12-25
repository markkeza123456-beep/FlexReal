<?php
declare(strict_types=1);

session_start();
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function trackActivityResponse(array $data, int $status = 200): never
{
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    trackActivityResponse(['ok' => false, 'message' => 'รองรับเฉพาะ POST'], 405);
}
if (strtolower((string) ($_SESSION['role'] ?? '')) !== 'student' || empty($_SESSION['user_id'])) {
    trackActivityResponse(['ok' => false, 'message' => 'กรุณาเข้าสู่ระบบนักเรียน'], 401);
}

$studentId = (string) $_SESSION['user_id'];
$courseId = trim((string) ($_POST['course_id'] ?? ''));
session_write_close();
if ($courseId === '' || strlen($courseId) > 100) {
    trackActivityResponse(['ok' => false, 'message' => 'ไม่พบรายวิชา'], 400);
}

try {
    require_once __DIR__ . '/config/db.php';
    require_once __DIR__ . '/learning_progress_lib.php';
    ensureLearningProgressTables($conn);

    $enrollment = $conn->prepare("SELECT 1 FROM public.student_courses WHERE student_id = :student_id AND course_id::text = :course_id AND status = 'active' LIMIT 1");
    $enrollment->execute([':student_id' => $studentId, ':course_id' => $courseId]);
    if (!$enrollment->fetchColumn()) {
        trackActivityResponse(['ok' => false, 'message' => 'ไม่มีสิทธิ์เข้าเรียนรายวิชานี้'], 403);
    }

    $insert = $conn->prepare("INSERT INTO public.student_learning_activity (student_id, course_id, activity_type) VALUES (:student_id, :course_id, 'course_enter')");
    $insert->execute([':student_id' => $studentId, ':course_id' => $courseId]);
    trackActivityResponse(['ok' => true]);
} catch (Throwable $error) {
    error_log('Learning activity tracking failed: ' . $error->getMessage());
    trackActivityResponse(['ok' => false, 'message' => 'บันทึกกิจกรรมไม่สำเร็จ'], 500);
}
