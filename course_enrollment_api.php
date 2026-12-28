<?php
declare(strict_types=1);

session_start();
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, private');
require_once __DIR__ . '/config/db.php';

function jsonResponse(array $payload, int $statusCode = 200): void
{
    http_response_code($statusCode);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

function currentStudentId(): ?string
{
    return (($_SESSION['role'] ?? '') === 'student' && isset($_SESSION['user_id']))
        ? (string) $_SESSION['user_id']
        : null;
}

function findCourseId(PDO $conn, string $id, string $name): ?string
{
    if ($id !== '') {
        $stmt = $conn->prepare('SELECT course_id FROM public.courses WHERE course_id = :id');
        $stmt->execute([':id' => $id]);
        if ($stmt->fetchColumn() !== false) return $id;
    }
    if ($name !== '') {
        $stmt = $conn->prepare('SELECT course_id FROM public.courses WHERE LOWER(name) = LOWER(:name) LIMIT 1');
        $stmt->execute([':name' => $name]);
        $result = $stmt->fetchColumn();
        if ($result !== false) return (string) $result;
    }
    return null;
}

function electiveCredits(PDO $conn, string $studentId, string $curriculumId): float
{
    $stmt = $conn->prepare(
        "SELECT COALESCE(SUM(c.credits), 0)
         FROM public.student_courses sc
         JOIN public.courses c ON c.course_id = sc.course_id
         LEFT JOIN public.curriculum_courses cc ON cc.course_id = sc.course_id AND cc.curriculum_id = :curriculum_id
         WHERE sc.student_id = :student_id AND LOWER(COALESCE(sc.status, 'active')) IN ('active', 'passed', 'completed', 'tr')
           AND (cc.requirement_type = 'elective' OR (cc.course_id IS NULL AND LOWER(TRIM(COALESCE(c.subject_type, ''))) IN ('elective', 'optional', 'เลือก', 'วิชาเลือก')))"
    );
    $stmt->execute([':curriculum_id' => $curriculumId, ':student_id' => $studentId]);
    return (float) $stmt->fetchColumn();
}

$studentId = currentStudentId();
if ($studentId === null) {
    $_SESSION['after_login_return'] = 'index.php';
    jsonResponse(['status' => 'unauthorized', 'message' => 'กรุณาเข้าสู่ระบบนักเรียนก่อนลงรายวิชา', 'login_url' => 'login.php'], 401);
}

try {
    $courseId = findCourseId(
        $conn,
        trim((string) ($_POST['course_id'] ?? $_POST['subject_id'] ?? $_GET['course_id'] ?? $_GET['subject_id'] ?? '')),
        trim((string) ($_POST['course_name'] ?? $_GET['course_name'] ?? ''))
    );
    if ($courseId === null) jsonResponse(['status' => 'error', 'message' => 'ไม่พบรายวิชา'], 404);

    if ($_SERVER['REQUEST_METHOD'] === 'DELETE') {
        $conn->beginTransaction();
        $active = $conn->prepare(
            "SELECT sc.curriculum_id, COALESCE(c.elective_credit_requirement, 21)::numeric AS elective_credit_requirement
             FROM public.student_curricula sc
             JOIN public.curricula c USING (curriculum_id)
             WHERE sc.student_id = :student_id AND sc.status = 'active'
             ORDER BY sc.enrolled_at DESC LIMIT 1 FOR UPDATE OF sc"
        );
        $active->execute([':student_id' => $studentId]);
        $plan = $active->fetch(PDO::FETCH_ASSOC);
        if (!$plan) {
            $conn->rollBack();
            jsonResponse(['status' => 'error', 'message' => 'ยังไม่มีหลักสูตรที่เจ้าหน้าที่เปิดใช้งานให้บัญชีนี้'], 403);
        }
        $curriculumId = (string) $plan['curriculum_id'];
        $course = $conn->prepare(
            "SELECT CASE
                      WHEN cc.requirement_type = 'elective' THEN 'elective'
                      WHEN cc.requirement_type IS NULL AND LOWER(TRIM(COALESCE(c.subject_type, ''))) IN ('elective', 'optional', 'เลือก', 'วิชาเลือก') THEN 'elective'
                      ELSE cc.requirement_type
                    END AS requirement_type
             FROM public.courses c
             LEFT JOIN public.curriculum_courses cc ON cc.curriculum_id = :curriculum_id AND cc.course_id = c.course_id
             WHERE c.course_id = :course_id AND c.status = 'active'
               AND (cc.course_id IS NOT NULL OR LOWER(TRIM(COALESCE(c.subject_type, ''))) IN ('elective', 'optional', 'เลือก', 'วิชาเลือก'))"
        );
        $course->execute([':curriculum_id' => $curriculumId, ':course_id' => $courseId]);
        $courseRow = $course->fetch(PDO::FETCH_ASSOC);
        if (!$courseRow || strtolower((string) $courseRow['requirement_type']) !== 'elective') {
            $conn->rollBack();
            jsonResponse(['status' => 'error', 'message' => 'ถอนลงทะเบียนได้เฉพาะวิชาเลือก'], 403);
        }
        $drop = $conn->prepare("DELETE FROM public.student_courses WHERE student_id = :student_id AND course_id = :course_id AND LOWER(COALESCE(status, 'active')) = 'active'");
        $drop->execute([':student_id' => $studentId, ':course_id' => $courseId]);
        if ($drop->rowCount() < 1) {
            $conn->rollBack();
            jsonResponse(['status' => 'error', 'message' => 'ถอนวิชานี้ไม่ได้ อาจเป็นวิชาที่เรียนจบแล้วหรือไม่ได้ลงทะเบียนอยู่'], 409);
        }
        $currentElectiveCredits = electiveCredits($conn, $studentId, $curriculumId);
        $requiredCredits = max(0.0, (float) $plan['elective_credit_requirement']);
        $conn->commit();
        jsonResponse([
            'status' => 'success',
            'enrolled' => false,
            'course_id' => $courseId,
            'subject_id' => $courseId,
            'elective_credits' => $currentElectiveCredits,
            'elective_credit_requirement' => $requiredCredits,
            'elective_credits_remaining' => max(0.0, $requiredCredits - $currentElectiveCredits),
        ]);
    }

    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $conn->beginTransaction();

        // Serialize registrations for the same student so simultaneous clicks cannot pass the credit cap.
        $active = $conn->prepare(
            "SELECT sc.curriculum_id, COALESCE(c.elective_credit_requirement, 21)::numeric AS elective_credit_requirement
             FROM public.student_curricula sc
             JOIN public.curricula c USING (curriculum_id)
             WHERE sc.student_id = :student_id AND sc.status = 'active'
             ORDER BY sc.enrolled_at DESC LIMIT 1 FOR UPDATE OF sc"
        );
        $active->execute([':student_id' => $studentId]);
        $plan = $active->fetch(PDO::FETCH_ASSOC);
        if (!$plan) {
            $conn->rollBack();
            jsonResponse(['status' => 'error', 'message' => 'ยังไม่มีหลักสูตรที่เจ้าหน้าที่เปิดใช้งานให้บัญชีนี้'], 403);
        }
        $curriculumId = (string) $plan['curriculum_id'];
        require_once __DIR__ . '/student_semester_lib.php';
        $termView = studentSemesterView($conn, $studentId);
        if (!studentCourseTermAvailable($termView, $courseId)) {
            $conn->rollBack();
            jsonResponse(['status' => 'error', 'message' => 'กรุณาผ่านรายวิชาของภาคเรียนก่อนหน้าก่อนเข้าเรียนวิชานี้'], 409);
        }
        $requiredCredits = max(0.0, (float) $plan['elective_credit_requirement']);

        $course = $conn->prepare(
            "SELECT c.credits,
                    CASE
                      WHEN cc.requirement_type = 'elective' THEN 'elective'
                      WHEN cc.requirement_type IS NULL AND LOWER(TRIM(COALESCE(c.subject_type, ''))) IN ('elective', 'optional', 'เลือก', 'วิชาเลือก') THEN 'elective'
                      ELSE cc.requirement_type
                END AS requirement_type
             FROM public.courses c
             LEFT JOIN public.curriculum_courses cc ON cc.curriculum_id = :curriculum_id AND cc.course_id = c.course_id
             WHERE c.course_id = :course_id AND c.status = 'active'
               AND (cc.course_id IS NOT NULL OR LOWER(TRIM(COALESCE(c.subject_type, ''))) IN ('elective', 'optional', 'เลือก', 'วิชาเลือก'))"
        );
        $course->execute([':curriculum_id' => $curriculumId, ':course_id' => $courseId]);
        $courseRow = $course->fetch(PDO::FETCH_ASSOC);
        if (!$courseRow) {
            $conn->rollBack();
            jsonResponse(['status' => 'error', 'message' => 'วิชานี้ไม่ได้อยู่ในหลักสูตรที่ใช้งานอยู่'], 403);
        }

        $existing = $conn->prepare("SELECT 1 FROM public.student_courses WHERE student_id = :student_id AND course_id = :course_id AND LOWER(COALESCE(status, 'active')) IN ('active', 'passed', 'completed', 'tr')");
        $existing->execute([':student_id' => $studentId, ':course_id' => $courseId]);
        $isAlreadyEnrolled = (bool) $existing->fetchColumn();

        $currentElectiveCredits = electiveCredits($conn, $studentId, $curriculumId);
        $isElective = strtolower((string) $courseRow['requirement_type']) === 'elective';
        $courseCredits = max(0.0, (float) $courseRow['credits']);
        if ($isElective && !$isAlreadyEnrolled) {
            $remaining = max(0.0, $requiredCredits - $currentElectiveCredits);
            if ($currentElectiveCredits >= $requiredCredits - 0.0001) {
                $conn->rollBack();
                jsonResponse([
                    'status' => 'error',
                    'message' => 'เลือกวิชาเลือกครบ ' . rtrim(rtrim(number_format($requiredCredits, 2), '0'), '.') . ' หน่วยกิตแล้ว จึงลงเพิ่มไม่ได้',
                    'elective_credits' => $currentElectiveCredits,
                    'elective_credit_requirement' => $requiredCredits,
                    'elective_credits_remaining' => 0,
                ], 409);
            }
            if ($courseCredits > $remaining + 0.0001) {
                $conn->rollBack();
                jsonResponse([
                    'status' => 'error',
                    'message' => 'วิชานี้มี ' . rtrim(rtrim(number_format($courseCredits, 2), '0'), '.') . ' หน่วยกิต แต่เหลือโควตาวิชาเลือก ' . rtrim(rtrim(number_format($remaining, 2), '0'), '.') . ' หน่วยกิต เลือกวิชานี้ไม่ได้',
                    'elective_credits' => $currentElectiveCredits,
                    'elective_credit_requirement' => $requiredCredits,
                    'elective_credits_remaining' => $remaining,
                ], 409);
            }
        }

        if (!$isAlreadyEnrolled) {
            $insert = $conn->prepare("INSERT INTO public.student_courses (student_id, course_id, status) VALUES (:student_id, :course_id, 'active') ON CONFLICT (student_id, course_id) DO UPDATE SET status = 'active'");
            $insert->execute([':student_id' => $studentId, ':course_id' => $courseId]);
        }
        $newElectiveCredits = $currentElectiveCredits + ($isElective && !$isAlreadyEnrolled ? $courseCredits : 0.0);
        $conn->commit();

        jsonResponse([
            'status' => 'success',
            'enrolled' => true,
            'course_id' => $courseId,
            'subject_id' => $courseId,
            'elective_credits' => $newElectiveCredits,
            'elective_credit_requirement' => $requiredCredits,
            'elective_credits_remaining' => max(0.0, $requiredCredits - $newElectiveCredits),
        ]);
    }

    $stmt = $conn->prepare(
        "SELECT sc.curriculum_id, COALESCE(cur.elective_credit_requirement, 21)::numeric AS elective_credit_requirement,
                CASE
                  WHEN cc.requirement_type = 'elective' THEN 'elective'
                  WHEN cc.requirement_type IS NULL AND LOWER(TRIM(COALESCE(c.subject_type, ''))) IN ('elective', 'optional', 'เลือก', 'วิชาเลือก') THEN 'elective'
                  ELSE cc.requirement_type
                END AS requirement_type, COALESCE(c.credits, 0)::numeric AS course_credits,
                EXISTS (SELECT 1 FROM public.student_courses enrolled
                        WHERE enrolled.student_id = :enrolled_student_id AND enrolled.course_id = c.course_id
                          AND LOWER(COALESCE(enrolled.status, 'active')) IN ('active', 'passed', 'completed', 'tr')) AS is_enrolled
         FROM public.student_curricula sc
         JOIN public.curricula cur USING (curriculum_id)
         JOIN public.courses c ON c.course_id = :course_id
         LEFT JOIN public.curriculum_courses cc ON cc.curriculum_id = sc.curriculum_id AND cc.course_id = c.course_id
         WHERE sc.student_id = :active_student_id AND sc.status = 'active'
           AND (cc.course_id IS NOT NULL OR LOWER(TRIM(COALESCE(c.subject_type, ''))) IN ('elective', 'optional', 'เลือก', 'วิชาเลือก'))
         ORDER BY sc.enrolled_at DESC LIMIT 1"
    );
    $stmt->execute([':enrolled_student_id' => $studentId, ':active_student_id' => $studentId, ':course_id' => $courseId]);
    $row = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$row) {
        jsonResponse(['status' => 'success', 'enrolled' => false, 'course_id' => $courseId, 'subject_id' => $courseId]);
    }

    $curriculumId = (string) $row['curriculum_id'];
    $requiredCredits = max(0.0, (float) $row['elective_credit_requirement']);
    $currentElectiveCredits = electiveCredits($conn, $studentId, $curriculumId);
    $courseCredits = max(0.0, (float) $row['course_credits']);
    $isElective = strtolower((string) $row['requirement_type']) === 'elective';
    $isEnrolled = in_array(strtolower((string) $row['is_enrolled']), ['1', 't', 'true'], true);
    $wouldExceed = $isElective && !$isEnrolled && $currentElectiveCredits + $courseCredits > $requiredCredits + 0.0001;
    $isFull = $isElective && !$isEnrolled && $currentElectiveCredits >= $requiredCredits - 0.0001;
    require_once __DIR__ . '/student_semester_lib.php';
    $termLocked = !studentCourseTermAvailable(studentSemesterView($conn, $studentId), $courseId);
    $blockedMessage = $isFull
        ? 'เลือกวิชาเลือกครบ ' . rtrim(rtrim(number_format($requiredCredits, 2), '0'), '.') . ' หน่วยกิตแล้ว'
        : ($wouldExceed
            ? 'วิชานี้มี ' . rtrim(rtrim(number_format($courseCredits, 2), '0'), '.') . ' หน่วยกิต แต่เหลือ ' . rtrim(rtrim(number_format(max(0.0, $requiredCredits - $currentElectiveCredits), 2), '0'), '.') . ' หน่วยกิต'
            : '');
    jsonResponse([
        'status' => 'success',
        'enrolled' => $isEnrolled,
        'course_id' => $courseId,
        'subject_id' => $courseId,
        'term_locked' => $termLocked,
        'selection_blocked' => $termLocked || $isFull || $wouldExceed,
        'selection_blocked_message' => $termLocked ? 'กรุณาผ่านภาคเรียนก่อนหน้าก่อน' : $blockedMessage,
        'elective_credits' => $currentElectiveCredits,
        'elective_credit_requirement' => $requiredCredits,
        'elective_credits_remaining' => max(0.0, $requiredCredits - $currentElectiveCredits),
        'course_credits' => $courseCredits,
    ]);
} catch (Throwable $e) {
    if (isset($conn) && $conn instanceof PDO && $conn->inTransaction()) $conn->rollBack();
    error_log('Course enrollment failed: ' . $e->getMessage());
    jsonResponse(['status' => 'error', 'message' => 'ระบบลงรายวิชาขัดข้อง กรุณาลองใหม่อีกครั้ง'], 500);
}
