<?php
session_start();
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function loginResponse(string $status, int $httpStatus, array $extra = []): never
{
    http_response_code($httpStatus);
    echo json_encode(['status' => $status] + $extra, JSON_UNESCAPED_UNICODE);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    loginResponse('error', 405, ['message' => 'คำขอไม่ถูกต้อง']);
}

$requestedRole = strtolower(trim((string) ($_POST['role'] ?? '')));
$email = strtolower(trim((string) ($_POST['email'] ?? '')));
$password = (string) ($_POST['password'] ?? '');

if (!in_array($requestedRole, ['student', 'parent', 'teacher', 'staff', 'director', 'staff_or_director'], true)
    || !filter_var($email, FILTER_VALIDATE_EMAIL)
    || $password === '') {
    loginResponse('error', 422, ['message' => 'กรุณากรอกอีเมลและรหัสผ่านให้ครบถ้วน']);
}

try {
    require_once __DIR__ . '/config/db.php';
    require_once __DIR__ . '/curriculum_subjects_lib.php';

    $role = $requestedRole === 'staff_or_director' ? null : $requestedRole;
    $profile = match ($requestedRole) {
        'student' => 'SELECT full_name AS name, student_level, NULL::varchar AS student_id FROM public.students WHERE user_id = u.user_id AND LOWER(BTRIM(email)) = :email',
        'parent' => 'SELECT p.full_name AS name, NULL::varchar AS student_level, (SELECT s.user_id FROM public.students s WHERE s.parent_user_id = u.user_id LIMIT 1) AS student_id FROM public.parents p WHERE p.user_id = u.user_id AND LOWER(BTRIM(p.email)) = :email',
        'teacher' => 'SELECT full_name AS name, NULL::varchar AS student_level, NULL::varchar AS student_id FROM public.teachers WHERE user_id = u.user_id AND LOWER(BTRIM(email)) = :email',
        'staff', 'director', 'staff_or_director' => "SELECT CONCAT(first_name, ' ', last_name) AS name, NULL::varchar AS student_level, NULL::varchar AS student_id FROM public.staff WHERE user_id = u.user_id AND LOWER(BTRIM(email)) = :email",
    };
    $roleCondition = $requestedRole === 'staff_or_director'
        ? "u.role IN ('staff', 'director')"
        : 'u.role = :role';
    $stmt = $conn->prepare("SELECT u.user_id, u.password_hash, u.account_status, u.role AS actual_role, p.name, p.student_level, p.student_id FROM public.users u CROSS JOIN LATERAL ({$profile}) p WHERE {$roleCondition} LIMIT 2");
    $params = [':email' => $email];
    if ($requestedRole !== 'staff_or_director') $params[':role'] = $role;
    $stmt->execute($params);
    $matches = $stmt->fetchAll(PDO::FETCH_ASSOC);
    // Never choose an arbitrary account when legacy profiles share an email.
    $user = count($matches) === 1 ? $matches[0] : false;

    if (!$user || !password_verify($password, (string) $user['password_hash'])) {
        error_log('[auth.login] authentication failed');
        loginResponse('error', 401, ['message' => 'ข้อมูลไม่ถูกต้อง']);
    }
    if (($user['account_status'] ?? 'active') !== 'active') {
        error_log('[auth.login] inactive account rejected');
        loginResponse('error', 403, ['message' => 'บัญชีนี้ไม่พร้อมใช้งาน']);
    }

    $role = strtolower((string) $user['actual_role']);
    if ($role === 'student' && !empty($user['student_level'])) {
        assignCurriculumAndEnrollRequiredSubjects($conn, (string) $user['user_id'], (string) $user['student_level']);
    }

    session_regenerate_id(true);
    $_SESSION['user_id'] = $user['user_id'];
    $_SESSION['role'] = $role;
    $_SESSION['name'] = $user['name'] ?? '';
    if ($role === 'parent') {
        $_SESSION['current_student_id'] = $user['student_id'] ?? null;
    }

    try {
        $ipAddress = filter_var($_SERVER['REMOTE_ADDR'] ?? '', FILTER_VALIDATE_IP) ?: null;
        $visit = $conn->prepare('INSERT INTO public.site_visits (user_id, user_role, ip_address) VALUES (:user_id, :role, CAST(:ip_address AS inet)) RETURNING visit_id');
        $visit->execute([
            ':user_id' => (string) $user['user_id'],
            ':role' => $role,
            ':ip_address' => $ipAddress,
        ]);
        $_SESSION['site_visit_id'] = (int) $visit->fetchColumn();
    } catch (Throwable $trackingError) {
        error_log('[site_visits] login tracking failed: ' . get_class($trackingError));
    }

    $redirect = match ($role) {
        'parent' => 'parent_dashboard.php',
        'teacher' => 'teacherdash.php',
        'staff' => 'staffdash.php',
        'director' => 'director_dash.php',
        default => 'index.php',
    };
    error_log('[auth.login] success');
    loginResponse('success', 200, ['redirect_url' => $redirect, 'user_id' => (string) $user['user_id']]);
} catch (Throwable $error) {
    error_log('[auth.login] backend failure: ' . get_class($error));
    loginResponse('error', 500, ['message' => 'ระบบเข้าสู่ระบบขัดข้อง กรุณาลองใหม่ภายหลัง']);
}
