<?php

function isValidThaiCitizenId(string $id): bool
{
    if (!preg_match('/^[1-9][0-9]{12}$/D', $id)) return false;
    $sum = 0;
    for ($i = 0; $i < 12; $i++) {
        $sum += (int) $id[$i] * (13 - $i);
    }
    return (11 - ($sum % 11)) % 10 === (int) $id[12];
}

function isValidRegistrationEmail(string $email): bool
{
    return strlen($email) <= 254
        && filter_var($email, FILTER_VALIDATE_EMAIL) !== false
        && str_contains(substr(strrchr($email, '@') ?: '', 1), '.');
}

function validateRegistrationPayload(PDO $conn, array $post): array
{
    $conn->exec('ALTER TABLE public.students ADD COLUMN IF NOT EXISTS pin_hash TEXT');
    $role = strtolower(trim((string) ($post['role'] ?? '')));
    $userId = str_replace(['-', ' ', "\t", "\r", "\n"], '', trim((string) ($post['userid'] ?? '')));
    $password = (string) ($post['password'] ?? '');
    $firstName = trim((string) ($post['firstname'] ?? $post['fullname'] ?? ''));
    $lastName = trim((string) ($post['lastname'] ?? ''));
    $fullName = trim($firstName . ' ' . $lastName);
    $email = strtolower(trim((string) ($post['email'] ?? '')));
    $phone = preg_replace('/\D+/', '', (string) ($post['phone'] ?? ''));
    $level = trim((string) ($post['level'] ?? ''));
    $studentId = str_replace(['-', ' ', "\t", "\r", "\n"], '', trim((string) ($post['link_student_id'] ?? '')));
    $studentPin = trim((string) ($post['student_pin'] ?? ''));
    $linkedStudentPin = trim((string) ($post['link_student_pin'] ?? ''));

    if (!in_array($role, ['student', 'teacher', 'parent'], true)) throw new RuntimeException('กรุณาเลือกบทบาทสมาชิกให้ถูกต้อง');
    if (!preg_match('/^[0-9]{13}$/', $userId)) throw new RuntimeException('เลขบัตรประชาชนต้องมีตัวเลข 13 หลัก');
    if (!isValidThaiCitizenId($userId)) throw new RuntimeException('เลขบัตรประชาชนไม่ผ่านการตรวจสอบ กรุณาตรวจเลขบนบัตรอีกครั้ง');
    if ($fullName === '') throw new RuntimeException('กรุณากรอกชื่อและนามสกุล');
    if (!isValidRegistrationEmail($email)) throw new RuntimeException('กรุณากรอกอีเมลที่ถูกต้องเพื่อรับ OTP');
    if (strlen($phone) !== 10) throw new RuntimeException('เบอร์โทรศัพท์ต้องมี 10 หลัก');
    if (!preg_match('/^(?=.*[A-Za-z])(?=.*[0-9])[A-Za-z0-9]{8,15}$/', $password)) throw new RuntimeException('รหัสผ่านต้องมีตัวอักษรภาษาอังกฤษและตัวเลข 8-15 ตัว');
    if ($password !== (string) ($post['confirm'] ?? '')) throw new RuntimeException('รหัสผ่านไม่ตรงกัน');
    if ($role === 'student' && $level === '') throw new RuntimeException('กรุณาเลือกระดับชั้น');
    $preferred = trim((string) ($post['preferred_curriculum'] ?? ''));
    if ($role === 'student') {
        if (!ctype_digit($preferred)) throw new RuntimeException('กรุณาเลือกสายการเรียนที่ต้องการสมัคร');
        $planCheck = $conn->prepare("SELECT 1 FROM public.curricula WHERE curriculum_id=? AND level=? AND status='active' AND accepting_students AND NOT is_template");
        $planCheck->execute([$preferred, $level]);
        if (!$planCheck->fetchColumn()) throw new RuntimeException('สายการเรียนไม่ตรงกับระดับชั้นหรือไม่ได้เปิดรับสมัคร');
    }
    if ($role === 'student' && !preg_match('/^[0-9]{6}$/', $studentPin)) throw new RuntimeException('กรุณาตั้ง PIN นักเรียน 6 หลัก');
    if ($role === 'parent' && $studentId !== '' && !preg_match('/^[0-9]{13}$/', $studentId)) throw new RuntimeException('เลขประจำตัวนักเรียนต้องมี 13 หลัก');
    if ($role === 'parent' && $studentId !== '') {
        if (!isValidThaiCitizenId($studentId)) throw new RuntimeException('เลขบัตรประชาชนนักเรียนไม่ผ่านการตรวจสอบ');
        if (!preg_match('/^[0-9]{6}$/', $linkedStudentPin)) throw new RuntimeException('กรุณากรอก PIN นักเรียน 6 หลัก');
        $studentCheck = $conn->prepare('SELECT pin_hash, parent_user_id FROM public.students WHERE user_id = :id');
        $studentCheck->execute([':id' => $studentId]);
        $linkedStudent = $studentCheck->fetch(PDO::FETCH_ASSOC);
        if (!$linkedStudent) throw new RuntimeException('ไม่พบนักเรียนที่ต้องการเชื่อมโยง');
        if (empty($linkedStudent['pin_hash']) || !password_verify($linkedStudentPin, (string) $linkedStudent['pin_hash'])) throw new RuntimeException('PIN นักเรียนไม่ถูกต้อง หรือยังไม่ได้ตั้ง PIN');
        if (!empty($linkedStudent['parent_user_id'])) throw new RuntimeException('นักเรียนคนนี้เชื่อมโยงกับผู้ปกครองแล้ว');
    }

    $idCheck = $conn->prepare('SELECT 1 FROM public.users WHERE user_id = :id');
    $idCheck->execute([':id' => $userId]);
    if ($idCheck->fetchColumn()) throw new RuntimeException('เลขบัตรประชาชนนี้มีบัญชีผู้ใช้งานแล้ว');

    // Email identifies a login across all roles, including inactive accounts.
    $emailCheck = $conn->prepare("SELECT EXISTS (
        SELECT 1 FROM (
            SELECT email FROM public.students
            UNION ALL SELECT email FROM public.teachers
            UNION ALL SELECT email FROM public.parents
            UNION ALL SELECT email FROM public.staff
        ) profiles WHERE LOWER(BTRIM(email)) = :email
    )");
    $emailCheck->execute([':email' => $email]);
    if ($emailCheck->fetchColumn()) throw new RuntimeException('อีเมลนี้มีบัญชีผู้ใช้งานแล้ว');

    return [
        'role' => $role,
        'user_id' => $userId,
        'password_hash' => password_hash($password, PASSWORD_DEFAULT),
        'full_name' => $fullName,
        'email' => $email,
        'phone' => $phone,
        'level' => $level,
        'preferred_curriculum' => $role === 'student' ? $preferred : null,
        'student_pin_hash' => $role === 'student' ? password_hash($studentPin, PASSWORD_DEFAULT) : null,
        'link_student_id' => $studentId,
        'link_student_pin' => $linkedStudentPin,
    ];
}

function createRegisteredUser(PDO $conn, array $data, array $documents = []): void
{
    if (!isValidThaiCitizenId((string) $data['user_id']) || !isValidRegistrationEmail((string) $data['email'])) {
        throw new RuntimeException('ข้อมูลเลขบัตรประชาชนหรืออีเมลไม่ถูกต้อง');
    }
    require_once __DIR__ . '/curriculum_subjects_lib.php';
    $conn->beginTransaction();
    try {
        $conn->prepare('INSERT INTO public.users (user_id, password_hash, role) VALUES (:id, :password_hash, :role)')
            ->execute([':id' => $data['user_id'], ':password_hash' => $data['password_hash'], ':role' => $data['role']]);

        if ($data['role'] === 'student') {
            $conn->prepare('INSERT INTO public.students (user_id, full_name, email, phone, student_level, pin_hash) VALUES (:id, :name, :email, :phone, :level, :pin_hash)')
                ->execute([':id' => $data['user_id'], ':name' => $data['full_name'], ':email' => $data['email'], ':phone' => $data['phone'] ?: null, ':level' => $data['level'], ':pin_hash' => $data['student_pin_hash']]);
            $planCheck = $conn->prepare("SELECT 1 FROM public.curricula WHERE curriculum_id=? AND level=? AND status='active' AND accepting_students AND NOT is_template FOR SHARE");
            $planCheck->execute([$data['preferred_curriculum'] ?? '', $data['level']]);
            if (!$planCheck->fetchColumn()) throw new RuntimeException('สายการเรียนที่เลือกไม่พร้อมใช้งาน กรุณาสมัครใหม่');
            $conn->prepare('UPDATE public.students SET preferred_curriculum_id=? WHERE user_id=?')
                ->execute([$data['preferred_curriculum'], $data['user_id']]);
        } elseif ($data['role'] === 'teacher') {
            $conn->prepare('INSERT INTO public.teachers (user_id, full_name, email, phone) VALUES (:id, :name, :email, :phone)')
                ->execute([':id' => $data['user_id'], ':name' => $data['full_name'], ':email' => $data['email'], ':phone' => $data['phone'] ?: null]);
        } else {
            if ($data['link_student_id'] !== '') {
                $studentCheck = $conn->prepare('SELECT pin_hash, parent_user_id FROM public.students WHERE user_id = :id FOR UPDATE');
                $studentCheck->execute([':id' => $data['link_student_id']]);
                $linkedStudent = $studentCheck->fetch(PDO::FETCH_ASSOC);
                if (!$linkedStudent) throw new RuntimeException('ไม่พบนักเรียนที่ต้องการเชื่อมโยง');
                if (empty($linkedStudent['pin_hash']) || !password_verify((string) $data['link_student_pin'], (string) $linkedStudent['pin_hash'])) throw new RuntimeException('PIN นักเรียนไม่ถูกต้อง หรือยังไม่ได้ตั้ง PIN');
                if (!empty($linkedStudent['parent_user_id'])) throw new RuntimeException('นักเรียนคนนี้เชื่อมโยงกับผู้ปกครองแล้ว');
            }
            $conn->prepare('INSERT INTO public.parents (user_id, full_name, email, phone) VALUES (:id, :name, :email, :phone)')
                ->execute([':id' => $data['user_id'], ':name' => $data['full_name'], ':email' => $data['email'], ':phone' => $data['phone'] ?: null]);
            if ($data['link_student_id'] !== '') {
                $conn->prepare('UPDATE public.students SET parent_user_id = :parent, updated_at = now() WHERE user_id = :student')
                    ->execute([':parent' => $data['user_id'], ':student' => $data['link_student_id']]);
            }
        }

        if ($data['role'] === 'student' && $documents) {
            $insertDocument = $conn->prepare('INSERT INTO public.registration_documents (user_id,document_type,bucket,object_path,original_name,mime_type,file_size) VALUES (?,?,?,?,?,?,?) RETURNING document_id');
            foreach ($documents as $document) {
                $insertDocument->execute([$data['user_id'],$document['type'],$document['bucket'],$document['path'],$document['name'],$document['mime'],$document['size']]);
                $documentId = $insertDocument->fetchColumn();
                if ($document['type'] === 'transfer') {
                    $conn->prepare('INSERT INTO public.transcript_requests (student_id,original_file_name,mime_type,file_size,registration_document_id) VALUES (?,?,?,?,?)')
                        ->execute([$data['user_id'],$document['name'],$document['mime'],$document['size'],$documentId]);
                }
            }
        }
        $conn->commit();
    } catch (Throwable $error) {
        if ($conn->inTransaction()) $conn->rollBack();
        throw $error;
    }
}
