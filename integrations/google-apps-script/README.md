# ตั้งค่าส่ง OTP

1. เปิด https://script.google.com สร้างโปรเจกต์ แล้ววางเนื้อหา Code.gs
2. ใน Project Settings > Script properties เพิ่ม MAILER_SHARED_SECRET เป็นค่าลับสุ่มที่ยาว เช่น ค่าที่สร้างด้วย `openssl rand -hex 32`
3. เลือก Deploy > New deployment > Web app ตั้ง Execute as เป็น Me และ Who has access เป็น Anyone เพื่อให้ PHP เรียกได้ อนุญาตสิทธิ์ส่งเมลแล้วคัดลอก URL ที่ลงท้ายด้วย /exec
4. เพิ่ม GOOGLE_APPS_SCRIPT_URL และ MAILER_SHARED_SECRET (ค่าเดียวกับข้อ 2) ในไฟล์ env ของ XAMPP ที่ /Applications/XAMPP/xamppfiles/config/flexreal.env หรือใน Environment ของ Render แล้วเริ่มบริการใหม่
5. สมัครด้วยอีเมลที่รับได้เพื่อรับ OTP โควตาการส่งเมลขึ้นกับบัญชี Google

เก็บค่าลับใน Script properties และ env เท่านั้น เมื่อแก้สคริปต์ที่ deploy แล้วให้เลือก Deploy > Manage deployments และอัปเดตเป็นเวอร์ชันใหม่
