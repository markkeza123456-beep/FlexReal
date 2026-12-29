<?php
declare(strict_types=1);

function studentSemesterView(PDO $conn,string $studentId): array {
 $q=$conn->prepare("WITH plan AS (
   SELECT curriculum_id FROM public.student_curricula WHERE student_id=? AND status='active' ORDER BY enrolled_at DESC LIMIT 1
  ), results AS (
   SELECT sc.course_id, (LOWER(COALESCE(sc.status,'')) IN ('passed','completed','tr')
    OR (COUNT(l.lesson_id)>0 AND COUNT(l.lesson_id) FILTER (WHERE
      COALESCE(lp.is_transferred,false) OR UPPER(COALESCE(lp.grade,''))='TR' OR qa.status='passed'
      OR (qa.status<>'pending_review' AND COALESCE(qa.total_score,0)>0 AND qa.score>=CEIL(qa.total_score)))=COUNT(l.lesson_id))) AS complete
   FROM public.student_courses sc
   LEFT JOIN public.lessons l ON l.course_id=sc.course_id
   LEFT JOIN public.lesson_progress_summary lp ON lp.student_id=sc.student_id AND lp.lesson_id=l.lesson_id
   LEFT JOIN LATERAL (SELECT status,score,total_score FROM public.quiz_attempts a WHERE a.student_id=sc.student_id AND a.lesson_id=l.lesson_id ORDER BY a.submitted_at DESC,a.attempt_number DESC LIMIT 1) qa ON true
   WHERE sc.student_id=? GROUP BY sc.course_id,sc.status
  )
  SELECT cc.course_id,cc.semesters,cc.requirement_type,cc.auto_enroll,COALESCE(r.complete,false) complete,(r.course_id IS NOT NULL) AS is_enrolled FROM plan
  JOIN public.curriculum_courses cc USING(curriculum_id)
  LEFT JOIN results r USING(course_id)");
 $q->execute([$studentId,$studentId]); $terms=[]; $pending=[]; $available=[]; $blockers=[]; $counts=[]; $unplaced=0;
 foreach($q->fetchAll(PDO::FETCH_ASSOC) as $r) {
  $list=json_decode((string)$r['semesters'],true) ?: [];
  $list=array_values(array_unique(array_filter(array_map('intval',$list),static fn($n)=>$n>=1 && $n<=6)));
  $terms[(string)$r['course_id']]=$list;
  $complete=in_array(strtolower((string)$r['complete']),['1','t','true','yes'],true);
  $isEnrolled=in_array(strtolower((string)$r['is_enrolled']),['1','t','true','yes'],true);
  $automatic=in_array(strtolower((string)$r['auto_enroll']),['1','t','true','yes'],true);
  $needed=$r['requirement_type']==='required' || $automatic || $isEnrolled;
  if($needed && !$list) $unplaced++;
  foreach($list as $n) {
   $available[$n]=true;
   if($needed) {
    $kind=$r['requirement_type']==='required'?'required':'elective';
    $counts[$n][$kind.'_total']=($counts[$n][$kind.'_total']??0)+1;
    if($complete) $counts[$n][$kind.'_done']=($counts[$n][$kind.'_done']??0)+1;
   }
   if($needed && !$complete) { $pending[$n]=true; $blockers[$n][]=(string)$r['course_id']; }
  }
 }
 $available=array_keys($available); sort($available);
 $pending=array_keys($pending); sort($pending);
 $current=$pending[0]??($available ? max($available) : 0);
 $unlocked=array_values(array_filter($available,static fn($n)=>$n <= $current));
 return ['courses'=>$terms,'available'=>$available,'current'=>$current,'unlocked'=>$unlocked,'blockers'=>$blockers,'counts'=>$counts,'unplaced'=>$unplaced];
}

function studentCourseTermAvailable(array $view, string $courseId): bool {
 $terms=$view['courses'][$courseId]??[];
 // Existing courses without a placement remain available until staff assigns a term.
 if(!$terms) return true;
 return min($terms) <= (int)($view['current']??0);
}

function studentLessonTermAvailable(PDO $conn, string $studentId, int $lessonId): bool {
 $q=$conn->prepare('SELECT course_id FROM public.lessons WHERE lesson_id=?');
 $q->execute([$lessonId]);
 $courseId=$q->fetchColumn();
 return $courseId !== false && studentCourseTermAvailable(studentSemesterView($conn,$studentId),(string)$courseId);
}
function studentSemesterLabel(int $n): string {
 return 'ม.'.(4+intdiv($n-1,2)).' เทอม '.(($n-1)%2+1);
}

function studentElectiveCreditProgress(PDO $conn, string $studentId): ?array {
 $q=$conn->prepare("WITH plan AS (
   SELECT curriculum_id, COALESCE(c.elective_credit_requirement,21) required
   FROM public.student_curricula sc JOIN public.curricula c USING(curriculum_id)
   WHERE sc.student_id=? AND sc.status='active' ORDER BY sc.enrolled_at DESC LIMIT 1
  ) SELECT plan.required, COALESCE(SUM(c.credits) FILTER (WHERE LOWER(COALESCE(sc.status,'')) IN ('active','passed','completed','tr')),0) selected
  FROM plan LEFT JOIN public.curriculum_courses cc ON cc.curriculum_id=plan.curriculum_id AND cc.requirement_type='elective'
  LEFT JOIN public.courses c ON c.course_id=cc.course_id
  LEFT JOIN public.student_courses sc ON sc.course_id=cc.course_id AND sc.student_id=?
  GROUP BY plan.required");
 $q->execute([$studentId,$studentId]);
 $row=$q->fetch(PDO::FETCH_ASSOC);
 return $row ? ['required'=>(float)$row['required'],'selected'=>(float)$row['selected']] : null;
}
