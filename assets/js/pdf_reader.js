const payload = window.lessonDocumentPayload;
const reader = document.getElementById('pdf-reader');
const pages = document.getElementById('pdf-pages');
const status = document.getElementById('pdf-page-status');
const prev = document.getElementById('pdf-prev-page');
const next = document.getElementById('pdf-next-page');
const zoomLabel = document.getElementById('pdf-zoom-label');
const zoomOut = document.getElementById('pdf-zoom-out');
const zoomIn = document.getElementById('pdf-zoom-in');
let pdf, pageNumber = 1, baseScale = 1, zoom = 1, viewedAt = Date.now(), timer;
const dwellSeconds = 8;

async function savePage(completedPage) {
  const body = new FormData();
  body.append('lesson_id', String(payload.lessonId));
  body.append('progress_type', 'document');
  body.append('progress_value', '0');
  body.append('current_page', String(completedPage));
  body.append('total_pages', String(pdf.numPages));
  const response = await fetch('save_progress.php', { method: 'POST', body, credentials: 'same-origin' });
  const result = await response.json();
  if (!response.ok || !result.ok) throw new Error(result.message || 'บันทึกไม่สำเร็จ');
  payload.resumePage = Number(result.document_page_index || completedPage);
  payload.documentProgressPercent = Number(result.document_progress_percent || 0);
  window.parent.postMessage({ type: 'lesson-document-progress', courseId: payload.courseId, lessonIndex: payload.lessonIndex }, window.location.origin);
}
function updateControls() {
  status.textContent = `หน้า ${pageNumber} / ${pdf.numPages}`;
  prev.disabled = pageNumber <= 1;
  const remaining = dwellSeconds - Math.floor((Date.now() - viewedAt) / 1000);
  next.disabled = pageNumber > payload.resumePage + 1 || (pageNumber > payload.resumePage && remaining > 0);
  next.textContent = pageNumber >= pdf.numPages ? (pageNumber <= payload.resumePage ? 'อ่านครบแล้ว' : (remaining > 0 ? `ยืนยันหน้า (${remaining})` : 'อ่านครบแล้ว')) : (pageNumber <= payload.resumePage ? 'ถัดไป' : (remaining > 0 ? `ถัดไป (${remaining})` : 'ถัดไป'));
  zoomLabel.textContent = `${Math.round(baseScale * zoom * 100)}%`;
  clearInterval(timer);
  if (pageNumber > payload.resumePage && remaining > 0) timer = setInterval(updateControls, 250);
}
async function renderPage() {
  const page = await pdf.getPage(pageNumber);
  const available = Math.max(240, reader.clientWidth - 24);
  baseScale = Math.min(2, available / page.getViewport({ scale: 1 }).width);
  const viewport = page.getViewport({ scale: baseScale * zoom });
  const ratio = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  const canvas = document.createElement('canvas');
  canvas.className = 'pdf-page';
  canvas.width = Math.ceil(viewport.width * ratio);
  canvas.height = Math.ceil(viewport.height * ratio);
  canvas.style.width = `${Math.ceil(viewport.width)}px`;
  canvas.style.height = `${Math.ceil(viewport.height)}px`;
  canvas.setAttribute('aria-label', `หน้า ${pageNumber} จาก ${pdf.numPages}`);
  pages.replaceChildren(canvas);
  await page.render({ canvasContext: canvas.getContext('2d', { alpha: false }), viewport, transform: ratio === 1 ? null : [ratio, 0, 0, ratio, 0, 0] }).promise;
  viewedAt = Date.now();
  updateControls();
}
prev.addEventListener('click', async () => { if (pageNumber > 1) { pageNumber--; await renderPage(); } });
next.addEventListener('click', async () => {
  if (pageNumber > payload.resumePage) {
    if ((Date.now() - viewedAt) / 1000 < dwellSeconds) return;
    try { await savePage(pageNumber); } catch (error) { alert(error.message); return; }
  }
  if (pageNumber < pdf.numPages) { pageNumber++; await renderPage(); }
  else updateControls();
});
zoomOut.addEventListener('click', async () => { zoom = Math.max(.65, zoom - .15); await renderPage(); });
zoomIn.addEventListener('click', async () => { zoom = Math.min(3, zoom + .15); await renderPage(); });
try {
  const lib = await import('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.min.mjs');
  lib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.worker.min.mjs';
  pdf = await lib.getDocument(payload.documentUrl).promise;
  const init = new FormData();
  init.append('lesson_id', String(payload.lessonId));
  init.append('progress_type', 'document');
  init.append('progress_value', '0');
  init.append('current_page', '0');
  init.append('total_pages', String(pdf.numPages));
  const initResponse = await fetch('save_progress.php', { method: 'POST', body: init, credentials: 'same-origin' });
  const initResult = await initResponse.json();
  if (!initResponse.ok || !initResult.ok) throw new Error(initResult.message || 'เริ่มอ่านเอกสารไม่ได้');
  pageNumber = Math.min(pdf.numPages, Math.max(1, Number(payload.resumePage) + 1));
  await renderPage();
} catch (error) {
  console.error('PDF reader failed:', error);
  const detail = String(error?.message || 'ไม่ทราบสาเหตุ');
  pages.innerHTML = `<div class="notice">เปิดเอกสารไม่สำเร็จ: ${detail.replace(/[&<>"']/g, (char) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]))}</div>`;
  if (status) status.textContent = 'เปิดเอกสารไม่สำเร็จ';
}
