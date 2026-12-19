// Set MAILER_SHARED_SECRET in Project Settings > Script properties.
function doPost(e) {
  function reply(status) {
    return ContentService.createTextOutput(JSON.stringify({status: status}))
      .setMimeType(ContentService.MimeType.JSON);
  }
  try {
    const data = JSON.parse(e.postData.contents);
    const secret = PropertiesService.getScriptProperties().getProperty('MAILER_SHARED_SECRET');
    if (!secret || typeof data.secret !== 'string' || data.secret !== secret) return reply('error');
    if (typeof data.to !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.to)
        || typeof data.subject !== 'string' || typeof data.text !== 'string' || typeof data.html !== 'string') {
      return reply('error');
    }
    MailApp.sendEmail({to: data.to, subject: data.subject, body: data.text, htmlBody: data.html});
    return reply('success');
  } catch (error) {
    return reply('error');
  }
}
