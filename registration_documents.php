<?php
session_start();
header('Cache-Control: no-store, private');
header('X-Content-Type-Options: nosniff');
$role = strtolower((string) ($_SESSION['role'] ?? ''));
$userId = (string) ($_SESSION['user_id'] ?? '');
function documentError(int $status): never {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['status' => 'error', 'message' => 'ไม่สามารถเปิดเอกสารได้'], JSON_UNESCAPED_UNICODE);
    exit;
}
if ($userId === '' || !in_array($role, ['student','staff','director','teacher'], true)) documentError(403);
session_write_close();
try {
    require_once __DIR__ . '/config/db.php';
    if (in_array($role, ['staff','teacher'], true)) {
        require_once __DIR__ . '/transfer_review_auth.php';
        if (!canReviewTransfer($conn, $userId, $role)) documentError(403);
    }
    $id = (string) ($_GET['id'] ?? '');
    if ($id !== '') {
        if (!ctype_digit($id)) documentError(404);
        $stmt = $conn->prepare('SELECT * FROM public.registration_documents WHERE document_id=?');
        $stmt->execute([$id]);
        $doc = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$doc || ($role === 'student' && (string) $doc['user_id'] !== $userId)) documentError(404);
        require_once __DIR__ . '/transcript_storage.php';
        $response = transcriptStorageRequest('GET', $doc['bucket'], $doc['object_path']);
        if ($response['status'] !== 200) documentError(404);
        header('Content-Type: ' . $doc['mime_type']);
        $disposition = ($_GET['inline'] ?? '') === '1' && in_array($role, ['staff','teacher'], true) ? 'inline' : 'attachment';
        header("Content-Disposition: " . $disposition . "; filename=\"document\"; filename*=UTF-8''" . rawurlencode($doc['original_name']));
        echo $response['body'];
        exit;
    }
    $studentId = $role === 'student' ? $userId : (string) ($_GET['student_id'] ?? '');
    if ($studentId === '') documentError(400);
    $stmt = $conn->prepare('SELECT document_id,document_type,original_name,file_size,created_at FROM public.registration_documents WHERE user_id=? ORDER BY document_type');
    $stmt->execute([$studentId]);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['status' => 'success', 'documents' => $stmt->fetchAll(PDO::FETCH_ASSOC)], JSON_UNESCAPED_UNICODE);
} catch (Throwable $error) {
    error_log('Registration document access failed');
    documentError(500);
}
