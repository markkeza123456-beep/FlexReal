

(() => {
  const tabs = [...document.querySelectorAll('.role-tab')];
  const roleInput = document.getElementById('roleInput');
  const form = document.getElementById('regisForm');

  document.querySelectorAll('[data-toggle-password]').forEach((button) => {
    button.addEventListener('click', () => {
      const input = document.getElementById(button.dataset.togglePassword);
      if (!input) return;
      const isVisible = input.type === 'password';
      input.type = isVisible ? 'text' : 'password';
      button.classList.toggle('is-visible', isVisible);
      const label = isVisible ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน';
      button.setAttribute('aria-label', label);
      button.title = label;
    });
  });

  const roleActions = {
    student: 'regisstu_action.php',
    teacher: 'regisstu_action.php',
    parent: 'regisstu_action.php',
  };

  const roleFieldMap = {
    student: ['student-field', 'cert-field'],
    teacher: ['cert-field'],
    parent: ['parent-field'],
  };

  const roleSectionMap = {
    student: ['pin-section'],
    teacher: [],
    parent: ['parent-link-section'],
  };

  const allSections = ['pin-section', 'parent-link-section'];
  const slider = document.querySelector('.role-slider');

  function moveSlider(activeTab) {
    if (!slider || !activeTab) return;
    slider.style.left = activeTab.offsetLeft + 'px';
    slider.style.width = activeTab.offsetWidth + 'px';
  }

  const registrationAddress = document.getElementById('registration-address');
  const addressAnchor = document.createComment('registration address');
  registrationAddress?.before(addressAnchor);

  function switchRole(role) {
    tabs.forEach((tab) => {
      tab.classList.toggle('active', tab.dataset.role === role);
    });

    moveSlider(tabs.find((tab) => tab.dataset.role === role));
    roleInput.value = role;

    if (roleActions[role]) {
      form.action = roleActions[role];
    }

    const addressSection = document.getElementById('registration-address');
    if (role === 'parent' && addressSection) {
      addressSection.remove();
    } else if (role !== 'parent' && !addressSection && registrationAddress) {
      addressAnchor.after(registrationAddress);
    }

    document.querySelectorAll('.role-field').forEach((element) => {
      const visible = roleFieldMap[role]?.some((cls) => element.classList.contains(cls));
      element.style.display = visible ? '' : 'none';
      element.querySelectorAll('input, select, textarea').forEach((input) => {
        input.disabled = !visible;
      });
    });

    allSections.forEach((id) => {
      const element = document.getElementById(id);
      if (element) {
        const visible = roleSectionMap[role]?.includes(id);
        element.style.display = visible ? '' : 'none';
        element.querySelectorAll('input, select, textarea').forEach((input) => {
          input.disabled = !visible;
        });
      }
    });
  }

  window.addEventListener('load', () => {
    switchRole(roleInput.value || 'student');
  });

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => switchRole(tab.dataset.role));
  });

  const fileInput = document.getElementById('cert');
  const fileDisplay = document.getElementById('fileDisplay');
  const fileName = document.getElementById('fileName');

  fileInput?.addEventListener('change', () => {
    const file = fileInput.files[0];
    if (file) {
      fileName.textContent = file.name;
      fileDisplay.classList.add('has-file');
    } else {
      fileName.textContent = 'คลิกเพื่อเลือกไฟล์';
      fileDisplay.classList.remove('has-file');
    }
  });



  function collectPin(wrapId) {
    const wrap = document.getElementById(wrapId);
    if (!wrap) return '';
    return [...wrap.querySelectorAll('.pin-digit')].map((i) => i.value).join('');
  }

  function setupPinBoxes(wrapId, onComplete) {
    const wrap = document.getElementById(wrapId);
    if (!wrap) return;
    const digits = [...wrap.querySelectorAll('.pin-digit')];

    digits.forEach((input, idx) => {

      input.addEventListener('input', () => {
        input.value = input.value.replace(/\D/g, '').slice(-1);
        if (input.value && idx < digits.length - 1) {
          digits[idx + 1].focus();
        }
        if (onComplete && collectPin(wrapId).length === 6) {
          onComplete();
        }
      });

      input.addEventListener('keydown', (e) => {
        if (e.key === 'Backspace' && !input.value && idx > 0) {
          digits[idx - 1].focus();
        }
      });


      input.addEventListener('paste', (e) => {
        e.preventDefault();
        const pasted = (e.clipboardData || window.clipboardData).getData('text').replace(/\D/g, '').slice(0, 6);
        pasted.split('').forEach((char, i) => {
          if (digits[i]) digits[i].value = char;
        });
        const lastFilled = Math.min(pasted.length, digits.length - 1);
        digits[lastFilled].focus();
      });
    });
  }

  setupPinBoxes('pinWrap');
  setupPinBoxes('pinConfirmWrap');
  setupPinBoxes('parentPinWrap');



  function bindDigitsOnly(input, maxLength) {
    input?.addEventListener('input', () => {
      input.value = input.value.replace(/\D/g, '').slice(0, maxLength);
    });
  }

  function bindIdCardFormat(input) {
    input?.addEventListener('input', () => {
      const digits = input.value.replace(/\D/g, '');
      if (digits.length > 13) {
        input.value = digits;
        return;
      }
      let formatted = '';
      if (digits.length > 0) formatted += digits.slice(0, 1);
      if (digits.length > 1) formatted += '-' + digits.slice(1, 5);
      if (digits.length > 5) formatted += '-' + digits.slice(5, 10);
      if (digits.length > 10) formatted += '-' + digits.slice(10, 12);
      if (digits.length > 12) formatted += '-' + digits.slice(12, 13);
      input.value = formatted;
    });
  }

  function bindPhoneFormat(input) {
    input?.addEventListener('input', () => {
      let value = input.value.replace(/\D/g, '').slice(0, 10);
      let output = '';
      if (value.length > 0) output += value.slice(0, 3);
      if (value.length > 3) output += '-' + value.slice(3, 6);
      if (value.length > 6) output += '-' + value.slice(6, 10);
      input.value = output;
    });
  }

  bindIdCardFormat(document.getElementById('idcard'));
  bindPhoneFormat(document.getElementById('phone'));
  bindIdCardFormat(document.getElementById('link_student_id'));
  bindDigitsOnly(document.getElementById('zipcode'), 5);



  const eyeOpen = `<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>`;
  const eyeOff = `<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/>`;

  function makeToggle(buttonId, inputId, iconId) {
    const button = document.getElementById(buttonId);
    const input = document.getElementById(inputId);
    const icon = document.getElementById(iconId);
    if (!button || !input || !icon) return;

    let visible = false;
    button.addEventListener('click', () => {
      visible = !visible;
      input.type = visible ? 'text' : 'password';
      icon.innerHTML = visible ? eyeOff : eyeOpen;
    });
  }

  makeToggle('togglePw1', 'password', 'eye1');
  makeToggle('togglePw2', 'confirm', 'eye2');



  function isValidThaiCitizenId(value) {
    const id = value.replace(/[\s-]/g, '');
    if (!/^[1-9][0-9]{12}$/.test(id)) return false;
    const sum = [...id.slice(0, 12)].reduce((total, digit, i) => total + Number(digit) * (13 - i), 0);
    return (11 - (sum % 11)) % 10 === Number(id[12]);
  }

  function setError(fieldId, errorId, message) {
    const inputIds = {
      'field-email': 'email', 'field-phone': 'phone',
      'field-password': 'password', 'field-confirm': 'confirm',
      'field-pin': 'student_pin', 'field-pin-confirm': 'student_pin'
    };
    const input = document.getElementById(inputIds[fieldId] || '');
    const field = document.getElementById(fieldId) || input?.closest('.field');
    if (!field) return !message;
    let error = document.getElementById(errorId) || field.querySelector('.error-msg');
    if (!error) {
      error = document.createElement('span');
      error.className = 'error-msg';
      error.id = errorId;
      field.appendChild(error);
    }
    field.classList.toggle('has-error', Boolean(message));
    error.textContent = message;
    const control = input || field.querySelector('input, select, textarea');
    if (control) {
      control.setAttribute('aria-invalid', message ? 'true' : 'false');
      if (message) control.setAttribute('aria-describedby', error.id);
      else control.removeAttribute('aria-describedby');
    }
    return !message;
  }

  function clearOnFocus(inputId, fieldId, errorId) {
    const input = document.getElementById(inputId);
    input?.addEventListener('focus', () => setError(fieldId, errorId, ''));
  }

  [
    ['firstname', 'field-firstname', 'firstname-error'],
    ['lastname', 'field-lastname', 'lastname-error'],
    ['idcard', 'field-idcard', 'idcard-error'],
    ['level', 'field-level', 'level-error'],
    ['relation', 'field-relation', 'relation-error'],
    ['email', 'field-email', 'email-error'],
    ['phone', 'field-phone', 'phone-error'],
    ['house', 'field-house', 'house-error'],
    ['tambon', 'field-tambon', 'tambon-error'],
    ['amphoe', 'field-amphoe', 'amphoe-error'],
    ['province', 'field-province', 'province-error'],
    ['zipcode', 'field-zipcode', 'zipcode-error'],
    ['password', 'field-password', 'password-error'],
    ['confirm', 'field-confirm', 'confirm-error'],
    ['link_student_id', 'field-link-student-id', 'link-student-id-error'],
  ].forEach(([inputId, fieldId, errorId]) => clearOnFocus(inputId, fieldId, errorId));


  document.getElementById('pinWrap')?.querySelectorAll('.pin-digit').forEach((input) => {
    input.addEventListener('focus', () => setError('field-pin', 'pin-error', ''));
  });
  document.getElementById('pinConfirmWrap')?.querySelectorAll('.pin-digit').forEach((input) => {
    input.addEventListener('focus', () => setError('field-pin-confirm', 'pin-confirm-error', ''));
  });
  document.getElementById('parentPinWrap')?.querySelectorAll('.pin-digit').forEach((input) => {
    input.addEventListener('focus', () => setError('field-link-student-pin', 'link-student-pin-error', ''));
  });



  const toast = document.getElementById('toast');
  let toastTimer;

  function showToast(message, type = '') {
    window.clearTimeout(toastTimer);
    toast.textContent = message;
    toast.className = 'toast' + (type ? ' ' + type : '');
    void toast.offsetWidth;
    toast.classList.add('show');
    toastTimer = window.setTimeout(() => toast.classList.remove('show'), 3200);
  }



  const submitBtn = document.getElementById('submitBtn');
  const btnText = submitBtn.querySelector('.btn-text');
  const btnArrow = document.getElementById('btnArrow');
  const btnLoader = document.getElementById('btnLoader');

  function setLoading(loading) {
    submitBtn.disabled = loading;
    btnText.hidden = loading;
    if (btnArrow) btnArrow.style.display = loading ? 'none' : '';
    if (btnLoader) btnLoader.style.display = loading ? 'flex' : 'none';
  }

  // Show errors consistently beside fields, including on forms with native required inputs.
  form.noValidate = true;
  form.addEventListener('submit', async (event) => {
    event.preventDefault();

    let valid = true;
    const currentRole = roleInput.value;
    const valueOf = (id) => document.getElementById(id)?.value.trim() || '';


    if (!valueOf('firstname')) {
      valid = setError('field-firstname', 'firstname-error', 'กรุณากรอกชื่อ') && valid;
    }
    if (!valueOf('lastname')) {
      valid = setError('field-lastname', 'lastname-error', 'กรุณากรอกนามสกุล') && valid;
    }

    if (currentRole === 'student' && !valueOf('level')) {
      valid = setError('field-level', 'level-error', 'กรุณาเลือกระดับชั้น') && valid;
    }

    if (!isValidThaiCitizenId(valueOf('idcard'))) {
      valid = setError('field-idcard', 'idcard-error', 'เลขบัตรประชาชนต้องมี 13 หลักและผ่านการตรวจสอบ') && valid;
    } else {
      setError('field-idcard', 'idcard-error', '');
    }

    const linkedId = valueOf('link_student_id');
    if (currentRole === 'parent' && !isValidThaiCitizenId(linkedId)) {
      valid = setError('field-link-student-id', 'link-student-id-error', 'เลขบัตรประชาชนนักเรียนไม่ผ่านการตรวจสอบ') && valid;
    }

    const email = valueOf('email');
    if (!email || email.length > 254 || !document.getElementById('email').checkValidity() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      valid = setError('field-email', 'email-error', 'กรุณากรอกอีเมลที่ถูกต้องเพื่อรับ OTP') && valid;
    }

    const phone = valueOf('phone').replace(/\D/g, '');
    if (phone.length !== 10) {
      valid = setError('field-phone', 'phone-error', 'เบอร์โทรต้องมี 10 หลัก') && valid;
    }


    if (currentRole !== 'parent') {
      if (!valueOf('house')) {
        valid = setError('field-house', 'house-error', 'กรุณากรอกบ้านเลขที่') && valid;
      }
      if (!valueOf('tambon')) {
        valid = setError('field-tambon', 'tambon-error', 'กรุณากรอกตำบล/แขวง') && valid;
      }
      if (!valueOf('amphoe')) {
        valid = setError('field-amphoe', 'amphoe-error', 'กรุณากรอกอำเภอ/เขต') && valid;
      }
      if (!valueOf('province')) {
        valid = setError('field-province', 'province-error', 'กรุณาเลือกจังหวัด') && valid;
      }

      if (valueOf('province') && valueOf('amphoe') && valueOf('tambon') && window.validateThaiAddress && !window.validateThaiAddress()) {
        valid = setError('field-tambon', 'tambon-error', 'กรุณาเลือกตำบล อำเภอ และจังหวัดจากรายการที่สัมพันธ์กัน') && valid;
      }

      const zip = valueOf('zipcode').replace(/\D/g, '');
      if (zip.length !== 5) {
        valid = setError('field-zipcode', 'zipcode-error', 'รหัสไปรษณีย์ต้องมี 5 หลัก') && valid;
      }


    }

    if (currentRole === 'student' || currentRole === 'teacher') {
      if (fileInput) {
        if (!fileInput.files[0]) {
          valid = setError('field-cert', 'cert-error', 'กรุณาแนบไฟล์วุฒิการศึกษา') && valid;
        } else if (fileInput.files[0].size > 5 * 1024 * 1024) {
          valid = setError('field-cert', 'cert-error', 'ไฟล์ต้องมีขนาดไม่เกิน 5MB') && valid;
        }
      }
    }


    const password = valueOf('password');
    const confirmPassword = valueOf('confirm');
    if (!/^(?=.*[A-Za-z])(?=.*[0-9])[A-Za-z0-9]{8,15}$/.test(password)) {
      valid = setError('field-password', 'password-error', 'รหัสผ่านต้องมีตัวอักษรภาษาอังกฤษและตัวเลข 8-15 ตัว') && valid;
    }
    if (password !== confirmPassword) {
      valid = setError('field-confirm', 'confirm-error', 'รหัสผ่านไม่ตรงกัน') && valid;
    }



    const singleStudentPin = document.getElementById('student_pin');
    if (currentRole === 'student' && singleStudentPin && !/^[0-9]{6}$/.test(singleStudentPin.value)) {
      valid = setError('field-pin', 'pin-error', 'กรุณากรอก PIN นักเรียน 6 หลัก') && valid;
    } else if (singleStudentPin) {
      setError('field-pin', 'pin-error', '');
    }

    if (currentRole === 'student' && document.getElementById('pinWrap')) {
      const studentPin = collectPin('pinWrap');
      const studentPinConfirm = collectPin('pinConfirmWrap');

      if (studentPin.length !== 6) {
        valid = setError('field-pin', 'pin-error', 'PIN นักเรียนต้องมี 6 หลัก') && valid;
      } else {
        setError('field-pin', 'pin-error', '');
      }

      if (studentPinConfirm.length !== 6) {
        valid = setError('field-pin-confirm', 'pin-confirm-error', 'กรุณายืนยัน PIN ให้ครบ 6 หลัก') && valid;
      } else if (studentPin !== studentPinConfirm) {
        valid = setError('field-pin-confirm', 'pin-confirm-error', 'PIN ไม่ตรงกัน') && valid;
      } else {
        setError('field-pin-confirm', 'pin-confirm-error', '');
      }


      const finalPin = document.getElementById('final_pin');
      if (finalPin) finalPin.value = studentPin;
    }


    if (currentRole === 'parent' && document.getElementById('parentPinWrap')) {
      const linkedStudentPin = collectPin('parentPinWrap');

      if (linkedStudentPin.length !== 6) {
        valid = setError('field-link-student-pin', 'link-student-pin-error', 'PIN นักเรียนต้องมี 6 หลัก') && valid;
      } else {
        setError('field-link-student-pin', 'link-student-pin-error', '');
      }


      const linkedPin = document.getElementById('link_student_pin');
      if (linkedPin) linkedPin.value = linkedStudentPin;
    }

    if (!valid) {
      const firstError = document.querySelector('.has-error');
      firstError?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      firstError?.querySelector('input:not([type=hidden]), select, textarea')?.focus({ preventScroll: true });
      showToast('กรุณาตรวจสอบช่องที่แจ้งเตือนก่อนสมัคร', 'error-toast');
      return;
    }


    const fullnameHidden = document.getElementById('fullnameHidden');
    if (fullnameHidden) {
      fullnameHidden.value = valueOf('firstname');
    }

    setLoading(true);
    try {
      const response = await fetch(form.action, {
        method: 'POST',
        body: new FormData(form),
        headers: { Accept: 'application/json' },
      });
      const text = await response.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch (parseError) {
        throw new Error('เซิร์ฟเวอร์ตอบกลับไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง');
      }
      if (!response.ok || data.status !== 'success') {
        showToast(data.message || 'สมัครสมาชิกไม่สำเร็จ กรุณาลองใหม่', 'error-toast');
        setLoading(false);
        return;
      }
      window.location.assign(data.redirect_url || 'registration_otp.php');
    } catch (error) {
      showToast(error.message || 'เกิดข้อผิดพลาดในการส่งฟอร์ม', 'error-toast');
      setLoading(false);
    }
  });
})();
