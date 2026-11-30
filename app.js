(() => {
"use strict";
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const store = { get(k) { try { return localStorage.getItem(k) || ""; } catch { return ""; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
/* ---------- тіл: сайт әрқашан ағылшынша ашылады ---------- */
let lang = "en";
const t = (key, ...args) => window.I18N[key][lang === "en" ? 0 : 1].replace(/\{(\d)\}/g, (_, i) => args[i]);
const tx = (node, key, ...args) => { node.dataset.i18n = key; node.dataset.args = JSON.stringify(args); node.textContent = t(key, ...args); return node; };
const msg = (sel, key, ...args) => { const n = typeof sel === "string" ? $(sel) : sel; if (key) return tx(n, key, ...args); delete n.dataset.i18n; n.textContent = ""; return n; };
const LEVELS = { beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced" };
const ICONS = { "04": "🍕", "08": "🤝", "01": "💭", "03": "👑", "05": "🧀", "06": "🎓", "07": "🎂", "02": "🏯", "09": "🚂", "10": "🎸", "11": "📷" };
const CRITERIA = ["pron", "into", "pace", "full", "flu"];
const lessons = window.LESSONS.filter(l => !l.hidden);
const video = $("#video"), myAudio = $("#myAudio");
let L = null, S = null, step = 0, rate = 1;

/* ---------- беттер ---------- */
function newState() { return { reps: 0, blindReps: 0, blind: false, heard: new Set(), first: null, last: null, attempts: 0, revealed: false, blob: null, url: null, recRate: 1, recSynced: false, sent: false }; }
let filter = "all";
function renderHome() {
  $("#levels").replaceChildren(...["all", ...Object.keys(LEVELS)].map(k => el("button", { textContent: k === "all" ? t("all") : LEVELS[k], className: k === filter ? "on" : "", onclick: () => { filter = k; renderHome(); } })));
  $("#cards").replaceChildren(...lessons.filter(l => filter === "all" || l.level === filter).map(l =>
    el("a", { className: "card " + l.level, href: "#lesson-" + l.id }, el("div", { className: "thumb", textContent: ICONS[l.id] }),
      el("div", { className: "body" }, el("small", { textContent: LEVELS[l.level] }), el("h3", { textContent: l.title[lang] }), el("span", { textContent: t("startLesson") })))));
}
function renderTitle() { if (L) $("#lessonTitle").textContent = `${L.title[lang]} · ${LEVELS[L.level]}`; }
function renderSteps() { $("#steps").replaceChildren(...[0, 1, 2, 3, 4].map(i => el("li", {}, el("button", { textContent: t("s" + i), className: i === step ? "on" : "", onclick: () => showStep(i) })))); }
function setLang(next) {
  lang = next; document.documentElement.lang = next === "en" ? "en" : "kk"; document.title = t("docTitle");
  $$("[data-i18n]").forEach(n => n.textContent = t(n.dataset.i18n, ...JSON.parse(n.dataset.args || "[]")));
  $$(".lang button").forEach(b => { b.classList.toggle("on", b.dataset.lang === lang); b.setAttribute("aria-pressed", b.dataset.lang === lang); });
  $$("[data-title]").forEach(n => n.title = t(n.dataset.title));
  $("#seek").setAttribute("aria-label", t("seekAria")); $("#levels").setAttribute("aria-label", t("levelAria"));
  $("#playBtn").textContent = t(video.paused ? "play" : "pause");
  $("#recBtn").textContent = t(rec && rec.state === "recording" ? "stopRec" : "record");
  renderHome(); renderTitle();
  if (L) { renderSteps(); $("#hint").textContent = t("h" + step); updateShadow(); updateSummary(); if (!$("#waSteps").hidden) { $("#waSteps").hidden = true; msg("#sendStatus"); } }
  $("#fbLink").hidden = true; msg("#fbStatus");
}
$$(".lang button").forEach(b => b.onclick = () => setLang(b.dataset.lang));
$("#startBtn").onclick = () => $("#lessonsTop").scrollIntoView();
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
  renderTitle();
  video.src = l.video; setRate(1);
  myAudio.removeAttribute("src"); $("#compare").hidden = true; $("#cmpTextBox").hidden = true;
  msg("#recStatus"); msg("#sendStatus"); $("#waSteps").hidden = true;
  $("#hardWords").value = ""; $("#sendForm").elements.question.value = "";
  $$("#ratings input").forEach(i => i.checked = false);
  $("#loopLine").checked = false;
  buildTranscript($("#transcriptShadow"), false); buildTranscript($("#transcriptCompare"), true);
  buildTasks(); showStep(0);
}
function showStep(n) {
  stopAll(); cancelRecording(); step = n;
  $$(".panel").forEach(p => p.hidden = +p.dataset.step !== n);
  renderSteps(); $("#hint").textContent = t("h" + n);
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
video.onplay = () => $("#playBtn").textContent = t("pause");
video.onpause = () => $("#playBtn").textContent = t("play");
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
      const b = el("button", { textContent: "⇄", title: t("cmpTitle"), onclick: () => compareLine(i) }); b.dataset.title = "cmpTitle"; li.append(b, txt);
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
  if (clean && !have.includes(clean)) { have.push(clean); box.value = have.join(", "); msg("#recStatus", "added", clean); }
}
function updateShadow() {
  if (!S) return;
  $("#repInfo").textContent = S.blind ? t("repBlind", S.blindReps) : t("repText", Math.min(S.reps, 2));
  const b = $("#hideBtn");
  b.disabled = !S.blind && S.reps < 2;
  b.textContent = t(S.blind ? "show" : "hide");
  $("#transcriptShadow").hidden = S.blind; $("#blindBox").hidden = !S.blind;
}
$("#hideBtn").onclick = () => { stopAll(); S.blind = !S.blind; S.heard.clear(); video.currentTime = 0; $("#loopLine").checked = false; updateShadow(); updateMask(); };
$("#loopLine").onchange = e => { if (!e.target.checked) segEnd = null; };

/* ---------- тапсырмалар ---------- */
let gapEls = [], builds = [], tfs = [], chosen = null;
/* жауап өзгерсе, ескі белгі мен дұрыс жауап өшіріледі */
function unmark() { $$("#tasks .ok, #tasks .bad").forEach(n => n.classList.remove("ok", "bad")); $$("#tasks .fix").forEach(n => n.remove()); $("#answersBtn").hidden = true; msg("#score"); }
const heading = key => tx(el("h4"), key);
function buildTasks() {
  const root = $("#tasks"); root.replaceChildren(); gapEls = []; builds = []; tfs = []; chosen = null; $("#answersBtn").hidden = true; msg("#score");
  const bank = el("div", { className: "bank" });
  const select = c => { if (chosen) chosen.classList.remove("sel"); chosen = chosen === c ? null : c; if (chosen) chosen.classList.add("sel"); };
  const words = []; let dragged = null;
  const rows = L.gaps.map(sentence => {
    const p = el("p", { lang: "en" });
    sentence.split(/(\{[^}]+\})/).forEach(part => {
      if (!part.startsWith("{")) return p.append(part);
      const answer = part.slice(1, -1); words.push(answer);
      const g = el("button", { type: "button", className: "gap", textContent: "\u00a0" }); g.dataset.answer = answer; g.chip = null;
      const put = chip => {
        if (!chip) return;
        unmark();
        gapEls.forEach(o => { if (o.chip === chip) { o.chip = null; o.textContent = "\u00a0"; } });
        if (g.chip) bank.append(g.chip);
        g.chip = chip; g.textContent = chip.textContent; chip.remove(); chip.classList.remove("sel"); chosen = null;
      };
      g.onclick = () => { if (chosen) put(chosen); else if (g.chip) { unmark(); bank.append(g.chip); g.chip = null; g.textContent = "\u00a0"; } };
      g.ondragover = e => e.preventDefault();
      g.ondrop = e => { e.preventDefault(); put(dragged); dragged = null; };
      gapEls.push(g); p.append(g);
    });
    return p;
  });
  shuffle(words.concat(L.extra)).forEach(w => {
    const c = el("button", { type: "button", className: "chip", textContent: w, draggable: true });
    c.onclick = () => select(c);
    c.ondragstart = e => { dragged = c; e.dataTransfer.setData("text/plain", w); };
    bank.append(c);
  });
  root.append(el("div", { className: "task" }, heading("task1"), tx(el("p", { className: "small" }), "task1help"), bank, ...rows));
  const t2 = el("div", { className: "task" }, heading("task2"));
  L.build.forEach((sentence, i) => {
    const target = sentence.split(" "), pool = el("div", { className: "bank" }), ans = el("div", { className: "answer" });
    let mix = shuffle(target); for (let k = 0; k < 20 && mix.join(" ") === sentence; k++) mix = shuffle(target);
    mix.forEach(w => { const c = el("button", { type: "button", className: "chip", textContent: w }); c.onclick = () => { unmark(); (c.parentNode === pool ? ans : pool).append(c); }; pool.append(c); });
    builds.push({ ans, sentence }); t2.append(el("p", { textContent: `${i + 1})` }), pool, ans);
  });
  root.append(t2);
  const t3 = el("div", { className: "task" }, heading("task3"));
  L.tf.forEach(([q, a]) => {
    const item = { a, v: null }, row = el("div", { className: "row" }), box = el("div", { className: "tf" }, el("span", { textContent: q, lang: "en" }), row);
    [true, false].forEach(v => { const b = el("button", { type: "button", textContent: v ? "True" : "False" }); b.onclick = () => { unmark(); item.v = v; [...row.children].forEach(x => x.classList.toggle("on", x === b)); }; row.append(b); });
    item.box = box; tfs.push(item); t3.append(box);
  });
  root.append(t3);
}
const mark = (node, good) => { node.classList.toggle("ok", good); node.classList.toggle("bad", !good); return good ? 1 : 0; };
const built = b => [...b.ans.children].map(c => c.textContent).join(" ");
$("#checkBtn").onclick = () => {
  const done = gapEls.every(g => g.chip) && builds.every(b => b.ans.children.length === b.sentence.split(" ").length) && tfs.every(x => x.v !== null);
  if (!done) return msg("#score", "fillAll");
  unmark();
  let ok = 0;
  gapEls.forEach(g => ok += mark(g, g.chip.textContent === g.dataset.answer));
  builds.forEach(b => ok += mark(b.ans, built(b) === b.sentence));
  tfs.forEach(x => ok += mark(x.box, x.v === x.a));
  const total = gapEls.length + builds.length + tfs.length;
  S.attempts++; S.last = `${ok}/${total}`; if (!S.first) S.first = S.last;
  if (ok === total) msg("#score", "perfect", total); else { msg("#score", "score", S.last, Math.round(ok / total * 100)); $("#answersBtn").hidden = false; }
};
$("#answersBtn").onclick = () => {
  S.revealed = true; $("#answersBtn").hidden = true; $$("#tasks .fix").forEach(n => n.remove());
  const fix = value => tx(el("span", { className: "fix" }), "correctIs", value);
  gapEls.filter(g => g.classList.contains("bad")).forEach(g => { const p = g.parentNode; p.append(fix(g.dataset.answer)); });
  builds.filter(b => b.ans.classList.contains("bad")).forEach(b => b.ans.after(fix(b.sentence)));
  tfs.filter(x => x.box.classList.contains("bad")).forEach(x => x.box.append(fix(x.a ? "True" : "False")));
};
$("#resetBtn").onclick = buildTasks;

/* ---------- жазу ---------- */
let rec = null, recStream = null, recTimer = null, starting = false, recToken = 0;
function releaseMic() { clearTimeout(recTimer); if (recStream) recStream.getTracks().forEach(t => t.stop()); recStream = null; video.removeEventListener("ended", endSoon); }
function endSoon() { clearTimeout(recTimer); recTimer = setTimeout(stopRecording, 1200); }
function stopRecording() { if (rec && rec.state !== "inactive") rec.stop(); video.pause(); }
function cancelRecording() { recToken++; if (rec) { rec.onstop = null; if (rec.state !== "inactive") rec.stop(); rec = null; } releaseMic(); resetRecBtn(); }
function resetRecBtn() { $("#recBtn").textContent = t("record"); }
$("#recBtn").onclick = async () => {
  if (rec && rec.state === "recording") return stopRecording();
  if (starting) return;
  if (!navigator.mediaDevices || !window.MediaRecorder) { msg("#recStatus", "noRecSupport"); return; }
  stopAll(); starting = true; const token = ++recToken;
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
  catch { msg("#recStatus", "noMic"); return; }
  finally { starting = false; }
  if (token !== recToken) { stream.getTracks().forEach(t => t.stop()); return; }
  recStream = stream;
  const type = ["audio/mp4;codecs=mp4a.40.2", "audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find(m => MediaRecorder.isTypeSupported(m));
  const chunks = [], synced = $("#withVideo").checked, usedRate = rate, lesson = S;
  rec = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 64000 } : {});
  rec.ondataavailable = e => e.data.size && chunks.push(e.data);
  rec.onstop = () => {
    releaseMic(); resetRecBtn();
    const blob = new Blob(chunks, { type: rec.mimeType || type || "audio/webm" }); rec = null;
    if (!blob.size) { msg("#recStatus", "emptyRec"); return; }
    if (lesson.url) URL.revokeObjectURL(lesson.url);
    Object.assign(lesson, { blob, url: URL.createObjectURL(blob), recRate: usedRate, recSynced: synced, sent: false });
    myAudio.src = lesson.url;
    /* кей браузерде жазбаның ұзақтығы белгісіз болады: айналдыру жұмыс істеуі үшін түзетеміз */
    myAudio.onloadedmetadata = () => { if (myAudio.duration === Infinity) { myAudio.ontimeupdate = () => { myAudio.ontimeupdate = null; myAudio.currentTime = 0; }; myAudio.currentTime = 1e9; } };
    $("#compare").hidden = false; msg("#recStatus", "recReady"); $("#waSteps").hidden = true; msg("#sendStatus"); updateMask();
  };
  rec.start();
  $("#recBtn").textContent = t("stopRec"); msg("#recStatus", "recording");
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
    if (!S.recSynced) { msg("#recStatus", "noSync"); return; }
    const id = runId, from = Math.max(0, L.lines[i][0] / S.recRate - 0.1), to = L.lines[i][1] / S.recRate + 1;
    myAudio.currentTime = from; myAudio.play();
    const watch = () => { if (id !== runId) return; if (myAudio.currentTime >= to) return myAudio.pause(); if (!myAudio.ended) requestAnimationFrame(watch); };
    requestAnimationFrame(watch);
  });
}

/* ---------- бағалау және WhatsApp ---------- */
CRITERIA.forEach(key => {
  const fs = el("fieldset", {}, tx(el("legend"), "c_" + key));
  for (let v = 1; v <= 5; v++) fs.append(el("label", {}, el("input", { type: "radio", name: key, value: v, required: true }), String(v)));
  $("#ratings").append(fs);
});
function updateSummary() {
  if (!S) return;
  $("#summary").textContent = [S.first ? t("sumTasks", S.first, S.last, S.attempts) : t("sumNoTasks"), t("sumReps", S.reps, S.blindReps), t(S.blob ? "sumRecYes" : "sumRecNo")].join("\n");
  const f = $("#sendForm").elements; if (!f.student.value) f.student.value = store.get("student"); if (!f.klass.value) f.klass.value = store.get("klass");
}
const waUrl = text => `https://wa.me/${window.TEACHER_WHATSAPP}?text=${encodeURIComponent(text)}`;
/* WhatsApp-ты ашады. Хабарламаны оқушы WhatsApp ішінде өзі жібереді. */
function openWhatsApp(link, text) { link.href = waUrl(text); link.click(); }
function audioFile() {
  const mime = S.blob.type.split(";")[0], ext = mime.includes("mp4") ? "m4a" : mime.includes("ogg") ? "ogg" : "webm";
  return new File([S.blob], `shadowing-${L.id}.${ext}`, { type: mime });
}
$("#sendForm").onsubmit = e => {
  e.preventDefault();
  const d = Object.fromEntries(new FormData(e.target));
  $("#waSteps").hidden = true;
  if (!S.blob) return msg("#sendStatus", "needRec");
  store.set("student", d.student); store.set("klass", d.klass);
  const marks = CRITERIA.map(k => +d[k]);
  const report = ["ShadowTalk", `${t("rStudent")}: ${d.student}, ${d.klass}`, `${t("rLesson")}: ${L.id}. ${L.title[lang]} (${LEVELS[L.level]})`,
    S.first ? t("sumTasks", S.first, S.last, S.attempts) : t("sumNoTasks"), S.revealed ? t("rRevealed") : "", t("sumReps", S.reps, S.blindReps),
    ...CRITERIA.map((k, i) => `${t("c_" + k).split(":")[0]}: ${marks[i]}/5`), `${t("rAvg")}: ${(marks.reduce((a, b) => a + b, 0) / 5).toFixed(1)}`,
    `${t("hard")}: ${d.hard || "-"}`, `${t("question")}: ${d.question || "-"}`].filter(Boolean).join("\n");
  const file = audioFile();
  $("#shareBtn").hidden = !(navigator.canShare && navigator.canShare({ files: [file] }));
  $("#waSteps").hidden = false; msg("#sendStatus", "waOpened");
  openWhatsApp($("#waLink"), report);
};
$("#shareBtn").onclick = () => { const state = S; navigator.share({ files: [audioFile()] }).then(() => state.sent = true).catch(() => {}); };
$("#dlBtn").onclick = () => {
  const file = audioFile(), a = el("a", { href: URL.createObjectURL(file), download: file.name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); S.sent = true;
};
/* жазба немесе баға өзгерсе, ескі есеп сілтемесі жасырылады */
$("#sendForm").oninput = () => { $("#waSteps").hidden = true; msg("#sendStatus"); };
$("#fbForm").onsubmit = e => {
  e.preventDefault();
  const d = Object.fromEntries(new FormData(e.target));
  msg("#fbStatus", "fbOpened"); $("#fbLink").hidden = false;
  openWhatsApp($("#fbLink"), `ShadowTalk — ${t(d.kind)}${d.student ? " (" + d.student + ")" : ""}:\n${d.message}`);
};
$("#fbForm").oninput = () => { $("#fbLink").hidden = true; msg("#fbStatus"); };
window.addEventListener("beforeunload", e => { if (S && S.blob && !S.sent) e.preventDefault(); });
window.addEventListener("hashchange", route);
setLang("en"); route(); requestAnimationFrame(tick);
})();
