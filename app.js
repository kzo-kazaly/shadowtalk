(() => {
"use strict";
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const store = { get(k) { try { return localStorage.getItem(k) || ""; } catch { return ""; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
const LEVELS = { all: "Барлығы", beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced" };
const STEPS = ["1. Тыңдау", "2. Тапсырмалар", "3. Shadowing", "4. Жазу", "5. Жіберу"];
const HINTS = [
  "Мәтінге қарамай тыңда.",
  "Видеоны қайта тыңдай аласың. Толық мәтін бұл кезеңде жасырын.",
  "Алдымен мәтінге қарап 2 рет соңына дейін қайтала, содан кейін мәтінді жасыр.",
  "Өз даусыңды жазып, түпнұсқамен салыстыр. Ұнамаса, қайта жаз.",
  "Адал бағала: бұл қай жерді жаттықтыру керегін көрсетеді."];
const CRITERIA = [["pron", "Айтылым: дыбыстар мен сөздерді дұрыс айттым ба?"], ["into", "Интонация: дауыс ырғағы ұқсас па?"], ["pace", "Ілесу: аудиодан қалып қоймадым ба?"], ["full", "Толықтық: сөздерді тастап кетпедім бе?"], ["flu", "Еркіндік: кідірмей, сенімді сөйледім бе?"]];
const lessons = window.LESSONS.filter(l => !l.hidden);
const video = $("#video"), myAudio = $("#myAudio");
let L = null, S = null, step = 0, rate = 1;

/* ---------- беттер ---------- */
function newState() { return { reps: 0, blindReps: 0, blind: false, heard: new Set(), first: null, last: null, attempts: 0, blob: null, url: null, recRate: 1, recSynced: false, sent: false }; }
let filter = "all";
function renderHome() {
  $("#levels").replaceChildren(...Object.entries(LEVELS).map(([k, v]) => el("button", { textContent: v, className: k === filter ? "on" : "", onclick: () => { filter = k; renderHome(); } })));
  $("#cards").replaceChildren(...lessons.filter(l => filter === "all" || l.level === filter).map(l =>
    el("a", { className: "card " + l.level, href: "#lesson-" + l.id }, el("div", { className: "thumb" }),
      el("div", { className: "body" }, el("small", { textContent: LEVELS[l.level] }), el("h3", { textContent: l.title }), el("span", { textContent: "Сабақты бастау →" })))));
}
function route() {
  const h = location.hash.slice(1) || "home";
  stopAll(); cancelRecording();
  const m = h.match(/^lesson-(\w+)$/), found = m && lessons.find(l => l.id === m[1]);
  const view = found ? "lesson" : (["method", "feedback"].includes(h) ? h : "home");
  ["home", "lesson", "method", "feedback"].forEach(v => $("#view-" + v).hidden = v !== view);
  if (found && found !== L) openLesson(found);
  window.scrollTo(0, 0);
}
function openLesson(l) {
  if (S && S.url) URL.revokeObjectURL(S.url);
  L = l; S = newState();
  $("#lessonTitle").textContent = `${l.title} · ${LEVELS[l.level]}`;
  video.src = l.video; setRate(1);
  myAudio.removeAttribute("src"); $("#compare").hidden = true; $("#cmpTextBox").hidden = true;
  $("#recStatus").textContent = ""; $("#sendStatus").textContent = ""; $("#manual").hidden = true;
  $("#hardWords").value = ""; $("#sendForm").elements.question.value = "";
  $$("#ratings input").forEach(i => i.checked = false);
  $("#loopLine").checked = false;
  buildTranscript($("#transcriptShadow"), false); buildTranscript($("#transcriptCompare"), true);
  buildTasks(); showStep(0);
}
function showStep(n) {
  stopAll(); cancelRecording(); step = n;
  $$(".panel").forEach(p => p.hidden = +p.dataset.step !== n);
  $("#steps").replaceChildren(...STEPS.map((t, i) => el("li", {}, el("button", { textContent: t, className: i === n ? "on" : "", onclick: () => showStep(i) }))));
  $("#hint").textContent = HINTS[n];
  updateShadow(); updateMask(); if (n === 4) updateSummary();
}
$$(".next").forEach(b => b.onclick = () => showStep(step + 1));

/* ---------- ойнатқыш ---------- */
function textVisible() { return (step === 2 && !S.blind) || (step === 3 && !$("#cmpTextBox").hidden && !$("#compare").hidden); }
function updateMask() {
  const m = $("#mask"); m.hidden = !(L && L.mask) || textVisible();
  if (L && L.mask) { m.style.top = L.mask[0] + "%"; m.style.height = L.mask[1] + "%"; }
}
function setRate(r) { rate = r; video.defaultPlaybackRate = r; video.playbackRate = r; video.preservesPitch = true; $$("#speeds button").forEach(b => b.classList.toggle("on", +b.dataset.rate === r)); }
$$("#speeds button").forEach(b => b.onclick = () => setRate(+b.dataset.rate));
let segEnd = null, activeLine = -1, selectedLine = -1, runId = 0;
function stopAll() { runId++; segEnd = null; video.pause(); myAudio.pause(); video.volume = 1; }
$("#playBtn").onclick = () => { const wasPaused = video.paused; stopAll(); if (wasPaused) video.play(); };
$("#restartBtn").onclick = () => { stopAll(); video.currentTime = 0; S.heard.clear(); video.play(); };
video.onclick = () => $("#playBtn").click();
video.onplay = () => $("#playBtn").textContent = "❚❚ Кідірту";
video.onpause = () => $("#playBtn").textContent = "▶ Ойнату";
$("#seek").oninput = e => { segEnd = null; if (video.duration) video.currentTime = e.target.value / 1000 * video.duration; };
/* Қайталау тек видеоның кемінде 80%-ы шынымен ойнатылса саналады */
setInterval(() => { if (!video.paused && !video.seeking) S && S.heard.add(Math.floor(video.currentTime * 2)); }, 150);
video.onended = () => {
  if (step === 2 && S.heard.size >= video.duration * 2 * 0.8) { S.blind ? S.blindReps++ : S.reps++; updateShadow(); }
  S.heard.clear();
};
function tick() {
  if (L && video.duration) {
    const t = video.currentTime;
    $("#seek").value = Math.round(t / video.duration * 1000);
    $("#time").textContent = `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
    if (segEnd !== null && t >= segEnd) {
      if (step === 2 && $("#loopLine").checked && selectedLine >= 0) video.currentTime = L.lines[selectedLine][0];
      else { video.pause(); const done = onSegEnd; segEnd = null; onSegEnd = null; if (done) done(); }
    }
    const i = L.lines.findIndex(x => t >= x[0] && t < x[1] + 0.15);
    if (i !== activeLine) { activeLine = i; $$(".transcript").forEach(list => [...list.children].forEach((li, k) => li.classList.toggle("active", k === i))); }
  }
  requestAnimationFrame(tick);
}
let onSegEnd = null;
function playSegment(i, done) {
  stopAll(); selectedLine = i; onSegEnd = done || null;
  video.currentTime = L.lines[i][0]; segEnd = L.lines[i][1] + 0.1; video.play();
}

/* ---------- мәтін және shadowing ---------- */
function buildTranscript(list, compare) {
  list.replaceChildren(...L.lines.map((line, i) => {
    const li = el("li");
    const txt = el("span", { className: "txt", lang: "en" });
    if (compare) {
      line[2].split(" ").forEach(w => txt.append(el("span", { className: "word", textContent: w, onclick: () => addHard(w) }), " "));
      li.append(el("button", { textContent: "⇄", title: "Осы сөйлемді салыстыру", onclick: () => compareLine(i) }), txt);
    } else {
      txt.textContent = line[2]; txt.onclick = () => playSegment(i);
      li.append(txt);
    }
    return li;
  }));
}
function addHard(w) {
  const clean = w.replace(/^[^A-Za-z0-9$]+|[^A-Za-z0-9]+$/g, ""), box = $("#hardWords");
  const have = box.value.split(",").map(s => s.trim()).filter(Boolean);
  if (clean && !have.includes(clean)) { have.push(clean); box.value = have.join(", "); $("#recStatus").textContent = `«${clean}» қиын сөздерге қосылды.`; }
}
function updateShadow() {
  if (!S) return;
  $("#repInfo").textContent = S.blind ? `Мәтінсіз қайталау: ${S.blindReps}` : `Мәтінмен қайталау: ${Math.min(S.reps, 2)} / 2`;
  const b = $("#hideBtn");
  b.disabled = !S.blind && S.reps < 2;
  b.textContent = S.blind ? "Мәтінді көрсету" : "Мәтінді жасыру (Hide Text)";
  $("#transcriptShadow").hidden = S.blind; $("#blindBox").hidden = !S.blind;
}
$("#hideBtn").onclick = () => { stopAll(); S.blind = !S.blind; S.heard.clear(); video.currentTime = 0; $("#loopLine").checked = false; updateShadow(); updateMask(); };
$("#loopLine").onchange = e => { if (!e.target.checked) segEnd = null; };

/* ---------- тапсырмалар ---------- */
let gapEls = [], builds = [], tfs = [], chosen = null;
function buildTasks() {
  const root = $("#tasks"); root.replaceChildren(); gapEls = []; builds = []; tfs = []; chosen = null; $("#score").textContent = "";
  /* 1. бос орын */
  const bank = el("div", { className: "bank" });
  const select = c => { if (chosen) chosen.classList.remove("sel"); chosen = chosen === c ? null : c; if (chosen) chosen.classList.add("sel"); };
  const words = [];
  const rows = L.gaps.map(sentence => {
    const p = el("p", { lang: "en" });
    sentence.split(/(\{[^}]+\})/).forEach(part => {
      if (!part.startsWith("{")) return p.append(part);
      const answer = part.slice(1, -1); words.push(answer);
      const g = el("button", { type: "button", className: "gap", textContent: " " }); g.dataset.answer = answer; g.chip = null;
      const put = chip => {
        if (!chip) return;
        gapEls.forEach(o => { if (o.chip === chip) { o.chip = null; o.textContent = " "; o.classList.remove("ok", "bad"); } });
        if (g.chip) bank.append(g.chip);
        g.chip = chip; g.textContent = chip.textContent; chip.remove(); chip.classList.remove("sel"); chosen = null; g.classList.remove("ok", "bad");
      };
      g.onclick = () => { if (chosen) put(chosen); else if (g.chip) { bank.append(g.chip); g.chip = null; g.textContent = " "; g.classList.remove("ok", "bad"); } };
      g.ondragover = e => e.preventDefault();
      g.ondrop = e => { e.preventDefault(); put(dragged); };
      gapEls.push(g); p.append(g);
    });
    return p;
  });
  let dragged = null;
  shuffle(words.concat(L.extra)).forEach(w => {
    const c = el("button", { type: "button", className: "chip", textContent: w, draggable: true });
    c.onclick = () => select(c);
    c.ondragstart = e => { dragged = c; e.dataTransfer.setData("text/plain", w); };
    bank.append(c);
  });
  root.append(el("div", { className: "task" }, el("h4", { textContent: "1. Қалып қойған сөздерді орнына қой" }),
    el("p", { className: "small", textContent: "Сөзді бас, сосын бос орынды бас (немесе сүйреп апар). Артық сөздер де бар." }), bank, ...rows));
  /* 2. сөйлем құрастыру */
  const t2 = el("div", { className: "task" }, el("h4", { textContent: "2. Сөйлем құрастыр" }));
  L.build.forEach((sentence, i) => {
    const target = sentence.split(" "), pool = el("div", { className: "bank" }), ans = el("div", { className: "answer" });
    let mix = shuffle(target); for (let k = 0; k < 20 && mix.join(" ") === sentence; k++) mix = shuffle(target);
    mix.forEach(w => { const c = el("button", { type: "button", className: "chip", textContent: w }); c.onclick = () => { (c.parentNode === pool ? ans : pool).append(c); ans.classList.remove("ok", "bad"); }; pool.append(c); });
    builds.push({ ans, sentence }); t2.append(el("p", { textContent: `${i + 1})` }), pool, ans);
  });
  root.append(t2);
  /* 3. True / False */
  const t3 = el("div", { className: "task" }, el("h4", { textContent: "3. True немесе False?" }));
  L.tf.forEach(([q, a]) => {
    const item = { a, v: null }, row = el("div", { className: "row" }), box = el("div", { className: "tf" }, el("span", { textContent: q, lang: "en" }), row);
    [true, false].forEach(v => { const b = el("button", { type: "button", textContent: v ? "True" : "False" }); b.onclick = () => { item.v = v; [...row.children].forEach(x => x.classList.toggle("on", x === b)); box.classList.remove("ok", "bad"); }; row.append(b); });
    item.box = box; tfs.push(item); t3.append(box);
  });
  root.append(t3);
}
const mark = (node, good) => { node.classList.toggle("ok", good); node.classList.toggle("bad", !good); return good ? 1 : 0; };
$("#checkBtn").onclick = () => {
  const done = gapEls.every(g => g.chip) && builds.every(b => b.ans.children.length === b.sentence.split(" ").length) && tfs.every(t => t.v !== null);
  if (!done) { $("#score").textContent = "Алдымен барлық тапсырманы толық орында."; return; }
  let ok = 0;
  gapEls.forEach(g => ok += mark(g, g.chip.textContent === g.dataset.answer));
  builds.forEach(b => ok += mark(b.ans, [...b.ans.children].map(c => c.textContent).join(" ") === b.sentence));
  tfs.forEach(t => ok += mark(t.box, t.v === t.a));
  const total = gapEls.length + builds.length + tfs.length;
  S.attempts++; S.last = `${ok}/${total}`; if (!S.first) S.first = S.last;
  $("#score").textContent = `Нәтиже: ${S.last}. Жасыл — дұрыс, қызыл — қате.`;
};
$("#resetBtn").onclick = buildTasks;

/* ---------- жазу ---------- */
let rec = null, recStream = null, recTimer = null, starting = false, recToken = 0;
function releaseMic() { clearTimeout(recTimer); if (recStream) recStream.getTracks().forEach(t => t.stop()); recStream = null; video.removeEventListener("ended", endSoon); }
function endSoon() { clearTimeout(recTimer); recTimer = setTimeout(stopRecording, 1200); }
function stopRecording() { if (rec && rec.state !== "inactive") rec.stop(); video.pause(); }
function cancelRecording() { recToken++; if (rec) { rec.onstop = null; if (rec.state !== "inactive") rec.stop(); rec = null; } releaseMic(); resetRecBtn(); }
function resetRecBtn() { $("#recBtn").textContent = "● Жазу (Record)"; }
$("#recBtn").onclick = async () => {
  if (rec && rec.state === "recording") return stopRecording();
  if (starting) return;
  if (!navigator.mediaDevices || !window.MediaRecorder) { $("#recStatus").textContent = "Бұл браузерде немесе бұл мекенжайда жазу істемейді. Сайтты HTTPS арқылы Chrome, Edge не Safari-де аш."; return; }
  stopAll(); starting = true; const token = ++recToken;
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
  catch { $("#recStatus").textContent = "Микрофон ашылмады. Браузерде микрофонға рұқсат бер."; return; }
  finally { starting = false; }
  if (token !== recToken) { stream.getTracks().forEach(t => t.stop()); return; }
  recStream = stream;
  const type = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find(t => MediaRecorder.isTypeSupported(t));
  const chunks = [], synced = $("#withVideo").checked, usedRate = rate, lesson = S;
  rec = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 64000 } : {});
  rec.ondataavailable = e => e.data.size && chunks.push(e.data);
  rec.onstop = () => {
    releaseMic(); resetRecBtn();
    const blob = new Blob(chunks, { type: rec.mimeType || type || "audio/webm" }); rec = null;
    if (!blob.size) { $("#recStatus").textContent = "Жазба бос шықты. Қайта жазып көр."; return; }
    if (lesson.url) URL.revokeObjectURL(lesson.url);
    Object.assign(lesson, { blob, url: URL.createObjectURL(blob), recRate: usedRate, recSynced: synced, sent: false });
    myAudio.src = lesson.url;
    /* кей браузерде жазбаның ұзақтығы белгісіз болады: айналдыру жұмыс істеуі үшін түзетеміз */
    myAudio.onloadedmetadata = () => { if (myAudio.duration === Infinity) { myAudio.ontimeupdate = () => { myAudio.ontimeupdate = null; myAudio.currentTime = 0; }; myAudio.currentTime = 1e9; } };
    $("#compare").hidden = false; $("#recStatus").textContent = "Жазба дайын. Түпнұсқамен салыстыр."; updateMask();
  };
  rec.start();
  $("#recBtn").textContent = "■ Жазуды тоқтату"; $("#recStatus").textContent = "🔴 Жазылып жатыр…";
  if (synced) { video.currentTime = 0; video.addEventListener("ended", endSoon); video.play(); }
  setTimeout(() => { if (token === recToken) stopRecording(); }, 180000);
};
$("#cmpOrig").onclick = () => { stopAll(); video.currentTime = 0; video.play(); };
$("#cmpMine").onclick = () => { stopAll(); myAudio.currentTime = 0; myAudio.ontimeupdate = null; myAudio.play(); };
$("#cmpBoth").onclick = () => { stopAll(); if (S.recSynced) setRate(S.recRate); video.currentTime = 0; myAudio.currentTime = 0; myAudio.ontimeupdate = null; video.volume = 0.35; video.play(); myAudio.play(); };
$("#cmpStop").onclick = stopAll;
$("#toggleCmpText").onclick = () => { $("#cmpTextBox").hidden = !$("#cmpTextBox").hidden; updateMask(); };
function compareLine(i) {
  if (!S.blob) return;
  if (S.recSynced) setRate(S.recRate);
  playSegment(i, () => {
    if (!S.recSynced) { $("#recStatus").textContent = "Жазба видеосыз жасалған, сондықтан сөйлем бойынша табу мүмкін емес. «Менің дауысым» батырмасын бас."; return; }
    const id = runId, from = Math.max(0, L.lines[i][0] / S.recRate - 0.1), to = L.lines[i][1] / S.recRate + 1;
    myAudio.currentTime = from; myAudio.play();
    const watch = () => { if (id !== runId) return; if (myAudio.currentTime >= to) return myAudio.pause(); if (!myAudio.ended) requestAnimationFrame(watch); };
    requestAnimationFrame(watch);
  });
}

/* ---------- бағалау және жіберу ---------- */
CRITERIA.forEach(([key, label]) => {
  const fs = el("fieldset", {}, el("legend", { textContent: label }));
  for (let v = 1; v <= 5; v++) fs.append(el("label", {}, el("input", { type: "radio", name: key, value: v, required: true }), String(v)));
  $("#ratings").append(fs);
});
function updateSummary() {
  $("#summary").textContent = `Тапсырма: ${S.first ? `бірінші рет ${S.first}, соңғы рет ${S.last} (талпыныс: ${S.attempts})` : "орындалмаған"}\nМәтінмен қайталау: ${S.reps} · Мәтінсіз: ${S.blindReps}\nАудиожазба: ${S.blob ? "дайын ✓" : "жоқ — алдымен 4-кезеңде жаз"}`;
  const f = $("#sendForm").elements; if (!f.student.value) f.student.value = store.get("student"); if (!f.klass.value) f.klass.value = store.get("klass");
}
async function post(payload) {
  const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), 60000);
  try {
    const r = await fetch(window.TEACHER_ENDPOINT, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(payload), signal: ctrl.signal });
    const j = await r.json(); if (!j.ok) throw new Error(j.error || "server");
  } finally { clearTimeout(t); }
}
const toBase64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result.split(",")[1]); r.onerror = rej; r.readAsDataURL(blob); });
function download(blob, name) { const a = el("a", { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
function manualButtons(box, text, files) {
  const kids = [];
  if (navigator.canShare && navigator.canShare({ files })) kids.push(el("button", { type: "button", textContent: "📤 Бөлісу (WhatsApp / Telegram)", onclick: () => navigator.share({ files, text }).catch(() => {}) }));
  files.forEach(f => kids.push(el("button", { type: "button", textContent: "⬇ " + (f.type.startsWith("text") ? "Есепті жүктеу" : "Аудионы жүктеу"), onclick: () => download(f, f.name) })));
  box.replaceChildren(...kids); box.hidden = false;
}
let sending = false;
$("#sendForm").onsubmit = async e => {
  e.preventDefault(); if (sending) return;
  const state = S, lesson = L, status = $("#sendStatus"), d = Object.fromEntries(new FormData(e.target));
  $("#manual").hidden = true;
  if (!state.blob) { status.textContent = "Алдымен 4-кезеңде даусыңды жаз."; return; }
  store.set("student", d.student); store.set("klass", d.klass);
  const ratings = Object.fromEntries(CRITERIA.map(([k]) => [k, +d[k]]));
  const mime = state.blob.type.split(";")[0], ext = mime.includes("mp4") ? "m4a" : mime.includes("ogg") ? "ogg" : "webm";
  const report = `Оқушы: ${d.student}, ${d.klass}\nСабақ: ${lesson.id} ${lesson.title} (${LEVELS[lesson.level]})\nТапсырма: бірінші ${state.first || "-"}, соңғы ${state.last || "-"}, талпыныс ${state.attempts}\nҚайталау: мәтінмен ${state.reps}, мәтінсіз ${state.blindReps}\n${CRITERIA.map(([k, t]) => `${t.split(":")[0]}: ${ratings[k]}/5`).join("\n")}\nҚиын сөздер: ${d.hard || "-"}\nСұрақ: ${d.question || "-"}`;
  const files = [new File([state.blob], `shadowing-${lesson.id}.${ext}`, { type: mime }), new File([report], `report-${lesson.id}.txt`, { type: "text/plain" })];
  if (!window.TEACHER_ENDPOINT) { status.textContent = "Автоматты жіберу әлі бапталмаған, сондықтан ештеңе жіберілген жоқ. Аудио мен есепті жүктеп алып немесе бөлісіп, мұғалімге өзің жібер."; manualButtons($("#manual"), report, files); return; }
  sending = true; $("#sendBtn").disabled = true; status.textContent = "Жіберіліп жатыр…";
  try {
    await post({ type: "result", student: d.student, klass: d.klass, lessonId: lesson.id, lessonTitle: lesson.title, level: lesson.level, first: state.first || "", last: state.last || "", attempts: state.attempts, reps: state.reps, blindReps: state.blindReps, ratings, hard: d.hard, question: d.question, mime, audio: await toBase64(state.blob) });
    state.sent = true; if (S === state) status.textContent = "✅ Мұғалімге жіберілді.";
  } catch {
    if (S === state) { status.textContent = "Жіберілгені расталмады. Интернетті тексеріп, қайталап көр немесе файлды мұғалімге өзің жібер."; manualButtons($("#manual"), report, files); }
  } finally { sending = false; $("#sendBtn").disabled = false; }
};
$("#fbForm").onsubmit = async e => {
  e.preventDefault(); const form = e.target, btn = form.querySelector("button"), status = $("#fbStatus"), d = Object.fromEntries(new FormData(form));
  $("#fbManual").hidden = true;
  const text = `${d.kind}${d.student ? " (" + d.student + ")" : ""}: ${d.message}`;
  const fallback = msg => { status.textContent = msg; manualButtons($("#fbManual"), text, [new File([text], "feedback.txt", { type: "text/plain" })]); };
  if (!window.TEACHER_ENDPOINT) return fallback("Форма мұғалімге әлі қосылмаған, ештеңе жіберілген жоқ. Файлды жүктеп, мұғалімге жібер.");
  btn.disabled = true; status.textContent = "Жіберіліп жатыр…";
  try { await post({ type: "feedback", ...d }); form.reset(); status.textContent = "✅ Жіберілді. Рақмет!"; }
  catch { fallback("Жіберілгені расталмады. Қайталап көр."); }
  finally { btn.disabled = false; }
};
window.addEventListener("beforeunload", e => { if (S && S.blob && !S.sent) e.preventDefault(); });
window.addEventListener("hashchange", route);
renderHome(); route(); requestAnimationFrame(tick);
})();
