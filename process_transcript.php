<?php
session_start();
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');

function transcriptJson(array $payload, int $statusCode = 200): void
{
    http_response_code($statusCode);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

$role = strtolower(trim((string) ($_SESSION['role'] ?? '')));
$reviewerId = (string) ($_SESSION['user_id'] ?? '');
$reviewerName = trim((string) ($_SESSION['name'] ?? $_SESSION['full_name'] ?? $_SESSION['user_name'] ?? ''));
if ($reviewerId === '' || !in_array($role, ['staff', 'teacher'], true)) {
    transcriptJson(['status' => 'unauthorized', 'message' => 'กรุณาเข้าสู่ระบบผู้ตรวจสอบ'], 401);
}
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    transcriptJson(['status' => 'error', 'message' => 'รองรับเฉพาะคำขอ POST'], 405);
}

$expectedToken = (string) ($_SESSION['transcript_review_csrf'] ?? '');
if ($expectedToken === '' || !hash_equals($expectedToken, (string) ($_POST['csrf_token'] ?? ''))) {
    transcriptJson(['status' => 'error', 'message' => 'คำขอหมดอายุ กรุณาโหลดหน้าใหม่'], 419);
}
session_write_close();

$requestId = filter_var($_POST['request_id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
$rawCourseIds = $_POST['course_ids'] ?? [];
if (!$requestId || !is_array($rawCourseIds)) {
    transcriptJson(['status' => 'error', 'message' => 'ข้อมูลคำขอไม่ถูกต้อง'], 400);
}
$courseIds=[];
foreach($rawCourseIds as $rawId) {
    $id=filter_var($rawId,FILTER_VALIDATE_INT,['options'=>['min_range'=>1]]);
    if (!$id) transcriptJson(['status'=>'error','message'=>'รหัสวิชาไม่ถูกต้อง'],400);
    $courseIds[(string)$id]=true;
}
if (!$courseIds) transcriptJson(['status'=>'error','message'=>'กรุณาเลือกรายวิชาที่อนุมัติ'],400);
$reviewerNote = trim((string) ($_POST['reviewer_note'] ?? ''));
$reviewerNote = mb_substr($reviewerNote, 0, 2000, 'UTF-8');

try {
    require_once __DIR__ . '/config/db.php';

    require_once __DIR__ . '/transfer_review_auth.php';
    if (!canReviewTransfer($conn, $reviewerId, $role)) {
        transcriptJson(['status' => 'unauthorized', 'message' => 'คุณไม่มีสิทธิ์ตรวจสอบคำขอเทียบโอน'], 403);
    }

    $conn->beginTransaction();
    $requestStmt = $conn->prepare(
        "SELECT student_id, status FROM public.transcript_requests WHERE request_id = :request_id FOR UPDATE"
    );
    $requestStmt->execute([':request_id' => $requestId]);
    $request = $requestStmt->fetch(PDO::FETCH_ASSOC);
    if (!$request) {
        $conn->rollBack();
        transcriptJson(['status' => 'error', 'message' => 'ไม่พบคำขอเทียบโอน'], 404);
    }
    if ($request['status'] !== 'pending') {
        $conn->rollBack();
        transcriptJson(['status' => 'error', 'message' => 'คำขอนี้ได้รับการตรวจสอบไปแล้ว'], 409);
    }

    $studentId=(string)$request['student_id'];
    $planStmt=$conn->prepare("SELECT curriculum_id FROM public.student_curricula WHERE student_id=? AND status='active' ORDER BY enrolled_at DESC LIMIT 1 FOR SHARE");
    $planStmt->execute([$studentId]); $plan=$planStmt->fetchColumn();
    if ($plan===false) {
        $conn->rollBack();
        transcriptJson(['status'=>'error','message'=>'กรุณายืนยันสายการเรียนก่อนเทียบโอน'],409);
    }
    $courseStmt=$conn->prepare("SELECT c.course_id,COALESCE(c.official_code,c.code) code,c.name,c.credits,sc.status
       FROM public.curriculum_courses cc JOIN public.courses c USING(course_id)
       LEFT JOIN public.student_courses sc ON sc.student_id=? AND sc.course_id=c.course_id
       WHERE cc.curriculum_id=? AND c.course_id=? AND (cc.requirement_type='required' OR cc.auto_enroll OR sc.course_id IS NOT NULL)");
    $approval=$conn->prepare("INSERT INTO public.course_transfer_approvals(student_id,course_id,request_id,credits,approved_by)
       VALUES (?,?,?,?,?) ON CONFLICT(student_id,course_id) DO NOTHING");
    $enroll=$conn->prepare("INSERT INTO public.student_courses(student_id,course_id,status) VALUES (?,?,'completed')
       ON CONFLICT(student_id,course_id) DO UPDATE SET status='completed'");
    $progress=$conn->prepare("INSERT INTO public.lesson_progress
       (student_id,lesson_id,progress_type,is_transferred,grade,transfer_request_id,transferred_by,transferred_at,last_activity_at)
       SELECT ?,lesson_id,'transfer',TRUE,'TR',?,?,now(),now() FROM public.lessons WHERE course_id=?
       ON CONFLICT(student_id,lesson_id,progress_type) DO UPDATE SET is_transferred=TRUE,grade='TR',
       transfer_request_id=EXCLUDED.transfer_request_id,transferred_by=EXCLUDED.transferred_by,transferred_at=now(),last_activity_at=now()");
    $approvedCourses=[];
    foreach(array_keys($courseIds) as $courseId) {
       $courseStmt->execute([$studentId,$plan,$courseId]); $course=$courseStmt->fetch(PDO::FETCH_ASSOC);
       if(!$course || $course['status']==='completed') {
          $conn->rollBack(); transcriptJson(['status'=>'error','message'=>'พบวิชานอกแผนหรือวิชาที่ผ่านแล้ว'],409);
       }
       $approval->execute([$studentId,$courseId,$requestId,$course['credits'],$reviewerId]);
       if($approval->rowCount()!==1) {
          $conn->rollBack(); transcriptJson(['status'=>'error','message'=>'วิชานี้ได้รับอนุมัติเทียบโอนแล้ว'],409);
       }
       $enroll->execute([$studentId,$courseId]);
       $progress->execute([$studentId,$requestId,$reviewerId,$courseId]);
       $approvedCourses[]=['course_id'=>(string)$courseId,'course_code'=>$course['code'],'course_name'=>$course['name'],'credits'=>(float)$course['credits'],'lessons'=>[]];
    }

    $approvedBy = $reviewerName !== '' ? $reviewerName . ' (' . $reviewerId . ')' : $reviewerId;
    $approvedCoursesJson = json_encode(array_values($approvedCourses), JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    $finishStmt = $conn->prepare(
        "UPDATE public.transcript_requests
         SET status = 'approved', reviewed_by = :reviewer_id, reviewed_at = CURRENT_TIMESTAMP,
             approved_by = :approved_by, approved_at = CURRENT_TIMESTAMP,
             approved_courses = :approved_courses, reviewer_note = :reviewer_note
         WHERE request_id = :request_id AND status = 'pending'"
    );
    $finishStmt->execute([
        ':reviewer_id' => $reviewerId,
        ':approved_by' => $approvedBy,
        ':approved_courses' => $approvedCoursesJson,
        ':reviewer_note' => $reviewerNote !== '' ? $reviewerNote : null,
        ':request_id' => $requestId,
    ]);
    if ($finishStmt->rowCount() !== 1) throw new RuntimeException('ไม่สามารถยืนยันผลตรวจสอบได้');

    $conn->commit();
    transcriptJson([
        'status' => 'success',
        'message' => 'อนุมัติผลเทียบโอนเรียบร้อยแล้ว',
        'approved_courses' => count($approvedCourses),
    ]);
} catch (Throwable $e) {
    if (isset($conn) && $conn instanceof PDO && $conn->inTransaction()) $conn->rollBack();
    error_log('Transcript review processing failed: ' . $e->getMessage());
    transcriptJson(['status' => 'error', 'message' => 'บันทึกผลเทียบโอนไม่สำเร็จ กรุณาตรวจสอบการตั้งค่าฐานข้อมูล'], 500);
}
