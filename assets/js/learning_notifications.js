(() => {
  const list = document.getElementById('notificationList');
  const badge = document.getElementById('notificationBadge');
  const readAll = document.getElementById('notificationReadAll');
  if (!list || !badge || !readAll) return;
  const dropdown = document.querySelector('.notification-dropdown');
  const toggle = document.getElementById('notificationToggle');
  const popover = document.getElementById('notificationPopover');
  const student = dropdown ? dropdown.dataset.notificationRole === 'student' : Boolean(document.getElementById('notifications-page'));
  function setPopover(open) {
    if (!toggle || !popover) return;
    popover.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    if (!open && dropdown && notificationDialog) notificationDialog.hidden = true;
  }
  toggle?.addEventListener('click', () => setPopover(popover.hidden));
  document.addEventListener('click', event => { if (dropdown && !dropdown.contains(event.target)) setPopover(false); });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && popover && !popover.hidden) { setPopover(false); toggle.focus(); }
  });
  let items = [];
  let linkRequests = [];
  let linkCsrf = '';
  let read = new Set();
  let storageKey = '';
  let loaded = false;
  let loading = false;
  function addCourses(courses, owner, prefix) {
    for (const course of courses || []) {
      const name = course.name || course.subject_name || 'รายวิชา';
      for (const lesson of course.lessons || []) {
        const id = JSON.stringify([owner, course.subject_id || course.course_id, lesson.id || lesson.lesson_id]);
        const title = lesson.title || 'บทเรียน';
        const context = [prefix, name, title].filter(Boolean).join(' · ');
        const pending = Number(lesson.essay_pending_count || lesson.pending_essays || 0);
        if (pending > 0) items.push({id: id + ':pending:' + pending, title: 'ข้อเขียนรอตรวจ', detail: context + ' · ' + pending + ' ข้อ'});
        const status = lesson.quiz_status;
        if (status === 'passed' || status === 'failed' || status === 'reviewed' || status === 'graded') {
          const score = lesson.score_earned ?? lesson.score ?? '';
          items.push({id: id + ':result:' + status + ':' + score, title: status === 'failed' ? 'ผลแบบทดสอบ: ไม่ผ่าน' : 'มีผลแบบทดสอบ', detail: context});
        }
      }
    }
  }

  let notificationDialog = null;
  function openNotification(item) {
    if (!notificationDialog) {
      notificationDialog = document.createElement(dropdown ? 'div' : 'dialog');
      notificationDialog.className = 'link-outcome-dialog student-notification-dialog';
      notificationDialog.setAttribute('aria-labelledby', 'studentNotificationTitle');
      if (dropdown) {
        notificationDialog.className = 'notification-inline-detail';
        popover.append(notificationDialog);
      } else document.body.append(notificationDialog);
    }
    notificationDialog.replaceChildren();
    const title = document.createElement('h2');
    title.id = 'studentNotificationTitle';
    title.textContent = item.title;
    const detail = document.createElement('p');
    detail.textContent = item.detail;
    const actions = document.createElement('div');
    actions.className = 'student-notification-actions';
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'notification-dialog-close';
    close.setAttribute('aria-label', 'ปิด');
    close.textContent = '×';
    const closeDetail = () => { if (dropdown) notificationDialog.hidden = true; else notificationDialog.close(); };
    close.addEventListener('click', closeDetail);
    notificationDialog.append(close, title, detail, actions);
    if (item.request) {
      for (const [decision, label] of [['approved', 'ใช่'], ['rejected', 'ไม่ใช่']]) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = label;
        button.addEventListener('click', async () => {
          actions.querySelectorAll('button').forEach(control => { control.disabled = true; });
          try {
            const body = new FormData();
            body.append('request_id', item.request.request_id);
            body.append('decision', decision);
            body.append('csrf_token', linkCsrf);
            const response = await fetch('child_link_requests_api.php', {method: 'POST', body, credentials: 'same-origin'});
            const result = await response.json();
            if (!result.success) throw new Error(result.message || 'ดำเนินการไม่สำเร็จ');
            read.add(item.id);
            save();
            closeDetail();
            await refresh();
          } catch (error) {
            const message = document.createElement('p');
            message.setAttribute('role', 'alert');
            message.textContent = error.message || 'เชื่อมต่อระบบไม่ได้';
            actions.append(message);
            actions.querySelectorAll('button').forEach(control => { control.disabled = false; });
          }
        });
        actions.append(button);
      }
    }
    read.add(item.id);
    save();
    render();
    if (dropdown) notificationDialog.hidden = false;
    else notificationDialog.showModal();
  }

  function render() {
    const unread = items.filter(item => !read.has(item.id)).length;
    badge.hidden = unread === 0;
    badge.textContent = String(unread);
    badge.setAttribute('aria-label', unread + ' รายการยังไม่อ่าน');
    readAll.disabled = unread === 0;
    list.replaceChildren();
    if (!items.length) {
      const empty = document.createElement('p');
      empty.className = 'notification-empty';
      empty.textContent = loaded ? 'ยังไม่มีการแจ้งเตือน' : 'ไม่สามารถโหลดการแจ้งเตือนได้ กรุณาลองใหม่อีกครั้ง';
      list.append(empty);
      return;
    }
    for (const item of items) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'notification-subject' + (read.has(item.id) ? ' is-read' : '');
      const dot = document.createElement('span');
      dot.className = 'notification-dot';
      dot.setAttribute('aria-label', read.has(item.id) ? 'อ่านแล้ว' : 'ยังไม่อ่าน');
      const title = document.createElement('span');
      title.textContent = item.title;
      row.append(dot, title);
      row.addEventListener('click', () => openNotification(item));
      list.append(row);
    }
  }

  function save() {
    try { if (storageKey) localStorage.setItem(storageKey, JSON.stringify([...read])); } catch (_) {}
  }
  readAll.addEventListener('click', () => {
    items.forEach(item => read.add(item.id));
    save();
    render();
  });

  async function refresh() {
    if (loading) return;
    loading = true;
    try {
      const response = await fetch(student ? 'student_dashboard_api.php' : 'parent_dashboard_api.php', {credentials: 'same-origin', cache: 'no-store'});
      const data = await response.json();
      if (!response.ok || data.status !== 'success') throw new Error('load failed');
      const account = student ? data.student?.id : data.parent?.parents_id;
      if (!account) throw new Error('missing account');
      const key = 'learning-notifications:v1:' + (student ? 'student:' : 'parent:') + account;
      if (key !== storageKey) {
        storageKey = key;
        try { read = new Set(JSON.parse(localStorage.getItem(key) || '[]')); } catch (_) { read = new Set(); }
      }
      items = [];
      linkRequests = [];
      try {
        const linkResponse = await fetch('child_link_requests_api.php', {credentials: 'same-origin', cache: 'no-store'});
        const linkData = await linkResponse.json();
        if (linkData.success) {
          linkCsrf = linkData.csrf_token || '';
          linkRequests = (linkData.requests || []).filter(request => !student || request.status === 'pending');
          for (const request of linkRequests) {
            const status = request.status;
            items.push({
              id: 'child-link:' + request.request_id + ':' + status,
              title: student ? 'คำขอเพิ่มบุตรหลาน' : status === 'approved' ? 'นักเรียนยืนยันการเชื่อมโยงแล้ว' : status === 'rejected' ? 'นักเรียนปฏิเสธคำขอ' : 'รอนักเรียนยืนยัน',
              detail: student ? request.parent_name + ' ต้องการเชื่อมโยงบัญชีกับคุณ กรุณายืนยันว่าใช่ผู้ปกครองของคุณหรือไม่' : request.student_name,
              request: student ? request : null
            });
          }
        }
      } catch (_) {}
      if (student) {
        addCourses(data.courses, account, '');
        try {
          const gradResponse = await fetch('graduation_tracker_api.php', {credentials: 'same-origin', cache: 'no-store'});
          const grad = await gradResponse.json();
          if (grad.status === 'success') {
            const approved = grad.graduation?.approved_request;
            const pending = grad.graduation?.pending_request;
            if (approved?.request_id) items.unshift({id: 'graduation:approved:' + approved.request_id, title: 'อนุมัติคำขอจบการศึกษาแล้ว', detail: 'ดูรายละเอียดและเอกสารได้ที่แดชบอร์ด'});
            else if (pending?.request_id) items.unshift({id: 'graduation:pending:' + pending.request_id, title: 'คำขอจบการศึกษารอพิจารณา', detail: 'ส่งคำขอเรียบร้อยแล้ว'});
          }
        } catch (_) {}
      } else {
        for (const child of data.children || []) addCourses(child.subjects, child.student_id, child.student_name);
      }
      loaded = true;
      render();
    } catch (_) {
      if (!loaded) render();
    } finally { loading = false; }
  }
  refresh();
  window.addEventListener('child-link-updated', refresh);
  window.setInterval(() => { if (!document.hidden) refresh(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
})();
