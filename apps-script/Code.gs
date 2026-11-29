/* ShadowTalk: оқушы нәтижесін мұғалімнің Google Sheets кестесіне, аудионы Drive папкасына сақтайды.
   Орнату: НҰСҚАУЛЫҚ.md файлын қараңыз. Бұл кодты Google Sheets > Кеңейтімдер > Apps Script ішіне қойыңыз. */
const FOLDER_NAME = 'ShadowTalk аудиожазбалар';
const MAX_BASE64 = 8 * 1024 * 1024; // шамамен 6 МБ аудио

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const d = JSON.parse(e.postData.contents);
    lock.waitLock(30000);
    if (d.type === 'feedback') {
      sheet_('Пікірлер', ['Уақыты', 'Аты', 'Түрі', 'Мәтіні'])
        .appendRow([new Date(), safe_(d.student, 80), safe_(d.kind, 20), safe_(d.message, 1000)]);
    } else if (d.type === 'result') {
      saveResult_(d);
    } else {
      throw new Error('unknown type');
    }
    return json_({ ok: true });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: 'save failed' });
  } finally {
    lock.releaseLock();
  }
}

function saveResult_(d) {
  const ext = { 'audio/webm': 'webm', 'audio/mp4': 'm4a', 'audio/ogg': 'ogg' }[d.mime];
  if (!ext || typeof d.audio !== 'string' || !d.audio.length || d.audio.length > MAX_BASE64) throw new Error('bad audio');
  const name = [d.klass, d.student, d.lessonId, Date.now()].join('_').replace(/[\\\/:*?"<>|]/g, '').slice(0, 120) + '.' + ext;
  const found = DriveApp.getFoldersByName(FOLDER_NAME);
  const folder = found.hasNext() ? found.next() : DriveApp.createFolder(FOLDER_NAME);
  // Файл тек мұғалімнің Drive-ында қалады, ешкіммен бөлісілмейді.
  const file = folder.createFile(Utilities.newBlob(Utilities.base64Decode(d.audio), d.mime, name));
  const r = d.ratings || {};
  const marks = ['pron', 'into', 'pace', 'full', 'flu'].map(k => Math.min(5, Math.max(1, Number(r[k]) || 1)));
  const average = marks.reduce((a, b) => a + b, 0) / marks.length;
  sheet_('Нәтижелер', ['Уақыты', 'Аты-жөні', 'Сыныбы', 'Сабақ', 'Деңгей', 'Тапсырма: 1-рет', 'Тапсырма: соңғы', 'Талпыныс',
    'Мәтінмен', 'Мәтінсіз', 'Айтылым', 'Интонация', 'Ілесу', 'Толықтық', 'Еркіндік', 'Орташа', 'Қиын сөздер', 'Сұрақ', 'Аудио', 'Мұғалім бағасы', 'Мұғалім пікірі'])
    .appendRow([new Date(), safe_(d.student, 80), safe_(d.klass, 20), safe_(d.lessonId + ' ' + d.lessonTitle, 100), safe_(d.level, 20),
      safe_(d.first, 10), safe_(d.last, 10), Number(d.attempts) || 0, Number(d.reps) || 0, Number(d.blindReps) || 0]
      .concat(marks, [average, safe_(d.hard, 500), safe_(d.question, 1000), file.getUrl(), '', '']));
}

function sheet_(name, header) {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  let s = book.getSheetByName(name);
  if (!s) { s = book.insertSheet(name); s.appendRow(header); s.setFrozenRows(1); }
  return s;
}
// Мәтін әрқашан жай мәтін болып сақталады: формула іске қосылмайды, "8/10" күнге айналмайды.
function safe_(v, max) {
  const s = String(v || '').slice(0, max);
  return s ? "'" + s : '';
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
