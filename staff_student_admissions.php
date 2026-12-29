<?php
session_start();
if (($_SESSION['role']??'')!=='staff' || empty($_SESSION['user_id'])) { header('Location: login.php'); exit; }
require __DIR__.'/config/db.php';
require __DIR__.'/curriculum_confirmation_lib.php';
$_SESSION['admissions_csrf'] ??= bin2hex(random_bytes(32));
$message='';
if ($_SERVER['REQUEST_METHOD']==='POST') {
 try {
  if (!hash_equals($_SESSION['admissions_csrf'],(string)($_POST['csrf']??'')) || ($_POST['reviewed']??'')!=='1') throw new RuntimeException('กรุณายืนยันผลตรวจวุฒิ');
  confirmStudentCurriculum($conn,(string)($_POST['student_id']??''),(string)($_POST['curriculum_id']??''),(string)$_SESSION['user_id'],(string)($_POST['note']??''));
  header('Location: staff_student_admissions.php?saved=1'); exit;
 } catch(Throwable $e) { $message=$e instanceof PDOException?'บันทึกไม่สำเร็จ':$e->getMessage(); }
}
$plans=$conn->query("SELECT curriculum_id,name,level FROM public.curricula WHERE status='active' AND NOT is_template AND accepting_students ORDER BY name")->fetchAll(PDO::FETCH_ASSOC);
$students=$conn->query("SELECT s.user_id,s.full_name,s.student_level,s.preferred_curriculum_id FROM public.students s
 WHERE NOT EXISTS (SELECT 1 FROM public.student_curricula sc WHERE sc.student_id=s.user_id AND sc.status='active')
 ORDER BY s.full_name")->fetchAll(PDO::FETCH_ASSOC);
$docs=$conn->prepare('SELECT document_id,document_type,original_name FROM public.registration_documents WHERE user_id=? ORDER BY document_type');
function admissionEsc($x): string { return htmlspecialchars((string)$x,ENT_QUOTES,'UTF-8'); }
?>
<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ยืนยันสายการเรียน</title>
<style>@media screen{html{zoom:.75}}body{font:16px system-ui,sans-serif;background:#f1f5fb;color:#213450;margin:0}main{max-width:900px;margin:auto;padding:24px}article{background:white;padding:22px;margin:18px 0;border:1px solid #d4dfed;border-radius:16px}select,textarea,button{font:inherit;padding:10px;max-width:100%;box-sizing:border-box}select,textarea{display:block;width:100%;margin:8px 0 14px;border:1px solid #b7c8df;border-radius:8px}button{background:#315d99;color:white;border:0;border-radius:8px;cursor:pointer}a{color:#315d99}.error{color:#a32929}</style></head><body><main>
<a href="staffdash.php">กลับหน้าเจ้าหน้าที่</a><h1>ยืนยันสายการเรียน</h1><p>ตรวจวุฒิและระดับชั้นของนักเรียนก่อนยืนยันสาย ระบบจะลงทะเบียนวิชาบังคับและวิชาเพิ่มเติมประจำสายหลังยืนยัน</p>
<?php if(isset($_GET['saved'])): ?><p>ยืนยันสายการเรียนแล้ว</p><?php endif; ?>
<?php if($message): ?><p class="error"><?=admissionEsc($message)?></p><?php endif; ?>
<?php if(!$students): ?><article>ไม่มีนักเรียนรอยืนยันสาย</article><?php endif; ?>
<?php foreach($students as $s): $docs->execute([$s['user_id']]); $files=$docs->fetchAll(PDO::FETCH_ASSOC); ?>
<article><h2><?=admissionEsc($s['full_name'])?></h2><p>ระดับที่สมัคร <?=admissionEsc($s['student_level'])?></p>
<h3>เอกสารการสมัคร</h3>
<?php if(!$files): ?><p>ไม่มีไฟล์แนบในระบบ กรุณาตรวจหลักฐานจากช่องทางของโรงเรียนและบันทึกผลตรวจ</p><?php endif; ?>
<?php foreach($files as $f): ?><p><a target="_blank" rel="noopener" href="registration_documents.php?inline=1&amp;id=<?=rawurlencode((string)$f['document_id'])?>"><?= $f['document_type']==='qualification'?'เปิดวุฒิการศึกษา':'เปิดเอกสารเทียบโอน' ?> · <?=admissionEsc($f['original_name'])?></a></p><?php endforeach; ?>
<form method="post"><input type="hidden" name="csrf" value="<?=admissionEsc($_SESSION['admissions_csrf'])?>"><input type="hidden" name="student_id" value="<?=admissionEsc($s['user_id'])?>">
<label>สายการเรียนที่จะยืนยัน<select name="curriculum_id" required><option value="">เลือกสายการเรียน</option>
<?php foreach($plans as $p) if($p['level']===$s['student_level']): ?><option value="<?=admissionEsc($p['curriculum_id'])?>" <?=(string)$p['curriculum_id']===(string)$s['preferred_curriculum_id']?'selected':''?>><?=admissionEsc($p['name'])?></option><?php endif; ?></select></label>
<label><input type="checkbox" name="reviewed" value="1" required> ตรวจวุฒิและระดับชั้นแล้ว</label>
<label>ผลการตรวจ / หลักฐานที่ใช้<textarea name="note" rows="2" required placeholder="เช่น ตรวจวุฒิ ม.3 ตรงกับข้อมูลสมัคร"></textarea></label>
<button type="submit">ยืนยันสายการเรียน</button></form></article>
<?php endforeach; ?></main></body></html>
