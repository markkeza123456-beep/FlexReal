<?php
session_start();
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, private');

function addChildResponse(string $message, bool $success = false, int $status = 200, array $extra = []): never
{
    http_response_code($status);
    echo json_encode(['success' => $success, 'message' => $message] + $extra, JSON_UNESCAPED_UNICODE);
    exit;
}
if (($_SESSION['role'] ?? '') !== 'parent' || empty($_SESSION['user_id'])) addChildResponse('กรุณาเข้าสู่ระบบใหม่', false, 401);
if ($_SERVER['REQUEST_METHOD'] !== 'POST') addChildResponse('ไม่รองรับคำขอนี้', false, 405);
$token = (string) ($_POST['csrf_token'] ?? '');
if ($token === '' || !hash_equals((string) ($_SESSION['parent_csrf_token'] ?? ''), $token)) addChildResponse('เซสชันหมดอายุ กรุณาโหลดหน้าใหม่', false, 403);
$action = (string) ($_POST['action'] ?? 'preview');
$parentId = (string) $_SESSION['user_id'];
require_once __DIR__ . '/config/db.php';
require_once __DIR__ . '/child_link_lib.php';
try {
    if ($action === 'preview') {
        unset($_SESSION['child_link_preview']);
        $studentId = (string) ($_POST['student_id'] ?? '');
        $pin = (string) ($_POST['student_pin'] ?? '');
        if (!preg_match('/^[0-9]{13}$/', $studentId) || !preg_match('/^[0-9]{6}$/', $pin)) addChildResponse('กรุณากรอกเลขบัตรประชาชนและ PIN ให้ครบ', false, 422);
        $stmt = $conn->prepare('SELECT full_name, pin_hash, parent_user_id FROM public.students WHERE user_id = ?');
        $stmt->execute([$studentId]);
        $student = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$student || empty($student['pin_hash']) || !password_verify($pin, (string) $student['pin_hash'])) addChildResponse('เลขบัตรประชาชนหรือ PIN นักเรียนไม่ถูกต้อง', false, 422);
        if (!empty($student['parent_user_id'])) addChildResponse('นักเรียนเชื่อมโยงกับผู้ปกครองแล้ว', false, 409);
        $nonce = bin2hex(random_bytes(32));
        $_SESSION['child_link_preview'] = ['student_id' => $studentId, 'nonce' => $nonce, 'expires' => time() + 300];
        addChildResponse('กรุณายืนยันชื่อนักเรียน', true, 200, ['student_name' => $student['full_name'], 'nonce' => $nonce]);
    }
    if ($action !== 'confirm') addChildResponse('คำขอไม่ถูกต้อง', false, 400);
    $preview = $_SESSION['child_link_preview'] ?? [];
    $nonce = (string) ($_POST['nonce'] ?? '');
    if (!$nonce || empty($preview['nonce']) || !hash_equals($preview['nonce'], $nonce) || ($preview['expires'] ?? 0) < time()) addChildResponse('กรุณาค้นหานักเรียนอีกครั้ง', false, 403);
    $studentId = $preview['student_id'];
    ensureChildLinkRequests($conn);
    $conn->beginTransaction();
    $stmt = $conn->prepare('SELECT parent_user_id FROM public.students WHERE user_id = ? FOR UPDATE');
    $stmt->execute([$studentId]);
    $student = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$student || !empty($student['parent_user_id'])) {
        $conn->rollBack();
        addChildResponse('นักเรียนไม่พร้อมเชื่อมโยง', false, 409);
    }
    createChildLinkRequest($conn, $parentId, $studentId);
    $conn->commit();
    unset($_SESSION['child_link_preview']);
    addChildResponse('ส่งคำขอให้นักเรียนยืนยันแล้ว', true);
} catch (Throwable $error) {
    if ($conn->inTransaction()) $conn->rollBack();
    if ($error instanceof PDOException && $error->getCode() === '23505') addChildResponse('นักเรียนมีคำขอเชื่อมโยงที่รอพิจารณาอยู่แล้ว', false, 409);
    error_log('Child link request failed: ' . $error->getMessage());
    addChildResponse('ส่งคำขอไม่สำเร็จ กรุณาลองใหม่', false, 500);
}
