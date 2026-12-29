(() => {
  const form = document.getElementById('loginForm');
  const loginInput = document.getElementById('email');
  const pwInput = document.getElementById('password');
  const submitBtn = document.getElementById('submitBtn');
  const btnText = submitBtn.querySelector('.btn-text');
  const btnLoader = document.getElementById('btnLoader');
  const btnArrow = submitBtn.querySelector('.btn-arrow');
  const toast = document.getElementById('toast');
  const roleTabs = document.querySelectorAll('.role-tab');
  const returnUrl = new URLSearchParams(window.location.search).get('return');

  let activeRole = 'student';

  function showToast(message, type = '') {
    toast.textContent = message;
    toast.className = 'toast show ' + type;
    setTimeout(() => toast.classList.remove('show'), 3000);
  }

  function getSafeReturnUrl() {
    if (!returnUrl) return '';

    try {
      const url = new URL(returnUrl, window.location.href);
      if (url.origin !== window.location.origin) return '';
      return url.href;
    } catch (error) {
      return '';
    }
  }

  async function warmStudentCourseCache(userId) {
    if (!userId) return;
    try {
      const response = await fetch('api_courses.php?action=get_all', { credentials: 'same-origin' });
      const data = await response.json();
      if (data.status === 'success' && Array.isArray(data.data)) {
        sessionStorage.setItem(`flexible-course-cache:${userId}`, JSON.stringify({
          savedAt: Date.now(),
          courses: data.data
        }));
      }
    } catch (error) {

    }
  }

  roleTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      activeRole = tab.dataset.role;
      roleTabs.forEach((item) => item.classList.toggle('active', item.dataset.role === activeRole));

    });
  });

  window.addEventListener('pageshow', () => {
    submitBtn.disabled = false;
    btnText.style.display = 'inline';
    btnArrow.style.display = 'inline';
    btnLoader.style.display = 'none';
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();

    if (!loginInput.value.trim() || !loginInput.checkValidity()) {
      showToast('กรุณากรอกอีเมลให้ถูกต้อง', 'error-toast');
      loginInput.focus();
      return;
    }

    if (!pwInput.value) {
      showToast('กรุณากรอกรหัสผ่าน', 'error-toast');
      return;
    }

    submitBtn.disabled = true;
    btnText.style.display = 'none';
    btnArrow.style.display = 'none';
    btnLoader.style.display = 'block';

    try {
      const formData = new FormData();
      formData.append('role', activeRole);
      formData.append('email', loginInput.value.trim());
      formData.append('password', pwInput.value);

      const response = await fetch('login_action.php', { method: 'POST', body: formData });
      const result = await response.json();

      if (result.status === 'success') {
        showToast('เข้าสู่ระบบสำเร็จ', 'success');
        if (activeRole === 'student') await warmStudentCourseCache(result.user_id);
        setTimeout(() => {
          const mustUseRoleDashboard = activeRole === 'staff_or_director';
          window.location.href = (mustUseRoleDashboard ? '' : getSafeReturnUrl()) || result.redirect_url;
        }, 1000);
      } else {
        throw new Error(result.message);
      }
    } catch (error) {
      showToast(' ' + error.message, 'error-toast');
      submitBtn.disabled = false;
      btnText.style.display = 'inline';
      btnArrow.style.display = 'inline';
      btnLoader.style.display = 'none';
    }
  });

  const togglePwBtn = document.getElementById('togglePw');
  if (togglePwBtn && pwInput) {
    togglePwBtn.addEventListener('click', (event) => {
      event.preventDefault();
      const isPassword = pwInput.type === 'password';
      pwInput.type = isPassword ? 'text' : 'password';
      togglePwBtn.classList.toggle('is-visible', isPassword);
      const label = isPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน';
      togglePwBtn.setAttribute('aria-label', label);
      togglePwBtn.title = label;
    });
  }

})();
