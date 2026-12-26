<?php
declare(strict_types=1);

function normalizeSubjectType(?string $type): string { return strtolower(trim((string) $type)) === 'required' ? 'required' : 'elective'; }
function findActiveCurriculumIdByLevel(PDO $conn, string $level): ?string {
    $stmt = $conn->prepare("SELECT curriculum_id FROM public.curricula WHERE level = :level AND status = 'active' AND NOT is_template ORDER BY curriculum_id LIMIT 1");
    $stmt->execute([':level' => $level]); $id = $stmt->fetchColumn(); return $id === false ? null : (string) $id;
}
function assignCurriculumToStudentByLevel(PDO $conn, string $studentId, string $level): ?string {
    $existing = $conn->prepare("SELECT curriculum_id FROM public.student_curricula WHERE student_id=? AND status='active' ORDER BY enrolled_at DESC LIMIT 1");
    $existing->execute([$studentId]);
    $assigned = $existing->fetchColumn();
    if ($assigned !== false) return (string) $assigned;
    // A level alone cannot distinguish study tracks. Staff choose when several plans exist.
    $available = $conn->prepare("SELECT curriculum_id FROM public.curricula WHERE level=? AND status='active' AND NOT is_template AND NOT jsonb_exists(structure_data, 'source') ORDER BY curriculum_id LIMIT 2");
    $available->execute([$level]);
    $ids = $available->fetchAll(PDO::FETCH_COLUMN);
    if (count($ids) !== 1) return null;
    $id = (string) $ids[0];
    $conn->prepare('INSERT INTO public.student_curricula (student_id, curriculum_id) VALUES (:student_id, :curriculum_id) ON CONFLICT (student_id, curriculum_id) DO NOTHING')->execute([':student_id' => $studentId, ':curriculum_id' => $id]);
    $conn->prepare("INSERT INTO public.student_courses (student_id, course_id) SELECT :student_id, cc.course_id FROM public.curriculum_courses cc WHERE cc.curriculum_id = :curriculum_id AND cc.requirement_type = 'required' ON CONFLICT (student_id, course_id) DO NOTHING")->execute([':student_id' => $studentId, ':curriculum_id' => $id]);
    return $id;
}
function assignCurriculumAndEnrollRequiredSubjects(PDO $conn, string $studentId, string $level): ?string { return assignCurriculumToStudentByLevel($conn, $studentId, $level); }
