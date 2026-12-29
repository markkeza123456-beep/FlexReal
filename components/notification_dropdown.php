<?php
// Set $notificationRole to student or parent before including this component.
?>
<div class="notification-dropdown" data-notification-role="<?= $notificationRole === 'parent' ? 'parent' : 'student' ?>">
  <button type="button" class="notification-toggle" id="notificationToggle" aria-label="แจ้งเตือน" aria-expanded="false" aria-controls="notificationPopover">
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 6h18v12H3z"/><path d="m3 7 9 7 9-7"/></svg>
    <span class="notification-badge" id="notificationBadge" hidden></span>
  </button>
  <section class="notification-popover" id="notificationPopover" aria-label="การแจ้งเตือน" hidden>
    <header><strong>แจ้งเตือน</strong><button type="button" class="notification-read-all" id="notificationReadAll">อ่านทั้งหมด</button></header>
    <div id="notificationList" aria-live="polite"></div>
  </section>
</div>
