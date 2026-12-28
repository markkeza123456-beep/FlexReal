<?php
if (PHP_SAPI !== 'cli') {http_response_code(404);exit;}
require __DIR__.'/../../config/db.php';
$conn->beginTransaction();
try {
 $plans=$conn->query("SELECT curriculum_id,code,elective_rules,total_credits FROM public.curricula WHERE code LIKE 'TUP2568-%' OR code LIKE 'LIVE-TUP2568-%' FOR UPDATE")->fetchAll(PDO::FETCH_ASSOC);
 $get=$conn->prepare("SELECT cc.course_id,c.credits,cc.requirement_type FROM public.curriculum_courses cc JOIN public.courses c USING(course_id) WHERE cc.curriculum_id=?");
 $mark=$conn->prepare("UPDATE public.curriculum_courses SET auto_enroll=true WHERE curriculum_id=? AND course_id=? AND requirement_type='elective'");
 foreach($plans as $plan) {
  $get->execute([$plan['curriculum_id']]); $credits=[]; $required=0; $already=false;
  foreach($get->fetchAll(PDO::FETCH_ASSOC) as $c) { $credits[(string)$c['course_id']]=(int)round((float)$c['credits']*2); if($c['requirement_type']==='required') $required+=(float)$c['credits']; }
  $rules=json_decode($plan['elective_rules'],true) ?: []; $used=[]; $ok=true;
  foreach($rules as $r) {
   $target=(int)round((float)$r['credits']*2); $options=[];
   foreach($r['options'] as $o) {
    $ids=array_map('strval',$o['course_ids']); $v=0;
    foreach($ids as $id) { if(isset($used[$id]) || !isset($credits[$id])) continue 2; $v+=$credits[$id]; }
    if($r['mode']==='one') { if($v===$target) {$options=$ids;break;} }
    elseif(count($ids)===1 && $v>0) $options[$ids[0]]=$v;
   }
   if($r['mode']==='credits') {
    $sums=[0=>[]];
    foreach($options as $id=>$v) foreach(array_reverse($sums,true) as $sum=>$ids) {
     $next=$sum+$v; if($next<=$target && !isset($sums[$next])) $sums[$next]=array_merge($ids,[(string)$id]);
    }
    $options=$sums[$target]??[];
   }
   if(!$options) {$ok=false;break;}
   foreach($options as $id) $used[(string)$id]=true;
  }
  $sum=$required; foreach(array_keys($used) as $id) $sum+=$credits[(string)$id]/2;
  if(!$ok || abs($sum-(float)$plan['total_credits'])>0.001) {echo "Needs school configuration: ".$plan['code']."\n";continue;}
  foreach(array_keys($used) as $id) $mark->execute([$plan['curriculum_id'],$id]);
  echo "Prepared: ".$plan['code']."\n";
 }
 $conn->commit();
} catch(Throwable $e) {if($conn->inTransaction()) $conn->rollBack();throw $e;}
