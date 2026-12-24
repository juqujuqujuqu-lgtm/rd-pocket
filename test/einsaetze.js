"use strict";
/* =====================================================================
   EINSATZTAGEBUCH – Dienste, Einsätze, Highlights, Statistik
   Eigener Nachbau der Kernfunktionen von Henri, im RD-Pocket-Stil.
   Daten nur lokal (localStorage, Schlüssel „etb“), Backup als Datei.
   Wird nach app.js geladen und nutzt dessen Helfer (store, h, esc, pushPage …).
   Architektur: D:\Claude\einsatztagebuch\replica\architecture.md
   ===================================================================== */

/* ---------- Icons (eigene SVGs, Stil wie RD Pocket) ---------- */
const EI = {
  sun: '<svg viewBox="0 0 24 24" class="et-ic sun"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></svg>',
  moon: '<svg viewBox="0 0 24 24" class="et-ic moon"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>',
  kt: '<svg viewBox="0 0 24 24" class="et-ic kt"><rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M12 10.5v6M9 13.5h6"/></svg>',
  em: '<svg viewBox="0 0 24 24" class="et-ic em"><path d="M6 18v-5a6 6 0 0 1 12 0v5M4 18h16v2.5H4zM12 3v2M4.2 6.2l1.4 1.4M19.8 6.2l-1.4 1.4"/></svg>',
  star: '<svg viewBox="0 0 24 24" class="et-ic"><path d="M6.5 3.5h11a1 1 0 0 1 1 1v16l-6.5-4.2-6.5 4.2v-16a1 1 0 0 1 1-1z"/></svg>', /* Lesezeichen („Gemerkt“) */
  cal: '<svg viewBox="0 0 24 24" class="et-ic"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
  chart: '<svg viewBox="0 0 24 24" class="et-ic"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
  euro: '<svg viewBox="0 0 24 24" class="et-ic"><path d="M17.5 6.5A7 7 0 1 0 17.5 17.5M4 10.5h9M4 13.5h9"/></svg>',
  pin: '<svg viewBox="0 0 24 24" class="et-ic"><path d="M12 21s-6.5-6.1-6.5-11.2a6.5 6.5 0 0 1 13 0C18.5 14.9 12 21 12 21z"/><circle cx="12" cy="9.8" r="2.3"/></svg>',
  unit: '<svg viewBox="0 0 24 24" class="et-ic"><path d="M2.5 16.5V8.5h11v8M13.5 11h4l3 3v2.5h-3"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/><path d="M6 12.5h3M7.5 11v3"/></svg>',
  people: '<svg viewBox="0 0 24 24" class="et-ic"><circle cx="9" cy="8" r="3.2"/><path d="M3 19.5c.6-3.3 3-5 6-5s5.4 1.7 6 5M16 5.2a3 3 0 0 1 0 5.6M18 14.8c1.7.6 2.9 2.1 3.2 4.2"/></svg>',
  clock: '<svg viewBox="0 0 24 24" class="et-ic"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
  note: '<svg viewBox="0 0 24 24" class="et-ic"><path d="M6 3.5h8.5L19 8v12.5H6z"/><path d="M14 3.5V8h5M9 12.5h7M9 16h5"/></svg>',
  tag: '<svg viewBox="0 0 24 24" class="et-ic"><path d="M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3a1.4 1.4 0 0 1 0 2l-6.7 6.7a1.4 1.4 0 0 1-2 0z"/><circle cx="8" cy="8" r="1.5"/></svg>',
  filter: '<svg viewBox="0 0 24 24"><path d="M3.5 5h17l-6.5 7.5V19l-4 1.5v-8z"/></svg>',
  more: '<svg viewBox="0 0 24 24"><circle cx="5.5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="18.5" cy="12" r="1.4"/></svg>',
};

/* ---------- Datenmodul ---------- */
const ETB_EMPTY = () => ({ v: 1, shifts: [], missions: [], sugg: { extra: {}, hidden: {} }, settings: { tips: true, lastBackup: null, lastChange: null } });
const ETB = {
  d: null,
  load() {
    if (this.d) return this.d;
    const d = store.get("etb", null) || ETB_EMPTY();
    d.sugg = Object.assign({ extra: {}, hidden: {} }, d.sugg || {});
    d.settings = Object.assign({ tips: true, lastBackup: null, lastChange: null }, d.settings || {});
    return (this.d = d);
  },
  save() { this.d.settings.lastChange = new Date().toISOString(); store.set("etb", this.d); etbRefresh(); },
  uid: () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)),
  shift(id) { return this.load().shifts.find((s) => s.id === id); },
  missionsOf(id) { return this.load().missions.filter((m) => m.shiftId === id).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)); },
  saveShift(s) {
    const d = this.load(), now = new Date().toISOString();
    s.note = String(s.note || "").slice(0, 500);
    s.colleagues = [...new Set((s.colleagues || []).map((c) => c.trim()).filter(Boolean))];
    const i = d.shifts.findIndex((x) => x.id === s.id);
    if (i >= 0) d.shifts[i] = { ...d.shifts[i], ...s, updated: now };
    else d.shifts.push({ ...s, id: s.id || this.uid(), created: now, updated: now });
    this.save();
    return i >= 0 ? d.shifts[i] : d.shifts[d.shifts.length - 1];
  },
  deleteShift(id) { const d = this.load(); d.shifts = d.shifts.filter((s) => s.id !== id); d.missions = d.missions.filter((m) => m.shiftId !== id); this.save(); },
  saveMission(m) {
    const d = this.load(), now = new Date().toISOString();
    m.keyword = String(m.keyword || "").trim(); m.note = String(m.note || "").slice(0, 500);
    m.tipCents = Math.max(0, Math.round(m.tipCents || 0));
    m.tags = etCleanTags(m.tags);
    const i = d.missions.findIndex((x) => x.id === m.id);
    if (i >= 0) d.missions[i] = { ...d.missions[i], ...m, updated: now };
    else d.missions.push({ highlight: false, ...m, id: this.uid(), order: this.missionsOf(m.shiftId).length, created: now, updated: now });
    this.save();
  },
  deleteMission(id) { const d = this.load(); d.missions = d.missions.filter((m) => m.id !== id); this.save(); },
  toggleHighlight(id) { const m = this.load().missions.find((x) => x.id === id); if (!m) return false; m.highlight = !m.highlight; m.updated = new Date().toISOString(); this.save(); return m.highlight; },
  /* Vorschläge: aus den Daten gezählt, plus eigene Einträge, minus ausgeblendete */
  suggestions(kind) {
    const d = this.load(), cnt = new Map(), em = new Map();
    const add = (t, e) => { t = String(t || "").trim(); if (!t) return; cnt.set(t, (cnt.get(t) || 0) + 1); if (e != null) em.set(t, e); };
    if (kind === "keyword") d.missions.forEach((m) => add(m.keyword, !!m.emergency));
    if (kind === "location") d.shifts.forEach((s) => add(s.location));
    if (kind === "unit") d.shifts.forEach((s) => add(s.unit));
    if (kind === "colleague") d.shifts.forEach((s) => (s.colleagues || []).forEach((c) => add(c)));
    if (kind === "tag") { d.missions.forEach((m) => (m.tags || []).forEach((t) => add(t))); ET_TAG_DEFAULTS.forEach((t) => { if (!cnt.has(t)) cnt.set(t, 0); }); }
    (d.sugg.extra[kind] || []).forEach((x) => { if (!cnt.has(x.t)) cnt.set(x.t, 0); if (x.em != null && !em.has(x.t)) em.set(x.t, x.em); });
    const hidden = new Set(d.sugg.hidden[kind] || []);
    return [...cnt].filter(([t]) => !hidden.has(t)).map(([t, n]) => ({ t, n, em: em.get(t) })).sort((a, b) => b.n - a.n || a.t.localeCompare(b.t, "de"));
  },
  hideSuggestion(kind, t) { const d = this.load(); (d.sugg.hidden[kind] ||= []).push(t); d.sugg.extra[kind] = (d.sugg.extra[kind] || []).filter((x) => x.t !== t); this.save(); },
  addSuggestion(kind, t, em) { const d = this.load(); t = t.trim(); if (!t) return; d.sugg.hidden[kind] = (d.sugg.hidden[kind] || []).filter((x) => x !== t); (d.sugg.extra[kind] ||= []).push({ t, em }); this.save(); },
};

/* ---------- Tags (frei wählbar, z. B. EVM) ---------- */
const ET_TAG_DEFAULTS = ["EVM"]; // immer als Vorschlag angeboten (ausblendbar)
const etCleanTags = (arr) => { const out = []; (arr || []).forEach((t) => { t = String(t || "").trim().slice(0, 30); if (t && !out.some((x) => x.toLowerCase() === t.toLowerCase())) out.push(t); }); return out; };
const etTagChips = (tags) => (tags || []).map((t) => `<button type="button" class="et-tag usr" data-tagall="${esc(t)}" aria-label="Alle Einsätze mit Tag ${esc(t)}">#${esc(t)}</button>`).join(" ");
/* Chip antippen → alle Einsätze mit diesem Tag über alle Jahre (nicht die Zeile darunter öffnen) */
function etBindTagChips(el, back) { $$("[data-tagall]", el).forEach((c) => c.addEventListener("click", (e) => { e.stopPropagation(); haptic(); etOpenTag(c.dataset.tagall, back); })); }
const etHasTag = (m, tags) => (m.tags || []).some((t) => tags.some((x) => x.toLowerCase() === t.toLowerCase()));

/* ---------- Zeit & Format ---------- */
const etDate = (s) => { const [d, t = "00:00"] = String(s).split("T"); const [y, m, dd] = d.split("-").map(Number); const [H, M] = t.split(":").map(Number); return new Date(y, m - 1, dd, H, M); };
const etIsoDay = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
const etHours = (s) => Math.max(0, (etDate(s.end) - etDate(s.start)) / 36e5);
const etNight = (s) => { const H = etDate(s.start).getHours(); return H >= 17 || H < 5; };
const WD = ["So.", "Mo.", "Di.", "Mi.", "Do.", "Fr.", "Sa."], WDL = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
const MON = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const etDay = (s) => etDate(s).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
const etTime = (s) => esc(String(s).split("T")[1] || "");
const etNum = (x, d = 0) => Number(x || 0).toLocaleString("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d });
const etEuro = (c) => (c / 100).toLocaleString("de-DE", { style: "currency", currency: "EUR" });
const etMyTip = (m, shift) => (m.tipMode === "total" ? (m.tipCents || 0) / (1 + (shift?.colleagues?.length || 0)) : m.tipCents || 0);

/* ---------- UI-Zustand & Aktualisierung ---------- */
const etUi = { seg: "home", filter: { range: "year", from: "", to: "", locations: null, units: null, tags: null } };
function etbRefresh() { $$("[data-etb]").forEach((el) => { try { el._etbDraw && el._etbDraw(); } catch (e) { console.error(e); } }); }
function etView(el, draw) { el.dataset.etb = "1"; el._etbDraw = draw; draw(); }

/* ---------- Bausteine ---------- */
/* Art eines Einsatzes. Gespeichert wird nur emergency: true/false – die Bezeichnung lässt sich hier zentral ändern. */
const ET_NN = "Regulär";
const MON3 = ["JAN", "FEB", "MÄR", "APR", "MAI", "JUN", "JUL", "AUG", "SEP", "OKT", "NOV", "DEZ"];
/* Dienst-Zeile: Kalenderblatt links, Schichtart + Zeit, rechts Einsatz-Zähler */
function etShiftRow(s) {
  const ms = ETB.missionsOf(s.id), em = ms.filter((m) => m.emergency).length, dt = etDate(s.start), night = etNight(s);
  const sub = [s.unit, s.location].filter(Boolean).map(esc).join(" · ");
  return `<div class="cell tappable et-shift" data-shift="${esc(s.id)}" role="button" aria-label="${night ? "Nachtdienst" : "Tagdienst"} ${etDay(s.start)}, ${ms.length} Einsätze, ${etNum(etHours(s), 1)} Stunden">
    <div class="et-cal${night ? " night" : ""}"><span>${(WD[dt.getDay()] || "").replace(".", "")}</span><b>${dt.getDate() || "?"}</b><span>${MON3[dt.getMonth()] || ""}</span></div>
    <div class="grow"><div class="t">${night ? EI.moon : EI.sun}<span>${etTime(s.start)}–${etTime(s.end)}</span><span class="et-dur">${etNum(etHours(s), 1)} h</span></div>
      ${sub ? `<div class="s">${sub}</div>` : ""}</div>
    <div class="et-count-badge${ms.length ? "" : " zero"}"><b>${ms.length}</b>${em ? `<span class="em">${em} NF</span>` : ""}</div>
    <span class="chev">›</span></div>`;
}
/* Kennzahl-Kachel mit farbigem Symbol (Ton: blue, orange, purple, red, green, teal) */
const etKpi = (label, val, { icon = EI.chart, tone = "blue", sub = "" } = {}) => `<div class="et-kpi"><span class="et-kpi-ic t-${tone}">${icon}</span><div class="et-kpi-v">${val}</div><div class="et-kpi-l">${esc(label)}</div>${sub ? `<div class="et-kpi-s">${esc(sub)}</div>` : ""}</div>`;
/* Wochen-Raster: Dienste pro Kalenderwoche der letzten 26 Wochen */
function etWeekGrid(shifts) {
  const now = new Date(), monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  const weeks = 26, counts = new Array(weeks).fill(0);
  shifts.forEach((s) => { const w = Math.ceil((monday - etDate(s.start)) / (7 * 864e5)); const i = weeks - 1 - (etDate(s.start) >= monday ? 0 : w); if (i >= 0 && i < weeks) counts[i]++; });
  const max = Math.max(1, ...counts);
  return `<div class="et-weeks" aria-label="Dienste pro Woche, letzte 26 Wochen">${counts.map((c) => `<i style="--l:${c ? 0.25 + 0.75 * (c / max) : 0}" title="${c} Dienste"></i>`).join("")}</div>
    <div class="et-weeks-l"><span>vor 6 Monaten</span><span>diese Woche</span></div>`;
}
function etFab(icon, label, onClick, dot = false) {
  const b = h(`<button class="et-fab" aria-label="${esc(label)}">${icon}${dot ? '<i class="et-fab-dot"></i>' : ""}</button>`);
  b.addEventListener("click", () => { haptic(); onClick(); });
  return b;
}
function etBindShiftRows(el) { $$("[data-shift]", el).forEach((r) => r.addEventListener("click", () => etOpenShift(r.dataset.shift))); }

/* =====================================================================
   REITER „Einsätze“
   ===================================================================== */
function renderEtb(p) {
  setNav(rootNav([
    { icon: ICON.plus, aria: "Dienst anlegen", onClick: () => etShiftSheet() },
    { icon: EI.more, aria: "Einsatztagebuch-Einstellungen", onClick: () => pushPage(etSettingsPage, detailNav("Einstellungen", "Einsätze")) },
  ]));
  ETB.load();
  p.innerHTML = `<h1 class="large-title">Einsätze</h1>`;
  const body = h(`<div></div>`);
  const seg = segmented([["home", "Jahr"], ["shifts", "Dienste"], ["hl", "Gemerkt"], ["stats", "Auswertung"]], etUi.seg, (k) => { etUi.seg = k; swapBody(body, draw); });
  const draw = (b) => {
    b.innerHTML = "";
    ({ home: etHome, shifts: etShifts, hl: etHighlights, stats: etStats })[etUi.seg](b);
  };
  p.append(seg, body);
  etView(body, () => draw(body));
}

/* ---------- Übersicht ---------- */
function etHome(b) {
  const d = ETB.load(), y = new Date().getFullYear();
  const sorted = [...d.shifts].sort((a, c) => c.start.localeCompare(a.start));
  if (!sorted.length) {
    b.innerHTML = `<div class="et-empty-card">
        <div class="et-empty-ic">${EI.kt}</div>
        <h2>Dein Einsatztagebuch</h2>
        <p>Halte nach jedem Dienst fest, wann, wo und mit wem du gefahren bist und welche Einsätze es gab. Daraus entsteht deine persönliche Statistik.</p>
        <p class="et-small">Alles bleibt auf diesem Gerät. Sichere es ab und zu über ⋯ → Backup.</p>
        <button class="btn filled block" id="etFirst">Ersten Dienst anlegen</button></div>`;
    $("#etFirst", b).addEventListener("click", () => etShiftSheet());
    return;
  }
  const yr = d.shifts.filter((s) => etDate(s.start).getFullYear() === y), ids = new Set(yr.map((s) => s.id));
  const cur = etCurrentShift(d.shifts);
  const hours = yr.reduce((a, s) => a + etHours(s), 0), yrM = d.missions.filter((m) => ids.has(m.shiftId)), mis = yrM.length, emY = yrM.filter((m) => m.emergency).length;
  b.innerHTML = `${etBackupNudge()}
    <div class="et-year">
      <div class="et-year-h"><b>${y}</b><span>bisher</span></div>
      <div class="et-year-n">
        <div><b>${etNum(yr.length)}</b><span>Dienste</span></div>
        <div><b>${etNum(mis)}</b><span>Einsätze</span></div>
        <div><b>${etNum(hours)}</b><span>Stunden</span></div>
      </div>
      ${mis ? `<div class="et-split" aria-label="${emY} Notfälle, ${mis - emY} reguläre Einsätze"><i class="em" style="flex:${emY}"></i><i class="kt" style="flex:${mis - emY}"></i></div>
      <div class="et-split-l"><span><i class="em"></i>Notfall ${etNum((emY / mis) * 100)} %</span><span><i class="kt"></i>${ET_NN} ${etNum(((mis - emY) / mis) * 100)} %</span></div>` : ""}
      ${etWeekGrid(d.shifts)}
      ${cur ? `<button class="btn filled block et-addm" id="etNew" style="margin-top:1rem">${ICON.plus} Einsatz hinzufügen</button>
        <p class="et-addm-s">zum Dienst ${etTime(cur.start)}–${etTime(cur.end)}${cur.unit ? " · " + esc(cur.unit) : ""}</p>`
        : `<button class="btn filled block" id="etNew" style="margin-top:1rem">${ICON.plus} Neuer Dienst</button>`}
    </div>
    <div class="section-header et-sh"><span>Zuletzt</span><button class="linkbtn" id="etAll">Alle Dienste</button></div>
    <div class="group">${sorted.slice(0, 3).map((s) => etShiftRow(s)).join("")}</div>
    <button class="et-morelink" id="etStat">${EI.chart}<span class="grow">Zur Auswertung</span><span class="chev">›</span></button>`;
  etBindShiftRows(b);
  $("#etAll", b).addEventListener("click", () => $$(".seg button", b.parentElement)[1]?.dispatchEvent(new PointerEvent("pointerdown")));
  $("#etStat", b).addEventListener("click", () => $$(".seg button", b.parentElement)[3]?.dispatchEvent(new PointerEvent("pointerdown")));
  $("#etNew", b).addEventListener("click", () => (cur ? etMissionSheet(cur.id) : etShiftSheet()));
  $("#etBackupNow", b)?.addEventListener("click", () => etBackupSave());
}
/* Laufender Dienst: beginnt in höchstens 2 h oder endete vor höchstens 6 h (Nachtragen nach Feierabend) */
function etCurrentShift(shifts) {
  const now = Date.now(), H = 36e5;
  return shifts.filter((s) => etDate(s.start) - 2 * H <= now && now <= +etDate(s.end) + 6 * H).sort((a, c) => c.start.localeCompare(a.start))[0] || null;
}
function etBackupNudge() {
  const s = ETB.load().settings;
  if (!s.lastChange) return "";
  const days = s.lastBackup ? (Date.now() - new Date(s.lastBackup)) / 864e5 : Infinity;
  if (days < 30 || (s.lastBackup && s.lastBackup > s.lastChange)) return "";
  return `<div class="notice et-nudge"><span class="ico">⚠︎</span><div class="grow"><b>Backup empfohlen.</b> ${s.lastBackup ? `Letztes Backup vor ${Math.floor(days)} Tagen.` : "Noch kein Backup gespeichert."} Die Daten liegen nur auf diesem Gerät.
      <button class="linkbtn" id="etBackupNow" style="display:block;padding:.35rem 0 0">Jetzt sichern</button></div></div>`;
}

/* ---------- Dienstliste ---------- */
function etShifts(b) {
  const list = [...ETB.load().shifts].sort((a, c) => c.start.localeCompare(a.start));
  const groups = new Map();
  list.forEach((s) => { const dt = etDate(s.start), k = `${MON[dt.getMonth()]} ${dt.getFullYear()}`; (groups.get(k) || groups.set(k, []).get(k)).push(s); });
  b.innerHTML = list.length
    ? [...groups].map(([k, arr]) => { const n = arr.reduce((a, s) => a + ETB.missionsOf(s.id).length, 0); return `<div class="section-header et-sh"><span>${k}</span><span>${arr.length} ${arr.length === 1 ? "Dienst" : "Dienste"} · ${n} Eins.</span></div><div class="group">${arr.map((s) => etShiftRow(s)).join("")}</div>`; }).join("")
    : `<div class="empty">Noch keine Dienste.<br>Oben rechts mit „+“ legst du den ersten an.</div>`;
  etBindShiftRows(b);
}

/* ---------- Highlights ---------- */
function etHighlights(b) {
  const d = ETB.load();
  const items = d.missions.filter((m) => m.highlight).map((m) => ({ m, s: ETB.shift(m.shiftId) })).filter((x) => x.s).sort((a, c) => c.s.start.localeCompare(a.s.start));
  b.innerHTML = items.length
    ? items.map(({ m, s }) => { const dt = etDate(s.start); return `<div class="et-hl${m.emergency ? " is-em" : ""}" data-shift="${esc(s.id)}" role="button">
        <div class="et-hl-top"><span class="et-hl-type">${m.emergency ? EI.em + "Notfall" : EI.kt + ET_NN}</span><span class="et-hl-date">${dt.getDate()}. ${MON[dt.getMonth()]} ${dt.getFullYear()}</span></div>
        <div class="et-hl-kw">${esc(m.keyword)}</div>
        ${m.tags?.length ? `<div class="et-hl-tags">${etTagChips(m.tags)}</div>` : ""}
        ${m.note ? `<div class="et-hl-note">${esc(m.note)}</div>` : ""}
        <div class="et-hl-foot">${[s.unit, s.location].filter(Boolean).map(esc).join(" · ")}${s.colleagues?.length ? ` · mit ${s.colleagues.map(esc).join(", ")}` : ""}</div></div>`; }).join("")
    : `<div class="empty">Noch nichts gemerkt.<br>Tippe im Dienst beim Einsatz auf das Lesezeichen, um besondere Einsätze hier zu sammeln.</div>`;
  etBindShiftRows(b); etBindTagChips(b, "Gemerkt");
}

/* ---------- Statistik ---------- */
function etFiltered() {
  const d = ETB.load(), f = etUi.filter, now = new Date();
  let from = null, to = null;
  if (f.range === "30d") from = new Date(now - 30 * 864e5);
  if (f.range === "year") from = new Date(now.getFullYear(), 0, 1);
  if (f.range === "lastyear") { from = new Date(now.getFullYear() - 1, 0, 1); to = new Date(now.getFullYear(), 0, 1); }
  if (f.range === "custom") { if (f.from) from = etDate(f.from); if (f.to) { to = etDate(f.to); to.setDate(to.getDate() + 1); } }
  const shifts = d.shifts.filter((s) => {
    const st = etDate(s.start);
    if (from && st < from) return false;
    if (to && st >= to) return false;
    if (f.locations && !f.locations.includes(s.location || "")) return false;
    if (f.units && !f.units.includes(s.unit || "")) return false;
    return true;
  });
  const ids = new Set(shifts.map((s) => s.id)), missions = d.missions.filter((m) => ids.has(m.shiftId));
  if (!f.tags) return { shifts, missions, period: shifts };
  // Tag-Filter: nur passende Einsätze und die Dienste, in denen sie vorkamen
  const hit = missions.filter((m) => etHasTag(m, f.tags)), hitIds = new Set(hit.map((m) => m.shiftId));
  return { shifts: shifts.filter((s) => hitIds.has(s.id)), missions: hit, period: shifts };
}
function etStatsData() {
  const { shifts, missions, period } = etFiltered(), byId = new Map(shifts.map((s) => [s.id, s]));
  const count = (arr) => { const m = new Map(); arr.forEach((x) => { x = String(x || "").trim(); if (x) m.set(x, (m.get(x) || 0) + 1); }); return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "de")); };
  const tips = missions.map((m) => etMyTip(m, byId.get(m.shiftId))).filter((c) => c > 0);
  const em = missions.filter((m) => m.emergency).length;
  return {
    shifts: shifts.length, missions: missions.length, em,
    hours: shifts.reduce((a, s) => a + etHours(s), 0),
    colleagues: count(shifts.flatMap((s) => s.colleagues || [])),
    keywords: count(missions.map((m) => m.keyword)),
    tags: count(missions.flatMap((m) => etCleanTags(m.tags))),
    units: count(shifts.map((s) => s.unit)), locations: count(shifts.map((s) => s.location)),
    tipSum: tips.reduce((a, c) => a + c, 0), tipMax: tips.length ? Math.max(...tips) : 0,
    months: (() => { // Einsätze je Monat (max. 12 letzte Monate im Filter), getrennt nach Notfall/regulär
      const m = new Map();
      missions.forEach((x) => { const s = byId.get(x.shiftId); if (!s) return; const k = s.start.slice(0, 7); const o = m.get(k) || { em: 0, kt: 0 }; x.emergency ? o.em++ : o.kt++; m.set(k, o); });
      period.forEach((s) => { const k = s.start.slice(0, 7); if (!m.has(k)) m.set(k, { em: 0, kt: 0 }); });
      return [...m].sort((a, b) => a[0].localeCompare(b[0])).slice(-12);
    })(),
  };
}
/* Balkenliste statt Rangliste */
function etBars(rows, limit = 5, link = "") {
  const max = Math.max(1, ...rows.slice(0, limit).map(([, n]) => n));
  return `<div class="group et-bars">${rows.slice(0, limit).map(([t, n]) => `<div class="cell${link ? ` tappable" data-${link}="${esc(t)}" role="button` : ""}"><div class="grow"><div class="et-bar-t"><span>${esc(t)}</span><b>${n}</b></div><div class="et-bar"><i style="width:${(n / max) * 100}%"></i></div></div></div>`).join("")}</div>`;
}
function etMonthChart(months) {
  if (months.length < 2) return "";
  const max = Math.max(1, ...months.map(([, o]) => o.em + o.kt));
  return `<div class="et-chart">${months.map(([k, o]) => { const [y, mo] = k.split("-").map(Number); return `<div class="et-col" title="${MON[mo - 1]} ${y}: ${o.em + o.kt} Einsätze"><span class="et-col-n">${o.em + o.kt || ""}</span><div class="et-col-b"><i class="kt" style="height:${(o.kt / max) * 100}%"></i><i class="em" style="height:${(o.em / max) * 100}%"></i></div><span class="et-col-l">${MON3[mo - 1].slice(0, 1)}</span></div>`; }).join("")}</div>
    <div class="et-split-l"><span><i class="em"></i>Notfall</span><span><i class="kt"></i>${ET_NN}</span></div>`;
}
const ET_RANGES = [["all", "Gesamt"], ["30d", "Letzte 30 Tage"], ["year", "Dieses Jahr"], ["lastyear", "Letztes Jahr"], ["custom", "Eigener Zeitraum"]];
function etStats(b) {
  const st = etStatsData(), f = etUi.filter, tips = ETB.load().settings.tips;
  const rangeLabel = f.range === "custom" ? `${f.from ? etDay(f.from) : "…"} – ${f.to ? etDay(f.to) : "heute"}` : ET_RANGES.find(([k]) => k === f.range)[1];
  const extra = [f.locations && `${f.locations.length} Orte`, f.units && `${f.units.length} Einsatzmittel`, f.tags && f.tags.map((t) => "#" + t).join(" ")].filter(Boolean).join(", ");
  const top = (title, rows, key) => rows.length ? `<div class="section-header et-sh"><span>${title}</span>${rows.length > 5 ? `<button class="linkbtn" data-all="${key}">Alle ${rows.length}</button>` : ""}</div>${etBars(rows)}` : "";
  b.innerHTML = `<button class="et-filterbar" id="etFilt">${EI.filter}<span class="grow">${esc(rangeLabel)}${extra ? ` · ${esc(extra)}` : ""}</span><span class="chev">›</span></button>
    ${!st.shifts ? `<div class="empty">${f.tags ? "Keine Einsätze mit diesem Tag im gewählten Filter." : "Keine Dienste im gewählten Zeitraum."}</div>` : `
    <div class="et-kpis three">${etKpi("Dienste", etNum(st.shifts), { icon: EI.cal, tone: "blue" })}${etKpi("Einsätze", etNum(st.missions), { icon: EI.kt, tone: "orange" })}${etKpi("Stunden", etNum(st.hours), { icon: EI.clock, tone: "purple" })}
      ${etKpi("pro Dienst", etNum(st.missions / st.shifts, 1), { icon: EI.chart, tone: "teal" })}${etKpi("Notfälle", `${etNum(st.missions ? (st.em / st.missions) * 100 : 0)} %`, { icon: EI.em, tone: "red", sub: `${st.em} von ${st.missions}` })}${etKpi("Kollegen", etNum(st.colleagues.length), { icon: EI.people, tone: "green" })}</div>
    ${f.tags ? `<p class="section-footer">Gezählt werden nur Einsätze mit ${f.tags.map((t) => "#" + esc(t)).join(" oder ")} sowie die Dienste, in denen sie vorkamen.</p>` : ""}
    ${st.months.length > 1 ? `<div class="section-header">Einsätze je Monat</div><div class="et-card">${etMonthChart(st.months)}</div>` : ""}
    ${tips && st.tipSum ? `<div class="section-header">Trinkgeld · dein Anteil</div>
    <div class="group kv"><div class="cell"><span class="grow t">Insgesamt</span><span class="val">${etEuro(st.tipSum)}</span></div><div class="cell"><span class="grow t">Ø pro Dienst</span><span class="val">${etEuro(st.tipSum / st.shifts)}</span></div><div class="cell"><span class="grow t">Höchstes</span><span class="val">${etEuro(st.tipMax)}</span></div></div>` : ""}
    ${st.tags.length ? `<div class="section-header et-sh"><span>Tags</span>${st.tags.length > 5 ? `<button class="linkbtn" data-all="tags">Alle ${st.tags.length}</button>` : ""}</div>${etBars(st.tags, 5, "tag")}<p class="section-footer">Tag antippen zeigt alle Einsätze damit.</p>` : ""}
    ${top("Häufigste Einsätze", st.keywords, "keywords")}${top("Häufigste Kollegen", st.colleagues, "colleagues")}
    ${top("Einsatzmittel", st.units, "units")}${top("Orte", st.locations, "locations")}`}`;
  $("#etFilt", b).addEventListener("click", etFilterSheet);
  $$("[data-all]", b).forEach((x) => x.addEventListener("click", () => {
    const k = x.dataset.all, title = { keywords: "Einsätze", colleagues: "Kollegen", units: "Einsatzmittel", locations: "Orte", tags: "Tags" }[k];
    pushPage((pg) => { pg.innerHTML = `<h1 class="large-title">${title}</h1><p class="subtitle">${esc(rangeLabel)}</p>${etBars(st[k], st[k].length, k === "tags" ? "tag" : "")}`; etBindTagBars(pg); }, detailNav(title, "Auswertung"));
  }));
  etBindTagBars(b);
}
function etFilterSheet() {
  const f = JSON.parse(JSON.stringify(etUi.filter)), d = ETB.load();
  const locs = [...new Set(d.shifts.map((s) => s.location || ""))].sort((a, c) => a.localeCompare(c, "de"));
  const units = [...new Set(d.shifts.map((s) => s.unit || ""))].sort((a, c) => a.localeCompare(c, "de"));
  const tags = etCleanTags([...(f.tags || []), ...d.missions.flatMap((m) => m.tags || [])]).sort((a, c) => a.localeCompare(c, "de"));
  openSheet({
    title: "Filter", confirmLabel: "Anwenden",
    onConfirm: () => { etUi.filter = f; etbRefresh(); },
    build: (body) => {
      const draw = () => {
        const chk = (list, key) => `<div class="group">${list.map((v) => `<label class="cell et-check"><input type="checkbox" data-k="${key}" value="${esc(v)}" ${!f[key] || f[key].includes(v) ? "checked" : ""}><span class="grow t">${esc(v || "ohne Angabe")}</span></label>`).join("")}</div>`;
        body.innerHTML = `<div class="section-header">Zeitraum</div>
          <div class="chips">${ET_RANGES.map(([k, l]) => `<button class="chip ${f.range === k ? "sel" : ""}" data-r="${k}">${l}</button>`).join("")}</div>
          ${f.range === "custom" ? `<div class="group" style="margin-top:.75rem"><div class="field"><label for="etFrom">Von</label><input id="etFrom" type="date" value="${esc(f.from)}"></div><div class="field"><label for="etTo">Bis</label><input id="etTo" type="date" value="${esc(f.to)}"></div></div>` : ""}
          ${tags.length ? `<div class="section-header">Tags</div><div class="chips">${tags.map((t) => `<button class="chip ${f.tags?.includes(t) ? "sel" : ""}" data-ft="${esc(t)}" aria-pressed="${!!f.tags?.includes(t)}">#${esc(t)}</button>`).join("")}</div><p class="section-footer">Ohne Auswahl zählen alle Einsätze. Bei mehreren Tags reicht einer davon.</p>` : ""}
          ${locs.length > 1 ? `<div class="section-header">Orte</div>${chk(locs, "locations")}` : ""}
          ${units.length > 1 ? `<div class="section-header">Einsatzmittel</div>${chk(units, "units")}` : ""}
          <button class="btn block" id="etFReset" style="margin-top:1.25rem">Filter zurücksetzen</button>`;
        $$("[data-r]", body).forEach((c) => c.addEventListener("click", () => { f.range = c.dataset.r; haptic(); draw(); }));
        $$("[data-ft]", body).forEach((c) => c.addEventListener("click", () => {
          const t = c.dataset.ft, cur = f.tags || [], next = cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t];
          f.tags = next.length ? next : null; haptic(); draw();
        }));
        $("#etFrom", body)?.addEventListener("change", (e) => (f.from = e.target.value));
        $("#etTo", body)?.addEventListener("change", (e) => (f.to = e.target.value));
        $$("[data-k]", body).forEach((c) => c.addEventListener("change", () => {
          const key = c.dataset.k, all = key === "locations" ? locs : units;
          const sel = $$(`[data-k="${key}"]`, body).filter((x) => x.checked).map((x) => x.value);
          f[key] = sel.length === all.length ? null : sel;
        }));
        $("#etFReset", body).addEventListener("click", () => { Object.assign(f, { range: "all", from: "", to: "", locations: null, units: null, tags: null }); draw(); });
      };
      draw();
    },
  });
}

/* Alle Einsätze mit einem Tag: aus der Auswertung im aktuellen Filter, sonst (back gesetzt) über alle Jahre */
function etBindTagBars(el) { $$("[data-tag]", el).forEach((r) => r.addEventListener("click", () => { haptic(); etOpenTag(r.dataset.tag); })); }
function etOpenTag(tag, back = "") {
  pushPage((pg) => etView(pg, () => {
    const { missions } = back ? ETB.load() : etFiltered();
    const items = missions.filter((m) => etHasTag(m, [tag])).map((m) => ({ m, s: ETB.shift(m.shiftId) })).filter((x) => x.s).sort((a, c) => c.s.start.localeCompare(a.s.start));
    pg.innerHTML = `<h1 class="large-title">#${esc(tag)}</h1><p class="subtitle">${items.length} ${items.length === 1 ? "Einsatz" : "Einsätze"} ${back ? "insgesamt" : "im gewählten Filter"}</p>
      ${items.length ? `<div class="group">${items.map(({ m, s }) => `<div class="cell tappable" data-shift="${esc(s.id)}" role="button"><div class="grow"><div class="t">${esc(m.keyword)}</div><div class="s">${[m.emergency ? '<span class="et-tag em">Notfall</span>' : '<span class="et-tag">' + ET_NN + '</span>', etDay(s.start), [s.unit, s.location].filter(Boolean).map(esc).join(" · ")].filter(Boolean).join(" ")}</div></div><span class="chev">›</span></div>`).join("")}</div>` : `<div class="empty">Keine Einsätze mit diesem Tag.</div>`}`;
    etBindShiftRows(pg);
  }), detailNav(`#${tag}`, back || "Auswertung"));
}

/* =====================================================================
   DIENST-DETAIL
   ===================================================================== */
function etOpenShift(id) {
  if (!ETB.shift(id)) return;
  pushPage((pg) => etView(pg, () => etShiftDetail(pg, id)), {
    ...detailNav("Dienst", "Einsätze"),
    right: [{ label: "Bearbeiten", onClick: () => etShiftSheet(ETB.shift(id)) }],
  });
}
function etShiftDetail(p, id) {
  const s = ETB.shift(id);
  if (!s) { p.innerHTML = `<div class="empty">Dieser Dienst wurde gelöscht.</div>`; return; }
  const ms = ETB.missionsOf(id), em = ms.filter((m) => m.emergency).length, tips = ETB.load().settings.tips;
  const sameDay = s.start.slice(0, 10) === s.end.slice(0, 10);
  const dt = etDate(s.start), night = etNight(s);
  p.innerHTML = `
    <div class="et-dhero${night ? " night" : ""}">
      <div class="et-cal big${night ? " night" : ""}"><span>${(WD[dt.getDay()] || "").replace(".", "")}</span><b>${dt.getDate() || "?"}</b><span>${MON3[dt.getMonth()] || ""}</span></div>
      <div class="grow">
        <div class="et-dhero-k">${night ? EI.moon + "Nachtdienst" : EI.sun + "Tagdienst"}</div>
        <div class="et-dhero-t">${etTime(s.start)}–${etTime(s.end)}${sameDay ? "" : "<sup>+1</sup>"}</div>
        <div class="et-dhero-s">${WDL[dt.getDay()]}, ${etDay(s.start)} · ${etNum(etHours(s), 1)} h</div>
      </div>
    </div>
    <div class="et-dstats"><div><b>${ms.length}</b><span>${ms.length === 1 ? "Einsatz" : "Einsätze"}</span></div><div class="em"><b>${em}</b><span>${em === 1 ? "Notfall" : "Notfälle"}</span></div><div><b>${ms.length - em}</b><span>${ET_NN}</span></div></div>
    <div class="group et-info">
      ${s.location ? `<div class="cell">${EI.pin}<span class="grow t">${esc(s.location)}</span></div>` : ""}
      ${s.unit ? `<div class="cell">${EI.unit}<span class="grow t">${esc(s.unit)}</span></div>` : ""}
      ${s.colleagues?.length ? `<div class="cell">${EI.people}<div class="grow et-chips">${s.colleagues.map((c) => `<span class="et-chip">${esc(c)}</span>`).join("")}</div></div>` : ""}
      <div class="cell tappable et-noterow" id="etNoteEdit" role="button">${EI.note}${s.note ? `<span class="grow s et-pre">${esc(s.note)}</span>` : `<span class="grow t" style="color:var(--blue)">Notiz hinzufügen</span>`}</div>
    </div>
    <div class="section-header">Einsätze</div>
    <div class="group">
      ${ms.map((m, i) => `<div class="cell tappable et-mission${m.emergency ? " is-em" : ""}" data-m="${esc(m.id)}">
        <span class="et-mnum">${i + 1}</span>
        <div class="grow"><div class="t">${esc(m.keyword)}</div><div class="s">${[m.emergency ? '<span class="et-tag em">Notfall</span>' : '<span class="et-tag">' + ET_NN + '</span>', etTagChips(m.tags), tips && m.tipCents ? etEuro(m.tipCents) + (m.tipMode === "total" ? " gesamt" : " p. P.") : "", esc(m.note)].filter(Boolean).join(" ")}</div></div>
        <button class="et-star ${m.highlight ? "on" : ""}" data-star="${esc(m.id)}" aria-pressed="${m.highlight ? "true" : "false"}" aria-label="Merken">${EI.star}</button></div>`).join("")}
      <div class="cell tappable et-addm" id="etAddM">${ICON.plus}<span class="grow t">Einsatz hinzufügen</span></div>
    </div>`;
  etBindTagChips(p, "Dienst");
  $("#etAddM", p).addEventListener("click", () => etMissionSheet(id));
  $("#etNoteEdit", p).addEventListener("click", () => etShiftSheet(ETB.shift(id), { focusNote: true }));
  $$("[data-m]", p).forEach((r) => r.addEventListener("click", (e) => { if (e.target.closest("[data-star]")) return; etMissionSheet(id, ETB.load().missions.find((m) => m.id === r.dataset.m)); }));
  $$("[data-star]", p).forEach((b) => b.addEventListener("click", (e) => {
    e.stopPropagation(); haptic();
    const on = ETB.toggleHighlight(b.dataset.star);
    toast(on ? "Gemerkt" : "Nicht mehr gemerkt");
  }));
}

/* =====================================================================
   FORMULARE
   ===================================================================== */
/* Texteingabe mit Vorschlagsleiste */
function etSuggestField(kind, value, onInput, { placeholder = "", label = "", onPick } = {}) {
  const wrap = h(`<div class="et-sfield"><div class="group"><div class="field"><label>${esc(label)}</label><input type="text" autocomplete="off" placeholder="${esc(placeholder)}" value="${esc(value)}"></div></div><div class="et-sugg hscroll"></div></div>`);
  const inp = $("input", wrap), row = $(".et-sugg", wrap);
  const draw = () => {
    const q = inp.value.trim().toLowerCase(), all = ETB.suggestions(kind);
    const exact = all.some((x) => x.t.toLowerCase() === q); // vorbelegter Wert → alle Alternativen zeigen
    const items = all.filter((x) => x.t.toLowerCase() !== q && (!q || exact || x.t.toLowerCase().includes(q))).slice(0, 12);
    row.innerHTML = items.map((x) => `<button type="button" class="chip et-sg" data-t="${esc(x.t)}">${x.em ? '<i class="et-dot"></i>' : ""}${esc(x.t)}</button>`).join("");
    row.hidden = !items.length;
    $$(".et-sg", row).forEach((c) => c.addEventListener("click", () => { inp.value = c.dataset.t; onInput(inp.value); onPick && onPick(ETB.suggestions(kind).find((x) => x.t === c.dataset.t)); haptic(); draw(); }));
  };
  inp.addEventListener("input", () => { onInput(inp.value); draw(); });
  draw();
  wrap._input = inp;
  return wrap;
}
/* Kollegen bzw. Tags als Chips */
function etColleagueField(list, onChange) { return etChipField("colleague", list, onChange, { label: "Kollege", placeholder: "Name + Enter", empty: "Noch niemand eingetragen" }); }
function etChipField(kind, list, onChange, { label, placeholder, empty, prefix = "" }) {
  const wrap = h(`<div class="et-sfield"><div class="group et-colls"><div class="cell"><div class="grow et-chips"></div></div>
      <div class="field"><label>${esc(label)}</label><input type="text" autocomplete="off" placeholder="${esc(placeholder)}"></div></div><div class="et-sugg hscroll"></div></div>`);
  const inp = $("input", wrap), row = $(".et-sugg", wrap), cc = $(".et-chips", wrap);
  const has = (t) => list.some((x) => x.toLowerCase() === t.toLowerCase());
  const add = (t) => { t = t.trim().replace(/^#/, "").slice(0, 30); if (t && !has(t)) { list.push(t); onChange(list); } inp.value = ""; draw(); };
  const draw = () => {
    cc.innerHTML = list.length ? list.map((c, i) => `<span class="et-chip edit">${prefix}${esc(c)}<button type="button" data-rm="${i}" aria-label="${esc(c)} entfernen">×</button></span>`).join("") : `<span class="s" style="margin:0">${esc(empty)}</span>`;
    $$("[data-rm]", cc).forEach((b) => b.addEventListener("click", () => { list.splice(+b.dataset.rm, 1); onChange(list); draw(); }));
    const q = inp.value.trim().replace(/^#/, "").toLowerCase();
    const items = ETB.suggestions(kind).filter((x) => !has(x.t) && (!q || x.t.toLowerCase().includes(q))).slice(0, 12);
    row.innerHTML = items.map((x) => `<button type="button" class="chip et-sg" data-t="${esc(x.t)}">+ ${prefix}${esc(x.t)}</button>`).join("");
    row.hidden = !items.length;
    $$(".et-sg", row).forEach((c) => c.addEventListener("click", () => { add(c.dataset.t); haptic(); }));
  };
  inp.addEventListener("input", draw);
  inp.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(inp.value); } });
  inp.addEventListener("blur", () => { if (inp.value.trim()) add(inp.value); });
  draw();
  return wrap;
}
function etNoteField(value, onInput, placeholder) {
  const wrap = h(`<div><textarea class="ta et-note" maxlength="500" placeholder="${esc(placeholder)}">${esc(value)}</textarea><div class="et-count"><span>${String(value || "").length}</span>/500</div></div>`);
  $("textarea", wrap).addEventListener("input", (e) => { onInput(e.target.value); $(".et-count span", wrap).textContent = e.target.value.length; });
  return wrap;
}
/* häufigste Dienstzeiten als Schnellwahl */
function etTimePresets() {
  const m = new Map();
  ETB.load().shifts.forEach((s) => { const k = `${etTime(s.start)}–${etTime(s.end)}`; m.set(k, (m.get(k) || 0) + 1); });
  const learned = [...m].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  return [...new Set([...learned, "06:00–18:00", "18:00–06:00", "07:00–19:00", "19:00–07:00"])].slice(0, 4);
}

function etShiftSheet(existing, { focusNote = false } = {}) {
  const isNew = !existing;
  const today = etIsoDay(new Date());
  const last = [...ETB.load().shifts].sort((a, c) => c.created?.localeCompare(a.created || "") || 0)[0];
  const [pS, pE] = (etTimePresets()[0] || "06:00–18:00").split("–");
  const f = existing
    ? { startD: existing.start.slice(0, 10), startT: etTime(existing.start), endD: existing.end.slice(0, 10), endT: etTime(existing.end), location: existing.location || "", unit: existing.unit || "", colleagues: [...(existing.colleagues || [])], note: existing.note || "" }
    : { startD: today, startT: pS, endD: today, endT: pE, location: last?.location || "", unit: last?.unit || "", colleagues: [], note: "" };
  const fixOvernight = () => {
    if (f.endD < f.startD) f.endD = f.startD;
    if (f.endD === f.startD && f.endT <= f.startT) { const d = etDate(`${f.startD}T00:00`); d.setDate(d.getDate() + 1); f.endD = etIsoDay(d); }
  };
  if (isNew) fixOvernight();
  openSheet({
    title: isNew ? "Neuer Dienst" : "Dienst bearbeiten",
    confirmLabel: "Sichern",
    onConfirm: () => {
      const start = `${f.startD}T${f.startT}`, end = `${f.endD}T${f.endT}`;
      if (!f.startD || !f.startT || !f.endD || !f.endT) { toast("Bitte Beginn und Ende angeben"); return false; }
      if (etDate(end) <= etDate(start)) { toast("Ende muss nach dem Beginn liegen"); return false; }
      if (etHours({ start, end }) > 48) { toast("Dienst länger als 48 h – bitte Daten prüfen"); return false; }
      const s = ETB.saveShift({ ...(existing || {}), start, end, location: f.location.trim(), unit: f.unit.trim(), colleagues: f.colleagues, note: f.note });
      haptic();
      if (isNew) setTimeout(() => etOpenShift(s.id), 320);
    },
    build: (body, api) => {
      // Mehrtägig (über den Folgetag hinaus) nur bei bestehenden Diensten – dann bleibt das Ende-Datum sichtbar
      const plus = (d, n) => { const x = etDate(`${d}T00:00`); x.setDate(x.getDate() + n); return etIsoDay(x); };
      const multi = !isNew && f.endD > plus(f.startD, 1);
      body.innerHTML = `<div class="section-header">Wann</div>
        <div class="chips et-days"><button type="button" class="chip" data-day="0">Heute</button><button type="button" class="chip" data-day="-1">Gestern</button></div>
        <div class="group" style="margin-top:.6rem">
          <div class="field et-dt"><label for="etSD">Datum</label><input id="etSD" type="date" value="${f.startD}"></div>
          <div class="field et-dt et-tt"><label for="etST">Zeit</label><input id="etST" type="time" value="${f.startT}" class="et-time" aria-label="Beginn"><span class="et-dash">bis</span><input id="etET" type="time" value="${f.endT}" class="et-time" aria-label="Ende"></div>
          ${multi ? `<div class="field et-dt"><label for="etED">Ende</label><input id="etED" type="date" value="${f.endD}"></div>` : ""}
        </div>
        <p class="section-footer" id="etDur"></p>
        <div class="chips et-presets">${etTimePresets().map((t) => `<button type="button" class="chip" data-p="${t}">${t}</button>`).join("")}</div>
        <div class="section-header">Wo und womit</div><div id="etLoc"></div><div id="etUnit"></div>
        <div class="section-header">Kollegen</div><div id="etColl"></div>
        <div class="section-header">Notiz</div><div id="etNote"></div>
        ${isNew ? "" : `<button class="btn tinted-red block" id="etDel" style="margin-top:1.5rem">Dienst löschen</button>`}`;
      const dur = () => {
        const s = `${f.startD}T${f.startT}`, e = `${f.endD}T${f.endT}`, hrs = etHours({ start: s, end: e });
        $("#etDur", body).textContent = etDate(e) <= etDate(s) ? "⚠︎ Ende liegt vor dem Beginn" : `Dauer ${etNum(hrs, 1)} h${f.endD !== f.startD && !multi ? " · endet am Folgetag" : ""}`;
        const t = etIsoDay(new Date());
        $$("[data-day]", body).forEach((c) => c.classList.toggle("sel", plus(t, +c.dataset.day) === f.startD));
        $$("[data-p]", body).forEach((c) => c.classList.toggle("sel", c.dataset.p === `${f.startT}–${f.endT}`));
      };
      const keep = () => { if (multi) return; f.endD = f.startD; fixOvernight(); }; // Ende folgt dem Beginn (gleicher Tag oder Folgetag)
      const sync = () => { $("#etSD", body).value = f.startD; $("#etST", body).value = f.startT; $("#etET", body).value = f.endT; if ($("#etED", body)) $("#etED", body).value = f.endD; dur(); };
      $("#etSD", body).addEventListener("change", (e) => {
        if (!e.target.value) return;
        const gap = Math.round((etDate(`${f.endD}T00:00`) - etDate(`${f.startD}T00:00`)) / 864e5);
        f.startD = e.target.value; if (multi) f.endD = plus(f.startD, gap); keep(); sync();
      });
      $("#etST", body).addEventListener("change", (e) => { if (!e.target.value) return; f.startT = e.target.value; keep(); sync(); });
      $("#etET", body).addEventListener("change", (e) => { if (!e.target.value) return; f.endT = e.target.value; keep(); sync(); });
      $("#etED", body)?.addEventListener("change", (e) => { if (!e.target.value) return; f.endD = e.target.value; dur(); });
      $$("[data-day]", body).forEach((c) => c.addEventListener("click", () => { f.startD = plus(etIsoDay(new Date()), +c.dataset.day); keep(); sync(); haptic(); }));
      $$("[data-p]", body).forEach((c) => c.addEventListener("click", () => { [f.startT, f.endT] = c.dataset.p.split("–"); keep(); sync(); haptic(); }));
      $("#etLoc", body).append(etSuggestField("location", f.location, (v) => (f.location = v), { label: "Ort", placeholder: "z. B. Wetzlar" }));
      $("#etUnit", body).append(etSuggestField("unit", f.unit, (v) => (f.unit = v), { label: "Einsatzmittel", placeholder: "z. B. RTW, KF, F7" }));
      $("#etColl", body).append(etColleagueField(f.colleagues, (l) => (f.colleagues = l)));
      $("#etNote", body).append(etNoteField(f.note, (v) => (f.note = v), "z. B. Besonderheiten, Wetter, Übergabe – keine Patientendaten"));
      if (focusNote) setTimeout(() => { const ta = $("#etNote textarea", body); if (ta) { ta.scrollIntoView({ block: "center" }); ta.focus(); } }, 450);
      $("#etDel", body)?.addEventListener("click", async () => {
        const n = ETB.missionsOf(existing.id).length;
        if (!(await confirmSheet({ title: "Dienst löschen?", message: n ? `Der Dienst und seine ${n} ${n === 1 ? "Einsatz" : "Einsätze"} werden gelöscht.` : "Der Dienst wird gelöscht.", action: "Löschen" }))) return;
        ETB.deleteShift(existing.id); api.close(); toast("Dienst gelöscht");
        setTimeout(() => { const top = vp.lastElementChild; if (top && top._base) popPage(); }, 250);
      });
      dur();
    },
  });
}

function etMissionSheet(shiftId, existing) {
  const isNew = !existing, tips = ETB.load().settings.tips;
  const f = existing ? { ...existing, tags: [...(existing.tags || [])] } : { shiftId, keyword: "", emergency: false, note: "", tipCents: 0, tipMode: "perColleague", tags: [] };
  let next = false;
  openSheet({
    title: isNew ? "Neuer Einsatz" : "Einsatz bearbeiten",
    confirmLabel: "Sichern",
    onConfirm: () => {
      if (!f.keyword.trim()) { toast("Bitte ein Einsatzstichwort angeben"); $(".et-kw input")?.focus(); return false; }
      ETB.saveMission(f); haptic();
      if (isNew && next) setTimeout(() => etMissionSheet(shiftId), 380);
      else toast(isNew ? "Einsatz gespeichert" : "Gespeichert");
    },
    build: (body, api) => {
      body.innerHTML = `<div id="etType"></div>
        <div class="section-header">Einsatzstichwort *</div><div id="etKw" class="et-kw"></div>
        <div class="section-header">Tags</div><div id="etTags"></div>
        <p class="section-footer">Eigene Markierungen, z. B. EVM – in der Auswertung zählbar.</p>
        <div class="section-header">Notiz</div><div id="etMNote"></div>
        ${tips ? `<div class="section-header">Trinkgeld</div>
          <div class="group"><div class="field"><label for="etTip">Betrag €</label><input id="etTip" type="text" inputmode="decimal" placeholder="0,00" value="${f.tipCents ? (f.tipCents / 100).toFixed(2).replace(".", ",") : ""}"></div></div>
          <div id="etTipMode" style="margin-top:.6rem"></div>` : ""}
        ${isNew ? `<button class="btn filled block" id="etNext" style="margin-top:1.5rem">Sichern & nächster Einsatz</button>` : `<button class="btn tinted-red block" id="etMDel" style="margin-top:1.5rem">Einsatz löschen</button>`}`;
      let typeSeg;
      const mkType = () => {
        typeSeg = segmented([["kt", ET_NN], ["em", "Notfall"]], f.emergency ? "em" : "kt", (k) => { f.emergency = k === "em"; haptic(); });
        typeSeg.style.margin = "0"; $("#etType", body).replaceChildren(typeSeg);
      };
      mkType();
      $("#etKw", body).append(etSuggestField("keyword", f.keyword, (v) => (f.keyword = v), {
        label: "Stichwort", placeholder: "z. B. KTW liegend",
        onPick: (x) => { if (x && x.em != null && x.em !== f.emergency) { f.emergency = x.em; mkType(); } },
      }));
      $("#etTags", body).append(etChipField("tag", f.tags, (l) => (f.tags = l), { label: "Tag", placeholder: "z. B. EVM + Enter", empty: "Keine Tags", prefix: "#" }));
      $("#etMNote", body).append(etNoteField(f.note, (v) => (f.note = v), "Denk daran: keine Patientendaten, keine Ortsangaben."));
      if (tips) {
        $("#etTip", body).addEventListener("input", (e) => { let t = e.target.value.replace(/[^\d,.-]/g, ""); if (t.includes(",")) t = t.replace(/\./g, "").replace(",", "."); const v = parseFloat(t); f.tipCents = isNaN(v) ? 0 : Math.round(v * 100); });
        const tm = segmented([["perColleague", "Pro Person"], ["total", "Gesamt fürs Team"]], f.tipMode, (k) => (f.tipMode = k));
        tm.style.margin = "0"; $("#etTipMode", body).append(tm);
      }
      $("#etNext", body)?.addEventListener("click", () => { next = true; if (!f.keyword.trim()) { toast("Bitte ein Einsatzstichwort angeben"); next = false; return; } ETB.saveMission(f); haptic(); api.close(); setTimeout(() => etMissionSheet(shiftId), 380); toast("Gespeichert – nächster Einsatz"); });
      $("#etMDel", body)?.addEventListener("click", async () => {
        if (!(await confirmSheet({ title: "Einsatz löschen?", message: `„${existing.keyword}“ wird gelöscht.`, action: "Löschen" }))) return;
        ETB.deleteMission(existing.id); api.close(); toast("Einsatz gelöscht");
      });
      if (isNew) setTimeout(() => $(".et-kw input", body)?.focus(), 450);
    },
  });
}

/* =====================================================================
   EINSTELLUNGEN DES EINSATZTAGEBUCHS: Backup, Export, Vorschläge
   ===================================================================== */
function etSettingsPage(p) {
  etView(p, () => {
    const d = ETB.load(), s = d.settings;
    p.innerHTML = `<h1 class="large-title">Einsatztagebuch</h1><p class="subtitle">${d.shifts.length} Dienste · ${d.missions.length} Einsätze · nur auf diesem Gerät</p>
      <div class="section-header">Backup</div>
      <div class="group">
        <div class="cell tappable" id="etBS"><div class="grow"><div class="t" style="color:var(--blue)">Backup speichern</div><div class="s">${s.lastBackup ? `Zuletzt: ${new Date(s.lastBackup).toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" })}` : "Noch kein Backup"}</div></div></div>
        <div class="cell tappable" id="etBL"><div class="grow"><div class="t" style="color:var(--blue)">Backup wiederherstellen …</div><div class="s">Aus einer gespeicherten Datei</div></div></div>
        <div class="cell tappable" id="etBC"><div class="grow t" style="color:var(--blue)">Backup in Zwischenablage kopieren</div></div>
        <div class="cell tappable" id="etBP"><div class="grow t" style="color:var(--blue)">Backup aus Zwischenablage einfügen</div></div>
      </div>
      <p class="section-footer">Die Daten liegen nur in dieser App auf diesem Gerät. Speichere regelmäßig ein Backup, z. B. in „Dateien“ oder iCloud Drive – bei einem Gerätewechsel oder gelöschten Website-Daten ist es sonst weg.</p>
      <input type="file" id="etFile" accept=".json,application/json" hidden>
      <div class="section-header">Aus Henri übernehmen</div>
      <div class="group"><div class="cell tappable" id="etHenri"><div class="grow"><div class="t" style="color:var(--blue)">Henri-Export importieren …</div><div class="s">Die ZIP-Datei aus Henri (Einstellungen → Exportieren) oder deren JSON</div></div></div></div>
      <input type="file" id="etHenriFile" accept=".zip,.json,application/zip,application/json" hidden>
      <div class="section-header">Tabelle (CSV)</div>
      <div class="group">
        <div class="cell tappable" id="etCSVIn"><div class="grow"><div class="t" style="color:var(--blue)">Aus CSV importieren …</div><div class="s">z. B. aus Excel, Numbers oder einer anderen App – Spalten werden zugeordnet</div></div></div>
        <div class="cell tappable" id="etCSV"><div class="grow"><div class="t" style="color:var(--blue)">Als Tabelle exportieren (CSV)</div><div class="s">Für Excel oder Numbers – ein Einsatz pro Zeile</div></div></div>
      </div>
      <input type="file" id="etCsvFile" accept=".csv,.txt,text/csv,text/plain" hidden>
      <div class="section-header">Erfassung</div>
      <div class="group">
        <label class="cell switch-cell"><div class="grow"><div class="t">Trinkgeld erfassen</div><div class="s">Feld beim Einsatz und Auswertung in der Statistik</div></div><input type="checkbox" class="ios-switch" id="etTips" ${s.tips ? "checked" : ""}></label>
        <div class="cell tappable" id="etSug"><div class="grow"><div class="t">Vorschläge verwalten</div><div class="s">Stichworte, Orte, Einsatzmittel, Kollegen</div></div><span class="chev">›</span></div>
      </div>
      <div class="group" style="margin-top:1.75rem"><div class="cell tappable" id="etWipe"><div class="grow t" style="color:var(--red)">Alle Einsatzdaten löschen …</div></div></div>
      <p class="section-footer">Das Einsatztagebuch lässt sich unter Einstellungen → Funktionen und Design wieder ausblenden. Deine Einträge bleiben dabei erhalten.</p>`;
    $("#etBS", p).addEventListener("click", etBackupSave);
    $("#etBL", p).addEventListener("click", () => $("#etFile", p).click());
    $("#etFile", p).addEventListener("change", async (e) => { const file = e.target.files[0]; e.target.value = ""; if (file) etBackupRestore(await file.text()); });
    $("#etBC", p).addEventListener("click", async () => {
      const txt = JSON.stringify(etBackupObj());
      try { await navigator.clipboard.writeText(txt); ETB.d.settings.lastBackup = new Date().toISOString(); ETB.save(); toast("Backup kopiert – z. B. in eine Notiz einfügen"); }
      catch { askText({ title: "Backup", value: txt, multiline: true, confirmLabel: "Fertig", footer: "Text markieren und kopieren." }); }
    });
    $("#etBP", p).addEventListener("click", async () => {
      let txt = ""; try { txt = await navigator.clipboard.readText(); } catch {}
      if (!txt) txt = await askText({ title: "Backup einfügen", label: "Backup", multiline: true, placeholder: "Backup-Text hier einfügen", confirmLabel: "Weiter" });
      if (txt) etBackupRestore(txt);
    });
    $("#etCSV", p).addEventListener("click", etExportCSV);
    $("#etHenri", p).addEventListener("click", () => $("#etHenriFile", p).click());
    $("#etHenriFile", p).addEventListener("change", async (e) => {
      const file = e.target.files[0]; e.target.value = ""; if (!file) return;
      try { etHenriImportSheet(await etHenriRead(file), file.name); }
      catch (err) { console.error(err); toast(err.message || "Datei konnte nicht gelesen werden"); }
    });
    $("#etCSVIn", p).addEventListener("click", () => $("#etCsvFile", p).click());
    $("#etCsvFile", p).addEventListener("change", async (e) => { const file = e.target.files[0]; e.target.value = ""; if (file) etCsvImportSheet(await etReadText(file), file.name); });
    $("#etTips", p).addEventListener("change", (e) => { ETB.d.settings.tips = e.target.checked; ETB.save(); });
    $("#etSug", p).addEventListener("click", () => pushPage(etSuggestPage, detailNav("Vorschläge", "Zurück")));
    $("#etWipe", p).addEventListener("click", async () => {
      if (!(await confirmSheet({ title: "Alle Einsatzdaten löschen?", message: `${d.shifts.length} Dienste und ${d.missions.length} Einsätze werden von diesem Gerät gelöscht. Das lässt sich nur mit einem Backup rückgängig machen.`, action: "Alles löschen" }))) return;
      ETB.d = ETB_EMPTY(); ETB.save(); toast("Einsatzdaten gelöscht");
    });
  });
}
const etBackupObj = () => ({ app: "RD Pocket Einsatztagebuch", format: 1, exported: new Date().toISOString(), data: ETB.load() });
async function etSaveFile(name, text, mime) {
  const blob = new Blob([text], { type: mime });
  try {
    const file = new File([blob], name, { type: mime });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); return true; }
  } catch (e) { if (e && e.name === "AbortError") return false; }
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  return true;
}
async function etBackupSave() {
  const name = `RD-Pocket-Einsatztagebuch-${etIsoDay(new Date())}.json`;
  if (await etSaveFile(name, JSON.stringify(etBackupObj(), null, 1), "application/json")) {
    ETB.d.settings.lastBackup = new Date().toISOString(); store.set("etb", ETB.d); etbRefresh(); toast("Backup gespeichert");
  }
}
function etBackupRestore(text) {
  let obj; try { obj = JSON.parse(text); } catch { return toast("Das ist keine gültige Backup-Datei"); }
  if (obj?.app === ALL_APP) return toast("Das ist eine Komplettsicherung – bitte unter Einstellungen → Daten teilen und sichern übernehmen", 4000);
  const raw = obj && obj.data && Array.isArray(obj.data.shifts) ? obj.data : obj && Array.isArray(obj.shifts) ? obj : null;
  if (!raw) return toast("Kein Einsatztagebuch-Backup erkannt");
  const data = etCleanData(raw), dropped = raw.shifts.length - data.shifts.length;
  if (raw.shifts.length && !data.shifts.length) return toast("Das Backup enthält keine gültigen Dienste", 4000);
  const nS = data.shifts.length, nM = (data.missions || []).length;
  openSheet({
    title: "Backup wiederherstellen",
    build: (body, api) => {
      body.innerHTML = `<p class="wc-text" style="margin:.5rem .25rem 1rem">Das Backup enthält <b>${nS} Dienste</b> und <b>${nM} Einsätze</b>${obj.exported && !isNaN(Date.parse(obj.exported)) ? ` (gesichert am ${new Date(obj.exported).toLocaleDateString("de-DE")})` : ""}.${dropped ? ` ${dropped} ${dropped === 1 ? "Dienst ist" : "Dienste sind"} beschädigt und ${dropped === 1 ? "wird" : "werden"} übersprungen.` : ""}</p>
        <button class="btn filled block" id="etMerge">Zusammenführen</button>
        <p class="section-footer" style="margin-bottom:1rem">Fügt fehlende Einträge hinzu, vorhandene bleiben erhalten (bei gleichen Einträgen gilt der neuere).</p>
        <button class="btn tinted-red block" id="etReplace">Alles ersetzen</button>
        <p class="section-footer">Löscht die aktuellen Einsatzdaten auf diesem Gerät und übernimmt das Backup.</p>`;
      $("#etMerge", body).addEventListener("click", () => { etMerge(data); api.close(); toast("Backup zusammengeführt"); });
      $("#etReplace", body).addEventListener("click", async () => {
        if (!(await confirmSheet({ title: "Alles ersetzen?", message: "Die aktuellen Einsatzdaten werden durch das Backup ersetzt.", action: "Ersetzen" }))) return;
        const d = ETB_EMPTY(); Object.assign(d, data); d.sugg = Object.assign({ extra: {}, hidden: {} }, data.sugg || {}); d.settings = Object.assign(ETB_EMPTY().settings, data.settings || {}, { lastBackup: new Date().toISOString() });
        ETB.d = d; ETB.save(); api.close(); toast("Backup wiederhergestellt");
      });
    },
  });
}
/* Fremdes Backup prüfen: nur Einträge mit gültigen Zeiten, jedes Feld im erwarteten Typ
   (Prüf-Helfer impStr, impKeep … stehen in app.js unter IMPORT-PRÜFUNG) */
const ET_DT_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const etValidDT = (v) => typeof v === "string" && ET_DT_RE.test(v) && !isNaN(etDate(v));
function etCleanData(data) {
  const src = impObj(data) ? data : {}, ts = (v) => impStr(v, 40);
  const henri = (x) => ({ ...(x.henri === true ? { henri: true } : {}), ...(x.henriId != null ? { henriId: impStr(x.henriId, 100) } : {}) });
  const shifts = (Array.isArray(src.shifts) ? src.shifts : []).filter(impObj).filter((s) => etValidDT(s.start) && etValidDT(s.end)).map((s) => ({
    ...impKeep(s), id: impStr(s.id, 100) || ETB.uid(), start: s.start, end: s.end, location: impStr(s.location, 200), unit: impStr(s.unit, 200),
    colleagues: impStrList(s.colleagues), note: impStr(s.note, 500), created: ts(s.created), updated: ts(s.updated), ...henri(s),
  }));
  const ids = new Set(shifts.map((s) => s.id));
  const missions = (Array.isArray(src.missions) ? src.missions : []).filter(impObj).filter((m) => ids.has(impStr(m.shiftId, 100))).map((m) => ({
    ...impKeep(m), id: impStr(m.id, 100) || ETB.uid(), shiftId: impStr(m.shiftId, 100), keyword: impStr(m.keyword, 200), emergency: m.emergency === true,
    highlight: m.highlight === true, tags: etCleanTags(impStrList(m.tags, 30)), tipCents: Math.max(0, Math.round(impNum(m.tipCents) || 0)),
    tipMode: m.tipMode === "total" ? "total" : "perColleague", order: impNum(m.order) ?? 0, note: impStr(m.note, 500), created: ts(m.created), updated: ts(m.updated), ...henri(m),
  }));
  const sg = impObj(src.sugg) ? src.sugg : {}, kinds = (o, fn) => Object.fromEntries(Object.entries(impObj(o) ? o : {}).filter(([k]) => /^\w{1,40}$/.test(k)).map(([k, a]) => [k, fn(a)]));
  const sugg = {
    extra: kinds(sg.extra, (a) => (Array.isArray(a) ? a : []).filter(impObj).map((x) => ({ t: impStr(x.t, 200), ...(typeof x.em === "boolean" ? { em: x.em } : {}) })).filter((x) => x.t)),
    hidden: kinds(sg.hidden, (a) => impStrList(a)),
  };
  const st = impObj(src.settings) ? src.settings : {};
  const settings = { tips: st.tips !== false, lastBackup: st.lastBackup ? ts(st.lastBackup) : null, lastChange: st.lastChange ? ts(st.lastChange) : null };
  return { v: 1, shifts, missions, sugg, settings };
}
function etMerge(data) {
  const d = ETB.load();
  const merge = (cur, inc) => { const m = new Map(cur.map((x) => [x.id, x])); (inc || []).forEach((x) => { const o = m.get(x.id); if (!o || (x.updated || "") > (o.updated || "")) m.set(x.id, x); }); return [...m.values()]; };
  d.shifts = merge(d.shifts, data.shifts); d.missions = merge(d.missions, data.missions);
  for (const k of ["extra", "hidden"]) for (const [kind, arr] of Object.entries((data.sugg || {})[k] || {})) {
    const cur = d.sugg[k][kind] || []; d.sugg[k][kind] = k === "hidden" ? [...new Set([...cur, ...arr])] : [...cur, ...arr.filter((x) => !cur.some((c) => c.t === x.t))];
  }
  ETB.save();
}
function etExportCSV() {
  // Felder, die mit = + - @ beginnen, würden Excel/Numbers als Formel ausführen → mit ' entschärfen (Zahlen wie -5 bleiben)
  const d = ETB.load(), q = (v) => { let x = String(v ?? ""); if (/^[=+\-@\t\r]/.test(x) && !/^-?\d+([.,]\d+)?$/.test(x)) x = "'" + x; return `"${x.replace(/"/g, '""')}"`; };
  const rows = [["Dienstbeginn", "Dienstende", "Dauer (h)", "Ort", "Einsatzmittel", "Kollegen", "Stichwort", "Art", "Tags", "Gemerkt", "Trinkgeld (€)", "Trinkgeld-Art", "Notiz Einsatz", "Notiz Dienst"]];
  [...d.shifts].sort((a, c) => a.start.localeCompare(c.start)).forEach((s) => {
    const ms = ETB.missionsOf(s.id), base = [s.start.replace("T", " "), s.end.replace("T", " "), etNum(etHours(s), 2), s.location, s.unit, (s.colleagues || []).join(", ")];
    if (!ms.length) rows.push([...base, "", "", "", "", "", "", "", s.note]);
    ms.forEach((m) => rows.push([...base, m.keyword, m.emergency ? "Notfall" : ET_NN, (m.tags || []).join(", "), m.highlight ? "ja" : "", m.tipCents ? (m.tipCents / 100).toFixed(2).replace(".", ",") : "", m.tipCents ? (m.tipMode === "total" ? "gesamt" : "pro Person") : "", m.note, s.note]));
  });
  etSaveFile(`RD-Pocket-Einsaetze-${etIsoDay(new Date())}.csv`, "\ufeff" + rows.map((r) => r.map(q).join(";")).join("\r\n"), "text/csv");
}

/* =====================================================================
   CSV-IMPORT – beliebige Tabellen, Spalten werden erkannt und zugeordnet
   Eine Zeile = ein Einsatz (oder ein Dienst ohne Einsatz). Zeilen mit gleichem
   Beginn/Ende/Ort/Einsatzmittel werden zu einem Dienst zusammengefasst.
   ===================================================================== */
async function etReadText(file) {
  const buf = await file.arrayBuffer();
  let txt = new TextDecoder("utf-8").decode(buf);
  if (txt.includes("\ufffd")) txt = new TextDecoder("windows-1252").decode(buf); // Excel speichert oft ANSI
  return txt.replace(/^\ufeff/, "");
}
function etParseCsv(text) {
  const first = text.split(/\r?\n/).find((l) => l.trim()) || "";
  const delim = [";", ",", "\t"].map((d) => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; continue; }
    if (c === '"') q = true;
    else if (c === delim) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.map((r) => r.map((x) => x.trim())).filter((r) => r.some(Boolean));
}
/* Zielfelder und erkannte Spaltennamen (klein, ohne Sonderzeichen) */
const ET_CSV_FIELDS = [
  ["start", "Dienstbeginn (Datum + Uhrzeit)", ["dienstbeginn", "beginn", "start", "startat", "von", "shiftstart", "begin"]],
  ["end", "Dienstende (Datum + Uhrzeit)", ["dienstende", "ende", "end", "endat", "bis", "shiftend"]],
  ["date", "Datum (falls Uhrzeit getrennt)", ["datum", "date", "tag", "dienstdatum"]],
  ["location", "Ort / Wache", ["ort", "standort", "wache", "location", "place"]],
  ["unit", "Einsatzmittel / Fahrzeug", ["einsatzmittel", "fahrzeug", "unit", "vehicle", "rufname", "schicht", "funkrufname"]],
  ["colleagues", "Kollegen", ["kollegen", "kollege", "kolleginnen", "colleagues", "colleague", "team", "besatzung", "partner"]],
  ["keyword", "Einsatzstichwort", ["stichwort", "einsatzstichwort", "keyword", "einsatz", "mission", "einsatzart"]],
  ["emergency", "Art (Notfall / regulär)", ["art", "typ", "type", "notfall", "emergency", "isemergency", "blaulicht"]],
  ["tags", "Tags", ["tags", "tag", "markierung", "markierungen", "labels", "label"]],
  ["highlight", "Gemerkt / Highlight", ["highlight", "gemerkt", "favorit", "stern", "ishighlight", "highlighted"]],
  ["tip", "Trinkgeld (€)", ["trinkgeld", "trinkgeldeur", "tip", "tips", "tipamount"]],
  ["tipMode", "Trinkgeld-Art", ["trinkgeldart", "tipmode"]],
  ["note", "Notiz Einsatz", ["notizeinsatz", "notiz", "note", "bemerkung", "missionnote"]],
  ["shiftNote", "Notiz Dienst", ["notizdienst", "dienstnotiz", "shiftnote"]],
];
const etKey = (s) => String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss").replace(/[^a-z0-9]/g, "");
function etGuessMap(head) {
  const keys = head.map(etKey), used = new Set(), map = {};
  for (const [f, , names] of ET_CSV_FIELDS) {
    let i = keys.findIndex((k, j) => !used.has(j) && names.includes(k));
    if (i < 0) i = keys.findIndex((k, j) => !used.has(j) && names.some((n) => n.length > 3 && k.startsWith(n)));
    if (i >= 0) { map[f] = i; used.add(i); }
  }
  return map;
}
/* Datum/Uhrzeit in „YYYY-MM-DDTHH:MM“ – versteht 2026-11-29 18:00, 29.11.2026 18:00, 29.11.26, ISO mit Z */
function etParseDT(s, fallbackDate) {
  s = String(s || "").trim(); if (!s) return null;
  if (/T\d|Z$|[+-]\d\d:\d\d$/.test(s) && !isNaN(Date.parse(s)) && /\d{4}-\d\d-\d\d/.test(s)) {
    const d = new Date(s); if (/Z$|[+-]\d\d:\d\d$/.test(s)) return `${etIsoDay(d)}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  }
  let m, date = null, time = null;
  if ((m = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/))) date = [m[1], m[2], m[3]];
  else if ((m = s.match(/(\d{1,2})\.(\d{1,2})\.(\d{2,4})/))) date = [m[3].length === 2 ? "20" + m[3] : m[3], m[2], m[1]];
  else if ((m = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/))) date = [m[3], m[1], m[2]];
  const rest = m ? s.replace(m[0], "") : s;
  const t = rest.match(/(\d{1,2})[:.](\d{2})/);
  if (t) time = [t[1], t[2]];
  if (!date && fallbackDate) date = fallbackDate.split("-");
  if (!date) return null;
  const [y, mo, d] = date.map(Number);
  if (!y || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const [H, M] = time ? time.map(Number) : [0, 0];
  if (H > 23 || M > 59) return null;
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}T${String(H).padStart(2, "0")}:${String(M).padStart(2, "0")}`;
}
const etTruthy = (v) => /^(ja|j|yes|y|true|wahr|1|x|✓|★|notfall|nf|blaulicht|emergency)$/i.test(String(v).trim());
/* Zeilen → Dienste/Einsätze (noch nicht gespeichert) */
function etCsvBuild(rows, map) {
  const get = (r, f) => (map[f] != null ? r[map[f]] ?? "" : "");
  const shifts = new Map(), missions = [], skipped = [];
  rows.forEach((r, idx) => {
    const dateOnly = get(r, "date") ? etParseDT(get(r, "date"))?.slice(0, 10) : null;
    let start = etParseDT(get(r, "start"), dateOnly), end = etParseDT(get(r, "end"), dateOnly || start?.slice(0, 10));
    if (!start) { skipped.push(idx + 2); return; }
    const endGuessed = !end;
    if (!end) { const d = etDate(start); d.setHours(d.getHours() + 12); end = `${etIsoDay(d)}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; }
    if (etDate(end) <= etDate(start)) { const d = etDate(end); d.setDate(d.getDate() + 1); end = `${etIsoDay(d)}T${end.slice(11)}`; } // über Mitternacht
    const location = get(r, "location"), unit = get(r, "unit");
    const key = [start, end, location, unit].join("|");
    if (!shifts.has(key)) shifts.set(key, { start, end, endGuessed, location, unit, colleagues: get(r, "colleagues").split(/[,;|/]|\s+und\s+|\s*&\s*/).map((x) => x.trim()).filter(Boolean), note: get(r, "shiftNote") });
    const kw = get(r, "keyword");
    if (kw) {
      const tipRaw = get(r, "tip").replace(/[^\d,.-]/g, ""), tip = tipRaw ? Math.round(parseFloat(tipRaw.replace(/\.(?=\d{3}\b)/g, "").replace(",", ".")) * 100) || 0 : 0;
      const artRaw = get(r, "emergency"), emergency = /^(kt|krankentransport|ktw|kein\s*notfall|kein\s*nf|nicht[\s-]*notfall|regul(ä|ae)r|normal|nein|no|false|0)$/i.test(artRaw.trim()) ? false : etTruthy(artRaw);
      missions.push({ key, keyword: kw, emergency, emergencyUnknown: !artRaw.trim(), tags: etCleanTags(get(r, "tags").split(/[,;|]/).map((x) => x.replace(/^\s*#/, ""))), highlight: etTruthy(get(r, "highlight")), tipCents: tip, tipMode: /gesamt|total/i.test(get(r, "tipMode")) ? "total" : "perColleague", note: get(r, "note") });
    }
  });
  return { shifts, missions, skipped };
}
/* CSV-Ergebnis in Einträge mit IDs umwandeln */
function etCsvEntries(b) {
  const now = new Date().toISOString(), ids = new Map([...b.shifts.keys()].map((k) => [k, ETB.uid()]));
  return {
    shifts: [...b.shifts].map(([k, s]) => ({ ...s, note: (s.note || "").slice(0, 500), id: ids.get(k), created: now, updated: now })),
    missions: b.missions.map(({ key, ...m }) => ({ ...m, note: (m.note || "").slice(0, 500), shiftId: ids.get(key), id: ETB.uid(), created: now, updated: now })),
  };
}
function etCsvImportSheet(text, name) {
  const all = etParseCsv(text);
  if (all.length < 2) return toast("Die Datei enthält keine Tabelle mit Kopfzeile und Daten");
  const head = all[0], rows = all.slice(1), map = etGuessMap(head);
  let update = false;
  openSheet({
    title: "CSV importieren", confirmLabel: "Importieren",
    onConfirm: () => {
      const b = etCsvBuild(rows, map);
      if (!b.shifts.size) { toast("Keine Zeile mit gültigem Dienstbeginn gefunden"); return false; }
      const inc = etCsvEntries(b), plan = etImportPlan(inc);
      etImportApply(plan, inc, update); toast(etPlanToast(plan, update));
    },
    build: (body) => {
      const draw = () => {
        const b = etCsvBuild(rows, map), plan = etImportPlan(etCsvEntries(b)), known = plan.shiftOf.size;
        const sample = rows[0] || [];
        body.innerHTML = `<p class="section-footer" style="margin:.25rem .25rem .75rem">${esc(name)} · ${rows.length} Zeilen · ${head.length} Spalten</p>
          <div class="et-csv-sum ${b.shifts.size ? "" : "bad"}"><b>${b.shifts.size}</b> Dienste · <b>${b.missions.length}</b> Einsätze${b.skipped.length ? ` · <span>${b.skipped.length} Zeilen ohne erkennbaren Beginn werden übersprungen</span>` : ""}</div>
          ${known ? `<div class="group kv" style="margin-top:.75rem">${etPlanRows(plan)}</div>
          <div class="section-header">Schon vorhandene Einträge</div>
          <div class="chips"><button class="chip ${update ? "" : "sel"}" data-upd="0">Nicht anfassen</button><button class="chip ${update ? "sel" : ""}" data-upd="1">Aktualisieren</button></div>
          <p class="section-footer">${ET_UPDATE_HINT}</p>` : ""}
          <div class="section-header">Spalten zuordnen</div>
          <div class="group">${ET_CSV_FIELDS.map(([f, label]) => `<div class="field et-map"><label>${esc(label)}</label><select data-f="${f}"><option value="">– nicht vorhanden –</option>${head.map((hd, i) => `<option value="${i}" ${map[f] === i ? "selected" : ""}>${esc(hd || `Spalte ${i + 1}`)}</option>`).join("")}</select></div>`).join("")}</div>
          <p class="section-footer">Pflicht ist nur der Dienstbeginn. Zeilen mit gleichem Beginn, Ende, Ort und Einsatzmittel werden zu einem Dienst zusammengefasst. Vorhandene Dienste werden am Beginn erkannt und nicht doppelt angelegt. Fehlt das Ende, werden 12 h angenommen.</p>
          ${sample.length ? `<div class="section-header">Erste Zeile</div><div class="group">${head.map((hd, i) => `<div class="cell"><span class="grow s" style="margin:0">${esc(hd || `Spalte ${i + 1}`)}</span><span class="val et-csv-val">${esc(sample[i] || "–")}</span></div>`).join("")}</div>` : ""}`;
        $$("[data-upd]", body).forEach((c) => c.addEventListener("click", () => { update = c.dataset.upd === "1"; haptic(); draw(); }));
        $$("[data-f]", body).forEach((s) => s.addEventListener("change", () => { const v = s.value; if (v === "") delete map[s.dataset.f]; else map[s.dataset.f] = +v; draw(); }));
      };
      draw();
    },
  });
}
/* =====================================================================
   IMPORT-ABGLEICH (CSV und Henri): neue Einträge finden, vorhandene erkennen
   etImportPlan ändert nichts, erst etImportApply speichert. Leere Angaben im Import
   überschreiben nie etwas; Tags und „Gemerkt“ gehen nie verloren.
   ===================================================================== */
function etImportPlan(inc) {
  const d = ETB.load(), usedS = new Set(), usedM = new Set(), shiftOf = new Map(), missionOf = new Map();
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  // Jede Regel erst für alle Einträge anwenden, damit eine lockere Regel keinem genauen Treffer den Eintrag wegnimmt
  const match = (list, pool, used, out, rules) => rules.forEach((key) => {
    const idx = new Map();
    pool.forEach((x) => { if (used.has(x)) return; [].concat(key(x)).forEach((k) => { if (k) (idx.get(k) || idx.set(k, []).get(k)).push(x); }); });
    list.forEach((x) => {
      if (out.has(x)) return;
      const ex = [].concat(key(x, true)).flatMap((k) => (k && idx.get(k)) || []).find((y) => !used.has(y));
      if (ex) { out.set(x, ex); used.add(ex); }
    });
  });
  const ids = (x) => [x.id, x.henriId];
  match(inc.shifts, d.shifts, usedS, shiftOf, [ids, (s) => [s.start, s.end, s.location || "", s.unit || ""].join("|"), (s) => s.start]);
  const incShift = new Map(inc.shifts.map((s) => [s.id, s]));
  const sid = (m, isInc) => (isInc ? shiftOf.get(incShift.get(m.shiftId))?.id : m.shiftId);
  const inShift = (f) => (m, isInc) => { const k = sid(m, isInc); return k ? k + "#" + f(m).join("|") : ""; };
  match(inc.missions, d.missions, usedM, missionOf, [ids,
    inShift((m) => [m.keyword, !!m.emergency, m.note || "", m.tipCents || 0]), inShift((m) => [m.keyword, !!m.emergency]), inShift((m) => [m.keyword])]);

  const diff = (ex, next) => { const p = {}; Object.entries(next).forEach(([k, v]) => { if (v !== undefined && v !== "" && !same(v, ex[k] ?? (Array.isArray(v) ? [] : typeof v === "boolean" ? false : ""))) p[k] = v; }); return p; };
  const plan = { newShifts: [], newMissions: [], updShifts: [], updMissions: [], links: [], shiftOf, sameShifts: 0, sameMissions: 0 };
  const link = (x, ex) => { if (x.henri && x.id !== ex.id && x.id !== ex.henriId) plan.links.push([ex, x.id]); };
  inc.shifts.forEach((s) => {
    const ex = shiftOf.get(s); if (!ex) return plan.newShifts.push(s);
    link(s, ex);
    const p = diff(ex, { start: s.start, end: s.endGuessed || s.end === s.start ? undefined : s.end, location: s.location, unit: s.unit, note: s.note, colleagues: s.colleagues.length ? s.colleagues : undefined });
    Object.keys(p).length ? plan.updShifts.push([ex, p]) : plan.sameShifts++;
  });
  inc.missions.forEach((m) => {
    const ex = missionOf.get(m); if (!ex) return plan.newMissions.push(m);
    link(m, ex);
    const p = diff(ex, { keyword: m.keyword === "Ohne Stichwort" ? undefined : m.keyword, emergency: m.emergencyUnknown ? undefined : m.emergency, note: m.note, highlight: m.highlight || undefined,
      tags: m.tags?.length ? etCleanTags([...(ex.tags || []), ...m.tags]) : undefined, tipCents: m.tipCents || undefined });
    if (p.tipCents) p.tipMode = m.tipMode;
    Object.keys(p).length ? plan.updMissions.push([ex, p]) : plan.sameMissions++;
  });
  return plan;
}
function etImportApply(plan, inc, update) {
  const d = ETB.load(), now = new Date().toISOString();
  plan.links.forEach(([ex, id]) => { ex.henriId = id; });
  if (update) [...plan.updShifts, ...plan.updMissions].forEach(([ex, p]) => Object.assign(ex, p, { updated: now }));
  plan.newShifts.forEach((s) => { const { endGuessed, ...rest } = s; d.shifts.push(rest); });
  const incShift = new Map(inc.shifts.map((s) => [s.id, s])), next = new Map();
  plan.newMissions.forEach((m) => {
    const { emergencyUnknown, ...rest } = m, shiftId = plan.shiftOf.get(incShift.get(m.shiftId))?.id || m.shiftId;
    const order = next.get(shiftId) ?? d.missions.reduce((a, x) => (x.shiftId === shiftId ? Math.max(a, (x.order ?? 0) + 1) : a), 0);
    next.set(shiftId, order + 1);
    d.missions.push({ ...rest, shiftId, order });
  });
  ETB.save();
}
const etCount = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const etPlanRows = (p) => `<div class="cell"><span class="grow t">Neu</span><span class="val">${etCount(p.newShifts.length, "Dienst", "Dienste")} · ${etCount(p.newMissions.length, "Einsatz", "Einsätze")}</span></div>
  <div class="cell"><span class="grow t">Vorhanden, geändert</span><span class="val">${etCount(p.updShifts.length, "Dienst", "Dienste")} · ${etCount(p.updMissions.length, "Einsatz", "Einsätze")}</span></div>
  <div class="cell"><span class="grow t">Vorhanden, gleich</span><span class="val">${etCount(p.sameShifts, "Dienst", "Dienste")} · ${etCount(p.sameMissions, "Einsatz", "Einsätze")}</span></div>`;
const etPlanToast = (p, update) => {
  const add = p.newShifts.length + p.newMissions.length, upd = update ? p.updShifts.length + p.updMissions.length : 0;
  return !add && !upd ? "Nichts Neues – alles ist schon da" : [add && `${etCount(p.newShifts.length, "Dienst", "Dienste")} und ${etCount(p.newMissions.length, "Einsatz", "Einsätze")} neu`, upd && `${etCount(upd, "Eintrag", "Einträge")} aktualisiert`].filter(Boolean).join(", ");
};
const ET_UPDATE_HINT = "„Aktualisieren“ übernimmt abweichende Angaben aus der Datei, auch wenn du sie hier von Hand geändert hast. Leere Felder überschreiben nichts, Tags und „Gemerkt“ bleiben erhalten.";

/* =====================================================================
   HENRI-IMPORT – ZIP (shifts.csv, missions.csv, profile.csv) oder JSON
   Henri speichert Zeiten in UTC („Tue Nov 04 2025 05:00:00 GMT+0000 …“),
   Kollegen mit „;“ getrennt, Trinkgeld als Dezimalzahl pro Einsatz.
   ===================================================================== */
/* ZIP lesen ohne Bibliothek: Zentralverzeichnis + DecompressionStream("deflate-raw") */
async function etUnzip(buf) {
  const v = new DataView(buf), u8 = new Uint8Array(buf);
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--) if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error("Keine gültige ZIP-Datei");
  const n = v.getUint16(eocd + 10, true); let p = v.getUint32(eocd + 16, true);
  const files = {};
  for (let k = 0; k < n; k++) {
    if (v.getUint32(p, true) !== 0x02014b50) break;
    const method = v.getUint16(p + 10, true), csize = v.getUint32(p + 20, true);
    const nlen = v.getUint16(p + 28, true), xlen = v.getUint16(p + 30, true), clen = v.getUint16(p + 32, true), off = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nlen));
    p += 46 + nlen + xlen + clen;
    const lstart = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true);
    const data = u8.subarray(lstart, lstart + csize);
    let out;
    if (method === 0) out = data;
    else if (method === 8) {
      if (typeof DecompressionStream === "undefined") throw new Error("Dieses Gerät kann ZIP nicht entpacken – bitte iOS aktualisieren oder JSON verwenden");
      out = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
    } else continue;
    files[name.split("/").pop()] = new TextDecoder("utf-8").decode(out).replace(/^﻿/, "");
  }
  return files;
}
/* Henri-Zeit → lokale Wandzeit „YYYY-MM-DDTHH:MM“ (auf Minuten gerundet) */
const ET_MON = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
function etFromHenriTime(s) {
  s = String(s ?? "").trim(); if (!s) return null;
  let ms = null;
  const m = s.match(/^\w{3} (\w{3}) (\d{1,2}) (\d{4}) (\d{2}):(\d{2}):(\d{2}) GMT([+-])(\d{2})(\d{2})/);
  if (m && m[1] in ET_MON) ms = Date.UTC(+m[3], ET_MON[m[1]], +m[2], +m[4], +m[5], +m[6]) - (m[7] === "+" ? 1 : -1) * (+m[8] * 60 + +m[9]) * 6e4;
  else if (/^\d+$/.test(s)) ms = +s < 1e12 ? +s * 1000 : +s;                 // Unix-Zeit
  else { const t = Date.parse(s); if (!isNaN(t)) ms = t; }
  if (ms == null) return null;
  const d = new Date(Math.round(ms / 6e4) * 6e4);
  return `${etIsoDay(d)}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
const etBool = (x) => x === true || /^(true|1|ja|yes)$/i.test(String(x ?? "").trim());
const etCents = (x) => { const n = parseFloat(String(x ?? "").replace(",", ".")); return isNaN(n) ? 0 : Math.round(n * 100); };
function etCsvObjects(text) {
  const rows = etParseCsv(text); if (!rows.length) return [];
  const head = rows[0];
  return rows.slice(1).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])));
}
/* Henri-Daten (aus CSV oder JSON) → Einsatztagebuch-Format */
function etFromHenri(shiftsRaw, missionsRaw) {
  const skipped = [];
  const shifts = shiftsRaw.map((s) => {
    const start = etFromHenriTime(s.startTime ?? s.start ?? s.startAt);
    let end = etFromHenriTime(s.endTime ?? s.end ?? s.endAt);
    if (!start) { skipped.push(s); return null; }
    if (!end || etDate(end) < etDate(start)) end = start; // fehlerhaftes Ende: übernehmen mit 0 h, damit die Einsätze nicht verloren gehen
    const crew = Array.isArray(s.crew) ? s.crew : String(s.crew ?? s.colleagues ?? "").split(";");
    return { id: String(s.shiftId ?? s.id), start, end, location: String(s.location ?? "").trim(), unit: String(s.resource ?? s.unit ?? "").trim(),
      colleagues: crew.map((c) => (typeof c === "string" ? c : c?.name ?? "")).map((c) => c.trim()).filter(Boolean), note: String(s.note ?? "").slice(0, 500),
      created: new Date().toISOString(), updated: new Date().toISOString(), henri: true };
  }).filter(Boolean);
  const ids = new Set(shifts.map((s) => s.id));
  const byShift = {};
  const missions = missionsRaw.filter((m) => ids.has(String(m.shiftId))).map((m) => ({
    id: String(m.missionId ?? m.id), shiftId: String(m.shiftId), keyword: String(m.title ?? m.keyword ?? "").trim() || "Ohne Stichwort",
    emergency: etBool(m.emergency), highlight: etBool(m.highlighted ?? m.highlight), note: String(m.note ?? "").slice(0, 500),
    tipCents: etCents(m.tip), tipMode: "perColleague", henri: true, created: etFromHenriTime(m.creation) ? new Date(Date.parse(m.creation) || Date.now()).toISOString() : new Date().toISOString(),
    updated: new Date().toISOString(),
  })).sort((a, b) => a.created.localeCompare(b.created));
  missions.forEach((m) => { m.order = byShift[m.shiftId] = (byShift[m.shiftId] ?? -1) + 1; });
  return { shifts, missions, skipped: skipped.length, orphans: missionsRaw.length - missions.length };
}
async function etHenriRead(file) {
  const buf = await file.arrayBuffer(), u8 = new Uint8Array(buf);
  if (u8[0] === 0x50 && u8[1] === 0x4b) { // „PK“ = ZIP
    const files = await etUnzip(buf);
    const f = (n) => Object.entries(files).find(([k]) => k.toLowerCase() === n)?.[1];
    if (f("shifts.csv") != null) return etFromHenri(etCsvObjects(f("shifts.csv")), etCsvObjects(f("missions.csv") || ""));
    const json = Object.entries(files).find(([k]) => k.toLowerCase().endsWith(".json"));
    if (json) return etHenriJson(json[1]);
    throw new Error("In der ZIP fehlt shifts.csv – ist das ein Henri-Export?");
  }
  return etHenriJson(new TextDecoder().decode(u8).replace(/^﻿/, ""));
}
/* JSON: { shifts:[…], missions:[…] } oder Dienste mit eingebetteten missions */
function etHenriJson(text) {
  let o; try { o = JSON.parse(text); } catch { throw new Error("Die Datei ist weder ZIP noch gültiges JSON"); }
  if (o && o.app === "RD Pocket Einsatztagebuch") throw new Error("Das ist ein RD-Pocket-Backup – bitte „Backup wiederherstellen“ nutzen");
  const root = o?.data ?? o;
  const shiftsRaw = Array.isArray(root) ? root : root.shifts ?? root.Shifts ?? [];
  let missionsRaw = root.missions ?? root.Missions ?? [];
  shiftsRaw.forEach((s) => (s.missions || []).forEach((m) => missionsRaw.push({ ...m, shiftId: m.shiftId ?? s.shiftId ?? s.id })));
  if (!shiftsRaw.length) throw new Error("Keine Henri-Dienste im JSON gefunden");
  return etFromHenri(shiftsRaw, missionsRaw);
}
function etHenriImportSheet(h, name) {
  if (!h.shifts.length) return toast("Keine Dienste im Export gefunden");
  const sorted = [...h.shifts].sort((a, b) => a.start.localeCompare(b.start));
  const em = h.missions.filter((m) => m.emergency).length, hl = h.missions.filter((m) => m.highlight).length;
  const tip = h.missions.reduce((a, m) => a + m.tipCents, 0), d = ETB.load();
  const plan = etImportPlan(h), known = plan.shiftOf.size, changes = plan.updShifts.length + plan.updMissions.length, fresh = plan.newShifts.length + plan.newMissions.length;
  const zero = h.shifts.filter((s) => s.start === s.end);
  openSheet({
    title: "Henri-Export",
    build: (body, api) => {
      body.innerHTML = `<p class="section-footer" style="margin:.25rem .25rem .75rem">${esc(name)}</p>
        <div class="et-csv-sum"><b>${h.shifts.length}</b> Dienste · <b>${h.missions.length}</b> Einsätze</div>
        <div class="group kv" style="margin-top:.75rem">
          <div class="cell"><span class="grow t">Zeitraum</span><span class="val">${etDay(sorted[0].start)} – ${etDay(sorted[sorted.length - 1].start)}</span></div>
          <div class="cell"><span class="grow t">Notfälle</span><span class="val">${em}</span></div>
          <div class="cell"><span class="grow t">Gemerkt (Highlights)</span><span class="val">${hl}</span></div>
          <div class="cell"><span class="grow t">Trinkgeld</span><span class="val">${etEuro(tip)}</span></div>
          ${known ? etPlanRows(plan) : ""}
          ${h.skipped ? `<div class="cell"><span class="grow t">Übersprungen (ohne gültige Zeit)</span><span class="val">${h.skipped}</span></div>` : ""}
          ${zero.length ? `<div class="cell"><span class="grow t">Ohne Dauer (Beginn = Ende)</span><span class="val">${zero.length} · ${zero.map((s) => etDay(s.start)).join(", ")}</span></div>` : ""}
        </div>
        <p class="section-footer">Zeiten werden von UTC in deine Ortszeit umgerechnet. Vorhandene Dienste werden erkannt und nicht doppelt angelegt.</p>
        ${fresh || !changes ? `<button class="btn filled block" id="etHM" style="margin-top:1rem" ${fresh ? "" : "disabled"}>${!known ? "Importieren" : fresh ? "Nur Neues hinzufügen" : "Alles schon vorhanden"}</button>
        <p class="section-footer" style="margin-bottom:1rem">${known ? "Vorhandene Einträge werden nicht angefasst." : "Fügt die Henri-Daten zu deinen vorhandenen Einträgen hinzu."}${known && fresh ? " Hier gelöschte Einträge kommen wieder, wenn sie in Henri noch stehen." : ""}</p>` : ""}
        ${changes ? `<button class="btn ${fresh ? "" : "filled "}block" id="etHU" style="margin-top:1rem">${fresh ? "Neues hinzufügen und Vorhandenes aktualisieren" : "Vorhandenes aktualisieren"}</button>
        <p class="section-footer" style="margin-bottom:1rem">${ET_UPDATE_HINT}</p>` : ""}
        ${d.shifts.length ? `<button class="btn tinted-red block" id="etHR">Vorhandene Einträge ersetzen</button>
        <p class="section-footer">Löscht zuerst alle ${d.shifts.length} Dienste auf diesem Gerät.</p>` : ""}`;
      const done = (msg) => { api.close(); toast(msg); etUi.seg = "home"; };
      const run = (update) => { etImportApply(plan, h, update); done(etPlanToast(plan, update)); };
      $("#etHM", body)?.addEventListener("click", () => run(false));
      $("#etHU", body)?.addEventListener("click", () => run(true));
      $("#etHR", body)?.addEventListener("click", async () => {
        if (!(await confirmSheet({ title: "Einträge ersetzen?", message: `Alle ${d.shifts.length} vorhandenen Dienste werden gelöscht und durch den Henri-Export ersetzt.`, action: "Ersetzen" }))) return;
        const keep = ETB.load().settings; ETB.d = ETB_EMPTY(); ETB.d.settings = keep; ETB.d.shifts = h.shifts; ETB.d.missions = h.missions; ETB.save(); done(`${h.shifts.length} Dienste und ${h.missions.length} Einsätze aus Henri übernommen`);
      });
    },
  });
}

/* Vorschläge verwalten */
function etSuggestPage(p) {
  let kind = "keyword";
  const KINDS = [["keyword", "Stichworte"], ["location", "Orte"], ["unit", "Fahrzeuge"], ["colleague", "Kollegen"], ["tag", "Tags"]];
  p.innerHTML = `<h1 class="large-title">Vorschläge</h1><p class="subtitle">Werden beim Tippen angeboten, sortiert nach Häufigkeit</p>`;
  const body = h(`<div></div>`);
  p.append(segmented(KINDS, kind, (k) => { kind = k; q = ""; swapBody(body, draw); }), body);
  let q = "";
  const draw = () => {
    const items = ETB.suggestions(kind).filter((x) => !q || x.t.toLowerCase().includes(q.toLowerCase()));
    body.innerHTML = `<div class="group"><div class="field"><input id="etSq" type="search" placeholder="Suchen oder neu hinzufügen" value="${esc(q)}" style="text-align:left" autocomplete="off"><button class="linkbtn" id="etSqAdd" style="margin:0;white-space:nowrap">Hinzufügen</button></div></div>
      <div class="group" style="margin-top:.75rem">${items.length ? items.map((x) => `<div class="cell">${kind === "keyword" ? (x.em ? EI.em : EI.kt) : ""}<span class="grow t">${esc(x.t)}</span><span class="val">${x.n}×</span><button class="et-del" data-del="${esc(x.t)}" aria-label="${esc(x.t)} entfernen">−</button></div>`).join("") : `<div class="cell"><span class="grow s">Keine Einträge</span></div>`}</div>
      <p class="section-footer">Entfernen blendet den Vorschlag aus – deine Einsätze bleiben unverändert.</p>`;
    const inp = $("#etSq", body);
    inp.addEventListener("input", (e) => { q = e.target.value; const pos = inp.selectionStart; draw(); const n = $("#etSq", body); n.focus(); n.setSelectionRange(pos, pos); });
    $("#etSqAdd", body).addEventListener("click", () => { if (!q.trim()) return toast("Erst einen Text eingeben"); ETB.addSuggestion(kind, q, kind === "keyword" ? false : undefined); q = ""; draw(); toast("Hinzugefügt"); });
    $$("[data-del]", body).forEach((b) => b.addEventListener("click", () => { ETB.hideSuggestion(kind, b.dataset.del); draw(); }));
  };
  draw();
}
