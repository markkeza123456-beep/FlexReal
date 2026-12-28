<?php
http_response_code(403);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
echo json_encode(['status'=>'error','message'=>'กรุณาแนบเอกสารเทียบโอนตอนสมัครนักเรียน'], JSON_UNESCAPED_UNICODE);
exit;
