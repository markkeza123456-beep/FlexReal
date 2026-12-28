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
  SELECT cc.course_id,cc.semesters,COALESCE(r.complete,false) complete,(r.course_id IS NOT NULL) AS is_enrolled FROM plan
  JOIN public.curriculum_courses cc USING(curriculum_id)
  LEFT JOIN results r USING(course_id)");
 $q->execute([$studentId,$studentId]); $terms=[]; $pending=[]; $available=[];
 foreach($q->fetchAll(PDO::FETCH_ASSOC) as $r) {
  $list=json_decode((string)$r['semesters'],true) ?: [];
  $list=array_values(array_unique(array_filter(array_map('intval',$list),static fn($n)=>$n>=1 && $n<=6)));
  $terms[(string)$r['course_id']]=$list;
  $complete=in_array(strtolower((string)$r['complete']),['1','t','true','yes'],true);
  $isEnrolled=in_array(strtolower((string)$r['is_enrolled']),['1','t','true','yes'],true);
  foreach($list as $n) { $available[$n]=true; if($isEnrolled && !$complete) $pending[$n]=true; }
 }
 $available=array_keys($available); sort($available);
 $pending=array_keys($pending); sort($pending);
 return ['courses'=>$terms,'available'=>$available,'current'=>$pending[0]??($available ? max($available) : 0)];
}
function studentSemesterLabel(int $n): string {
 return 'ม.'.(4+intdiv($n-1,2)).' เทอม '.(($n-1)%2+1);
}
