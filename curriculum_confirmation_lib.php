<?php
declare(strict_types=1);
function confirmStudentCurriculum(PDO $conn,string $studentId,string $curriculumId,string $actor,string $note): void {
 if ($studentId==='' || !ctype_digit($curriculumId) || trim($note)==='') throw new RuntimeException('กรุณาเลือกหลักสูตรและระบุผลตรวจวุฒิ');
 $conn->beginTransaction();
 try {
  $q=$conn->prepare('SELECT student_level FROM public.students WHERE user_id=? FOR UPDATE'); $q->execute([$studentId]); $level=$q->fetchColumn();
  if ($level===false) throw new RuntimeException('ไม่พบนักเรียน');
  $q=$conn->prepare("SELECT 1 FROM public.curricula WHERE curriculum_id=? AND level=? AND status='active' AND NOT is_template AND accepting_students FOR SHARE"); $q->execute([$curriculumId,$level]);
  if (!$q->fetchColumn()) throw new RuntimeException('หลักสูตรไม่พร้อมใช้งานหรือระดับไม่ตรงกับนักเรียน');
  $q=$conn->prepare("SELECT 1 FROM public.student_curricula WHERE student_id=? AND status='active' LIMIT 1"); $q->execute([$studentId]);
  if ($q->fetchColumn()) throw new RuntimeException('นักเรียนมีหลักสูตรที่ใช้งานอยู่แล้ว');
  $conn->prepare("INSERT INTO public.student_curricula(student_id,curriculum_id,status,confirmed_by,confirmed_at,qualification_review_note)
   VALUES (?,?,'active',?,now(),?) ON CONFLICT(student_id,curriculum_id) DO UPDATE SET status='active',completed_at=NULL,
   confirmed_by=EXCLUDED.confirmed_by,confirmed_at=now(),qualification_review_note=EXCLUDED.qualification_review_note")
   ->execute([$studentId,$curriculumId,$actor,trim($note)]);
  $conn->prepare("INSERT INTO public.student_courses(student_id,course_id) SELECT ?,course_id FROM public.curriculum_courses WHERE curriculum_id=? AND (requirement_type='required' OR auto_enroll) ON CONFLICT(student_id,course_id) DO NOTHING")->execute([$studentId,$curriculumId]);
  $conn->commit();
 } catch(Throwable $e) { if($conn->inTransaction()) $conn->rollBack(); throw $e; }
}
