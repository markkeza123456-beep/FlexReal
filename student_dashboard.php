<?php
if (session_status() !== PHP_SESSION_ACTIVE) session_start();
$studentPinResetCsrf = (string) ($_SESSION['student_pin_reset_csrf'] ?? bin2hex(random_bytes(32)));
$_SESSION['student_pin_reset_csrf'] = $studentPinResetCsrf;
$profileRole = strtolower((string) ($_SESSION['role'] ?? ''));
$profileContactReadonly = $profileRole === 'staff' ? '' : 'readonly';
if (!isset($_SESSION['user_id']) || $profileRole !== 'student') {
    header('Location: login.php');
    exit;
}
?>
<!DOCTYPE html>
<html lang="th">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Flexible Learning Hub - Student Portal</title>
    <link href="https://fonts.googleapis.com/css2?family=Kanit:wght@300;400;500;600;700&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="assets/css/student_dashboard.css?v=20261225-report-search">
    <link rel="stylesheet" href="assets/css/theme.css?v=20261022-mobile-layout-v2">
    <link rel="stylesheet" href="assets/css/responsive.css?v=20261022-student-mobile-report-overflow-v1">
    <link rel="stylesheet" href="assets/css/profile-layout.css?v=20261021-centered-profile-layout">
    <link rel="stylesheet" href="assets/css/learning-progress-report.css?v=20261225-grouped-days">
</head>
<body class="student-dashboard-page">
    <div class="dashboard-container">

        <aside class="sidebar">
            <a class="logo-section sidebar-brand-link" href="index.html" title="กลับหน้าหลักและรายวิชา">
                <img class="sidebar-brand-logo" src="images/flexible-learning-hub-logo-transparent.png" alt="Flexible Learning Hub">
            </a>
            <nav class="menu">
                <button type="button" class="menu-item active" id="btn-dashboard">
                    <span class="icon">⊞</span> แดชบอร์ด
                </button>
                <button type="button" class="menu-item" id="btn-lessons">
                    <span class="icon"></span> บทเรียน
                </button>
                <button type="button" class="menu-item" id="btn-reports">
                    <span class="icon"></span> รายงานผล
                </button>
                <a class="menu-item" href="upload_transcript.php" style="text-decoration:none;">
                    <span class="icon">⇧</span> ขอเทียบโอนหน่วยกิต
                </a>
            </nav>
            <a href="logout.php" class="btn-logout" onclick="return confirm('ต้องการออกจากระบบหรือไม่?')">
                <span></span> ออกจากระบบ
            </a>
            <button type="button" class="user-profile" id="btn-settings" title="แก้ไขโปรไฟล์">
                <div class="avatar" id="sidebarAvatar">-</div>
                <div class="user-info">
                    <p class="name" id="sidebarName">กำลังโหลด...</p>
                    <p class="role" id="sidebarRole">-</p>
                </div>
                <span style="margin-left:auto;font-size:0.8rem;color:var(--text-primary);">️</span>
            </button>
        </aside>


        <main class="main-content">


            <section id="dashboard-page" class="content-section">
                <header class="header">
                    <div class="welcome">
                        <h1>แดชบอร์ด</h1>
                        <p id="dashboardOwnerName"></p>
                        <p id="dashboardLoadError" class="dashboard-load-error" role="status" hidden></p>
                    </div>
                </header>

                <section class="content-card graduation-tracker" aria-labelledby="graduationTrackerTitle">
                    <div class="graduation-tracker-heading">
                        <div>
                            <h2 id="graduationTrackerTitle">ความคืบหน้าหลักสูตร</h2>
                            <p id="graduationTrackerMessage" class="graduation-tracker-message" role="status" aria-live="polite">กำลังคำนวณความคืบหน้า...</p>
                        </div>
                        <strong id="graduationCoursesLabel" class="graduation-credits-label">— / — วิชา</strong>
                    </div>
                    <div class="graduation-progress-track" role="progressbar" aria-label="ความคืบหน้ารายวิชาตามหลักสูตร" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
                        <div id="graduationProgressFill" class="graduation-progress-fill"></div>
                    </div>
                    <div class="graduation-tracker-footer">
                        <span id="graduationProgressPercent">0%</span>
                        <button type="button" id="graduationRequestBtn" class="btn-graduation-request" hidden>ยื่นขอจบการศึกษา</button>
                        <a id="graduationDownloadLink" class="btn-primary btn-graduation-download" href="#" hidden>ดาวน์โหลดใบสรุปผลการเรียน PDF</a>
                    </div>
                </section>

                <section class="content-card learning-report-card" aria-labelledby="learningReportTitle">
                    <div class="card-header" style="flex-wrap:wrap;gap:12px">
                        <div><h2 id="learningReportTitle">ความคืบหน้าการเรียนรู้ย้อนหลัง</h2><p id="learningProgressSummary" aria-live="polite">กำลังโหลดข้อมูล...</p></div>
                        <div class="learning-range-controls" role="group" aria-label="เลือกช่วงเวลารายงาน">
                            <button type="button" class="learning-range-btn is-active" data-learning-days="1" aria-pressed="true">วันนี้</button>
                            <button type="button" class="learning-range-btn" data-learning-days="3" aria-pressed="false">ย้อนหลัง 3 วัน</button>
                            <button type="button" class="learning-range-btn" data-learning-days="7" aria-pressed="false">ย้อนหลัง 7 วัน</button>
                        </div>
                    </div>
                    <div class="table-responsive"><table class="data-table learning-timeline-table"><thead><tr><th>เวลา — กิจกรรม</th></tr></thead><tbody id="learningProgressBody"><tr><td style="text-align:center">กำลังโหลด...</td></tr></tbody></table></div>
                    <nav class="learning-pagination" aria-label="เปลี่ยนหน้ารายงาน">
                        <button type="button" class="learning-pagination-btn" id="learningProgressPrev" aria-label="ไปหน้าก่อนหน้า"><span aria-hidden="true">‹</span> ก่อนหน้า</button>
                        <button type="button" class="learning-pagination-btn is-next" id="learningProgressNext" aria-label="ไปหน้าถัดไป">ถัดไป <span aria-hidden="true">›</span></button>
                    </nav>
                </section>

                <section class="stats-grid student-stats-grid">
                    <div class="stat-card orange">
                        <p class="label">รายวิชาบนเว็บไซต์</p>
                        <p class="value" id="statCourseCount">0</p>
                        <span class="sub-value">วิชาที่เปิดสอนทั้งหมด</span>
                    </div>
                    <div class="stat-card blue">
                        <p class="label">ครั้งที่ส่งข้อสอบ</p>
                        <p class="value" id="statAvgProgress">0/0</p>
                        <span class="sub-value" id="statQuizAttemptCoverage">รวมบทเรียนของวิชาที่ลงทะเบียน</span>
                    </div>
                    <div class="stat-card green">
                        <p class="label">คะแนนสะสม</p>
                        <p class="value" id="statAvgScore">0/0</p>
                        <span class="sub-value">ข้อเขียนจะเพิ่มเมื่อครูตรวจผ่าน</span>
                    </div>
                </section>

                <section class="content-card">
                    <div class="card-header">
                        <h2>ความคืบหน้าการเรียน</h2>
                        <input type="text" id="courseSearch" placeholder="ค้นหาวิชาเรียน...">
                    </div>
                    <div class="table-responsive">
                        <table class="data-table course-progress-table">
                            <colgroup>
                                <col class="course-col-number">
                                <col class="course-col-name">
                                <col class="course-col-progress">
                                <col class="course-col-result">
                            </colgroup>
                            <thead>
                                <tr>
                                    <th>ลำดับ</th>
                                    <th>รายวิชาทั้งหมดบนเว็บไซต์</th>
                                    <th>ความคืบหน้า</th>
                                    <th>สถานะผลการเรียน</th>
                                </tr>
                            </thead>
                            <tbody id="courseTableBody"></tbody>
                        </table>
                    </div>
                </section>
            </section>


            <section id="lesson-page" class="content-section" style="display: none;">
                <header class="header">
                    <div class="welcome">
                        <h1>บทเรียนของฉัน</h1>
                    </div>
                </header>
                <div class="lessons-container" id="lessons-list"></div>
            </section>

            <section id="reports-page" class="content-section" style="display: none;">
                <header class="header">
                    <div class="welcome"><h1>รายงานผลการเรียน</h1><p id="reportStudent"></p><p class="report-filter-note">ตัวเลขและตารางด้านล่างเปลี่ยนตามรายวิชาที่เลือก</p></div>
                    <div class="report-actions">
                        <label class="sr-only" for="reportCourseFilter">เลือกวิชา</label>
                        <select id="reportCourseFilter" aria-label="กรองรายงานตามรายวิชา"><option value="all">ทุกรายวิชา</option></select>
                        <button type="button" class="report-action-btn secondary" id="reportPrintBtn">พิมพ์รายงาน</button>
                    </div>
                </header>
                <div class="report-summary" id="reportSummary"></div>
                <aside class="report-guide" aria-label="คำอธิบายรายงานผลการเรียน">
                    <div class="report-guide-heading"><span aria-hidden="true">i</span><div><h2>อ่านรายงานนี้อย่างไร</h2><p>เลือกดูได้ทั้งภาพรวมรายวิชาและผลสอบแยกเป็นรายบท</p></div></div>
                    <div class="report-guide-grid">
                        <p><strong>ความคืบหน้า</strong>คำนวณจากจำนวนบทที่มีผลสอบหรือเทียบโอน เทียบกับบททั้งหมด</p>
                        <p><strong>คะแนนรวม</strong>รวมคะแนนที่ตรวจแล้ว ข้อเขียนที่ยังรอตรวจจะยังไม่ถูกรวม</p>
                        <p><strong>ผลรายบท</strong>แยกคะแนนปรนัย ข้อเขียน สถานะผลสอบ และกดดูเฉลยได้</p>
                    </div>
                </aside>
                <section class="content-card report-card">
                    <div class="card-header"><div><h2>ภาพรวมแต่ละรายวิชา</h2><p class="report-section-help">ดูจำนวนบทที่มีผล คะแนนสะสม และข้อเขียนที่ยังรอตรวจ</p></div></div>
                    <div class="table-responsive"><table class="data-table report-table course-report-table"><thead><tr><th>รายวิชา</th><th>ประเภท</th><th>บทที่มีผล / ทั้งหมด</th><th>ความคืบหน้า</th><th>คะแนนสะสม</th><th>ข้อเขียนรอตรวจ</th></tr></thead><tbody id="courseReportBody"></tbody></table></div>
                </section>
                <section class="content-card report-card">
                    <div class="card-header report-lesson-header"><div><h2>รายละเอียดผลสอบรายบท</h2><p class="report-section-help">คะแนนแสดงเป็นคะแนนที่ได้ / คะแนนเต็ม · กด “ดูเฉลย” เพื่อเปิดคำตอบ</p></div><div class="report-lesson-tools"><label class="sr-only" for="reportLessonSearch">ค้นหาวิชาหรือบทเรียน</label><input id="reportLessonSearch" type="search" placeholder="ค้นหาวิชาหรือบทเรียน"><span id="reportLessonCount" class="report-meta"></span></div></div>
                    <div class="table-responsive">
                        <table class="data-table report-table lesson-report-table">
                            <colgroup>
                                <col style="width:18%"><col style="width:18%"><col style="width:12%">
                                <col style="width:12%"><col style="width:12%"><col style="width:11%"><col style="width:17%">
                            </colgroup>
                            <thead><tr><th>รายวิชา</th><th>บทเรียน</th><th class="report-center">คะแนนปรนัย</th><th class="report-center">คะแนนข้อเขียน</th><th class="report-center">คะแนนรวม</th><th class="report-center">สถานะผลการเรียน</th><th>เฉลย</th></tr></thead>
                            <tbody id="lessonReportBody"></tbody>
                        </table>
                    </div>
                </section>
            </section>


            <section id="settings-page" class="content-section" style="display: none;">
                <header class="header profile-settings-header">
                    <div class="welcome">
                        <h1>ตั้งค่าโปรไฟล์</h1>
                        <p>จัดการข้อมูลส่วนตัวและรหัสผ่านของคุณ</p>
                    </div>
                </header>

                <div class="settings-wrapper profile-settings-layout">


                    <div class="content-card settings-card profile-settings-card">
                        <h2 class="settings-card-title"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="9" r="3"/><path d="M6.8 18a5.5 5.5 0 0 1 10.4 0"/></svg> โปรไฟล์นักเรียน</h2>

                        <div class="avatar-section">
                            <div class="avatar-picker" title="รูปโปรไฟล์">
                                <div class="avatar-large" id="avatarDisplay">
                                    <img id="avatarImg" src="" alt="" style="display:none;width:100%;height:100%;object-fit:cover;border-radius:50%">
                                    <span id="avatarInitial">-</span>
                                </div>
                                <input type="file" id="avatarFileInput" accept="image/*" hidden onchange="previewAvatar(this)">
                                <button type="button" class="avatar-change-button" onclick="document.getElementById('avatarFileInput').click()" aria-label="เปลี่ยนรูปโปรไฟล์" title="เปลี่ยนรูปโปรไฟล์"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M14 4h-4l-2 3H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3"/></svg></button>
                            </div>
                            <div class="avatar-info">
                                <div class="avatar-name" id="displayName">กำลังโหลด...</div>
                                <div class="avatar-role" id="profileRole">-</div>
                                <div class="avatar-hint">รูปโปรไฟล์</div>
                            </div>
                        </div>

                        <div class="settings-form">
                            <div class="settings-row">
                                <div class="settings-field"><label class="settings-label">ชื่อ</label><input type="text" class="settings-input" id="profileFirstName" autocomplete="given-name"></div>
                                <div class="settings-field"><label class="settings-label">นามสกุล</label><input type="text" class="settings-input" id="profileLastName" autocomplete="family-name"></div>
                            </div>
                            <div class="settings-row">
                                <div class="settings-field"><label class="settings-label">เลขบัตรประจำตัวประชาชน</label><input type="text" class="settings-input profile-readonly" id="profileNationalId" <?= $profileContactReadonly ?>></div>
                                <div class="settings-field"><label class="settings-label">อีเมล</label><input type="email" class="settings-input profile-readonly" id="profileEmail" <?= $profileContactReadonly ?>></div>
                            </div>
                            <div class="settings-row">
                                <div class="settings-field"><label class="settings-label">เบอร์โทรศัพท์</label><input type="tel" class="settings-input profile-readonly" id="profilePhone" <?= $profileContactReadonly ?>></div>
                                <div class="settings-field"><label class="settings-label">บ้านเลขที่ / ถนน</label><input type="text" class="settings-input profile-readonly" id="profileAddressLine" <?= $profileContactReadonly ?>></div>
                            </div>
                            <div class="settings-row">
                                <div class="settings-field"><label class="settings-label">ตำบล / แขวง</label><input type="text" class="settings-input profile-readonly" id="profileSubdistrict" <?= $profileContactReadonly ?>></div>
                                <div class="settings-field"><label class="settings-label">อำเภอ / เขต</label><input type="text" class="settings-input profile-readonly" id="profileDistrict" <?= $profileContactReadonly ?>></div>
                            </div>
                            <div class="settings-row">
                                <div class="settings-field"><label class="settings-label">จังหวัด</label><input type="text" class="settings-input profile-readonly" id="profileProvince" <?= $profileContactReadonly ?>></div>
                                <div class="settings-field"><label class="settings-label">รหัสไปรษณีย์</label><input type="text" class="settings-input profile-readonly" id="profilePostalCode" <?= $profileContactReadonly ?>></div>
                            </div>
                            <div class="settings-field"><label class="settings-label">ชั้นเรียน</label><input type="text" class="settings-input profile-readonly" id="profileClass" readonly></div>
                        </div>

                        <div id="profileFeedback" class="profile-feedback" style="display:none;"></div>
                        <button class="btn-save-profile" id="saveProfileBtn" onclick="saveProfile()">บันทึกข้อมูล</button>
                    </div>

                    <div class="content-card settings-card password-settings-card">
                        <h2 class="settings-card-title">&#128272; เปลี่ยนรหัสผ่าน</h2>
                        <div class="pwd-section">
                            <div class="settings-form">
                                <div class="settings-field">
                                    <label class="settings-label">รหัสผ่านปัจจุบัน</label>
                                    <div class="pwd-input-wrap">
                                        <input type="password" class="settings-input" id="pwdCurrent" placeholder="ใส่รหัสผ่านปัจจุบัน">
                                        <button type="button" onclick="togglePwd('pwdCurrent',this)" class="pwd-toggle-btn" aria-label="แสดงรหัสผ่าน" title="แสดงรหัสผ่าน"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg></button>
                                    </div>
                                </div>
                                <div class="settings-field">
                                    <label class="settings-label">รหัสผ่านใหม่</label>
                                    <div class="pwd-input-wrap">
                                        <input type="password" class="settings-input" id="pwdNew" placeholder="อย่างน้อย 6 ตัวอักษร" oninput="checkPwdStrength(this.value)">
                                        <button type="button" onclick="togglePwd('pwdNew',this)" class="pwd-toggle-btn" aria-label="แสดงรหัสผ่าน" title="แสดงรหัสผ่าน"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg></button>
                                    </div>
                                    <div id="pwdStrengthWrap" style="display:none;margin-top:8px">
                                        <div class="strength-bar-bg">
                                            <div id="pwdStrengthBar" class="strength-bar-fill"></div>
                                        </div>
                                        <div id="pwdStrengthLabel" class="strength-label"></div>
                                    </div>
                                </div>
                                <div class="settings-field">
                                    <label class="settings-label">ยืนยันรหัสผ่านใหม่</label>
                                    <div class="pwd-input-wrap">
                                        <input type="password" class="settings-input" id="pwdConfirm" placeholder="พิมพ์รหัสผ่านใหม่อีกครั้ง" oninput="checkPwdMatch()">
                                        <button type="button" onclick="togglePwd('pwdConfirm',this)" class="pwd-toggle-btn" aria-label="แสดงรหัสผ่าน" title="แสดงรหัสผ่าน"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg></button>
                                    </div>
                                    <div id="pwdMatchMsg" class="pwd-match-msg"></div>
                                </div>
                            </div>
                        </div>

                        <div style="margin-top:12px;text-align:right;"><a href="student_forgot_pin.php" style="color:var(--text-secondary);font-size:.9rem;text-decoration:underline;">ลืม PIN</a></div>
                        <div id="passwordFeedback" class="profile-feedback" style="display:none;"></div>
                        <button class="btn-save-profile" id="changePasswordBtn" onclick="changePassword()">เปลี่ยนรหัสผ่าน</button>
                    </div>


                </div>
            </section>

        </main>
    </div>
    <script src="assets/js/student_dashboard.js?v=20261225-report-search"></script>
    <script src="assets/js/learning_progress_report.js?v=20261225-grouped-days-no-links"></script>
    <script src="assets/js/responsive.js?v=20261022-menu-auto-close" defer></script>
</body>
</html>
