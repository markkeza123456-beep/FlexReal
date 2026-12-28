<?php
declare(strict_types=1);
require_once __DIR__ . '/transcript_storage.php';

/** Read validated uploads into the server-side pending registration session until OTP verification. */
function readRegistrationDocuments(array $files, string $role): array
{
    if ($role !== 'student') return [];
    $documents = [];
    foreach (['qualification' => 'วุฒิการศึกษา', 'transfer' => 'เอกสารเทียบโอน'] as $key => $label) {
        $file = $files[$key] ?? null;
        $error = is_array($file) ? ($file['error'] ?? UPLOAD_ERR_NO_FILE) : UPLOAD_ERR_NO_FILE;
        if ($error === UPLOAD_ERR_NO_FILE && $key === 'transfer') continue;
        if ($error !== UPLOAD_ERR_OK || !is_array($file) || !is_uploaded_file((string) ($file['tmp_name'] ?? ''))) {
            throw new RuntimeException('กรุณาแนบ' . $label . 'ให้ครบถ้วน');
        }
        $size = filesize($file['tmp_name']);
        if ($size === false || $size < 1 || $size > 5 * 1024 * 1024) throw new RuntimeException($label . 'ต้องมีขนาดไม่เกิน 5 MB');
        $mime = (new finfo(FILEINFO_MIME_TYPE))->file($file['tmp_name']);
        $extensions = ['application/pdf' => 'pdf', 'image/jpeg' => 'jpg', 'image/png' => 'png'];
        if (!isset($extensions[$mime])) throw new RuntimeException($label . 'ต้องเป็นไฟล์ PDF, JPG หรือ PNG');
        $bytes = file_get_contents($file['tmp_name']);
        if ($bytes === false) throw new RuntimeException('อ่านไฟล์' . $label . 'ไม่สำเร็จ');
        $name = preg_replace('/[\x00-\x1F\x7F]/u', '', basename(str_replace('\\', '/', (string) $file['name']))) ?: ('document.' . $extensions[$mime]);
        if (function_exists('mb_substr')) $name = mb_substr($name, 0, 200, 'UTF-8');
        $documents[$key] = ['name' => $name, 'mime' => $mime, 'size' => $size, 'extension' => $extensions[$mime], 'bytes' => base64_encode($bytes)];
    }
    return $documents;
}

/** Refuse uploads if the dedicated registration bucket is missing or public. */
function registrationDocumentsPrivateBucket(): string
{
    [$url, $key] = transcriptStorageConfig();
    $bucket = 'flexreal-registration-documents';
    $curl = curl_init($url . '/storage/v1/bucket/' . rawurlencode($bucket));
    if ($curl === false) throw new RuntimeException('ตรวจสอบพื้นที่เก็บเอกสารไม่สำเร็จ');
    curl_setopt_array($curl, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 15,
        CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . $key, 'apikey: ' . $key],
    ]);
    $body = curl_exec($curl);
    $status = curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
    curl_close($curl);
    $metadata = json_decode((string) $body, true);
    if ($status !== 200 || !is_array($metadata) || ($metadata['public'] ?? true) !== false) {
        throw new RuntimeException('พื้นที่เก็บเอกสารสมัครยังไม่พร้อมใช้งาน');
    }
    return $bucket;
}

/** Upload only after OTP verification. The caller removes uploaded objects if DB creation fails. */
function uploadRegistrationDocuments(array $documents, array &$uploaded): void
{
    if (!$documents) return;
    $bucket = registrationDocumentsPrivateBucket();
    $prefix = 'registration/' . bin2hex(random_bytes(24));
    foreach ($documents as $type => $doc) {
        if (!in_array($type, ['qualification', 'transfer'], true)) throw new RuntimeException('Invalid document type');
        $bytes = base64_decode((string) $doc['bytes'], true);
        if ($bytes === false) throw new RuntimeException('Invalid document');
        $path = $prefix . '/' . $type . '.' . $doc['extension'];
        transcriptStorageUploadBytes($bucket, $path, $bytes, $doc['mime']);
        $uploaded[] = ['type' => $type, 'bucket' => $bucket, 'path' => $path, 'name' => $doc['name'], 'mime' => $doc['mime'], 'size' => $doc['size']];
    }
}
function removeUploadedRegistrationDocuments(array $uploaded): void
{
    foreach ($uploaded as $doc) {
        try { transcriptStorageDelete($doc['bucket'], $doc['path']); }
        catch (Throwable $error) { error_log('Registration document cleanup failed'); }
    }
}
