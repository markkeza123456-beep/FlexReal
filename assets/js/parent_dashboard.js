


function parentProfileKey() {
  const parentId = String(_parentData?.parents_id || '').trim();
  return parentId ? `parentProfile_v1:${encodeURIComponent(parentId)}` : null;
}


const mockParent = {
  name: 'ผู้ปกครอง',
  email: '',
  phone: '',
  relation: 'ผู้ปกครอง',
  avatarInitials: 'ผป',
  photoDataUrl: null
};


function loadParent() {
  try {
    const key = parentProfileKey();
    const s = key ? localStorage.getItem(key) : null;
    return s ? Object.assign({}, mockParent, JSON.parse(s)) : { ...mockParent };
  } catch { return { ...mockParent }; }
}

function saveParent(profile) {
  const key = parentProfileKey();
  if (!key) return;
  try { localStorage.setItem(key, JSON.stringify(profile)); }
  catch (e) { console.warn('localStorage error', e); }
}

function currentParentProfile() {
  const profile = loadParent();
  if (_parentData) {
    profile.name = _parentData.parents_name || profile.name;
    profile.email = _parentData.email || '';
    profile.phone = _parentData.phone || '';
  }
  return profile;
}


function applyParentProfile(p) {
  const fn = id => document.getElementById(id);


  if (fn('sidebarName')) fn('sidebarName').textContent = p.name;
  if (fn('sidebarRole')) fn('sidebarRole').textContent = p.relation || 'ผู้ปกครอง';
  renderSidebarAvatar(p);


  if (fn('displayName'))    fn('displayName').textContent  = p.name;
  if (fn('profileRole'))    fn('profileRole').textContent  = p.relation || 'ผู้ปกครอง';
  const parentNameParts = String(p.name || '').trim().split(/\s+/u);
  if (fn('profileFirstName')) fn('profileFirstName').value = parentNameParts.shift() || '';
  if (fn('profileLastName')) fn('profileLastName').value = parentNameParts.join(' ');
  if (fn('profileNationalId')) fn('profileNationalId').value = p.parents_id || '';
  if (fn('profileEmail'))   fn('profileEmail').value       = p.email || '';
  if (fn('profilePhone'))   fn('profilePhone').value       = p.phone || '';
  if (fn('profileAddressLine')) fn('profileAddressLine').value = p.address_line || '';
  if (fn('profileSubdistrict')) fn('profileSubdistrict').value = p.subdistrict || '';
  if (fn('profileDistrict')) fn('profileDistrict').value = p.district || '';
  if (fn('profileProvince')) fn('profileProvince').value = p.province || '';
  if (fn('profilePostalCode')) fn('profilePostalCode').value = p.postal_code || '';


  const avatarImg     = fn('avatarImg');
  const avatarInitial = fn('avatarInitial');
  const avatarUrl = p.avatar_url || p.photoDataUrl;
  if (avatarUrl) {
    if (avatarImg) { avatarImg.src = avatarUrl; avatarImg.style.display = 'block'; }
    if (avatarInitial) avatarInitial.style.display = 'none';
  } else {
    if (avatarImg) avatarImg.style.display = 'none';
    if (avatarInitial) {
      avatarInitial.style.display = '';
      avatarInitial.textContent = p.avatarInitials || p.name.slice(0, 2);
    }
  }
}

function renderSidebarAvatar(p) {
  const el = document.getElementById('sidebarAvatar');
  if (!el) return;
  const avatarUrl = p.avatar_url || p.photoDataUrl;
  if (avatarUrl) {
    el.style.cssText += ';background:none;padding:0;overflow:hidden;';
    el.innerHTML = `<img src="${escapeHtml(avatarUrl)}" style="width:100%;height:100%;object-fit:cover;border-radius:50%">`;
  } else {
    el.innerHTML = '';
    el.style.background = '';
    el.textContent = p.avatarInitials || p.name.slice(0, 2);
  }
}


function previewAvatar(input) {
  if (!input.files || !input.files[0]) return;
  const file = input.files[0];
  if (!file.type.startsWith('image/')) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    const image = new Image();
    image.onload = () => {
      _crop.img = image;
      _cropInit();
      const overlay = document.getElementById('avatarCropOverlay');
      if (overlay) overlay.style.display = 'flex';
    };
    image.src = e.target.result;
  };
  reader.readAsDataURL(file);
  input.value = '';
}


async function saveProfile() {
  const btn = document.getElementById('saveProfileBtn');
  const feedback = document.getElementById('profileFeedback');

  const firstName = (document.getElementById('profileFirstName')?.value || '').trim();
  const lastName = (document.getElementById('profileLastName')?.value || '').trim();
  const name = `${firstName} ${lastName}`.trim();

  function showFeedback(type, msg) {
    feedback.style.display = 'block';
    feedback.textContent = msg;
    feedback.style.background = type === 'success' ? 'rgba(16,185,129,.15)' : 'rgba(239,68,68,.15)';
    feedback.style.color      = type === 'success' ? '#10b981' : '#ef4444';
    feedback.style.border     = `1px solid ${type === 'success' ? '#10b98133' : '#ef444433'}`;
    clearTimeout(feedback._t);
    feedback._t = setTimeout(() => { feedback.style.display = 'none'; }, 4000);
  }

  if (!firstName || !lastName) { showFeedback('error', 'กรุณากรอกชื่อและนามสกุล'); return; }
  if (btn) { btn.disabled = true; btn.innerHTML = '<i class="ti ti-loader"></i> กำลังบันทึก...'; }
  try {
    const body = new FormData();
    body.append('first_name', firstName);
    body.append('last_name', lastName);
    const response = await fetch('update_parent_profile.php', { method: 'POST', body, credentials: 'same-origin' });
    const result = await response.json();
    if (!response.ok || !result.success) throw new Error(result.message || 'บันทึกข้อมูลไม่สำเร็จ');

    const profile = currentParentProfile();
    profile.name = name;
    profile.avatarInitials = name.slice(0, 2);
    saveParent(profile);
    _parentData.parents_name = name;
    applyParentProfile(profile);
    showFeedback('success', result.message || 'บันทึกข้อมูลสำเร็จ');
  } catch (error) {
    showFeedback('error', error.message || 'บันทึกข้อมูลไม่สำเร็จ กรุณาลองอีกครั้ง');
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = '<i class="ti ti-device-floppy"></i> บันทึกข้อมูล'; }
  }
}

async function changePassword() {
  const btn = document.getElementById('changePasswordBtn');
  const feedback = document.getElementById('passwordFeedback');
  const current = document.getElementById('pwdCurrent')?.value || '';
  const pwdNew = document.getElementById('pwdNew')?.value || '';
  const pwdConfirm = document.getElementById('pwdConfirm')?.value || '';
  const showFeedback = (type, message) => {
    if (!feedback) return;
    feedback.style.display = 'block';
    feedback.textContent = message;
    feedback.style.background = type === 'success' ? 'rgba(16,185,129,.15)' : 'rgba(239,68,68,.15)';
    feedback.style.color = type === 'success' ? '#10b981' : '#ef4444';
    feedback.style.border = `1px solid ${type === 'success' ? '#10b98133' : '#ef444433'}`;
  };
  if (!current || !pwdNew || !pwdConfirm) return showFeedback('error', 'กรุณากรอกรหัสผ่านให้ครบ');
  if (pwdNew.length < 6) return showFeedback('error', 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร');
  if (pwdNew !== pwdConfirm) return showFeedback('error', 'รหัสผ่านใหม่ไม่ตรงกัน');
  if (btn) { btn.disabled = true; btn.innerHTML = '<i class="ti ti-loader"></i> กำลังบันทึก...'; }
  try {
    const body = new FormData();
    body.append('first_name', (document.getElementById('profileFirstName')?.value || '').trim());
    body.append('last_name', (document.getElementById('profileLastName')?.value || '').trim());
    body.append('pwd_current', current);
    body.append('pwd_new', pwdNew);
    body.append('pwd_confirm', pwdConfirm);
    const response = await fetch('update_parent_profile.php', { method: 'POST', body, credentials: 'same-origin' });
    const result = await response.json();
    if (!response.ok || !result.success) throw new Error(result.message || 'เปลี่ยนรหัสผ่านไม่สำเร็จ');
    ['pwdCurrent', 'pwdNew', 'pwdConfirm'].forEach(id => { const input = document.getElementById(id); if (input) input.value = ''; });
    const strength = document.getElementById('pwdStrengthWrap');
    if (strength) strength.style.display = 'none';
    const match = document.getElementById('pwdMatchMsg');
    if (match) match.textContent = '';
    showFeedback('success', result.message || 'เปลี่ยนรหัสผ่านสำเร็จ');
  } catch (error) {
    showFeedback('error', error.message || 'เปลี่ยนรหัสผ่านไม่สำเร็จ');
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = '<i class="ti ti-lock"></i> เปลี่ยนรหัสผ่าน'; }
  }
}


function togglePwd(id, btn) {
  const inp = document.getElementById(id);
  if (!inp) return;
  const show = inp.type === 'password';
  inp.type = show ? 'text' : 'password';
  const label = show ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน';
  btn.setAttribute('aria-label', label);
  btn.title = label;
  btn.innerHTML = show
    ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8M9.9 5.2A10.8 10.8 0 0112 5c6.4 0 10 7 10 7a14.7 14.7 0 01-3 3.8M6.2 6.2C3.5 8 2 12 2 12s3.6 7 10 7c1.4 0 2.7-.3 3.8-.8"/></svg>'
    : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
}

function checkPwdStrength(val) {
  const wrap  = document.getElementById('pwdStrengthWrap');
  const bar   = document.getElementById('pwdStrengthBar');
  const label = document.getElementById('pwdStrengthLabel');
  if (!wrap) return;
  if (!val) { wrap.style.display = 'none'; return; }
  wrap.style.display = 'block';
  let score = 0;
  if (val.length >= 8) score++;
  if (val.length >= 12) score++;
  if (/[A-Z]/.test(val)) score++;
  if (/[0-9]/.test(val)) score++;
  if (/[^A-Za-z0-9]/.test(val)) score++;
  const levels = [
    { pct: '20%', color: '#ef4444', text: 'อ่อนมาก' },
    { pct: '40%', color: '#f97316', text: 'อ่อน' },
    { pct: '60%', color: '#eab308', text: 'ปานกลาง' },
    { pct: '80%', color: '#3b82f6', text: 'ดี' },
    { pct: '100%', color: '#10b981', text: 'แข็งแกร่งมาก' }
  ];
  const lv = levels[Math.min(score - 1, 4)] || levels[0];
  bar.style.width = lv.pct;
  bar.style.background = lv.color;
  label.style.color = lv.color;
  label.textContent = `ความแข็งแกร่ง: ${lv.text}`;
  checkPwdMatch();
}

function checkPwdMatch() {
  const n   = document.getElementById('pwdNew')?.value     || '';
  const c   = document.getElementById('pwdConfirm')?.value || '';
  const msg = document.getElementById('pwdMatchMsg');
  if (!msg || !c) return;
  if (n === c) { msg.style.color = '#10b981'; msg.textContent = ' รหัสผ่านตรงกัน'; }
  else         { msg.style.color = '#ef4444'; msg.textContent = ' รหัสผ่านไม่ตรงกัน'; }
}


const _crop = {
  img: null, imgX: 0, imgY: 0, imgW: 0, imgH: 0, zoom: 1,
  dragging: false, lastX: 0, lastY: 0,
  canvas: null, ctx: null, stage: null, circle: null,
  stageW: 0, stageH: 0, circleSize: 0,
};

function _cropInjectModal() {
  if (document.getElementById('avatarCropOverlay')) return;
  const html = `
  <div id="avatarCropOverlay" style="
      position:fixed;inset:0;background:rgba(0,0,0,0.6);
      display:flex;align-items:center;justify-content:center;
      z-index:9999;padding:1rem;box-sizing:border-box">
    <div style="
        background:#1a1a2e;border:1px solid rgba(255,255,255,0.1);
        border-radius:16px;padding:1.25rem;width:340px;max-width:100%;
        color:#fff;font-family:'Kanit',sans-serif">
      <p style="margin:0 0 1rem;font-size:15px;font-weight:500">️ ครอปรูปโปรไฟล์</p>
      <div id="cropStage" style="
          position:relative;width:100%;height:280px;
          background:#0d0d1a;border-radius:10px;overflow:hidden;
          cursor:grab;user-select:none;touch-action:none">
        <canvas id="cropCanvas" style="display:block;width:100%;height:100%"></canvas>
        <div id="cropCircle" style="
            position:absolute;border:2px dashed rgba(255,255,255,0.85);
            border-radius:50%;box-shadow:0 0 0 9999px rgba(0,0,0,0.45);
            pointer-events:none"></div>
      </div>
      <div style="display:flex;align-items:center;gap:10px;margin-top:10px">
        <span style="font-size:12px;color:#aaa;white-space:nowrap"> ซูม</span>
        <input type="range" id="cropZoomSlider" min="100" max="300" value="100" step="1"
               oninput="_cropSetZoom(this.value)"
               style="flex:1;accent-color:#f97316">
        <span id="cropZoomVal" style="font-size:12px;color:#aaa;min-width:36px">100%</span>
      </div>
      <p style="font-size:11px;color:#666;text-align:center;margin:6px 0 1rem">
        ลากรูปเพื่อจัดตำแหน่ง · เลื่อนซูมเพื่อขยาย
      </p>
      <div style="display:flex;gap:8px">
        <button onclick="_cropClose()" style="
            flex:1;padding:9px 0;font-size:13px;border-radius:8px;
            border:1px solid rgba(255,255,255,0.15);background:transparent;
            color:#fff;cursor:pointer;font-family:'Kanit',sans-serif">
          ยกเลิก
        </button>
        <button onclick="_cropConfirm()" style="
            flex:1;padding:9px 0;font-size:13px;border-radius:8px;
            border:1px solid rgba(249,115,22,0.4);
            background:rgba(249,115,22,0.15);color:#f97316;
            cursor:pointer;font-family:'Kanit',sans-serif;font-weight:500">
           ใช้รูปนี้
        </button>
      </div>
    </div>
  </div>`;
  document.body.insertAdjacentHTML('beforeend', html);

  const stage = document.getElementById('cropStage');
  stage.addEventListener('mousedown',  _cropStartDrag);
  stage.addEventListener('mousemove',  _cropOnDrag);
  stage.addEventListener('mouseup',    _cropEndDrag);
  stage.addEventListener('mouseleave', _cropEndDrag);
  stage.addEventListener('touchstart', _cropStartDrag, { passive: false });
  stage.addEventListener('touchmove',  _cropOnDrag,    { passive: false });
  stage.addEventListener('touchend',   _cropEndDrag);
}

function _cropGetXY(e) {
  if (e.touches && e.touches.length) return { x: e.touches[0].clientX, y: e.touches[0].clientY };
  return { x: e.clientX, y: e.clientY };
}
function _cropStartDrag(e) { _crop.dragging = true; const p = _cropGetXY(e); _crop.lastX = p.x; _crop.lastY = p.y; e.preventDefault(); }
function _cropOnDrag(e) {
  if (!_crop.dragging) return;
  const p = _cropGetXY(e);
  _crop.imgX += p.x - _crop.lastX; _crop.imgY += p.y - _crop.lastY;
  _crop.lastX = p.x; _crop.lastY = p.y;
  _cropDraw(); e.preventDefault();
}
function _cropEndDrag() { _crop.dragging = false; }

function _cropSetZoom(v) {
  _crop.zoom = v / 100;
  document.getElementById('cropZoomVal').textContent = v + '%';
  _cropDraw();
}

function _cropDraw() {
  const { ctx, img, imgX, imgY, imgW, imgH, zoom, stageW, stageH } = _crop;
  if (!ctx || !img) return;
  ctx.clearRect(0, 0, stageW, stageH);
  const drawW = imgW * zoom, drawH = imgH * zoom;
  const drawX = imgX - (zoom - 1) * imgW / 2;
  const drawY = imgY - (zoom - 1) * imgH / 2;
  ctx.drawImage(img, drawX, drawY, drawW, drawH);
}

function _cropInit() {
  _cropInjectModal();
  const stage = document.getElementById('cropStage');
  const canvas = document.getElementById('cropCanvas');
  const circle = document.getElementById('cropCircle');
  _crop.canvas = canvas; _crop.ctx = canvas.getContext('2d');
  _crop.stage = stage; _crop.circle = circle;
  _crop.stageW = stage.offsetWidth; _crop.stageH = stage.offsetHeight;
  _crop.circleSize = Math.min(_crop.stageW, _crop.stageH) * 0.72;
  canvas.width = _crop.stageW; canvas.height = _crop.stageH;
  const cs = _crop.circleSize;
  circle.style.width  = cs + 'px'; circle.style.height = cs + 'px';
  circle.style.left   = ((_crop.stageW - cs) / 2) + 'px';
  circle.style.top    = ((_crop.stageH - cs) / 2) + 'px';
  _crop.zoom = 1;
  const slider = document.getElementById('cropZoomSlider');
  if (slider) slider.value = 100;
  const zoomVal = document.getElementById('cropZoomVal');
  if (zoomVal) zoomVal.textContent = '100%';
  const scale = Math.max(cs / _crop.img.width, cs / _crop.img.height);
  _crop.imgW = _crop.img.width * scale; _crop.imgH = _crop.img.height * scale;
  _crop.imgX = (_crop.stageW - _crop.imgW) / 2; _crop.imgY = (_crop.stageH - _crop.imgH) / 2;
  _cropDraw();
}

function _cropClose() {
  const overlay = document.getElementById('avatarCropOverlay');
  if (overlay) overlay.style.display = 'none';
}

async function _cropConfirm() {
  const { img, stageW, stageH, circleSize, imgX, imgY, imgW, imgH, zoom } = _crop;
  if (!img) return;
  const offscreen = document.createElement('canvas');
  const size = 300; offscreen.width = offscreen.height = size;
  const oc = offscreen.getContext('2d');
  const drawW = imgW * zoom, drawH = imgH * zoom;
  const drawX = imgX - (zoom - 1) * imgW / 2;
  const drawY = imgY - (zoom - 1) * imgH / 2;
  const cx = stageW / 2, cy = stageH / 2, r = circleSize / 2;
  const scaleX = img.naturalWidth / drawW, scaleY = img.naturalHeight / drawH;
  const srcX = (cx - r - drawX) * scaleX, srcY = (cy - r - drawY) * scaleY;
  const srcW = circleSize * scaleX, srcH = circleSize * scaleY;
  oc.save();
  oc.beginPath(); oc.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2); oc.clip();
  oc.drawImage(img, srcX, srcY, srcW, srcH, 0, 0, size, size);
  oc.restore();
  const dataURL = offscreen.toDataURL('image/png');


  try {
    const response = await fetch('uploadavatar_parent.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ image: dataURL })
    });
    const result = await response.json();
    if (!response.ok || !result.success) throw new Error(result.message || 'บันทึกรูปโปรไฟล์ไม่สำเร็จ');

    const avatarImg = document.getElementById('avatarImg');
    const avatarInitial = document.getElementById('avatarInitial');
    if (avatarImg) { avatarImg.src = result.url; avatarImg.style.display = 'block'; }
    if (avatarInitial) avatarInitial.style.display = 'none';
    renderSidebarAvatar({ avatar_url: result.url });
    const p = loadParent();
    p.avatar_url = result.url;
    p.photoDataUrl = null;
    saveParent(p);
    if (_parentData) _parentData.avatar_url = result.url;
    _cropClose();
  } catch (error) {
    alert(error.message || 'บันทึกรูปโปรไฟล์ไม่สำเร็จ กรุณาลองใหม่');
  }
}


const PAGE_IDS = ['overview', 'grades', 'messages', 'settings'];

function showPage(name, menuEl) {
  PAGE_IDS.forEach(id => {
    const el = document.getElementById('page-' + id);
    if (el) el.classList.toggle('active', id === name);
  });


  document.querySelectorAll('.menu-item').forEach(m => m.classList.remove('active'));
  const btnSettings = document.getElementById('btn-settings');
  if (btnSettings) btnSettings.classList.remove('active');

  if (name === 'settings') {
    if (btnSettings) btnSettings.classList.add('active');
    applyParentProfile(currentParentProfile());
  } else if (menuEl) {
    menuEl.classList.add('active');
  }
}


const msgs = [
  { sender: 'อ.สมชาย วิชาการ', subject: 'วิทยาศาสตร์ ม.4/2', time: 'เมื่อวาน 14:30', body: 'กานต์ทำได้ดีมากในการทดสอบกลางภาค ขอแนะนำให้ฝึกเรื่องสมการเพิ่มเติมก่อนปลายภาคครับ เพื่อให้ผลสอบปลายภาคออกมาดียิ่งขึ้น' },
  { sender: 'อ.วราภรณ์ ภาษาไทย', subject: 'ภาษาไทย ม.4/2', time: '23 พ.ค. 10:15', body: 'เรื่องการส่งงานเขียนเรียงความ กรุณาแจ้งให้กานต์ส่งงานภายในศุกร์นี้ด้วยนะคะ มิฉะนั้นจะมีผลต่อคะแนนเก็บ' },
  { sender: 'อ.ประเสริฐ คณิตศาสตร์', subject: 'คณิตศาสตร์ ม.4/2', time: '20 พ.ค. 09:00', body: 'แจ้งผลสอบกลางภาค: กานต์ได้ 88 คะแนน อยู่ในเกณฑ์ดีมาก ขอให้รักษาระดับนี้ต่อไปครับ' },
];

function openMsg(i) {
  const m = msgs[i];
  if (!m) return;
  document.getElementById('detailSender').textContent  = m.sender;
  document.getElementById('detailSubject').textContent = m.subject;
  document.getElementById('detailTime').textContent    = m.time;
  document.getElementById('detailBody').textContent    = m.body;
  document.getElementById('msgOverlay').classList.add('open');
}

function closeMsg(e) {
  if (e.target === document.getElementById('msgOverlay')) {
    document.getElementById('msgOverlay').classList.remove('open');
  }
}


let _parentData  = null;
let _children    = [];
let _activeChild = 0;
let _dashboardRefreshing = false;
let _overviewSubjects = [];

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function formatActivity(value) {
  if (!value) return 'ยังไม่มีประวัติการเรียน';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'ยังไม่มีประวัติการเรียน' : 'ทำกิจกรรมล่าสุด ' + new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function updateDashboardSyncStatus(message) {
  ['overviewLastUpdated', 'gradesLastUpdated'].forEach(id => {
    const status = document.getElementById(id);
    if (status) status.textContent = message;
  });
}


async function loadDashboardData() {
  if (_dashboardRefreshing) return;
  _dashboardRefreshing = true;
  const selectedStudentId = _children[_activeChild]?.student_id;
  try {
    const res    = await fetch('parent_dashboard_api.php', { credentials: 'same-origin', cache: 'no-store' });
    const result = await res.json();

    if (result.status !== 'success') {
      console.warn('API error:', result.message);
      updateDashboardSyncStatus('อัปเดตข้อมูลไม่สำเร็จ');
      return;
    }

    const updatedAt = new Intl.DateTimeFormat('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date());
    updateDashboardSyncStatus(`ข้อมูลจากฐานข้อมูล · อัปเดตล่าสุด ${updatedAt}`);

    const settingsOpen = document.getElementById('page-settings')?.classList.contains('active');
    _parentData = result.parent;
    _children   = result.children || [];


    if (_parentData) {
      const p = loadParent();
      p.name  = _parentData.parents_name || 'ผู้ปกครอง';
      p.parents_id = _parentData.parents_id || '';
      p.email = _parentData.email || '';
      p.phone = _parentData.phone || '';
      p.address_line = _parentData.address_line || '';
      p.subdistrict = _parentData.subdistrict || '';
      p.district = _parentData.district || '';
      p.province = _parentData.province || '';
      p.postal_code = _parentData.postal_code || '';
      p.avatarInitials = p.name.slice(0, 2);
      p.avatar_url = _parentData.avatar_url || '';
      saveParent(p);
      if (!settingsOpen) applyParentProfile(p);
    }


    renderChildTabs();


    if (_children.length > 0) {
      const selectedIndex = _children.findIndex(child => String(child.student_id) === String(selectedStudentId));
      switchChild(selectedIndex >= 0 ? selectedIndex : 0, null);
    } else {
      renderLearningProgress([]);
      renderCourseChart([]);
      renderGradeTable([], {});
      const subtitle = document.getElementById('overviewSubtitle');
      if (subtitle) subtitle.textContent = 'ยังไม่มีนักเรียนที่เชื่อมโยงกับบัญชีนี้';
    }

  } catch (err) {
    console.warn('loadDashboardData error:', err);
    updateDashboardSyncStatus('เชื่อมต่อฐานข้อมูลไม่สำเร็จ');
  } finally {
    _dashboardRefreshing = false;
  }
}


const TAB_COLORS = [
  { bg: 'rgba(255,122,0,0.2)',  text: 'var(--accent)' },
  { bg: 'rgba(59,130,246,0.2)', text: 'var(--blue)' },
  { bg: 'rgba(34,197,94,0.2)',  text: 'var(--green)' },
  { bg: 'rgba(168,85,247,0.2)', text: 'var(--purple)' },
];


const TAB_CONTAINERS = ['childTabsOverview', 'childTabsGrades'];

function renderChildTabs() {
  TAB_CONTAINERS.forEach(containerId => {
    const container = document.getElementById(containerId);
    if (!container) return;

    if (_children.length === 0) {
      container.innerHTML = '<div style="font-size:.82rem;color:var(--text-muted);padding:6px 0;">ยังไม่มีบุตรหลานที่ผูกกับบัญชีนี้</div>';
      return;
    }


    if (_children.length === 1) {
      container.innerHTML = '';
      return;
    }

    container.innerHTML = _children.map((child, i) => {
      const color   = TAB_COLORS[i % TAB_COLORS.length];
      const initial = child.initial || child.student_name.charAt(0);
      const level   = child.student_level
        ? '<span style="font-size:0.72rem;opacity:.7;margin-left:4px;">' + escapeHtml(child.student_level) + '</span>'
        : '';
      const avInner = child.avatar_url
        ? '<img src="' + escapeHtml(child.avatar_url) + '" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:50%;">'
        : escapeHtml(initial);
      return '<div class="child-tab' + (i === _activeChild ? ' active' : '') + '"'
        + ' onclick="switchChild(' + i + ', this)"'
        + ' data-child-idx="' + i + '"'
        + ' title="' + escapeHtml(child.student_name) + '">'
        + '<div class="child-av" style="background:' + color.bg + ';color:' + color.text + ';overflow:hidden;">' + avInner + '</div>'
        + escapeHtml(child.student_name) + level
        + '</div>';
    }).join('');
  });
}



function switchChild(idx, el) {
  _activeChild = idx;


  TAB_CONTAINERS.forEach(containerId => {
    const container = document.getElementById(containerId);
    if (!container) return;
    container.querySelectorAll('.child-tab').forEach(tab => {
      const tabIdx = parseInt(tab.dataset.childIdx ?? '-1', 10);
      tab.classList.toggle('active', tabIdx === idx);
    });
  });

  const child = _children[idx];
  if (!child) return;


  const h1 = document.querySelector('#page-overview .page-header h1');
  if (h1 && _parentData) {
    h1.textContent = 'สวัสดี ผู้ปกครองของ' + child.student_name + ' ';
  }

  const subtitle = document.getElementById('overviewSubtitle');
  if (subtitle) subtitle.textContent = [child.student_level, formatActivity(child.stats?.last_activity_at)].filter(Boolean).join(' · ');

  renderChildStats(child);
}


function renderChildStats(child) {
  const stats = child.stats || {};

  const h1 = document.querySelector('#page-overview .page-header h1');
  if (h1 && _parentData) h1.textContent = 'สวัสดี ผู้ปกครองของ' + child.student_name + ' ';


  _overviewSubjects = Array.isArray(child.subjects) ? child.subjects : [];
  const courseCount = document.getElementById('overviewCourseCount');
  const quizCount = document.getElementById('overviewQuizCount');
  const pendingCard = document.getElementById('overviewPendingCard');
  const pendingCount = document.getElementById('overviewPendingCount');
  if (courseCount) courseCount.textContent = stats.course_count ?? _overviewSubjects.length;
  if (quizCount) quizCount.textContent = `${stats.attempted_lessons ?? 0}/${stats.total_lessons ?? 0}`;
  if (pendingCount) pendingCount.textContent = stats.pending_essays ?? 0;
  if (pendingCard) pendingCard.style.display = Number(stats.pending_essays) > 0 ? '' : 'none';
  renderOverviewCourseTable();
  renderGradeTable(child.subjects || [], stats);
  renderCourseChart(child.subjects || []);
  renderLearningProgress(child.subjects || []);
}

function formatDashboardNumber(value) {
  const number = Number(value) || 0;
  return Number.isInteger(number) ? String(number) : number.toFixed(1);
}

function sumSubjectValue(subjects, key) {
  return subjects.reduce((total, subject) => total + (Number(subject[key]) || 0), 0);
}

function renderOverviewCourseTable() {
  const tbody = document.getElementById('overviewCourseBody');
  if (!tbody) return;
  const query = (document.getElementById('overviewCourseSearch')?.value || '').trim().toLocaleLowerCase('th');
  const subjects = _overviewSubjects.filter(subject => String(subject.subject_name || '').toLocaleLowerCase('th').includes(query));
  if (!subjects.length) {
    tbody.innerHTML = `<tr><td colspan="4" class="overview-course-empty">${_overviewSubjects.length ? 'ไม่พบรายวิชาที่ค้นหา' : 'ยังไม่มีรายวิชาที่ลงทะเบียน'}</td></tr>`;
    return;
  }
  tbody.innerHTML = subjects.map(subject => {
    const originalIndex = _overviewSubjects.indexOf(subject);
    const attempted = Number(subject.attempted_lessons) || 0;
    const total = Number(subject.lesson_count) || 0;
    const progress = Math.max(0, Math.min(100, Number(subject.progress) || 0));
    const isRequired = ['required', 'compulsory'].includes(String(subject.subject_type || '').trim().toLowerCase());
    const subjectType = isRequired ? 'วิชาบังคับ' : 'วิชาเลือก';
    const subjectTypeClass = isRequired ? 'required' : 'elective';
    return `<tr>
      <td>${String(originalIndex + 1).padStart(2, '0')}</td>
      <td><span class="overview-course-name">${escapeHtml(subject.subject_name)}</span><span class="overview-course-tag ${subjectTypeClass}">${subjectType}</span></td>
      <td>ทำแล้ว ${attempted}/${total} บท</td>
      <td><button type="button" class="view-quiz-details-btn overview-result-btn" data-go-grades aria-label="ผลการเรียนภาพรวม ${escapeHtml(subject.subject_name)} ${progress}% กดเพื่อดูรายละเอียด"><i class="ti ti-chart-bar" aria-hidden="true"></i><strong>${progress}%</strong><span>ดูรายละเอียด</span></button></td>
    </tr>`;
  }).join('');
}

function renderCourseChart(subjects) {
  const chart = document.getElementById('courseChart');
  if (!chart) return;
  if (!subjects.length) {
    chart.innerHTML = '<div class="empty-state">ยังไม่มีข้อมูลรายวิชาสำหรับแสดงกราฟ</div>';
    return;
  }

  chart.innerHTML = subjects.map(subject => {
    const progress = Math.max(0, Math.min(100, Number(subject.progress) || 0));
    const attempted = Number(subject.attempted_lessons) || 0;
    const total = Number(subject.lesson_count) || 0;
    return `<div class="course-chart-row">
      <div class="course-chart-meta"><strong class="course-chart-name" title="${escapeHtml(subject.subject_name)}">${escapeHtml(subject.subject_name)}</strong><span>${attempted}/${total} บทเรียน</span></div>
      <div class="course-chart-progress" role="img" aria-label="${escapeHtml(subject.subject_name)} ทำแบบทดสอบแล้ว ${attempted} จาก ${total} บทเรียน คิดเป็น ${progress} เปอร์เซ็นต์"><div class="course-chart-track"><span class="course-chart-fill" style="width:${progress}%"></span></div><strong>${progress}%</strong></div>
    </div>`;
  }).join('');
}

function renderGradeTable(subjects, stats) {
  const tbody = document.getElementById('gradeBody');
  if (!tbody) return;

  if (!subjects.length) {
    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);">ยังไม่มีข้อมูลคะแนน</td></tr>';
    document.getElementById('topScore').textContent = '—';
    document.getElementById('topSubject').textContent = 'ยังไม่มีคะแนน';
    document.getElementById('gradeLessonsDone').textContent = '0';
    document.getElementById('gradeLessonsTotal').textContent = 'จาก 0 บท';
    return;
  }

  tbody.innerHTML = subjects.map(s => {
    const attempted = Number(s.attempted_lessons) || 0;
    const lessonCount = Number(s.lesson_count) || 0;
    const courseStatus = subjectResultStatus(s);
    const scoreLabel = attempted
      ? `${Number(s.score_earned) || 0}/${Number(s.score_possible) || 0} คะแนน`
      : 'ยังไม่มีคะแนน';

    return `<tr>
      <td>${escapeHtml(s.subject_name)}</td>
      <td>${scoreLabel}${attempted ? `<div class="grade-status-score">รวมจาก ${attempted} บทที่ทำแล้ว</div>` : ''}</td>
      <td>${attempted}/${lessonCount} บท</td>
      <td><span class="grade-pill ${courseStatus.className}">${courseStatus.label}</span></td>
      <td><button type="button" class="view-quiz-details-btn" data-course-id="${escapeHtml(s.course_id)}" data-course-name="${escapeHtml(s.subject_name)}">ดูคะแนนรายบท</button></td>
    </tr>`;
  }).join('');


  const topScoreEl = document.getElementById('topScore');
  if (topScoreEl) topScoreEl.textContent = stats.top_score ?? '—';
  const topSubEl = document.getElementById('topSubject');
  if (topSubEl) topSubEl.textContent = stats.top_subject ? 'วิชา' + stats.top_subject : 'ยังไม่มีคะแนน';
  const doneEl = document.getElementById('gradeLessonsDone');
  if (doneEl) doneEl.textContent = stats.attempted_lessons ?? 0;
  const totalEl = document.getElementById('gradeLessonsTotal');
  if (totalEl) totalEl.textContent = `จาก ${stats.total_lessons ?? 0} บท`;
}

function subjectResultStatus(subject) {
  const attempted = Number(subject.attempted_lessons) || 0;
  const total = Number(subject.lesson_count) || 0;
  const passed = Number(subject.passed_lessons) || 0;
  const failed = Number(subject.failed_lessons) || 0;
  if (failed > 0) return { label: 'มีบทไม่ผ่าน', className: 'grade-d' };
  if (total > 0 && passed >= total) return { label: 'ผ่านทุกบท', className: 'grade-a' };
  if (attempted === 0) return { label: 'ยังไม่เริ่ม', className: 'grade-c' };
  return { label: 'กำลังเรียน', className: 'grade-b' };
}

function lessonResultStatus(lesson) {
  switch (lesson.result_status) {
    case 'passed': return { label: 'ผ่าน', className: 'grade-a' };
    case 'failed': return { label: 'ไม่ผ่าน', className: 'grade-d' };
    case 'pending_review': return { label: 'รอตรวจข้อเขียน', className: 'grade-pending' };
    case 'not_attempted': return { label: 'ยังไม่ทำ', className: 'grade-c' };
    default: return { label: 'รอผล', className: 'grade-c' };
  }
}

function renderLearningProgress(subjects) {
  const list = document.getElementById('progressList');
  if (!list) return;
  if (!subjects.length) {
    list.innerHTML = '<div class="empty-state">ยังไม่มีรายวิชาหรือข้อมูลการเรียนของบุตรหลาน</div>';
    return;
  }
  list.innerHTML = subjects.map(subject => {
    const progress = Math.max(0, Math.min(100, Number(subject.progress) || 0));
    const courseStatus = subjectResultStatus(subject);
    const lessons = Array.isArray(subject.lessons) ? subject.lessons : [];
    const lessonRows = lessons.length ? lessons.map((lesson, index) => {
      const status = lessonResultStatus(lesson);
      const essayCount = Number(lesson.essay_count) || 0;
      const pendingEssays = Number(lesson.pending_essays) || 0;
      const essayDetail = essayCount === 0 ? '' : pendingEssays > 0
        ? `<div class="course-lesson-essay pending">ข้อสอบเขียน: รอตรวจ ${pendingEssays} ข้อ</div>`
        : `<div class="course-lesson-essay">ข้อสอบเขียน: ตรวจแล้ว ${Number(lesson.essay_score) || 0}/${Number(lesson.essay_score_possible) || 0} คะแนน</div>`;
      const scoreDetail = lesson.has_attempt && Number(lesson.score_total) > 0
        ? `<span class="course-lesson-score">ทำได้ ${Number(lesson.score_earned) || 0}/${Number(lesson.score_total)} คะแนน</span>` : '';
      return `<div class="course-lesson-item">
        <div class="course-lesson-info"><strong>บทที่ ${Number(lesson.position) || index + 1}: ${escapeHtml(lesson.title)}</strong>${scoreDetail}</div>
        <span class="grade-pill ${status.className}">${status.label}</span>
        ${essayDetail}
      </div>`;
    }).join('') : '<div class="empty-state">ยังไม่มีบทเรียนในรายวิชานี้</div>';
    return `<article class="progress-course">
      <div class="progress-course-head"><div><h3>${escapeHtml(subject.subject_name)}</h3><p>${formatActivity(subject.last_activity_at)}</p></div><span class="grade-pill ${courseStatus.className}">${courseStatus.label}</span></div>
      <div class="progress-course-meta"><span>ทำแบบทดสอบ ${Number(subject.attempted_lessons) || 0} จาก ${Number(subject.lesson_count) || 0} บท</span><strong>${progress}%</strong></div>
      <div class="prog-bg"><div class="prog-fill" style="width:${progress}%"></div></div>
      <div class="course-lesson-results">${lessonRows}</div>
    </article>`;
  }).join('');
}

function closeQuizDetails() {
  const overlay = document.getElementById('quizDetailOverlay');
  if (!overlay) return;
  overlay.classList.remove('open');
  overlay.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('modal-open');
}

async function openQuizDetails(button) {
  const overlay = document.getElementById('quizDetailOverlay');
  const content = document.getElementById('quizDetailContent');
  const child = _children[_activeChild];
  if (!overlay || !content || !child) return;
  const courseId = button.dataset.courseId || '';
  const courseName = button.dataset.courseName || 'รายวิชา';
  document.getElementById('quizDetailTitle').textContent = `รายละเอียดคำตอบ · ${courseName}`;
  document.getElementById('quizDetailSubtitle').textContent = `นักเรียน: ${child.student_name}`;
  content.innerHTML = '<div class="quiz-detail-loading">กำลังโหลดรายละเอียดคำตอบ...</div>';
  overlay.classList.add('open');
  overlay.setAttribute('aria-hidden', 'false');
  document.body.classList.add('modal-open');
  try {
    const params = new URLSearchParams({ student_id: child.student_id, course_id: courseId });
    const response = await fetch(`parent_quiz_details_api.php?${params}`, { credentials: 'same-origin', cache: 'no-store' });
    const result = await response.json();
    if (!response.ok || result.status !== 'success') throw new Error(result.message || 'ไม่สามารถโหลดรายละเอียดคำตอบได้');
    content.innerHTML = renderQuizDetails(result.lessons || [], result.summary || {});
  } catch (error) {
    content.innerHTML = `<div class="quiz-detail-error">${escapeHtml(error.message || 'โหลดรายละเอียดคำตอบไม่สำเร็จ')}</div>`;
  }
}

function renderQuizDetails(lessons, summary) {
  if (!lessons.length) return '<div class="quiz-detail-empty">ยังไม่มีบทเรียนในรายวิชานี้</div>';
  const number = value => formatDashboardNumber(Number(value) || 0);
  const first = Math.max(0, lessons.findIndex(lesson => lesson.has_attempt));
  const overview = `<div class="quiz-course-summary">
    <div><small>คะแนนบทที่ทำแล้ว</small><strong>${number(summary.earned)}/${number(summary.attempted_full)}</strong></div>
    <div><small>ทำแล้ว</small><strong>${number(summary.attempted_lessons)}/${number(summary.total_lessons)} บท</strong></div>
    <div><small>เต็มทั้งวิชา</small><strong>${number(summary.course_full)} คะแนน</strong></div>
    ${summary.pending_review ? '<p>มีข้อเขียนรอตรวจ คะแนนอาจเปลี่ยนแปลง</p>' : ''}
  </div>`;
  const selector = `<div class="quiz-lesson-picker" aria-label="เลือกบทเรียน">${lessons.map((lesson, i) =>
    `<button type="button" data-lesson-tab="${i}" aria-pressed="${i === first}">บท ${Number(lesson.position)} · ${lesson.has_attempt ? number(lesson.score_earned) + '/' + number(lesson.score_full) : 'ยังไม่ทำ'}</button>`
  ).join('')}</div>`;
  return overview + selector + lessons.map((lesson, lessonIndex) => {
    if (!lesson.has_attempt) return `<section class="quiz-detail-lesson" data-lesson-panel="${lessonIndex}" ${lessonIndex === first ? '' : 'hidden'}><h3>${escapeHtml(lesson.title)}</h3><div class="quiz-detail-empty">ยังไม่ได้ทำแบบทดสอบบทนี้</div></section>`;
    const questions = Array.isArray(lesson.questions) ? lesson.questions : [];
    const renderQuestion = ({ question, index }) => {
      const essay = question.question_type === 'essay';
      const statusClass = essay ? (question.review_status === 'graded' || question.review_status === 'reviewed' ? 'reviewed' : 'waiting') : (question.is_correct ? 'correct' : 'wrong');
      const statusLabel = essay
        ? (statusClass === 'reviewed' ? 'ตรวจแล้ว' : 'รอตรวจ')
        : (question.is_correct ? '✓ ตอบถูก' : '✕ ตอบผิด');
      const optionsHtml = essay ? '' : `<div class="quiz-detail-options">${(question.options || []).map((option, optionIndex) => {
        const label = String.fromCharCode(65 + optionIndex);
        const correct = label === question.correct_choice;
        const selected = label === question.selected_choice;
        const classes = [correct ? 'is-correct' : '', selected ? 'is-selected' : ''].filter(Boolean).join(' ');
        const marker = correct ? 'เฉลย' : (selected ? 'นักเรียนเลือก' : '');
        return `<div class="quiz-detail-option ${classes}"><span class="quiz-detail-option-letter">${label}</span><span class="quiz-detail-option-text">${escapeHtml(option)}</span>${marker ? `<small>${marker}</small>` : ''}</div>`;
      }).join('')}</div>`;
      const answerText = essay
        ? `<div class="quiz-detail-answer-text"><strong>คำตอบที่พิมพ์</strong><p>${escapeHtml(question.answer_text || 'ไม่มีคำตอบ')}</p>${question.score !== null ? `<small>คะแนน ${escapeHtml(question.score)}/${escapeHtml(question.max_score)}</small>` : ''}</div>`
        : `<div class="quiz-detail-answer-line">คำตอบที่เลือก: <strong>${question.selected_choice ? `${escapeHtml(question.selected_choice)} · ${escapeHtml(question.selected_option || '')}` : 'ไม่ได้ตอบ'}</strong></div>`;
      return `<article class="quiz-detail-question"><div class="quiz-detail-question-head"><h4>ข้อ ${index + 1}</h4><span class="quiz-detail-result ${statusClass}">${statusLabel}</span></div><p class="quiz-detail-question-text">${escapeHtml(question.question_text)}</p>${optionsHtml}${answerText}</article>`;
    };
    const indexedQuestions = questions.map((question, index) => ({ question, index }));
    const groups = [
      { title: 'ข้อกา', items: indexedQuestions.filter(({ question }) => question.question_type !== 'essay') },
      { title: 'ข้อเขียน', items: indexedQuestions.filter(({ question }) => question.question_type === 'essay') }
    ];
    const formatGroupScore = (items) => {
      const full = items.reduce((sum, { question }) => sum + (Number(question.max_score) || 0), 0);
      const earned = items.reduce((sum, { question }) => {
        if (question.score !== null && question.score !== undefined) return sum + (Number(question.score) || 0);
        return sum + (question.question_type !== 'essay' && question.is_correct ? (Number(question.max_score) || 0) : 0);
      }, 0);
      const pending = items.some(({ question }) => question.question_type === 'essay' && (question.score === null || question.score === undefined));
      const format = value => String(Number(value.toFixed(2)));
      return `${format(earned)}/${format(full)} คะแนน${pending ? ' · รอตรวจบางข้อ' : ''}`;
    };
    const availableGroups = groups.filter(group => group.items.length);
    const questionHtml = questions.length ? `<div class="quiz-detail-tabs" aria-label="ประเภทข้อสอบ">${availableGroups.map((group, i) =>
      `<button type="button" class="quiz-detail-tab" data-quiz-tab="${i}" aria-pressed="${i === 0}">${group.title} · ${group.items.length} ข้อ · ${formatGroupScore(group.items)}</button>`
    ).join('')}</div>${availableGroups.map((group, i) =>
      `<div class="quiz-detail-panel" data-quiz-panel="${i}" ${i ? 'hidden' : ''}>${group.items.map(renderQuestion).join('')}</div>`
    ).join('')}` : '<div class="quiz-detail-empty">ไม่พบข้อมูลคำตอบของแบบทดสอบครั้งล่าสุด</div>';
    return `<section class="quiz-detail-lesson" data-lesson-panel="${lessonIndex}" ${lessonIndex === first ? '' : 'hidden'}><div class="quiz-detail-lesson-head"><div><span>บทที่ ${Number(lesson.position)}</span><h3>${escapeHtml(lesson.title)}</h3></div><small>${lesson.submitted_at ? `ส่งเมื่อ ${escapeHtml(formatActivityDate(lesson.submitted_at))}` : ''}</small></div>${questionHtml}</section>`;
  }).join('');
}

function formatActivityDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

document.addEventListener('DOMContentLoaded', () => {
  applyParentProfile(loadParent());
  const addChildId = document.getElementById('parentAddChildId');
  const addChildPinDigits = [...document.querySelectorAll('#parentAddChildPinWrap .parent-add-child-pin-digit')];
  addChildId?.addEventListener('input', () => { addChildId.value = addChildId.value.replace(/\D/g, '').slice(0, 13); });
  addChildPinDigits.forEach((input, index) => {
    input.addEventListener('input', () => {
      input.value = input.value.replace(/\D/g, '').slice(-1);
      if (input.value && index < addChildPinDigits.length - 1) addChildPinDigits[index + 1].focus();
    });
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Backspace' && !input.value && index > 0) addChildPinDigits[index - 1].focus();
    });
    input.addEventListener('paste', (event) => {
      event.preventDefault();
      const pasted = (event.clipboardData?.getData('text') || '').replace(/\D/g, '').slice(0, 6);
      pasted.split('').forEach((digit, digitIndex) => { if (addChildPinDigits[digitIndex]) addChildPinDigits[digitIndex].value = digit; });
      addChildPinDigits[Math.min(pasted.length, addChildPinDigits.length - 1)]?.focus();
    });
  });
  document.getElementById('parentAddChildBtn')?.addEventListener('click', async () => {
    const button = document.getElementById('parentAddChildBtn');
    const feedback = document.getElementById('parentAddChildFeedback');
    const studentId = addChildId?.value.trim() || '';
    const pin = addChildPinDigits.map((input) => input.value).join('');
    feedback.textContent = '';
    feedback.className = '';
    if (!/^\d{13}$/.test(studentId) || !/^\d{6}$/.test(pin)) {
      feedback.textContent = 'กรุณากรอกรหัสบัตรประชาชน 13 หลักและ PIN 6 หลักให้ครบ';
      feedback.classList.add('is-error');
      return;
    }
    button.disabled = true;
    try {
      const body = new FormData();
      body.append('student_id', studentId);
      body.append('student_pin', pin);
      body.append('csrf_token', document.getElementById('parentAddChildCsrf')?.value || '');
      const response = await fetch('parent_add_child.php', { method: 'POST', body, credentials: 'same-origin', headers: { Accept: 'application/json' } });
      const result = await response.json();
      feedback.textContent = result.message || 'เพิ่มนักเรียนไม่สำเร็จ';
      feedback.classList.toggle('is-error', !result.success);
      if (result.success) {
        addChildId.value = '';
        addChildPinDigits.forEach((input) => { input.value = ''; });
        await loadDashboardData();
      }
    } catch (error) {
      feedback.textContent = 'เชื่อมต่อระบบไม่ได้ กรุณาลองใหม่';
      feedback.classList.add('is-error');
    } finally {
      button.disabled = false;
    }
  });
  document.getElementById('gradeBody')?.addEventListener('click', event => {
    const button = event.target.closest('.view-quiz-details-btn');
    if (button) openQuizDetails(button);
  });
  document.getElementById('overviewCourseSearch')?.addEventListener('input', renderOverviewCourseTable);
  document.getElementById('overviewCourseBody')?.addEventListener('click', event => {
    const button = event.target.closest('[data-go-grades]');
    if (button) {
      const menu = [...document.querySelectorAll('.menu-item')].find(item => (item.getAttribute('onclick') || '').includes("showPage('grades'"));
      showPage('grades', menu);
    }
  });
  document.getElementById('quizDetailContent')?.addEventListener('click', event => {
    const lessonButton = event.target.closest('[data-lesson-tab]');
    if (lessonButton) {
      const content = document.getElementById('quizDetailContent');
      content.querySelectorAll('[data-lesson-tab]').forEach(tab => tab.setAttribute('aria-pressed', String(tab === lessonButton)));
      content.querySelectorAll('[data-lesson-panel]').forEach(panel => { panel.hidden = panel.dataset.lessonPanel !== lessonButton.dataset.lessonTab; });
      return;
    }
    const button = event.target.closest('[data-quiz-tab]');
    if (!button) return;
    const lesson = button.closest('.quiz-detail-lesson');
    lesson.querySelectorAll('[data-quiz-tab]').forEach(tab => tab.setAttribute('aria-pressed', String(tab === button)));
    lesson.querySelectorAll('[data-quiz-panel]').forEach(panel => {
      panel.hidden = panel.dataset.quizPanel !== button.dataset.quizTab;
    });
  });
  document.getElementById('quizDetailOverlay')?.addEventListener('click', event => {
    if (event.target.id === 'quizDetailOverlay' || event.target.closest('[data-close-quiz-details]')) closeQuizDetails();
  });
  document.addEventListener('keydown', event => { if (event.key === 'Escape') closeQuizDetails(); });
  loadDashboardData();
  window.setInterval(() => {
    if (document.visibilityState === 'visible') loadDashboardData();
  }, 10000);
  window.addEventListener('focus', () => loadDashboardData());
});
