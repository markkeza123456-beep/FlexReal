
let currentSubjectId = '';
let currentCourseName = '';
let currentCourseType = null;
let enrolledCourses = {};
let courseIdByName = {};
let currentLessonsData = [];
let currentProgressSummary = null;
let currentPassedLessons = new Set();
let currentUser = { logged_in: false, role: '' };
let currentAssignmentsData = [];
let currentAssignmentId = '';
let currentAssignmentSubmissions = {};
const LESSON_VIDEO_FILES = [
    'videos/lesson1.mp4.mp4',
    'videos/lesson-thai.mp4',
    'videos/lesson-english.mp4',
    'videos/lesson-math.mp4',
    'videos/lesson-social.mp4'
];


const VIDEO_CACHE_BUST = '';
const SUBJECT_IMAGE_ENDPOINT = 'subject_image.php';
const QUIZ_PASS_RATIO = 0.8;

const REQUEST_TIMEOUT_MS = 10000;
const courseProgressRequests = new Map();
let activeVideoProgressSaver = null;
let activeVideoProgressBeacon = null;
let activeVideoProgressTimer = null;
let pendingVideoProgressSave = Promise.resolve(true);





const SUBJECT_IMAGE_OVERRIDES = {





};

function pick(obj, ...keys) {
    for (const key of keys) {
        if (obj && obj[key] !== undefined && obj[key] !== null) return obj[key];
    }
    return '';
}

function escapeHtml(text) {
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function normalizeSubjectType(value) {
    const normalized = String(value ?? '').trim().toLowerCase();
    if (['required', 'compulsory'].includes(normalized)) return 'required';
    if (normalized === 'elective') return 'elective';
    return null;
}

function isTruthy(value) {
    const normalized = String(value ?? '').trim().toLowerCase();
    return normalized === '1' || normalized === 'true' || normalized === 't' || normalized === 'yes';
}

function isStudentLoggedIn() {
    return Boolean(currentUser?.logged_in) && String(currentUser?.role || '').toLowerCase() === 'student';
}

function primeCourseCache(courses) {
    courseIdByName = {};
    (Array.isArray(courses) ? courses : []).forEach((course) => {
        const subjectId = pick(course, 'subjects_id', 'Subjects_ID', 'course_id');
        const subjectName = pick(course, 'subjects_name', 'Subjects_Name', 'name');
        if (subjectName) courseIdByName[subjectName] = subjectId;
        if (subjectId) {
            enrolledCourses[subjectId] = isTruthy(pick(course, 'is_enrolled', 'Is_Enrolled'));
        }
    });
}

function getDashboardUrlForRole(role) {
    const map = {
        student: 'student_dashboard.php',
        teacher: 'teacherdash.php',
        staff: 'staffdash.php',
        director: 'director_dash.php',
        parent: 'parent_dashboard.php'
    };
    return map[String(role || '').toLowerCase()] || 'index.php';
}

function formatDisplayName(fullName, maxLength = 18) {
    const name = String(fullName || '').trim();
    if (!name) return 'ผู้ใช้งาน';
    if (name.length <= maxLength) return name;
    return `${name.slice(0, maxLength)}...`;
}

function appendCacheBust(path) {
    const safePath = String(path || '').trim();
    if (!safePath) return '';
    if (!VIDEO_CACHE_BUST) return safePath;
    const separator = safePath.includes('?') ? '&' : '?';
    return `${safePath}${separator}v=${VIDEO_CACHE_BUST}`;
}

async function fetchJsonWithTimeout(url, options = {}, timeoutMs = REQUEST_TIMEOUT_MS) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(url, { ...options, signal: controller.signal });
    } finally {
        window.clearTimeout(timer);
    }
}


function buildLessonsFromDB(lessons) {
    const normalized = Array.isArray(lessons) ? lessons : [];
    return normalized.map((lsn, index) => {
        const lsnId = pick(lsn, 'lesson_id', 'lessons_id', 'Lesson_ID', 'Lessons_ID') || `tmp_${index}`;
        const lsnName = pick(lsn, 'title', 'lessons_name', 'Title', 'Lessons_Name') || `บทเรียนที่ ${index + 1}`;
        return {
            index: Number(pick(lsn, 'position', 'lesson_index', 'Position')) || index + 1,
            id: lsnId,
            title: lsnName,
            content: pick(lsn, 'lesson_content', 'Lesson_Content', 'content', 'Content') || '',
            documentPath: pick(lsn, 'document_path', 'Document_Path') || '',
            documentName: pick(lsn, 'document_name', 'Document_Name') || '',
            videoPath: pick(lsn, 'video_path', 'Video_Path') || '',
            videoName: pick(lsn, 'video_name', 'Video_Name') || '',
            videoUrl: pick(lsn, 'video_url', 'Video_Url') || '',
            isPlaceholder: isTruthy(pick(lsn, 'is_placeholder', 'Is_Placeholder')),
            expanded: false
        };
    });
}

function isLessonPassed(lessonIndex) { return currentPassedLessons.has(Number(lessonIndex)); }

function getLessonProgressMap() {
    const map = new Map();
    const lessons = Array.isArray(currentProgressSummary?.lessons) ? currentProgressSummary.lessons : [];
    lessons.forEach((row) => {
        const idx = Number(row.lesson_index || 0);
        if (idx > 0) map.set(idx, row);
    });
    return map;
}

function canAccessLesson(lessonIndex) {
    if (Number(lessonIndex) <= 1) return true;
    return isLessonPassed(Number(lessonIndex) - 1);
}

function hasReadLessonDocument(lessonIndex) {
    const progressMap = getLessonProgressMap();
    const row = progressMap.get(Number(lessonIndex)) || {};
    return Number(row.document_progress_percent || 0) >= 100;
}

function hasCompletedLessonVideo(lessonIndex) {
    const progressMap = getLessonProgressMap();
    const row = progressMap.get(Number(lessonIndex)) || {};
    return Number(row.video_progress_percent || 0) >= 100;
}

function isVideoUnlocked(lessonIndex) {
    if (!canAccessLesson(lessonIndex)) return false;
    const lesson = getLessonRecord(lessonIndex);
    const hasUploadedVideo = Boolean(String(lesson?.videoPath || lesson?.videoUrl || '').trim());
    if (hasUploadedVideo) return true;
    return hasReadLessonDocument(lessonIndex);
}

function isQuizUnlocked(lessonIndex) {
    if (!canAccessLesson(lessonIndex)) return false;
    return hasReadLessonDocument(lessonIndex) && hasCompletedLessonVideo(lessonIndex);
}

function getLessonLockMessage(lessonIndex) {
    if (!canAccessLesson(lessonIndex)) return `ปลดล็อกเมื่อผ่านแบบทดสอบบทที่ ${Number(lessonIndex) - 1}`;
    if (!hasReadLessonDocument(lessonIndex)) return 'ต้องอ่านบทเรียนให้จบก่อน';
    const lesson = getLessonRecord(lessonIndex);
    const hasUploadedVideo = Boolean(String(lesson?.videoPath || lesson?.videoUrl || '').trim());
    if (!hasCompletedLessonVideo(lessonIndex) && hasUploadedVideo) return 'ต้องชมวิดีโอให้จบก่อนเริ่ม Quiz';
    return '';
}

function getLessonStatusInfo(lessonIndex) {
    const progressMap = getLessonProgressMap();
    const row = progressMap.get(Number(lessonIndex)) || {};
    const score = Number(row.best_quiz_score || 0);
    const total = Number(row.quiz_total_score || 0);
    const hasAttempt = total > 0;
    const passed = hasAttempt ? (score / Math.max(total, 1)) >= QUIZ_PASS_RATIO : isLessonPassed(lessonIndex);

    const progress = Number(row.progress_percent || 0);
    if (passed) return { label: 'ผ่าน', color: '#1e8449', bg: '#eafaf1', scoreText: hasAttempt ? `${score}/${total}` : '-', progress };
    if (hasAttempt) return { label: 'ไม่ผ่าน', color: '#c0392b', bg: '#fdecea', scoreText: `${score}/${total}`, progress };
    return { label: 'ยังไม่ทำ', color: '#7f8c8d', bg: '#f4f6f7', scoreText: '-', progress };
}


function renderLessonAccordion(containerId) {
    const container = document.getElementById(containerId);
    if (!container) return;


    if (!currentLessonsData || currentLessonsData.length === 0) {
        container.innerHTML = `
            <div style="text-align:center; padding:40px 20px; color:#888; background:#fafafa; border:2px dashed #ddd; border-radius:12px; margin-top: 15px;">
                <div style="font-size:32px; margin-bottom:10px;"></div>
                <h3 style="color:#555; margin-bottom:5px;">วิชานี้ยังไม่มีบทเรียน</h3>
                <p style="font-size:14px;">โปรดรออาจารย์ผู้สอนเพิ่มเนื้อหาเข้าสู่ระบบ</p>
            </div>
        `;
        container.style.display = 'block';
        return;
    }

    const html = currentLessonsData.map((lesson) => {
        const status = getLessonStatusInfo(lesson.index);
        if (lesson.isPlaceholder) {
            return `
            <div class="lesson-accordion is-expanded lesson-placeholder">
                <div class="lesson-header" style="cursor:default;">
                    <span>บทที่ ${lesson.index}: ${escapeHtml(lesson.title)}</span>
                    <span class="lesson-chevron">•</span>
                </div>
                <div class="lesson-body">
                    <div class="curriculum-list">
                        <div class="assignment-empty-state" style="margin-top: 6px;">
                            <strong>บทเรียนนี้ยังไม่มีเนื้อหา</strong>
                    <div>บทเรียนนี้ยังไม่มีข้อมูลจากผู้สอน</div>
                        </div>
                    </div>
                </div>
            </div>
        `;
        }
        return `
            <div id="lesson-${lesson.index}" class="lesson-accordion ${lesson.expanded ? 'is-expanded' : 'is-collapsed'}">
            <button type="button" class="lesson-header" onclick="toggleLesson(${lesson.index})" aria-expanded="${lesson.expanded ? 'true' : 'false'}">
                <span>บทที่ ${lesson.index}: ${escapeHtml(lesson.title)}</span>
                <span class="lesson-chevron">${lesson.expanded ? '▴' : '▾'}</span>
            </button>
            <div class="lesson-body">
                <div class="curriculum-list">
                    <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:0 0 10px;">
                        <span style="padding:4px 10px;border-radius:999px;font-size:12px;font-weight:600;color:${status.color};background:${status.bg};">สถานะ: ${status.label}</span>
                        <span style="font-size:12px;color:#2c3e50;">คะแนนบทนี้: ${status.scoreText}</span>
                        <span style="font-size:12px;color:#2c3e50;">ความคืบหน้า: ${status.progress}%</span>
                    </div>
                    ${!canAccessLesson(lesson.index) ? `<p style="margin:0 0 8px;color:#d35400;font-size:13px;">${getLessonLockMessage(lesson.index)}</p>` : ''}
                    ${lesson.content ? `<div class="lesson-article-reading" data-lesson-id="${escapeHtml(lesson.id)}" style="margin:0 0 12px;padding:12px 14px;border:1px solid #f0d6c5;border-radius:10px;background:#fffaf7;white-space:pre-wrap;"><b>รายละเอียดบทเรียน</b><p style="margin:6px 0 0;">${escapeHtml(lesson.content)}</p></div>` : ''}
                    <div class="curriculum-item">
                        <div class="curr-left">
                            <span class="curr-icon"><i class="fa-solid fa-file-lines" aria-hidden="true"></i></span>
                            <div class="curr-text"><b>เอกสารประกอบบทเรียน</b><p>${escapeHtml(lesson.documentName || 'เปิดอ่านเอกสาร')}</p></div>
                        </div>
                        <button class="btn-orange" onclick="openCourseDocument(${lesson.index})" ${canAccessLesson(lesson.index) ? '' : 'disabled'}>เปิดอ่าน</button>
                    </div>
                    <div class="curriculum-item">
                        <div class="curr-left">
                            <span class="curr-icon"><i class="fa-solid fa-circle-play" aria-hidden="true"></i></span>
                            <div class="curr-text"><b>วิดีโอสรุปบทเรียน</b><p>${escapeHtml(lesson.videoName || 'รับชมวิดีโอ')}</p></div>
                        </div>
                        <button class="btn-orange" onclick="openCourseVideo(${lesson.index})" ${isVideoUnlocked(lesson.index) ? '' : 'disabled'}>ชมวิดีโอ</button>
                    </div>
                    <div class="curriculum-item">
                        <div class="curr-left">
                            <span class="curr-icon"><i class="fa-solid fa-question" aria-hidden="true"></i></span>
                            <div class="curr-text"><b>แบบทดสอบประจำบท</b><p>ทดสอบความเข้าใจ</p></div>
                        </div>
                        <button class="btn-outline-orange" onclick="startQuiz(${lesson.index})" ${isLessonPassed(lesson.index) || !isQuizUnlocked(lesson.index) ? 'disabled' : ''}>${isLessonPassed(lesson.index) ? 'ผ่านแล้ว' : 'เริ่มทำ Quiz'}</button>
                    </div>
                    ${isQuizUnlocked(lesson.index) ? '' : `<p style="margin:8px 0 0;color:#7f8c8d;font-size:12px;">${getLessonLockMessage(lesson.index)}</p>`}
                </div>
            </div>
        </div>
    `;
    }).join('');

    container.innerHTML = html;
    container.style.display = 'grid';
}

function renderAllLessonAccordions() {
    renderLessonAccordion('course-curriculum-lesson-list');
    renderLessonAccordion('learning-lesson-text-list');
}

function setText(id, value) {
    const element = document.getElementById(id);
    if (element) element.textContent = value;
}

function getAssignmentStoreKey() {
    return `flexible-assignments:${String(currentSubjectId || 'global')}`;
}

function getAssignmentSelectionKey() {
    return `flexible-assignments-active:${String(currentSubjectId || 'global')}`;
}

function getAssignmentSubmissionKey() {
    return `flexible-assignments-submissions:${String(currentSubjectId || 'global')}`;
}

function safeJsonParse(raw, fallback) {
    try {
        return JSON.parse(raw);
    } catch (error) {
        return fallback;
    }
}

function normalizeAssignmentRecord(item, index = 0) {
    const now = new Date();
    const dueDate = String(pick(item, 'due_date', 'dueDate')).trim();
    return {
        id: String(pick(item, 'id', 'assignment_id')) || `assignment-${Date.now()}-${index}`,
        title: String(pick(item, 'title', 'name')) || `งานที่ ${index + 1}`,
        description: String(pick(item, 'description', 'detail')) || 'ยังไม่มีคำอธิบายงาน',
        dueDate: dueDate || new Date(now.getTime() + (7 * 24 * 60 * 60 * 1000)).toISOString().slice(0, 16),
        points: String(pick(item, 'points', 'score')) || '10',
        attachmentName: String(pick(item, 'attachmentName', 'file_name')) || '',
        attachmentUrl: String(pick(item, 'attachmentUrl', 'file_url')) || '',
        createdAt: String(pick(item, 'createdAt', 'created_at')) || now.toISOString(),
        createdBy: String(pick(item, 'createdBy', 'author')) || (currentUser?.name || 'อาจารย์'),
    };
}

function readStoredAssignments() {
    try {
        const raw = localStorage.getItem(getAssignmentStoreKey());
        const parsed = safeJsonParse(raw, []);
        return Array.isArray(parsed) ? parsed.map((item, index) => normalizeAssignmentRecord(item, index)) : [];
    } catch (error) {
        return [];
    }
}

function saveStoredAssignments(assignments) {
    try {
        localStorage.setItem(getAssignmentStoreKey(), JSON.stringify(Array.isArray(assignments) ? assignments : []));
    } catch (error) {}
}

function readStoredAssignmentSelection() {
    try {
        return localStorage.getItem(getAssignmentSelectionKey()) || '';
    } catch (error) {
        return '';
    }
}

function saveStoredAssignmentSelection(assignmentId) {
    try {
        localStorage.setItem(getAssignmentSelectionKey(), String(assignmentId || ''));
    } catch (error) {}
}

function readStoredSubmissions() {
    try {
        const raw = localStorage.getItem(getAssignmentSubmissionKey());
        const parsed = safeJsonParse(raw, {});
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch (error) {
        return {};
    }
}

function saveStoredSubmissions(submissions) {
    try {
        localStorage.setItem(getAssignmentSubmissionKey(), JSON.stringify(submissions && typeof submissions === 'object' ? submissions : {}));
    } catch (error) {}
}

function formatAssignmentDueDate(value) {
    if (!value) return 'ไม่ระบุวันส่ง';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return new Intl.DateTimeFormat('th-TH', {
        dateStyle: 'medium',
        timeStyle: 'short',
    }).format(date);
}

function syncAssignmentComposerVisibility() {
    const shouldShow = Boolean(currentUser?.logged_in) && ['teacher', 'staff'].includes(String(currentUser?.role || '').toLowerCase());
    document.querySelectorAll('.assignment-compose-btn').forEach((button) => {
        button.style.display = shouldShow ? 'inline-flex' : 'none';
    });
}

function getCurrentAssignmentList() {
    currentAssignmentsData = readStoredAssignments();
    currentAssignmentSubmissions = readStoredSubmissions();
    const storedSelection = readStoredAssignmentSelection();
    if (storedSelection && currentAssignmentsData.some((assignment) => assignment.id === storedSelection)) {
        currentAssignmentId = storedSelection;
    } else {
        currentAssignmentId = currentAssignmentsData[0]?.id || '';
    }
    return currentAssignmentsData;
}

function selectAssignment(assignmentId) {
    currentAssignmentId = String(assignmentId || '');
    saveStoredAssignmentSelection(currentAssignmentId);
}

function getActiveAssignment() {
    if (!currentAssignmentsData.length) return null;
    const active = currentAssignmentsData.find((assignment) => assignment.id === currentAssignmentId);
    return active || currentAssignmentsData[0] || null;
}

function renderAssignmentCards(assignments, containerId, scope) {
    const container = document.getElementById(containerId);
    if (!container) return;

    if (!Array.isArray(assignments) || assignments.length === 0) {
        container.innerHTML = `
            <div class="assignment-empty-state">
                <strong>ยังไม่มีงานที่มอบหมาย</strong>
                <div>อาจารย์สามารถกด <b>+ เพิ่มงาน</b> เพื่อสร้างงานรูปแบบเดียวกับ Google Classroom ได้ทันที</div>
            </div>
        `;
        return;
    }

    container.innerHTML = assignments.map((assignment) => {
        const isActive = assignment.id === currentAssignmentId;
        const submission = currentAssignmentSubmissions[assignment.id] || {};
        const submissionStatus = submission.status === 'submitted' ? 'ส่งแล้ว' : 'ยังไม่ส่ง';
        const submissionPillClass = submission.status === 'submitted' ? '' : 'is-muted';
        const attachmentMarkup = assignment.attachmentUrl || assignment.attachmentName
            ? `<div class="assignment-attachments">${assignment.attachmentUrl ? `<a class="assignment-file-chip" href="${escapeHtml(assignment.attachmentUrl)}" target="_blank" rel="noopener"><span> ${escapeHtml(assignment.attachmentName || 'ไฟล์แนบ')}</span></a>` : `<div class="assignment-file-chip"><span> ${escapeHtml(assignment.attachmentName)}</span></div>`}</div>`
            : '';

        return `
            <article class="assignment-card ${isActive ? 'is-active' : ''}" onclick="selectAssignment('${escapeHtml(assignment.id)}')">
                <div class="assignment-card-main">
                    <div class="assignment-icon">️</div>
                    <div class="assignment-copy">
                        <div class="assignment-topline">
                            <div>
                                <h5>${escapeHtml(assignment.title)}</h5>
                                <div class="assignment-description">${escapeHtml(assignment.description)}</div>
                            </div>
                            <span class="assignment-pill ${submissionPillClass}">${submissionStatus}</span>
                        </div>
                        <div class="assignment-meta">
                            <span>กำหนดส่ง ${escapeHtml(formatAssignmentDueDate(assignment.dueDate))}</span>
                            <span>${escapeHtml(assignment.points)} คะแนน</span>
                            <span>โดย ${escapeHtml(assignment.createdBy || 'อาจารย์')}</span>
                        </div>
                        ${attachmentMarkup}
                    </div>
                </div>
                <div class="assignment-action-row">
                    <button type="button" class="assignment-link-btn" onclick="event.stopPropagation(); selectAssignment('${escapeHtml(assignment.id)}');">${isActive ? 'กำลังดูงานนี้' : 'เลือกงานนี้'}</button>
                </div>
            </article>
        `;
    }).join('');
}

function renderAssignmentSidebar(scope, assignments) {
    const body = document.getElementById(`${scope}-assignment-sidebar-body`);
    const countLabel = document.getElementById(`assignment-count-${scope}`);
    if (!body) return;

    const activeAssignment = getActiveAssignment();
    if (countLabel) {
        countLabel.textContent = `${assignments.length} งาน`;
    }

    if (!Array.isArray(assignments) || assignments.length === 0) {
        body.innerHTML = `
            <div class="assignment-empty-state">
                <strong>ยังไม่มีงานที่มอบหมาย</strong>
                <div>อาจารย์สามารถกด <b>+ เพิ่มงาน</b> เพื่อสร้างงานใหม่ และนักเรียนจะเห็นงานนี้ในแถบด้านขวาทันที</div>
            </div>
        `;
        return;
    }

    if (!Boolean(currentUser?.logged_in)) {
        body.innerHTML = `
            <div class="assignment-sidebar-empty">
                กรุณาเข้าสู่ระบบเพื่อดูสถานะงานและส่งงาน
            </div>
        `;
        return;
    }

    if (['teacher', 'staff'].includes(String(currentUser?.role || '').toLowerCase())) {
        const earliestDue = assignments
            .filter((assignment) => assignment.dueDate)
            .slice()
            .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))[0];
        body.innerHTML = `
            <div class="assignment-status-box">
                <strong>มุมอาจารย์</strong>
                งานทั้งหมด ${assignments.length} งาน
                <br>งานที่กำหนดส่งเร็วที่สุด: ${escapeHtml(earliestDue ? formatAssignmentDueDate(earliestDue.dueDate) : 'ยังไม่มีงาน')}
            </div>
            <div class="assignment-sidebar-empty">
                ใช้ปุ่ม <b>+ เพิ่มงาน</b> เพื่อสร้างงานใหม่ โดยข้อมูลจะถูกเก็บไว้ในเบราว์เซอร์เครื่องนี้
            </div>
        `;
        return;
    }

    const selectOptions = assignments.map((assignment) => `
        <option value="${escapeHtml(assignment.id)}" ${assignment.id === currentAssignmentId ? 'selected' : ''}>${escapeHtml(assignment.title)}</option>
    `).join('');

    const activeSubmission = activeAssignment ? (currentAssignmentSubmissions[activeAssignment.id] || {}) : {};
    const submissionFileName = String(activeSubmission.fileName || '').trim();
    const submissionStatusText = activeSubmission.status === 'submitted'
        ? 'ส่งงานแล้ว'
        : 'ยังไม่ได้ส่งงาน';

    body.innerHTML = `
        <label style="display:block;font-size:13px;font-weight:600;color:var(--deep-blue);margin-bottom:6px;">เลือกงาน</label>
        <select id="${scope}-assignment-select" class="assignment-sidebar-select" onchange="selectAssignment(this.value)">
            ${selectOptions}
        </select>
        <div class="assignment-status-box">
            <strong>${escapeHtml(activeAssignment ? activeAssignment.title : 'ยังไม่มีงาน')}</strong>
            ${activeAssignment ? `
                กำหนดส่ง: ${escapeHtml(formatAssignmentDueDate(activeAssignment.dueDate))}
                <br>คะแนนเต็ม: ${escapeHtml(activeAssignment.points)} คะแนน
                <br>สถานะ: ${escapeHtml(submissionStatusText)}
            ` : 'อาจารย์ยังไม่ได้สร้างงานสำหรับวิชานี้'}
        </div>
        <div class="assignment-submit-summary">
            <label style="display:block;font-size:13px;font-weight:600;color:var(--deep-blue);">แนบไฟล์ส่งงาน</label>
            <input type="file" id="${scope}-assignment-file" class="assignment-sidebar-input" accept=".pdf,.doc,.docx,.ppt,.pptx,image/*,.zip,.rar">
            <textarea id="${scope}-assignment-note" class="assignment-sidebar-textarea" placeholder="พิมพ์ข้อความประกอบงาน (ถ้ามี)"></textarea>
            <button type="button" class="assignment-submit-btn" onclick="submitAssignmentFromSidebar('${scope}')">ส่งงาน</button>
            <div class="assignment-sidebar-empty">
                ${submissionFileName ? `ไฟล์ล่าสุด: <b>${escapeHtml(submissionFileName)}</b>` : 'ยังไม่มีไฟล์ส่งงาน'}
            </div>
        </div>
    `;
}

function renderAssignmentPanels() {
    const assignments = getCurrentAssignmentList();
    renderAssignmentCards(assignments, 'detail-assignment-list', 'detail');
    renderAssignmentCards(assignments, 'learning-assignment-list', 'learning');
    renderAssignmentSidebar('detail', assignments);
    renderAssignmentSidebar('learning', assignments);
    syncAssignmentComposerVisibility();
}

function renderAssignmentComposer() {
    const body = document.getElementById('modal-body');
    if (!body) return;

    getCurrentAssignmentList();
    const selected = getActiveAssignment();
    const previewMarkup = currentAssignmentsData.length > 0
        ? currentAssignmentsData.slice(0, 3).map((assignment) => `
            <div class="assignment-preview-card">
                <div class="assignment-preview-title">${escapeHtml(assignment.title)}</div>
                <div class="assignment-preview-text">${escapeHtml(assignment.description)}</div>
                <div class="assignment-preview-meta">
                    <span>กำหนดส่ง ${escapeHtml(formatAssignmentDueDate(assignment.dueDate))}</span>
                    <span>${escapeHtml(assignment.points)} คะแนน</span>
                </div>
            </div>
        `).join('')
        : `<div class="assignment-preview-empty">ยังไม่มีรายการงานในวิชานี้</div>`;

    body.innerHTML = `
        <div class="assignment-composer">
            <div>
                <h3 style="margin-bottom:8px; color:var(--primary-orange);"> เพิ่มงานแบบ Classroom</h3>
                <p style="color:var(--text-gray); line-height:1.6;">สร้างงานใหม่พร้อมชื่อ, คำอธิบาย, วันกำหนดส่ง และไฟล์แนบได้ในรูปแบบเดียวกับ Google Classroom</p>
            </div>
            <div class="assignment-composer-grid">
                <div class="assignment-composer-panel">
                    <h4>รายละเอียดงาน</h4>
                    <div class="assignment-composer-field">
                        <label for="assignmentTitleInput">ชื่องาน</label>
                        <input id="assignmentTitleInput" type="text" placeholder="เช่น ใบงานที่ 1: การอ่านบทความ">
                    </div>
                    <div class="assignment-composer-field">
                        <label for="assignmentDescriptionInput">คำอธิบายงาน</label>
                        <textarea id="assignmentDescriptionInput" placeholder="อธิบายสิ่งที่นักเรียนต้องทำ"></textarea>
                    </div>
                    <div class="assignment-composer-field">
                        <label for="assignmentDueInput">กำหนดส่ง</label>
                        <input id="assignmentDueInput" type="datetime-local">
                    </div>
                    <div class="assignment-composer-field">
                        <label for="assignmentPointsInput">คะแนนเต็ม</label>
                        <input id="assignmentPointsInput" type="number" min="1" step="1" value="10">
                    </div>
                    <div class="assignment-composer-field">
                        <label for="assignmentFileNameInput">ชื่อไฟล์แนบ (ถ้ามี)</label>
                        <input id="assignmentFileNameInput" type="text" placeholder="เช่น worksheet.pdf">
                    </div>
                    <div class="assignment-composer-field">
                        <label for="assignmentFileUploadInput">อัปโหลดไฟล์แนบ</label>
                        <input id="assignmentFileUploadInput" type="file" accept=".pdf,.doc,.docx,.ppt,.pptx,image/*,.zip,.rar">
                    </div>
                    <div class="assignment-composer-field">
                        <label for="assignmentFileUrlInput">ลิงก์ไฟล์แนบ</label>
                        <input id="assignmentFileUrlInput" type="url" placeholder="https://...">
                    </div>
                    <button type="button" class="assignment-submit-btn" onclick="saveAssignmentFromComposer()">บันทึกงาน</button>
                </div>
                <div class="assignment-preview-panel">
                    <h4>ตัวอย่างการ์ดงาน</h4>
                    ${selected ? `
                        <div class="assignment-preview-card">
                            <div class="assignment-preview-title">${escapeHtml(selected.title)}</div>
                            <div class="assignment-preview-text">${escapeHtml(selected.description)}</div>
                            <div class="assignment-preview-meta">
                                <span>กำหนดส่ง ${escapeHtml(formatAssignmentDueDate(selected.dueDate))}</span>
                                <span>${escapeHtml(selected.points)} คะแนน</span>
                            </div>
                        </div>
                    ` : '<div class="assignment-preview-empty">เมื่อบันทึกงานใหม่ รายการจะปรากฏในลิสต์นี้ทันที</div>'}
                    ${previewMarkup}
                </div>
            </div>
        </div>
    `;
}

function openAssignmentComposer() {
    if (!currentSubjectId) {
        alert('กรุณาเปิดรายวิชาก่อนเพิ่มงาน');
        return;
    }
    const canCreate = Boolean(currentUser?.logged_in) && ['teacher', 'staff'].includes(String(currentUser?.role || '').toLowerCase());
    if (!canCreate) {
        alert('เฉพาะอาจารย์หรือเจ้าหน้าที่เท่านั้นที่สามารถเพิ่มงานได้');
        return;
    }
    renderAssignmentComposer();
    const modal = document.getElementById('modal-overlay');
    if (modal) modal.style.display = 'flex';
}

function saveAssignmentFromComposer() {
    const titleInput = document.getElementById('assignmentTitleInput');
    const descriptionInput = document.getElementById('assignmentDescriptionInput');
    const dueInput = document.getElementById('assignmentDueInput');
    const pointsInput = document.getElementById('assignmentPointsInput');
    const fileNameInput = document.getElementById('assignmentFileNameInput');
    const fileUploadInput = document.getElementById('assignmentFileUploadInput');
    const fileUrlInput = document.getElementById('assignmentFileUrlInput');
    const title = String(titleInput?.value || '').trim();
    const description = String(descriptionInput?.value || '').trim();
    const dueDate = String(dueInput?.value || '').trim();
    const points = String(pointsInput?.value || '10').trim();
    const uploadedFile = fileUploadInput?.files?.[0] || null;
    const attachmentName = String(fileNameInput?.value || uploadedFile?.name || '').trim();
    const attachmentUrl = String(fileUrlInput?.value || '').trim();

    if (!title) {
        if (titleInput) titleInput.focus();
        alert('กรุณากรอกชื่องาน');
        return;
    }
    if (!description) {
        if (descriptionInput) descriptionInput.focus();
        alert('กรุณากรอกคำอธิบายงาน');
        return;
    }
    if (!dueDate) {
        if (dueInput) dueInput.focus();
        alert('กรุณาระบุวันกำหนดส่ง');
        return;
    }

    const assignments = readStoredAssignments();
    assignments.unshift(normalizeAssignmentRecord({
        id: `assignment-${Date.now()}`,
        title,
        description,
        dueDate,
        points,
        attachmentName,
        attachmentUrl,
        createdAt: new Date().toISOString(),
        createdBy: currentUser?.name || 'อาจารย์',
    }, assignments.length));
    saveStoredAssignments(assignments);
    saveStoredAssignmentSelection(assignments[0].id);
    closeModal();
}

function submitAssignmentFromSidebar(scope) {
    if (!Boolean(currentUser?.logged_in)) {
        alert('กรุณาเข้าสู่ระบบก่อนส่งงาน');
        return;
    }
    if (String(currentUser?.role || '').toLowerCase() !== 'student') {
        alert('ฟอร์มส่งงานนี้เหมาะสำหรับนักเรียน');
        return;
    }
    const assignment = getActiveAssignment();
    if (!assignment) {
        alert('ยังไม่มีงานให้ส่ง');
        return;
    }

    const fileInput = document.getElementById(`${scope}-assignment-file`);
    const noteInput = document.getElementById(`${scope}-assignment-note`);
    const file = fileInput?.files?.[0] || null;
    const note = String(noteInput?.value || '').trim();
    const fileName = file ? file.name : '';

    const submissions = readStoredSubmissions();
    submissions[assignment.id] = {
        status: 'submitted',
        fileName,
        note,
        submittedAt: new Date().toISOString(),
    };
    saveStoredSubmissions(submissions);
    currentAssignmentSubmissions = submissions;
    alert('ส่งงานเรียบร้อยแล้ว');
}

function updateInstructorInfo(course, instructors = []) {
    const instructor = Array.isArray(instructors) ? instructors[0] : null;
    const teacherName = String(instructor?.full_name || pick(course, 'teachers_name', 'Teachers_Name') || '').trim() || 'ยังไม่กำหนดอาจารย์ผู้สอน';
    const contact = [instructor?.email, instructor?.phone].map(value => String(value || '').trim()).filter(Boolean).join(' · ');
    const teacherInfo = contact ? `อาจารย์ผู้สอนประจำรายวิชา · ${contact}` : 'อาจารย์ผู้สอนประจำรายวิชา';
    ['detail', 'learning'].forEach(prefix => {
        setText(`${prefix}-instructor-name`, teacherName);
        setText(`${prefix}-instructor-role`, teacherInfo);
        const avatar = document.getElementById(`${prefix}-instructor-avatar`);
        if (!avatar) return;
        avatar.replaceChildren();
        const avatarUrl = String(instructor?.avatar_url || '').trim();
        if (avatarUrl) {
            const image = document.createElement('img');
            image.src = avatarUrl;
            image.alt = `รูปโปรไฟล์ ${teacherName}`;
            image.onerror = () => avatar.replaceChildren(document.createTextNode(teacherName.slice(0, 1) || 'อ'));
            avatar.appendChild(image);
        } else {
            avatar.textContent = teacherName === 'ยังไม่กำหนดอาจารย์ผู้สอน' ? 'อ' : teacherName.slice(0, 1);
        }
    });
}

function updateCourseMeta(course, lessons) {
    const lessonCount = Number(course?.lesson_count ?? lessons?.length ?? 0);
    const quizCount = Number(course?.quiz_count ?? 0);
    setText('detail-lesson-count', `${lessonCount} บทเรียน`);
    setText('detail-quiz-count', `${quizCount} ชุด`);
    setText('learning-lesson-count', `${lessonCount} บทเรียน`);
    setText('learning-quiz-count', `${quizCount} ชุด`);
}

function getAutoQuizProgressPercent() {
    const totalLessons = Math.max(1, currentLessonsData.length);
    const completedLessons = Math.min(getCompletedLessonSet().size, totalLessons);
    return (completedLessons / totalLessons) * 100;
}

function getCompletedLessonSet() {
    const completed = new Set();
    const lessons = Array.isArray(currentProgressSummary?.lessons) ? currentProgressSummary.lessons : [];
    lessons.forEach((row) => {
        const lessonIndex = Number(row.lesson_index || 0);
        const score = Number(row.best_quiz_score || 0);
        const total = Number(row.quiz_total_score || 0);
        const passedByScore = total > 0 ? (score / Math.max(total, 1)) >= QUIZ_PASS_RATIO : false;
        const passedByApi = currentPassedLessons.has(lessonIndex);
        if (lessonIndex > 0 && (passedByScore || passedByApi)) {
            completed.add(lessonIndex);
        }
    });
    if (completed.size === 0) {
        currentPassedLessons.forEach((lessonIndex) => completed.add(lessonIndex));
    }
    return completed;
}

function syncProgressDisplay() {
    currentPassedLessons = getCompletedLessonSet();
}

function applyCourseProgressSummary(summary) {
    currentProgressSummary = summary || null;
    syncProgressDisplay();
    renderAllLessonAccordions();
}

async function fetchQuizProgress(subjectId) {
    if (!subjectId || !enrolledCourses[subjectId]) {
        currentPassedLessons = new Set();
        syncProgressDisplay();
        renderAllLessonAccordions(); return;
    }
    try {
        const response = await fetchJsonWithTimeout(`api_quiz_progress.php?subject_id=${encodeURIComponent(subjectId)}`, { credentials: 'same-origin' });
        const result = await response.json();
        if (result.status === 'success' && Array.isArray(result.passed_lessons)) {
            currentPassedLessons = new Set(result.passed_lessons.map((v) => Number(v)));
        } else { currentPassedLessons = new Set(); }
    } catch (error) { currentPassedLessons = new Set(); }
    syncProgressDisplay();
    renderAllLessonAccordions();
}

async function fetchCourseProgress(subjectId) {
    if (!subjectId) { applyCourseProgressSummary(null); return; }
    const existingRequest = courseProgressRequests.get(subjectId);
    if (existingRequest) return existingRequest;
    const request = (async () => {
        try {
            const response = await fetchJsonWithTimeout(`course_progress.php?course_id=${encodeURIComponent(subjectId)}`, { credentials: 'same-origin', cache: 'no-store' });
            const result = await response.json();
            if (result.status === 'success' && courseProgressRequests.get(subjectId) === request && subjectId === currentSubjectId) applyCourseProgressSummary(result.summary || null);
        } catch (error) {
            if (courseProgressRequests.get(subjectId) === request && subjectId === currentSubjectId) applyCourseProgressSummary(null);
        } finally {
            if (courseProgressRequests.get(subjectId) === request) courseProgressRequests.delete(subjectId);
        }
    })();
    courseProgressRequests.set(subjectId, request);
    return request;
}

function refreshCourseProgress(subjectId) {
    courseProgressRequests.delete(subjectId);
    return fetchCourseProgress(subjectId);
}

function toggleLesson(lessonIndex) {
    const targetLesson = getLessonRecord(lessonIndex);
    currentLessonsData = currentLessonsData.map((lesson) => {
        if (lesson.index === lessonIndex) return { ...lesson, expanded: !lesson.expanded };
        return lesson;
    });
    renderAllLessonAccordions();
    if (targetLesson && targetLesson.expanded === false && canAccessLesson(lessonIndex)) {
    }
}

function showPage(pageId) {
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    const targetPage = document.getElementById(pageId);
    if (targetPage) targetPage.classList.add('active');
    const registrationGuideOpen = pageId === 'page-guide' && targetPage?.classList.contains('register-guide-page');
    const learningGuideOpen = pageId === 'page-guide' && targetPage?.classList.contains('learning-guide-page');
    document.body.classList.toggle('registration-guide-open', registrationGuideOpen);
    document.documentElement.classList.toggle('registration-guide-open', registrationGuideOpen);
    document.body.classList.toggle('learning-guide-open', learningGuideOpen);
    document.documentElement.classList.toggle('learning-guide-open', learningGuideOpen);
    window.scrollTo(0, 0);
}

function goHome(event) {
    if (event) event.preventDefault();
    showPage('home');
    window.history.replaceState({}, '', window.location.pathname);
    return false;
}

function getCourseReturnUrl(courseName) {
    const url = new URL('index.php', window.location.href);
    url.searchParams.set('subject_id', currentSubjectId);
    return url.pathname.split('/').pop() + url.search;
}

function buildSubjectSvgImage(bgStart, bgEnd, emoji, label) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 960 540">
        <defs>
            <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="${bgStart}"/>
                <stop offset="100%" stop-color="${bgEnd}"/>
            </linearGradient>
        </defs>
        <rect width="960" height="540" fill="url(#g)"/>
        <circle cx="176" cy="136" r="82" fill="rgba(255,255,255,0.25)"/>
        <circle cx="838" cy="420" r="108" fill="rgba(255,255,255,0.18)"/>
        <text x="176" y="165" text-anchor="middle" font-size="94">${emoji}</text>
        <text x="76" y="470" fill="#ffffff" font-size="62" font-weight="700" font-family="Prompt, sans-serif">${label}</text>
    </svg>`;
    return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function getSubjectFallbackImage(subjectId, subjectName) {
    const normalizedId = String(subjectId || '').trim().toUpperCase();
    const normalizedName = String(subjectName || '').trim();
    const key = `${normalizedId} ${normalizedName}`;
    const customById = SUBJECT_IMAGE_OVERRIDES[normalizedId];
    const customByName = SUBJECT_IMAGE_OVERRIDES[normalizedName];
    if (customById) return String(customById);
    if (customByName) return String(customByName);

    if (key.includes('SUB001') || key.includes('อังกฤษ')) {
        return buildSubjectSvgImage('#4f46e5', '#2563eb', '', 'ภาษาอังกฤษ');
    }
    if (key.includes('SUB002') || key.includes('คณิต')) {
        return buildSubjectSvgImage('#0f766e', '#14b8a6', '', 'คณิตศาสตร์');
    }
    if (key.includes('SUB003') || key.includes('วิทย')) {
        return buildSubjectSvgImage('#0f766e', '#22c55e', '', 'วิทยาศาสตร์');
    }
    if (key.includes('SUB004') || key.includes('ประวัติ')) {
        return buildSubjectSvgImage('#92400e', '#f59e0b', '️', 'ประวัติศาสตร์');
    }
    if (key.includes('SUB005') || key.includes('ศิลปะ')) {
        return buildSubjectSvgImage('#be123c', '#ec4899', '', 'ศิลปะ');
    }
    if (key.includes('SUB006') || key.includes('ไทย')) {
        return buildSubjectSvgImage('#b45309', '#f97316', '', 'ภาษาไทย');
    }
    if (key.includes('SUB007') || key.includes('สังคม')) {
        return buildSubjectSvgImage('#1d4ed8', '#06b6d4', '', 'สังคมศึกษา');
    }
    return buildSubjectSvgImage('#475569', '#64748b', '', normalizedName || normalizedId || 'รายวิชา');
}

function getSubjectImage(subjectId, subjectName) {
    const normalizedId = String(subjectId || '').trim().toUpperCase();
    const normalizedName = String(subjectName || '').trim();
    const customById = SUBJECT_IMAGE_OVERRIDES[normalizedId];
    const customByName = SUBJECT_IMAGE_OVERRIDES[normalizedName];
    if (customById) return String(customById);
    if (customByName) return String(customByName);
    if (!normalizedId) return getSubjectFallbackImage(subjectId, subjectName);
    const params = new URLSearchParams();
    params.set('id', normalizedId);
    return `${SUBJECT_IMAGE_ENDPOINT}?${params.toString()}`;
}

function handleCourseImageError(imageEl) {
    if (!imageEl) return;
    const fallback = imageEl.getAttribute('data-fallback') || '';
    if (fallback && imageEl.src !== fallback) {
        imageEl.src = fallback;
        return;
    }
    imageEl.onerror = null;
}

function createCourseCardMarkup(course) {
    const subjectId = pick(course, 'subjects_id', 'Subjects_ID');
    const subjectName = pick(course, 'subjects_name', 'Subjects_Name') || '-';
    const subjectDesc = 'คลิกเพื่อดูรายละเอียด';
    const subjectType = normalizeSubjectType(pick(course, 'subject_type', 'type'));
    const isEnrolled = isTruthy(pick(course, 'is_enrolled', 'Is_Enrolled'));
    const tagText = subjectType === 'required' ? 'วิชาบังคับ' : subjectType === 'elective' ? 'วิชาเลือก' : 'ยังไม่ได้กำหนดประเภท';
    const tagClass = subjectType || 'unknown';
    const statusText = isEnrolled ? 'ลงทะเบียนแล้ว' : 'ยังไม่ลงทะเบียน';
    const imageUrl = pick(course, 'image_path', 'Image_Path') || getSubjectImage(subjectId, subjectName);
    const fallbackImageUrl = getSubjectFallbackImage(subjectId, subjectName);

    return `
        <a class="card" href="index.php?subject_id=${encodeURIComponent(subjectId)}">
            <img src="${escapeHtml(imageUrl)}" data-fallback="${escapeHtml(fallbackImageUrl)}" onerror="handleCourseImageError(this)" alt="ภาพประกอบวิชา ${escapeHtml(subjectName)}" loading="lazy">
            <div class="card-content">
                <span class="card-tag ${tagClass}">${tagText}</span>
                <h3>${escapeHtml(subjectName)}</h3>
                <p>${escapeHtml(subjectDesc)}</p>
                <div class="card-meta">${escapeHtml(pick(course, 'credits', 'Credits') ?? 0)} หน่วยกิต · รหัสวิชา: ${escapeHtml(subjectId || '-')} · ${statusText}</div>
            </div>
        </a>
    `;
}

function renderCourseCollection(container, courses, emptyMessage) {
    if (!container) return;
    if (!Array.isArray(courses) || courses.length === 0) {
        container.innerHTML = `<div class="empty-course-state">${escapeHtml(emptyMessage)}</div>`;
        return;
    }

    container.innerHTML = courses.map((course) => createCourseCardMarkup(course)).join('');
}

function scrollCourseCarousel(containerId, direction) {
    const container = document.getElementById(containerId);
    if (!container) return;
    const distance = Math.max(container.clientWidth * 0.85, 300);
    container.scrollBy({ left: distance * Number(direction || 1), behavior: 'smooth' });
}

function toggleCourseLayout(useStudentSections) {
    const publicSection = document.getElementById('public-course-section');
    const studentSections = document.getElementById('student-course-sections');
    if (publicSection) publicSection.style.display = useStudentSections ? 'none' : 'block';
    if (studentSections) studentSections.style.display = useStudentSections ? 'block' : 'none';
}

function renderCourseSections(courses) {
    const publicGrid = document.getElementById('course-grid');
    const requiredGrid = document.getElementById('required-course-grid');
    const electiveGrid = document.getElementById('elective-course-grid');

    if (isStudentLoggedIn()) {
        toggleCourseLayout(true);
        const studyCourses = courses.filter((course) => {
            const isEnrolled = pick(course, 'is_enrolled', 'Is_Enrolled');
            return isTruthy(isEnrolled);
        });
        const electiveCourses = courses.filter((course) => !studyCourses.includes(course));

        renderCourseCollection(requiredGrid, studyCourses, 'ยังไม่มีวิชาที่กำลังเรียน');
        renderCourseCollection(electiveGrid, electiveCourses, 'ยังไม่มีวิชาที่ยังไม่เรียน');
        return;
    }

    toggleCourseLayout(false);
    renderCourseCollection(publicGrid, courses, 'ยังไม่มีรายวิชาในระบบ');
}


async function loadAllCourses() {
    try {
        const response = await fetchJsonWithTimeout('api_courses.php?action=get_all');
        const result = await response.json();
        const dropdown = document.getElementById('course-dropdown');
        if (!dropdown) return;

        if (result.status === 'success') {
            dropdown.innerHTML = '';
            const courses = Array.isArray(result.data) ? result.data : [];
            primeCourseCache(courses);

            courses.forEach(course => {
                const subjectId = pick(course, 'subjects_id', 'Subjects_ID');
                const subjectName = pick(course, 'subjects_name', 'Subjects_Name');
                if (subjectId) {
                    const a = document.createElement('a');
                    a.href = `index.php?subject_id=${encodeURIComponent(subjectId)}`; a.textContent = subjectName || subjectId;
                    dropdown.appendChild(a);
                }
            });

            renderCourseSections(courses);
            if (dropdown.children.length === 0) dropdown.innerHTML = '<a href="#" onclick="return false;">ยังไม่มีรายวิชา</a>';
        } else {
            renderCourseSections([]);
            const grid = document.getElementById('course-grid');
            if (grid) grid.innerHTML = `<p style="text-align:center; color:red;">เกิดข้อผิดพลาด: ${result.message}</p>`;
        }
    } catch (error) {
        console.error("Error loading courses:", error);
        renderCourseSections([]);
        const grid = document.getElementById('course-grid');
        if (grid) grid.innerHTML = '<p style="text-align:center;">ไม่สามารถเชื่อมต่อฐานข้อมูลได้ หรือใช้เวลานานเกินไป</p>';
    }
}


function showCourse(subjectId) {
    if (courseIdByName[subjectId]) subjectId = courseIdByName[subjectId];
    const destination = new URL('index.php', window.location.href);
    destination.searchParams.set('subject_id', String(subjectId));
    window.location.assign(destination.href);
}

function goToCourseLearning(event) {
    if (event) event.preventDefault();
    if (!enrolledCourses[currentSubjectId]) { alert('กรุณาลงรายวิชาก่อนเข้าเนื้อหาบทเรียน'); return; }
    const activityBody = new URLSearchParams({ course_id: String(currentSubjectId) });
    fetch('track_learning_activity.php', { method: 'POST', body: activityBody, credentials: 'same-origin', keepalive: true }).catch(() => {});
    document.getElementById('learning-title').innerText = document.getElementById('detail-title').innerText;
    document.getElementById('learning-desc-top').innerText = document.getElementById('detail-desc-top').innerText;
    showPage('course-learning');
    openLearningTab({ currentTarget: document.querySelector("#course-learning .tab-btn[onclick*='learning-curriculum']") }, 'learning-curriculum');
    window.requestAnimationFrame(() => document.getElementById('lessons')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
}

async function checkCourseEnrollment(subjectId) {
    try {
        const response = await fetchJsonWithTimeout(`course_enrollment_api.php?subject_id=${encodeURIComponent(subjectId)}`, { credentials: 'same-origin' });
        const result = await response.json();
        if (result.status === 'success') {
            const isEnrolled = Boolean(result.enrolled);
            enrolledCourses[subjectId] = isEnrolled;
            if (subjectId !== currentSubjectId) return isEnrolled;
            updateEnrollButton(isEnrolled, Boolean(result.selection_blocked), result);
            updateElectiveCreditStatus(result);
            setCurriculumAccess(isEnrolled);
            if (isEnrolled) { fetchCourseProgress(subjectId); }
            return isEnrolled;
        } else if (result.status === 'unauthorized') {
            if (subjectId !== currentSubjectId) return false;
            enrolledCourses[subjectId] = false; updateEnrollButton(false); setCurriculumAccess(false);
            currentPassedLessons = new Set(); applyCourseProgressSummary(null); renderAllLessonAccordions();
        } else {
            if (subjectId !== currentSubjectId) return false;
            enrolledCourses[subjectId] = false;
            updateEnrollButton(false);
            setCurriculumAccess(false);
        }
    } catch (error) {
        if (subjectId !== currentSubjectId) return false;
        enrolledCourses[subjectId] = false; updateEnrollButton(false); setCurriculumAccess(false);
        currentPassedLessons = new Set(); applyCourseProgressSummary(null); renderAllLessonAccordions();
    }
    return false;
}

function setEnrollmentButtonLoading() {
    const button = document.getElementById('enroll-course-btn');
    if (!button) return;
    button.disabled = true;
    button.innerText = 'กำลังตรวจสอบสถานะ...';
    button.classList.remove('is-enrolled');
}

function updateEnrollButton(isEnrolled, selectionBlocked = false, enrollmentInfo = null) {
    let button = document.getElementById('enroll-course-btn');
    if (!button) return;

    const courseType = normalizeSubjectType(enrollmentInfo?.requirement_type ?? currentCourseType);
    if (courseType) currentCourseType = courseType;
    const canWithdrawElective = Boolean(isEnrolled) && courseType === 'elective';
    const shouldBeLink = Boolean(isEnrolled) && !canWithdrawElective;
    if ((button.tagName === 'A') !== shouldBeLink) {
        const replacement = document.createElement(shouldBeLink ? 'a' : 'button');
        replacement.id = 'enroll-course-btn';
        replacement.className = 'btn-enroll';
        button.replaceWith(replacement);
        button = replacement;
    }

    button.classList.toggle('is-enrolled', shouldBeLink);
    button.textContent = canWithdrawElective ? 'ถอนวิชาเลือก' : (shouldBeLink ? 'กำลังเรียน' : (selectionBlocked ? 'เลือกวิชานี้ไม่ได้' : 'เข้าเรียน'));
    if (selectionBlocked && enrollmentInfo?.selection_blocked_message) button.title = enrollmentInfo.selection_blocked_message;
    else button.removeAttribute('title');
    if (shouldBeLink) {
        button.href = '#lessons';
        button.onclick = goToCourseLearning;
        button.removeAttribute('disabled');
    } else if (canWithdrawElective) {
        button.type = 'button';
        button.onclick = withdrawElectiveCourse;
        button.disabled = false;
        button.removeAttribute('href');
    } else {
        button.type = 'button';
        button.onclick = enrollCourseAndOpenLearning;
        button.disabled = Boolean(selectionBlocked);
        button.removeAttribute('href');
    }
}

async function withdrawElectiveCourse() {
    if (!currentSubjectId || !window.confirm('ถอนวิชาเลือกนี้หรือไม่? หน่วยกิตจะถูกหักออกจากยอดที่เลือก และวิชาจะกลับไปอยู่ในรายการวิชาเลือกด้านล่าง.')) return;
    try {
        const response = await fetchJsonWithTimeout(`course_enrollment_api.php?subject_id=${encodeURIComponent(currentSubjectId)}`, {
            method: 'DELETE', credentials: 'same-origin'
        });
        const result = await response.json();
        if (result.status !== 'success') { alert(result.message || 'ถอนวิชาเลือกไม่ได้'); return; }
        enrolledCourses[currentSubjectId] = false;
        updateEnrollButton(false, false, result);
        updateElectiveCreditStatus(result);
        setCurriculumAccess(false);
        window.location.assign('index.php');
    } catch (error) {
        alert('เชื่อมต่อระบบถอนวิชาเลือกไม่ได้ กรุณาลองใหม่อีกครั้ง');
    }
}

function updateElectiveCreditStatus(info) {
    const status = document.getElementById('elective-credit-status');
    if (!status || !info || info.elective_credit_requirement === undefined) return;
    const credits = Number(info.elective_credits || 0);
    const required = Number(info.elective_credit_requirement || 0);
    const remaining = Math.max(0, Number(info.elective_credits_remaining ?? required - credits));
    status.hidden = false;
    const blockedMessage = String(info.selection_blocked_message || '');
    status.textContent = `หน่วยกิตวิชาเลือก ${credits.toLocaleString('th-TH')} / ${required.toLocaleString('th-TH')} · เหลือ ${remaining.toLocaleString('th-TH')} หน่วยกิต${blockedMessage ? ` · ${blockedMessage}` : ''}`;
}

async function enrollCourseAndOpenLearning() {
    if (!currentSubjectId) return;
    if (enrolledCourses[currentSubjectId]) { goToCourseLearning(); return; }
    try {
        const formData = new FormData(); formData.append('subject_id', currentSubjectId);
        const response = await fetchJsonWithTimeout('course_enrollment_api.php', { method: 'POST', body: formData, credentials: 'same-origin' });
        const result = await response.json();

        if (result.status === 'unauthorized') {
            alert(result.message || 'กรุณาเข้าสู่ระบบนักเรียนก่อนลงรายวิชา');
            const loginUrl = new URL(result.login_url || 'login.php', window.location.href);
            loginUrl.searchParams.set('return', getCourseReturnUrl(currentCourseName));
            window.location.href = loginUrl.href;
            return;
        }
        if (result.status !== 'success') { alert(result.message || 'ไม่สามารถลงรายวิชาได้'); return; }

        if (!result.enrolled) { alert('ระบบยังไม่พบสถานะลงทะเบียนที่ใช้งานอยู่ กรุณาลองอีกครั้ง'); return; }
        enrolledCourses[currentSubjectId] = true; updateEnrollButton(true); updateElectiveCreditStatus(result); setCurriculumAccess(true);
        loadAllCourses();
        fetchCourseProgress(currentSubjectId); goToCourseLearning();
    } catch (error) { alert('เชื่อมต่อระบบลงรายวิชาไม่ได้ กรุณาลองใหม่อีกครั้ง'); }
}

function filterCourses() {
    let input = document.getElementById('searchInput').value.toLowerCase();
    let cards = document.getElementsByClassName('card');
    for (let i = 0; i < cards.length; i++) {
        let title = cards[i].querySelector('h3').innerText.toLowerCase();
        cards[i].style.display = title.includes(input) ? "" : "none";
    }
}

function openTab(evt, tabName) {
    document.querySelectorAll(".tab-content").forEach(t => t.style.display = "none");
    document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
    document.getElementById(tabName).style.display = "block";
    if (evt && evt.currentTarget) evt.currentTarget.classList.add("active");
}

function openLearningTab(evt, tabName) {
    document.querySelectorAll("#course-learning .learning-tab-content").forEach(t => t.style.display = "none");
    document.querySelectorAll("#course-learning .tab-btn").forEach(b => b.classList.remove("active"));
    document.getElementById(tabName).style.display = "block";
    if (evt && evt.currentTarget) evt.currentTarget.classList.add("active");
}


function setCurriculumAccess(isEnrolled) {
    const lockedMsg = document.getElementById('curriculum-locked-msg');
    const lessonList = document.getElementById('course-curriculum-lesson-list');
    if (!lockedMsg || !lessonList) return;

    if (isEnrolled) {
        lockedMsg.style.display = 'none';
        lessonList.style.display = 'block';
    } else {
        lockedMsg.style.display = 'block';
        lessonList.style.display = 'none';
    }
}

function getLessonRecord(lessonIndex) {
    return Array.isArray(currentLessonsData)
        ? currentLessonsData.find((lesson) => lesson.index === Number(lessonIndex)) || null
        : null;
}

function getLessonDocumentSource(lessonIndex) {
    const lesson = getLessonRecord(lessonIndex);
    if (!lesson) return '';
    return String(lesson.documentPath || '').trim();
}

function getLessonVideoSource(lessonIndex) {
    const lesson = getLessonRecord(lessonIndex);
    if (!lesson) return '';
    return String(lesson.videoPath || lesson.videoUrl || '').trim();
}

function openCourseDocument(lessonIndex) {
    if (!enrolledCourses[currentSubjectId]) { alert('กรุณาลงรายวิชาก่อนอ่านเอกสาร'); return; }
    if (!canAccessLesson(lessonIndex || 1)) { alert(`กรุณาผ่านแบบทดสอบบทที่ ${Number(lessonIndex || 1) - 1} ก่อน`); return; }
    const params = new URLSearchParams();
    params.set('subject_id', currentSubjectId); params.set('lesson', String(lessonIndex || 1));
    const lesson = getLessonRecord(lessonIndex || 1);
    const body = document.getElementById('modal-body');
    const modal = document.getElementById('modal-overlay');
    if (!body || !modal) return;
    body.innerHTML = `<iframe class="document-preview-frame" title="เอกสารประกอบบทเรียน: ${escapeHtml(lesson?.documentName || lesson?.title || 'เอกสารประกอบบทเรียน')}" src="view_course_lesson.php?${params.toString()}" allow="fullscreen" allowfullscreen></iframe>`;
    modal.classList.add('document-preview-overlay');
    modal.querySelector('.modal-content')?.classList.add('document-preview-modal');
    modal.style.display = 'flex';
}

window.addEventListener('message', async (event) => {
    if (event.origin !== window.location.origin || event.data?.type !== 'lesson-document-progress') return;
    const lessonIndex = Number(event.data.lessonIndex || 1);
    if (String(event.data.courseId) !== String(currentSubjectId)) return;
    await fetchCourseProgress(currentSubjectId);
    renderAllLessonAccordions();
});

function getLessonVideoPath(lessonIndex) {
    const safeIndex = Math.max(1, Math.min(currentLessonsData.length || 3, Number(lessonIndex) || 1));
    const lessonSource = getLessonVideoSource(safeIndex);
    if (lessonSource) return lessonSource;
    const subjectKey = String(currentSubjectId || '').trim();
    const candidates = [
        subjectKey ? `videos/${subjectKey}-lesson-${safeIndex}.mp4` : '',
        LESSON_VIDEO_FILES[safeIndex - 1],
        LESSON_VIDEO_FILES[0]
    ].filter(Boolean);
    const selected = candidates[0] || '';
    if (!selected) return '';
    return appendCacheBust(selected);
}

function getLessonVideoCandidates(lessonIndex) {
    const safeIndex = Math.max(1, Math.min(currentLessonsData.length || 3, Number(lessonIndex) || 1));
    const lessonSource = getLessonVideoSource(safeIndex);
    const subjectKey = String(currentSubjectId || '').trim();
    const list = [
        lessonSource,
        subjectKey ? `videos/${subjectKey}-lesson-${safeIndex}.mp4` : '',
        LESSON_VIDEO_FILES[safeIndex - 1],
        LESSON_VIDEO_FILES[0]
    ].filter(Boolean);
    return Array.from(new Set(list)).map((path) => appendCacheBust(path));
}

function formatVideoTimestamp(seconds) {
    const safeSeconds = Math.max(0, Math.floor(Number(seconds) || 0));
    const minutes = Math.floor(safeSeconds / 60);
    const remainingSeconds = safeSeconds % 60;
    return `${minutes}:${String(remainingSeconds).padStart(2, '0')}`;
}

function renderVideoModalBody(lessonIndex) {
    const body = document.getElementById('modal-body');
    if (!body) return;
    if (activeVideoProgressTimer) window.clearInterval(activeVideoProgressTimer);
    activeVideoProgressTimer = null;
    if (activeVideoProgressSaver) pendingVideoProgressSave = Promise.resolve(activeVideoProgressSaver()).catch(() => false);
    activeVideoProgressSaver = null;
    activeVideoProgressBeacon = null;

    const safeIndex = Math.max(1, Math.min(currentLessonsData.length || 3, Number(lessonIndex) || 1));
    const lesson = getLessonRecord(safeIndex);
    const videoCandidates = getLessonVideoCandidates(safeIndex);
    const videoPath = videoCandidates[0] || getLessonVideoPath(safeIndex);
    const progressRow = getLessonProgressMap().get(safeIndex) || {};
    const lessonId = Number(progressRow.lesson_id || lesson?.id || 0);
    const title = lesson?.title || `Lesson ${safeIndex}`;
    const options = currentLessonsData.map((item) => `<option value="${item.index}" ${item.index === safeIndex ? 'selected' : ''}>บทที่ ${item.index}: ${escapeHtml(item.title)}</option>`).join('');

    body.innerHTML = `
        <h3 style="margin-bottom:10px;color:#E67E22;">วิดีโอบทเรียน</h3>
        <p style="margin-bottom:12px;color:#636e72;">กำลังดู: บทที่ ${safeIndex} - ${escapeHtml(title)}</p>
        <label for="video-lesson-select" style="display:block;margin-bottom:8px;font-weight:600;color:#303F9F;">เปลี่ยนบทเรียน</label>
        <select id="video-lesson-select" onchange="changeModalLessonVideo(this.value)" style="width:100%;padding:10px 12px;border:1px solid #ddd;border-radius:8px;margin-bottom:14px;">${options}</select>
        <video id="lesson-video-player" width="100%" controls autoplay playsinline preload="metadata" disablepictureinpicture controlslist="nodownload noplaybackrate" style="border-radius:10px;background:#000;">
            <source id="lesson-video-source" src="${videoPath}" type="video/mp4">เบราว์เซอร์ไม่รองรับวิดีโอ
        </video>
        <p id="video-fallback-status" style="display:none;margin-top:8px;color:#d35400;font-size:13px;"></p>`;

    const video = body.querySelector('#lesson-video-player');
    const source = body.querySelector('#lesson-video-source');
    const fallback = body.querySelector('#video-fallback-status');
    let candidateIndex = 0;
    let saving = false;
    const parsedSavedSeconds = Number(progressRow.video_position_seconds);
    const savedSeconds = Number.isFinite(parsedSavedSeconds) && parsedSavedSeconds > 0 ? parsedSavedSeconds : 0;
    let maxPlayedTime = savedSeconds;
    const persist = async (completed = false, keepalive = false, useBeacon = false) => {
        if (!Number.isInteger(lessonId) || lessonId <= 0 || (saving && !useBeacon) || !video || !Number.isFinite(video.currentTime)) return false;
        const durationSeconds = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
        if (!durationSeconds) return false;
        const currentSeconds = Math.max(0, Math.min(video.currentTime, durationSeconds));
        const payload = {
            lesson_id: lessonId,
            progress_type: 'video',
            progress_value: completed ? durationSeconds : currentSeconds,
            duration_seconds: durationSeconds,
            is_completed: completed
        };
        if (!Number.isFinite(payload.progress_value) || !Number.isFinite(payload.duration_seconds)) return false;
        if (useBeacon) {
            const beaconBody = new Blob([JSON.stringify(payload)], { type: 'application/json' });
            const queued = navigator.sendBeacon('api_save_progress.php', beaconBody);
            return queued;
        }
        saving = true;
        try {
            const response = await fetch('api_save_progress.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
                credentials: 'same-origin',
                keepalive: keepalive
            });
            const responseText = await response.text();
            let result;
            try { result = JSON.parse(responseText); }
            catch (_) { result = { ok: false, message: responseText || 'Invalid JSON response' }; }
            if (response.ok && result.ok) {
                return true;
            }
            console.error('Progress API returned an error:', result);
        } catch (error) {
            console.error('Progress API request failed:', error);
        }
        finally { saving = false; }
        return false;
    };
    const restoreVideoPosition = () => {
        if (!Number.isFinite(video.duration) || video.duration <= 0) return;
        const resumeAt = Math.max(0, Math.min(savedSeconds, video.duration));
        maxPlayedTime = resumeAt;
        if (resumeAt > 0 && resumeAt < video.duration - 1) video.currentTime = resumeAt;
    };
    video.disablePictureInPicture = true;
    video.defaultPlaybackRate = 1;
    video.playbackRate = 1;
    video.addEventListener('ratechange', () => {
        if (video.playbackRate !== 1) video.playbackRate = 1;
    });
    video.addEventListener('timeupdate', () => {
        if (!video.seeking && video.currentTime > maxPlayedTime) maxPlayedTime = video.currentTime;
    });
    video.addEventListener('seeking', () => {
        if (video.currentTime > maxPlayedTime) video.currentTime = maxPlayedTime;
    });
    video.addEventListener('loadedmetadata', restoreVideoPosition, { once: true });
    // The element may already have loaded metadata by the time listeners are attached.
    if (video.readyState >= HTMLMediaElement.HAVE_METADATA) restoreVideoPosition();
    video.addEventListener('pause', () => { persist(false); });
    video.addEventListener('error', () => {
        candidateIndex += 1;
        if (candidateIndex >= videoCandidates.length) {
            if (fallback) { fallback.style.display = 'block'; fallback.textContent = 'ไม่สามารถเล่นวิดีโอได้ กรุณาตรวจสอบไฟล์วิดีโอของบทนี้'; }
            return;
        }
        source.src = videoCandidates[candidateIndex];
        if (fallback) { fallback.style.display = 'block'; fallback.textContent = `กำลังสลับไฟล์วิดีโอสำรอง (${candidateIndex + 1}/${videoCandidates.length})...`; }
        video.load();
        video.play().catch(() => {});
    });
    video.addEventListener('ended', async () => {
        let saved = await persist(true);
        // If the interval request is still in flight, retry completion after it settles.
        while (!saved && saving) await new Promise((resolve) => window.setTimeout(resolve, 50));
        if (!saved) saved = await persist(true);
        if (saved) window.location.reload();
    });

    activeVideoProgressSaver = () => persist(false, true);
    activeVideoProgressBeacon = () => persist(false, true, true);
    activeVideoProgressTimer = window.setInterval(() => {
        if (video && !video.paused && !video.ended) persist(false);
    }, 3000);
}
window.changeModalLessonVideo = async function(lessonIndex) {
    const targetIndex = Number(lessonIndex) || 1;
    if (!isVideoUnlocked(targetIndex)) {
        alert(getLessonLockMessage(targetIndex) || 'ต้องอ่านบทเรียนก่อนดูวิดีโอ');
        return;
    }
    if (activeVideoProgressSaver) {
        await activeVideoProgressSaver();
        activeVideoProgressSaver = null;
    }
    activeVideoProgressBeacon = null;
    if (activeVideoProgressTimer) window.clearInterval(activeVideoProgressTimer);
    activeVideoProgressTimer = null;
    await refreshCourseProgress(currentSubjectId);
    renderVideoModalBody(targetIndex);
}

async function openCourseVideo(lessonIndex) {
    if (!enrolledCourses[currentSubjectId]) { alert('กรุณาลงรายวิชาก่อนชมวิดีโอ'); return; }
    if (!canAccessLesson(lessonIndex || 1)) { alert(`กรุณาผ่านแบบทดสอบบทที่ ${Number(lessonIndex || 1) - 1} ก่อน`); return; }
    const lesson = getLessonRecord(lessonIndex || 1);
    const hasUploadedVideo = Boolean(String(lesson?.videoPath || lesson?.videoUrl || '').trim());
    if (!hasUploadedVideo && !hasReadLessonDocument(lessonIndex || 1)) {
        alert('กรุณาอ่านบทเรียนให้จบก่อนดูวิดีโอ');
        return;
    }
    await pendingVideoProgressSave;
    await refreshCourseProgress(currentSubjectId);
    const modal = document.getElementById('modal-overlay');
    renderVideoModalBody(lessonIndex || 1);
    modal.style.display = 'flex';
}

function startQuiz(lessonIndex) {
    if (!enrolledCourses[currentSubjectId]) { alert('กรุณาลงรายวิชาก่อนทำแบบทดสอบ'); return; }
    if (!isQuizUnlocked(lessonIndex || 1)) { alert(getLessonLockMessage(lessonIndex || 1) || 'บทเรียนยังไม่ปลดล็อก'); return; }

    const url = new URL('test.html', window.location.href);
    if (currentCourseName) url.searchParams.set('course', currentCourseName);
    if (currentSubjectId) url.searchParams.set('subject_id', currentSubjectId);
    if (lessonIndex) url.searchParams.set('lesson', String(lessonIndex));

    window.location.href = url.pathname.split('/').pop() + url.search;
}

function closeModal() {
    if (activeVideoProgressSaver) {
        pendingVideoProgressSave = Promise.resolve(activeVideoProgressSaver()).catch(() => false);
    }
    activeVideoProgressSaver = null;
    activeVideoProgressBeacon = null;
    if (activeVideoProgressTimer) window.clearInterval(activeVideoProgressTimer);
    activeVideoProgressTimer = null;
    const modalBody = document.getElementById('modal-body');
    if(modalBody) modalBody.innerHTML = '';
    const modal = document.getElementById('modal-overlay');
    if (modal) {
        modal.style.display = 'none';
        modal.classList.remove('document-preview-overlay');
        modal.querySelector('.modal-content')?.classList.remove('document-preview-modal');
    }
}

document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && activeVideoProgressBeacon) activeVideoProgressBeacon();
});
let articleProgressDebounce = null;
const articleProgressLastSaved = new Map();
async function flushArticleScrollProgress() {
    document.querySelectorAll('.lesson-article-reading[data-lesson-id]').forEach(async (article) => {
        if (!article.offsetParent) return;
        const lessonId = Number(article.dataset.lessonId || 0);
        if (!lessonId) return;
        const top = article.getBoundingClientRect().top + window.scrollY;
        const height = Math.max(1, article.offsetHeight);
        const readPixels = Math.max(0, Math.min(height, window.scrollY + window.innerHeight - top));
        const percent = readPixels >= height ? 100 : Math.min(99.9, readPixels / height * 100);
        const progressRow = [...getLessonProgressMap().values()].find((row) => Number(row.lesson_id) === lessonId) || {};
        const savedPercent = Math.max(Number(articleProgressLastSaved.get(lessonId) || 0), Number(progressRow.document_progress_percent || 0));
        if (percent <= savedPercent) return;
        const data = new FormData();
        data.append('lesson_id', String(lessonId));
        data.append('progress_type', 'document');
        data.append('progress_value', String(percent));
        data.append('is_completed', percent >= 100 ? 'true' : 'false');
        try {
            const response = await fetch('save_progress.php', { method: 'POST', body: data, credentials: 'same-origin' });
            const result = await response.json();
            if (result.ok) {
                articleProgressLastSaved.set(lessonId, percent);
            }
        } catch (_) {}
    });
}
function scheduleArticleScrollProgress() {
    window.clearTimeout(articleProgressDebounce);
    articleProgressDebounce = window.setTimeout(flushArticleScrollProgress, 2000);
}
window.addEventListener('scroll', scheduleArticleScrollProgress, { passive: true });
window.addEventListener('resize', scheduleArticleScrollProgress, { passive: true });
window.addEventListener('pagehide', () => {
    if (activeVideoProgressBeacon) activeVideoProgressBeacon();
});
function learningGuideShell() {
    return '<section class="learning-guide" aria-label="คู่มือการรับใบประกาศ">' +
        '<section class="learning-guide-section" aria-labelledby="certificateStepsTitle"><div class="learning-guide-section-heading"><span class="learning-guide-section-icon"><i class="fa-solid fa-award" aria-hidden="true"></i></span><div><h3 id="certificateStepsTitle">การรับใบประกาศนียบัตร</h3><p>ทำตามขั้นตอนง่าย ๆ เพื่อรับใบประกาศนียบัตรของคุณ</p></div></div>' +
        '<ol class="certificate-guide-steps">' +
        '<li><span class="certificate-step-number">01</span><span class="certificate-step-icon"><i class="fa-solid fa-right-to-bracket" aria-hidden="true"></i></span><div class="certificate-step-content"><h4>เข้าสู่ระบบ</h4><p>เข้าสู่ระบบด้วยบัญชีผู้เรียนของคุณ</p></div></li>' +
        '<li><span class="certificate-step-number">02</span><span class="certificate-step-icon"><i class="fa-solid fa-book-open" aria-hidden="true"></i></span><div class="certificate-step-content"><h4>เรียนเนื้อหาให้ครบ</h4><p>เรียนเนื้อหาในรายวิชาให้ครบตามเงื่อนไขที่ระบบกำหนด</p></div></li>' +
        '<li><span class="certificate-step-number">03</span><span class="certificate-step-icon"><i class="fa-solid fa-clipboard-check" aria-hidden="true"></i></span><div class="certificate-step-content"><h4>ทำแบบทดสอบ</h4><p>ทำแบบทดสอบและผ่านเกณฑ์คะแนนที่กำหนดของรายวิชา</p></div></li>' +
        '<li><span class="certificate-step-number">04</span><span class="certificate-step-icon"><i class="fa-solid fa-circle-check" aria-hidden="true"></i></span><div class="certificate-step-content"><h4>ตรวจสอบสิทธิ์</h4><p>เมื่อเรียนครบและผ่านเกณฑ์ ระบบจะแสดงสิทธิ์รับใบประกาศในรายวิชานั้น</p></div></li>' +
        '<li><span class="certificate-step-number">05</span><span class="certificate-step-icon"><i class="fa-solid fa-award" aria-hidden="true"></i></span><div class="certificate-step-content"><h4>รับและดาวน์โหลดใบประกาศ</h4><p>กดปุ่ม “รับใบประกาศ” ในรายวิชาที่ผ่านเกณฑ์ จากนั้นเลือกดูหรือดาวน์โหลดเพื่อนำไปใช้งาน</p></div></li>' +
        '</ol></section></section>';
}

function showCourseCatalog(event) {
    if (event) event.preventDefault();
    showPage('home');
    const target = document.getElementById(isStudentLoggedIn() ? 'student-course-sections' : 'public-course-section');
    window.setTimeout(() => target?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
    return false;
}

function showGuide(type) {
    const title = document.getElementById('guide-title');
    const content = document.getElementById('guide-content');
    const page = document.getElementById('page-guide');
    if (type === 'certificate') {
        title.innerText = 'การรับใบประกาศนียบัตร';
        page.classList.remove('register-guide-page');
        page.classList.add('learning-guide-page');
        content.innerHTML = learningGuideShell();
        showPage('page-guide');
        return;
    }
    page.classList.remove('learning-guide-page');
    const guides = {
        'register': ['ขั้นตอนการสมัครสมาชิก', `
            <section class="register-guide" aria-label="ขั้นตอนการสมัครสมาชิก">
                <div class="register-guide-layout">
                    <ol class="register-guide-steps">
                        <li class="register-guide-step"><span class="register-step-number">01</span><span class="register-step-icon" aria-hidden="true"><i class="fa-solid fa-user-plus"></i></span><div><h3>สมัครสมาชิก</h3><p>เลือก <a href="regisss.php">สมัครสมาชิก</a> จากหน้าเข้าสู่ระบบ หรือเริ่มสมัครได้ที่ <a href="index.php">หน้าหลัก</a></p></div></li>
                        <li class="register-guide-step"><span class="register-step-number">02</span><span class="register-step-icon" aria-hidden="true"><i class="fa-solid fa-users"></i></span><div><h3>เลือกประเภทบัญชี</h3><p>เลือกประเภทบัญชี: นักเรียน อาจารย์ หรือผู้ปกครอง</p></div></li>
                        <li class="register-guide-step"><span class="register-step-number">03</span><span class="register-step-icon" aria-hidden="true"><i class="fa-solid fa-id-card"></i></span><div><h3>กรอกข้อมูลส่วนตัว</h3><p>กรอกชื่อ–นามสกุล เลขบัตรประชาชน 13 หลัก เบอร์โทรศัพท์ และที่อยู่อีเมล</p></div></li>
                        <li class="register-guide-step"><span class="register-step-number">04</span><span class="register-step-icon" aria-hidden="true"><i class="fa-solid fa-lock"></i></span><div><h3>ตั้งรหัสผ่าน</h3><p>ตั้งรหัสผ่านภาษาอังกฤษและตัวเลข 8–15 ตัว แล้วกรอกรหัสผ่านเดิมเพื่อยืนยัน</p></div></li>
                        <li class="register-guide-step"><span class="register-step-number">05</span><span class="register-step-icon" aria-hidden="true"><i class="fa-solid fa-circle-check"></i></span><div><h3>ยืนยันการสมัคร</h3><p>กด <strong>สมัครสมาชิก</strong> เมื่อสมัครสำเร็จ ระบบจะแจ้งผลและพาไปหน้าเข้าสู่ระบบ</p></div></li>
                        <li class="register-guide-step"><span class="register-step-number">06</span><span class="register-step-icon" aria-hidden="true"><i class="fa-solid fa-right-to-bracket"></i></span><div><h3>เข้าสู่ระบบ</h3><p>เข้าสู่ระบบด้วยประเภทบัญชี เลขบัตรประชาชน และรหัสผ่านที่ตั้งไว้</p></div></li>
                    </ol>
                    <aside class="register-guide-art" aria-hidden="true">
                        <span class="register-art-spark register-art-spark-one">✦</span>
                        <span class="register-art-spark register-art-spark-two">✦</span>
                        <div class="register-art-book"><i class="fa-solid fa-book-open"></i></div>
                        <div class="register-art-screen"><i class="fa-solid fa-graduation-cap"></i><span></span><span></span></div>
                        <div class="register-art-pencil"><i class="fa-solid fa-pencil"></i></div>
                        <p>พร้อมเรียนรู้<br><strong>ไปกับเรา</strong></p>
                    </aside>
                </div>
                <div class="register-guide-cta">
                    <div><p>หากมีบัญชีแล้ว ให้เข้าสู่ระบบได้ทันที</p></div>
                    <a class="register-guide-cta-button" href="login.php">เข้าสู่ระบบ <span aria-hidden="true">→</span></a>
                </div>
            </section>`],
    };
    title.innerText = guides[type][0];
    page.classList.toggle('register-guide-page', type === 'register');
    content.innerHTML = type === 'register' ? guides[type][1] : `<div class="info-card">${guides[type][1]}</div>`;
    showPage('page-guide');
}

function showContact(type) {
    const title = document.getElementById('contact-title');
    const content = document.getElementById('contact-content');
    if(type === 'channel') {
        title.innerText = 'ช่องทางการติดต่อ';
        content.innerHTML = `<div class="info-card">Email: Flexible@hub.com <br> Line: @FlexibleHub</div>`;
    } else {
        title.innerText = 'สถานที่ตั้ง';
        content.innerHTML = `<div class="info-card">อาคาร Flexible Hub ชั้น 10 กรุงเทพฯ</div>`;
    }
    showPage('page-contact');
}

document.addEventListener('DOMContentLoaded', async () => {

    const requestedGuide = new URLSearchParams(window.location.search).get('guide');
    if (['register', 'certificate'].includes(requestedGuide)) {
        showGuide(requestedGuide);
    }


    const initialRender = window.FLEXREAL_INITIAL || null;
    if (initialRender && Array.isArray(initialRender.courses)) primeCourseCache(initialRender.courses);
    if (initialRender && initialRender.course) {
        const course = initialRender.course;
        currentSubjectId = String(pick(course, 'course_id', 'subjects_id'));
        currentCourseName = String(pick(course, 'name', 'subjects_name'));
        currentCourseType = normalizeSubjectType(pick(course, 'subject_type', 'type'));
        currentLessonsData = buildLessonsFromDB(initialRender.lessons || []);
        enrolledCourses[currentSubjectId] = isTruthy(pick(course, 'is_enrolled', 'Is_Enrolled'));
        updateEnrollButton(enrolledCourses[currentSubjectId]);
        setCurriculumAccess(enrolledCourses[currentSubjectId]);
    }
    try {
        const sessionResponse = await fetchJsonWithTimeout('student_session.php', { credentials: 'same-origin' });
        const user = await sessionResponse.json();
        const loginBtn = document.getElementById('loginBtn');
        const userProfile = document.getElementById('userProfile');
        const userName = document.getElementById('userName');
        const userAvatar = document.getElementById('userAvatar');
        const userProfileBtn = document.getElementById('userProfileBtn');
        const userMenu = document.getElementById('userMenu');

        currentUser = user && user.logged_in ? user : { logged_in: false, role: '' };

        if (currentUser.logged_in) {
            if (loginBtn) loginBtn.style.display = 'none';
            if (userProfile) userProfile.style.display = 'inline-flex';
            if (userName) {
                const fullName = currentUser.name || 'ผู้ใช้งาน';
                userName.textContent = formatDisplayName(fullName);
                userName.title = fullName;
            }
            if (userAvatar) {
                if (currentUser.avatar_url) {
                    const avatarImage = document.createElement('img');
                    avatarImage.src = currentUser.avatar_url;
                    avatarImage.alt = '';
                    avatarImage.style.cssText = 'width:100%;height:100%;object-fit:cover;border-radius:50%';
                    avatarImage.onerror = () => userAvatar.replaceChildren(document.createTextNode(currentUser.avatar_text || 'U'));
                    userAvatar.replaceChildren(avatarImage);
                } else {
                    userAvatar.replaceChildren(document.createTextNode(currentUser.avatar_text || 'U'));
                }
            }
            if (userMenu) {
                const profileLink = userMenu.querySelector('a');
                if (profileLink) profileLink.href = currentUser.dashboard_url || getDashboardUrlForRole(currentUser.role);
            }
            if (userProfileBtn && userMenu) {
                userProfileBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    userMenu.classList.toggle('show');
                });
                document.addEventListener('click', () => userMenu.classList.remove('show'));
            }
        } else {
            if (loginBtn) loginBtn.style.display = 'inline-block';
            if (userProfile) userProfile.style.display = 'none';
        }

        syncAssignmentComposerVisibility();

    } catch (error) {
        currentUser = { logged_in: false, role: '' };
    }

    if (!initialRender || !Array.isArray(initialRender.courses)) await loadAllCourses();
    if (initialRender?.course && enrolledCourses[currentSubjectId] && currentUser?.logged_in && currentUser.role === 'student') {
        await fetchCourseProgress(currentSubjectId);
    }
    const lessonHash = window.location.hash.match(/^#lesson-(\d+)$/);
    const requestedLesson = Number(new URLSearchParams(window.location.search).get('lesson') || lessonHash?.[1] || 0);
    if (initialRender?.course && requestedLesson > 0) {
        const targetLesson = currentLessonsData.find((lesson) => lesson.index === requestedLesson);
        if (targetLesson && !targetLesson.expanded) toggleLesson(requestedLesson);
        window.setTimeout(() => document.getElementById(`lesson-${requestedLesson}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 100);
    }
});

document.addEventListener('DOMContentLoaded', () => {
    const navbar = document.querySelector('.landing-page .navbar');
    const toggle = navbar?.querySelector('.nav-toggle');
    const navLinks = navbar?.querySelector('.nav-links');
    const profile = navbar?.querySelector('.user-profile-wrap');
    const login = navbar?.querySelector('#loginBtn');
    const profileSlot = navbar?.querySelector('.mobile-profile-slot');
    const placeAccountControls = () => {
        if (!navLinks || !profileSlot) return;
        if (window.matchMedia('(max-width: 768px)').matches) {
            if (login) profileSlot.appendChild(login);
            if (profile) profileSlot.appendChild(profile);
        } else {
            if (login) navLinks.insertBefore(login, profile?.parentElement === navLinks ? profile : null);
            if (profile) navLinks.appendChild(profile);
        }
    };
    placeAccountControls();
    window.addEventListener('resize', placeAccountControls, { passive: true });
    const setMenu = (open) => {
        navbar?.classList.toggle('is-open', open);
        navbar?.classList.toggle('menu-open', open);
        toggle?.setAttribute('aria-expanded', String(open));
        toggle?.setAttribute('aria-label', open ? 'ปิดเมนู' : 'เปิดเมนู');
    };
    toggle?.addEventListener('click', () => setMenu(!navbar.classList.contains('is-open')));
    navbar?.querySelectorAll('.dropdown .dropbtn').forEach((button) => button.addEventListener('click', (event) => {
        event.preventDefault();
        const item = button.closest('.dropdown');
        const open = !item.classList.contains('is-open');
        navbar.querySelectorAll('.dropdown').forEach((other) => { other.classList.remove('is-open'); other.querySelector('.dropbtn')?.setAttribute('aria-expanded', 'false'); });
        item.classList.toggle('is-open', open);
        button.setAttribute('aria-expanded', String(open));
    }));
    document.addEventListener('click', (event) => {
        if (event.target.closest('.dropdown')) return;
        navbar?.querySelectorAll('.dropdown').forEach((item) => { item.classList.remove('is-open'); item.querySelector('.dropbtn')?.setAttribute('aria-expanded', 'false'); });
    });
    document.addEventListener('click', (event) => { if (navbar?.classList.contains('is-open') && !navbar.contains(event.target)) setMenu(false); });
    navbar?.querySelectorAll('.nav-home-link, .dropdown-content a, #loginBtn').forEach((link) => link.addEventListener('click', () => setMenu(false)));
    document.addEventListener('keydown', (event) => { if (event.key === 'Escape') { setMenu(false); navbar?.querySelectorAll('.dropdown').forEach((item) => { item.classList.remove('is-open'); item.querySelector('.dropbtn')?.setAttribute('aria-expanded', 'false'); }); } });
});

window.addEventListener('pageshow', event => {
    if (event.persisted) window.location.reload();
});

// Close the curriculum selector when focus or a pointer moves outside it.
document.addEventListener('click', event => {
    document.querySelectorAll('.hub-plan-dropdown[open]').forEach(dropdown => {
        if (!dropdown.contains(event.target)) dropdown.open = false;
    });
});
document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    const dropdown = document.querySelector('.hub-plan-dropdown[open]');
    if (dropdown) {
        dropdown.open = false;
        dropdown.querySelector('summary')?.focus();
    }
});
