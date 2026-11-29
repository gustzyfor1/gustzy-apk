export const SPREADSHEET_ID = '1ffS3smxKrQjGCUrJSfHpuqXlpbiSFM04CqammMWy5sE';

export const GAS_DOPOST_SNIPPET = `/**
 * Tempel fungsi doPost(e) ini ke dalam file Code.gs di Google Apps Script Anda
 * agar aplikasi web eksternal dapat terhubung ke Google Sheets via HTTP POST.
 * Opsional: tambahkan Script Property APPS_SCRIPT_SECRET untuk keamanan ekstra.
 */
function doPost(e) {
  try {
    var raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var req = JSON.parse(raw);
    var expectedSecret = PropertiesService.getScriptProperties().getProperty('APPS_SCRIPT_SECRET');
    if (expectedSecret && req.secret !== expectedSecret) {
      return ContentService
        .createTextOutput(JSON.stringify({ ok: false, error: 'SECRET_INVALID' }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    var res = api(req.action, req.token || null, req.payload || {});
    return ContentService
      .createTextOutput(JSON.stringify(res))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: String(err && err.message ? err.message : err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}`;

export function buildGasCodeGuide(): string {
  return `// 1. Buka Google Sheet database (ID: ${SPREADSHEET_ID})
//    Menu: Extensions -> Apps Script
// 2. Pastikan Code.gs sudah berisi seluruh kode backend Gustzy Official
// 3. Tambahkan fungsi doPost(e) di bawah ini ke dalam Code.gs:

${GAS_DOPOST_SNIPPET}

// 4. Klik fungsi "setup" lalu Run satu kali untuk menginisialisasi 8 sheet
// 5. Klik Deploy -> New deployment -> Web app
//    - Execute as: Me
//    - Who has access: Anyone
// 6. Salin URL Web App (.../exec) lalu tempel di panel Koneksi Apps Script.`;
}
