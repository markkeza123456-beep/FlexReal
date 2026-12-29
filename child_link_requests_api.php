<?php
session_start();
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, private');
function linkResponse(array $data, int $status = 200): never {
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}
$role = (string) ($_SESSION['role'] ?? '');
$id = (string) ($_SESSION['user_id'] ?? '');
if (!$id || !in_array($role, ['student', 'parent'], true)) linkResponse(['success' => false, 'message' => 'กรุณาเข้าสู่ระบบ'], 401);
if (empty($_SESSION['child_link_csrf'])) $_SESSION['child_link_csrf'] = bin2hex(random_bytes(32));
$csrf = $_SESSION['child_link_csrf'];
$method = $_SERVER['REQUEST_METHOD'];
if ($method === 'POST' && ($role !== 'student' || !hash_equals($csrf, (string) ($_POST['csrf_token'] ?? '')))) linkResponse(['success' => false, 'message' => 'ไม่มีสิทธิ์ดำเนินการ'], 403);
if (!in_array($method, ['GET','POST'], true)) linkResponse(['success' => false], 405);
session_write_close();
require_once __DIR__ . '/config/db.php';
require_once __DIR__ . '/child_link_lib.php';
try {
    ensureChildLinkRequests($conn);
    if ($method === 'GET') {
        $column = $role === 'student' ? 'student_id' : 'parent_id';
        $stmt = $conn->prepare("SELECT r.request_id, r.status, r.created_at, r.reviewed_at, p.full_name AS parent_name, s.full_name AS student_name
            FROM public.child_link_requests r JOIN public.parents p ON p.user_id = r.parent_id
            JOIN public.students s ON s.user_id = r.student_id
            WHERE r.$column = ? ORDER BY r.created_at DESC LIMIT 100");
        $stmt->execute([$id]);
        linkResponse(['success' => true, 'requests' => $stmt->fetchAll(PDO::FETCH_ASSOC), 'csrf_token' => $role === 'student' ? $csrf : null]);
    }
    $requestId = (string) ($_POST['request_id'] ?? '');
    $decision = (string) ($_POST['decision'] ?? '');
    if (!ctype_digit($requestId) || !in_array($decision, ['approved','rejected'], true)) linkResponse(['success' => false, 'message' => 'คำขอไม่ถูกต้อง'], 422);
    $conn->beginTransaction();
    $stmt = $conn->prepare('SELECT parent_id, status FROM public.child_link_requests WHERE request_id = ? AND student_id = ? FOR UPDATE');
    $stmt->execute([$requestId, $id]);
    $request = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$request || $request['status'] !== 'pending') {
        $conn->rollBack();
        linkResponse(['success' => false, 'message' => 'ไม่พบคำขอที่รอยืนยัน'], 409);
    }
    if ($decision === 'approved') {
        $stmt = $conn->prepare('SELECT parent_user_id FROM public.students WHERE user_id = ? FOR UPDATE');
        $stmt->execute([$id]);
        $student = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$student || !empty($student['parent_user_id'])) {
            $conn->rollBack();
            linkResponse(['success' => false, 'message' => 'นักเรียนเชื่อมโยงกับผู้ปกครองแล้ว'], 409);
        }
        $conn->prepare('UPDATE public.students SET parent_user_id = ?, updated_at = NOW() WHERE user_id = ?')->execute([$request['parent_id'], $id]);
    }
    $conn->prepare('UPDATE public.child_link_requests SET status = ?, reviewed_at = NOW() WHERE request_id = ?')->execute([$decision, $requestId]);
    $conn->commit();
    linkResponse(['success' => true, 'message' => $decision === 'approved' ? 'ยืนยันการเชื่อมโยงแล้ว' : 'ปฏิเสธคำขอแล้ว']);
} catch (Throwable $error) {
    if ($conn->inTransaction()) $conn->rollBack();
    error_log('Child link API failed: ' . $error->getMessage());
    linkResponse(['success' => false, 'message' => 'ดำเนินการไม่สำเร็จ กรุณาลองใหม่'], 500);
}
