"use strict";

/* =====================================================================
   Helpers
   ===================================================================== */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const h = (html) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const STORE_PREFIX = "rdpt_"; // Testseite: rdpt_, echte App: rdp_
const store = {
  get(k, d) { try { const v = localStorage.getItem(STORE_PREFIX + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) {
    try { localStorage.setItem(STORE_PREFIX + k, JSON.stringify(v)); return true; }
    catch { // meist: Speicher voll – nicht still verschlucken
      if (Date.now() - (store._warned || 0) > 5000) { store._warned = Date.now(); setTimeout(() => toast("Speichern fehlgeschlagen – Gerätespeicher voll?"), 0); }
      return false;
    }
  },
};
/* Umzug: die App läuft unter rd-pocket.de; die GitHub-Adresse bleibt vorerst erreichbar und führt durch den Umzug */
const NEW_URL = "https://rd-pocket.de/test/"; // echte App: https://rd-pocket.de/
const ON_OLD_HOST = /\.github\.io$/.test(location.hostname);
const ON_NEW_HOST = location.hostname === "rd-pocket.de";
const isStandalone = () => !!navigator.standalone || matchMedia("(display-mode: standalone)").matches;
const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

function toast(msg, ms = 1700) {
  const t = $("#toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("show"), ms);
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast("Kopiert: " + text); }
  catch { askText({ title: "Kopieren", value: text, multiline: true, confirmLabel: "Fertig", footer: "Text markieren und kopieren." }); }
}
/* Haptik: iOS 18+ löst beim Umschalten eines <input switch> ein Feedback aus. */
function haptic() { if (isIOS) try { $("#hapticLabel").click(); } catch {} }

const ICON = {
  call: '<svg viewBox="0 0 24 24"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/></svg>',
  nav: '<svg viewBox="0 0 24 24"><path d="M3 11l19-9-9 19-2-8-8-2z"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  back: '<svg viewBox="0 0 24 24" style="width:1.5rem;height:1.5rem;stroke-width:2.6"><path d="M15 18l-6-6 6-6"/></svg>',
};

/* =====================================================================
   Motion: Federn, Impuls-Projektion, Rubber-Banding (nach Apple, WWDC 2018)
   ===================================================================== */
function spring({ from, to, velocity = 0, damping = 1, response = 0.35, onUpdate, onDone }) {
  if (reducedMotion()) { onUpdate(to); onDone && onDone(); return { stop() {}, get x() { return to; }, v: 0, done: true }; }
  const k = (2 * Math.PI / response) ** 2, c = (4 * Math.PI * damping) / response;
  let x = from, v = velocity, last = performance.now(), id = 0, done = false;
  const step = (now) => {
    // echte Zeit (max. 0,5 s je Frame) in festen 4-ms-Schritten → stabil und pünktlich, auch bei langsamen Frames
    const dt = Math.min(0.5, Math.max(0, (now - last) / 1000)); last = now;
    const n = Math.max(1, Math.ceil(dt / 0.004)), hs = dt / n;
    for (let i = 0; i < n; i++) { const a = -k * (x - to) - c * v; v += a * hs; x += v * hs; }
    if (Math.abs(x - to) < 0.25 && Math.abs(v) < 2) { done = true; onUpdate(to); onDone && onDone(); return; }
    onUpdate(x); id = requestAnimationFrame(step);
  };
  id = requestAnimationFrame(step);
  return { stop() { cancelAnimationFrame(id); }, get x() { return x; }, get v() { return v; }, get done() { return done; } };
}
const project = (v, d = 0.998) => ((v / 1000) * d) / (1 - d);
const rubberband = (o, dim, c = 0.55) => (o * dim * c) / (dim + c * Math.abs(o));
function velocityTracker() {
  const s = [];
  return {
    add(p) { const t = performance.now(); s.push({ t, p }); while (s.length > 2 && t - s[0].t > 100) s.shift(); },
    get() { if (s.length < 2) return 0; const a = s[0], b = s[s.length - 1]; return b.t === a.t ? 0 : ((b.p - a.p) / (b.t - a.t)) * 1000; },
  };
}

/* =====================================================================
   State & Migration
   ===================================================================== */
let contacts = store.get("contacts", null);
if (!contacts) contacts = DEFAULT_CONTACTS.map((c) => ({ ...c }));
else if (!store.get("contactsV2", false)) {
  contacts = contacts
    .filter((c) => !(c.group === "Notruf" && c.number.replace(/\D/g, "") === "112"))
    .map((c) => ({ ...c, name: c.name.replace(/\s*\(Amtsleitung\)/, ""),
      group: c.group === "Leitstelle" ? "Leitstellen" : c.group === "RTW" ? "RTW-Handys" : c.group }));
}
store.set("contacts", contacts); store.set("contactsV2", true);

/* Listen mit Kategorien (eigene Reihenfolge, Kategorien dürfen leer sein) */
function loadList(key, groupsKey, defGroups) {
  const L = { items: store.get(key, []), groups: store.get(groupsKey, null) || [...defGroups] };
  L.sync = () => { L.items.forEach((c) => { if (c.group && !L.groups.includes(c.group)) L.groups.push(c.group); }); store.set(groupsKey, L.groups); };
  L.save = () => { store.set(key, L.items); L.sync(); };
  L.save();
  return L;
}
const LISTS = {
  nummern: loadList("contacts", "groups", CONTACT_GROUPS),
  codes: loadList("codes", "codeGroups", []),
};

let hospitals = store.get("hospitalsV2", DEFAULT_HOSPITALS.map((x) => ({ ...x })));
if (!store.get("hospSiegen", false)) { // einmalig: Lich/Biedenkopf raus, Siegener Kliniken rein
  hospitals = hospitals.filter((x) => !REMOVED_HOSPITALS.includes(x.name));
  SIEGEN_HOSPITALS().forEach((x) => { if (!hospitals.some((y) => y.name === x.name)) hospitals.push(x); });
  store.set("hospitalsV2", hospitals); store.set("hospSiegen", true);
}
if (!store.get("hospKiKli", false)) { // einmalig: DRK-Kinderklinik Siegen ergänzen
  const k = DEFAULT_HOSPITALS.find((x) => x.name === "DRK-Kinderklinik Siegen");
  if (k && !hospitals.some((y) => y.name === k.name)) hospitals.push({ ...k });
  store.set("hospitalsV2", hospitals); store.set("hospKiKli", true);
}
let config = Object.assign({ theme: "auto", region: 144001 }, store.get("config", {}));
const pzc = store.get("pzc", { rmi: null, age: "", infant: false, urg: null });
let recentPzc = store.get("recentPzc", []);
const ui = { tab: store.get("tab", "nummern"), toolsSeg: "tapper", pzcSeg: "builder", schemaSeg: "schemata" };

function applyTheme() {
  if (config.theme === "auto") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.setAttribute("data-theme", config.theme);
}
applyTheme();

/* =====================================================================
   Navigation bar, Seiten-Stack, Tabs
   ===================================================================== */
const vp = $("#viewport"), navbar = $("#navbar");
function navButton(b) {
  const el = h(`<button class="navbtn ${b.bold ? "bold" : ""}" aria-label="${esc(b.aria || b.label || "")}">${b.icon || ""}${b.label ? `<span>${esc(b.label)}</span>` : ""}</button>`);
  el.addEventListener("click", b.onClick);
  return el;
}
let currentNav = null, navCapture = null;
function setNav(cfg = {}) {
  if (navCapture) { navCapture.cfg = cfg; return; } // Nachbarseite beim Wischen: Leiste noch nicht umschalten
  currentNav = cfg;
  $("#navTitle").textContent = cfg.title || "";
  const L = $("#navLeft"), R = $("#navRight");
  L.replaceChildren(...(cfg.left || []).map(navButton));
  R.replaceChildren(...(cfg.right || []).map(navButton));
  navbar.classList.toggle("always", !!cfg.alwaysTitle);
  onScroll();
}
function onScroll() { navbar.classList.toggle("scrolled", scrollY > 38); }
addEventListener("scroll", onScroll, { passive: true });

const TABS = ["nummern", "codes", "algo", "tools", "pzc", "schema"];
const TITLES = { nummern: "Nummern", codes: "Schlüsselcodes", algo: "Algorithmen", tools: "Tools", pzc: "PZC", kinder: "Kinder", schema: "Schemata", etb: "Einsätze" };
// „Kinder“ ist jetzt ein Bereich in „Schemata“ – alter gespeicherter Reiter wird umgeleitet
if (ui.tab === "kinder") { ui.tab = "schema"; ui.schemaSeg = "kinder"; store.set("tab", "schema"); }
/* Reiter ein-/ausblenden (Einstellungen). „Tools“ bleibt immer sichtbar. Daten bleiben beim Ausblenden erhalten. */
const FIXED_TABS = ["tools"];
// Zusatzfunktion „Einsatztagebuch“: Reiter „Einsätze“ ganz rechts, nur wenn in den Einstellungen aktiviert
const visibleTabs = () => [...TABS.filter((t) => FIXED_TABS.includes(t) || !(config.hiddenTabs || []).includes(t)), ...(config.etbBeta ? ["etb"] : [])];
function applyTabVisibility() {
  const vis = visibleTabs();
  $$(".tabbar button").forEach((b) => { b.hidden = !vis.includes(b.dataset.tab); });
  $("#tabbar").style.gridTemplateColumns = `repeat(${vis.length}, 1fr)`;
  return vis;
}
const RENDER = { algo: (p) => renderAlgoTab(p), etb: (p) => renderEtb(p) };
const settingsBtn = { icon: ICON.gear, aria: "Einstellungen", onClick: () => openSettings() };
let renderingTab = null;
function rootNav(extraRight = []) { return { title: TITLES[renderingTab || ui.tab], left: [settingsBtn], right: extraRight }; }

function markTab(tab) { $$(".tabbar button").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab)); }
function showTab(tab, { animate = true } = {}) {
  pagerReset();
  ui.tab = tab; store.set("tab", tab);
  cleanupTools();
  markTab(tab);
  const p = h(`<div class="page"></div>`);
  vp.replaceChildren(p);
  scrollTo(0, 0);
  RENDER[tab](p);
  if (animate && !reducedMotion()) p.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: "ease-out" });
}
$$(".tabbar button").forEach((b) => b.addEventListener("pointerdown", () => {
  if (b.dataset.tab === ui.tab && vp.children.length > 1) return popPage();
  if (b.dataset.tab !== ui.tab) showTab(b.dataset.tab);
}));

/* Wischen zwischen den Reitern – wie Seiten auf dem Home-Bildschirm.
   Nachbarseite liegt daneben und folgt 1:1, Loslassen: Impuls-Projektion entscheidet. */
const pagerLayer = $("#pagerLayer");
const pager = { nb: null, dir: 0, x: 0, anim: null, drag: null };
function pagerApply(x) {
  pager.x = x;
  const cur = vp.firstElementChild; if (cur) cur.style.transform = x ? `translateX(${x}px)` : "";
  if (pager.nb) pager.nb.style.transform = `translateX(${x + pager.dir * innerWidth}px)`;
}
function pagerRemoveNeighbor() { if (pager.nb) pager.nb.remove(); pager.nb = null; pager.dir = 0; }
function pagerReset() {
  pager.anim && pager.anim.stop(); pager.anim = null; pager.drag = null;
  pagerRemoveNeighbor(); pager.x = 0;
  const cur = vp.firstElementChild; if (cur) cur.style.transform = "";
}
function pagerNeighbor(dir) {
  if (pager.nb && pager.dir === dir) return true;
  pagerRemoveNeighbor();
  const vis = visibleTabs(), idx = vis.indexOf(ui.tab) + dir;
  if (idx < 0 || idx >= vis.length) return false;
  const tab = vis[idx], nb = h(`<div class="page pager-nb"></div>`);
  pagerLayer.appendChild(nb);
  navCapture = {}; renderingTab = tab;
  try { RENDER[tab](nb); } finally { nb._nav = navCapture.cfg; nb._tab = tab; navCapture = null; renderingTab = null; }
  pager.nb = nb; pager.dir = dir;
  return true;
}
function pagerCommit() {
  const nb = pager.nb; pager.anim = null;
  if (!nb) return;
  const tab = nb._tab;
  nb.classList.remove("pager-nb"); nb.style.transform = "";
  pager.nb = null; pager.dir = 0; pager.x = 0;
  vp.replaceChildren(nb);
  scrollTo(0, 0);
  ui.tab = tab; store.set("tab", tab); markTab(tab);
  setNav(nb._nav); cleanupTools();
}
const SWIPE_BLOCK = ".handle,.tapbtn,input,textarea,select,.hscroll,.del-confirm";
vp.addEventListener("pointerdown", (e) => {
  if (vp.children.length !== 1 || e.button > 0 || e.target.closest(SWIPE_BLOCK) || $(".ed-item.lifted")) return;
  const grabbing = !!(pager.anim && !pager.anim.done);
  if (grabbing) pager.anim.stop();
  pager.drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, x0: pager.x, decided: grabbing, vt: velocityTracker() };
  if (grabbing) { try { vp.setPointerCapture(e.pointerId); } catch {} };
});
vp.addEventListener("pointermove", (e) => {
  const d = pager.drag; if (!d || e.pointerId !== d.id) return;
  const dx = e.clientX - d.sx, dy = e.clientY - d.sy;
  if (!d.decided) {
    if (Math.hypot(dx, dy) < 10) return;
    if (Math.abs(dx) < Math.abs(dy) * 1.2) { pager.drag = null; return; } // vertikal → normal scrollen
    d.decided = true; d.sx = e.clientX; { try { vp.setPointerCapture(e.pointerId); } catch {} };
    $$(".cell.pressed").forEach((c) => c.classList.remove("pressed"));
  }
  let x = d.x0 + (e.clientX - d.sx);
  const dir = x < 0 ? 1 : -1;
  if (x !== 0 && !pagerNeighbor(dir)) x = rubberband(x, innerWidth); // erster/letzter Reiter: weicher Widerstand
  d.vt.add(x); pagerApply(x);
});
const pagerEnd = (e) => {
  const d = pager.drag; if (!d || e.pointerId !== d.id) return;
  pager.drag = null;
  if (!d.decided) return;
  d.suppressClick = true; vp._suppressClick = true; setTimeout(() => (vp._suppressClick = false), 50);
  const v = d.vt.get(), W = innerWidth, x = pager.x;
  const proj = x + project(v, 0.99);
  const go = pager.nb && Math.sign(proj) === -pager.dir && Math.abs(proj) > W / 2;
  const to = go ? -pager.dir * W : 0;
  pager.anim = spring({ from: x, to, velocity: v, damping: 1, response: 0.32, onUpdate: pagerApply,
    onDone: () => { if (go) pagerCommit(); else { pagerRemoveNeighbor(); pagerApply(0); pager.anim = null; } } });
};
vp.addEventListener("pointerup", pagerEnd);
vp.addEventListener("pointercancel", (e) => { if (pager.drag && pager.drag.decided) pagerEnd(e); else pager.drag = null; });
// Nach einem Wisch keinen Klick auf das Element darunter auslösen
vp.addEventListener("click", (e) => { if (vp._suppressClick) { e.stopPropagation(); e.preventDefault(); } }, true);

/* Push / Pop mit Feder + Wisch-zurück vom linken Rand (interruptible) */
function pushPage(build, nav) {
  const base = vp.lastElementChild, sy = scrollY, W = innerWidth;
  if (base._anim && !base._anim.done) return; // Doppeltipp während der Animation ignorieren
  base._nav = currentNav; base._sy = sy;
  Object.assign(base.style, { position: "fixed", top: -sy + "px", left: 0, right: 0 });
  const p = h(`<div class="page" style="position:relative;z-index:2;box-shadow:-12px 0 32px rgba(0,0,0,.28);touch-action:pan-y"></div>`);
  p._base = base; p._nav = nav; p._x = W;
  vp.appendChild(p);
  build(p); scrollTo(0, 0); setNav(nav);
  const apply = (x) => { p._x = x; p.style.transform = `translateX(${x}px)`; base.style.transform = `translateX(${(x - W) * 0.3}px)`; base.style.opacity = String(1 - 0.25 * (1 - x / W)); };
  p._apply = apply; apply(W);
  p._anim = spring({ from: W, to: 0, damping: 1, response: 0.38, onUpdate: apply, onDone: () => { p.style.transform = ""; } });
  attachEdgeSwipe(p);
}
function popPage(velocity = 0) {
  const p = vp.lastElementChild; if (!p || !p._base) return;
  const base = p._base, W = innerWidth;
  p._anim && p._anim.stop();
  p._anim = spring({ from: p._x || 0, to: W, velocity, damping: 1, response: 0.35, onUpdate: p._apply, onDone: () => {
    p.remove();
    Object.assign(base.style, { position: "", top: "", left: "", right: "", transform: "", opacity: "" });
    scrollTo(0, base._sy || 0);
    setNav(base._nav);
  } });
}
function attachEdgeSwipe(p) {
  let drag = null;
  p.addEventListener("pointerdown", (e) => {
    if (e.clientX > 24 && !(p._anim && !p._anim.done)) return;
    p._anim && p._anim.stop();
    drag = { id: e.pointerId, startX: e.clientX, x0: p._x || 0, vt: velocityTracker() };
    try { p.setPointerCapture(e.pointerId); } catch { /* synthetischer Pointer */ }
  });
  p.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    let x = drag.x0 + (e.clientX - drag.startX);
    if (x < 0) x = rubberband(x, innerWidth);
    drag.vt.add(x); p._apply(x);
  });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const v = drag.vt.get(), x = p._x; drag = null;
    if (x + project(v) > innerWidth / 2) popPage(v);
    else p._anim = spring({ from: x, to: 0, velocity: v, damping: 0.85, response: 0.35, onUpdate: p._apply, onDone: () => { p.style.transform = ""; } });
  };
  p.addEventListener("pointerup", end); p.addEventListener("pointercancel", end);
}
function detailNav(title, backLabel) {
  return { title, alwaysTitle: false, left: [{ icon: ICON.back, label: backLabel, onClick: () => popPage() }] };
}

/* Segmented Control – Thumb folgt per Feder vom aktuellen Wert aus */
function segmented(options, current, onChange) {
  const n = options.length;
  const el = h(`<div class="seg" role="tablist"><div class="thumb" style="width:calc((100% - 4px)/${n});left:2px"></div>${options.map(([k, l]) => `<button role="tab" data-k="${k}" class="${k === current ? "active" : ""}">${esc(l)}</button>`).join("")}</div>`);
  const thumb = $(".thumb", el);
  let pos = options.findIndex(([k]) => k === current), anim = null;
  const place = (i) => { pos = i; thumb.style.transform = `translateX(${i * 100}%)`; };
  if (pos < 0) thumb.style.opacity = "0"; else place(pos);
  $$("button", el).forEach((b, i) => b.addEventListener("pointerdown", () => {
    if (b.classList.contains("active")) return;
    $$("button", el).forEach((x) => x.classList.toggle("active", x === b));
    anim && anim.stop();
    if (pos < 0) { place(i); thumb.style.opacity = ""; }
    else anim = spring({ from: pos, to: i, damping: 1, response: 0.3, onUpdate: place });
    onChange(b.dataset.k);
  }));
  return el;
}
function swapBody(body, fn) {
  fn(body);
  if (!reducedMotion()) body.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: "ease-out" });
}

/* Sheets – ziehbar, Projektion entscheidet über Schließen */
function openSheet({ title, confirmLabel, onConfirm, onClose, build }) {
  let closed = false;
  const root = $("#sheetRoot");
  const scrim = h(`<div class="scrim"></div>`);
  const sheet = h(`<div class="sheet" role="dialog" aria-label="${esc(title)}">
      <div class="grabber"></div>
      <div class="sheet-head"><div></div><div class="h">${esc(title)}</div><div></div></div>
      <div class="sheet-body"></div></div>`);
  const head = $(".sheet-head", sheet);
  head.children[0].replaceWith(navButton({ label: confirmLabel ? "Abbrechen" : "", onClick: () => close() }));
  if (!confirmLabel) head.children[0].replaceWith(h("<div></div>"));
  head.children[2].replaceWith(navButton({ label: confirmLabel || "Fertig", bold: true, onClick: () => { if (!onConfirm || onConfirm() !== false) close(); } }));
  root.append(scrim, sheet);
  const api = { close: () => close(), body: $(".sheet-body", sheet) };
  build(api.body, api);
  let H = sheet.offsetHeight, y = H, anim = null;
  const apply = (v) => { y = v; sheet.style.transform = `translateY(${Math.max(v, -40)}px)`; scrim.style.opacity = String(Math.max(0, Math.min(1, 1 - v / H))); };
  apply(H);
  anim = spring({ from: H, to: 0, damping: 1, response: 0.38, onUpdate: apply });
  function close(velocity = 0) {
    if (!closed) { closed = true; onClose && onClose(); }
    anim && anim.stop();
    H = sheet.offsetHeight;
    anim = spring({ from: y, to: H + 20, velocity, damping: 1, response: 0.32, onUpdate: apply, onDone: () => { scrim.remove(); sheet.remove(); } });
  }
  scrim.addEventListener("click", () => close());
  // Ziehen an Griff/Kopfzeile oder an der Liste, wenn sie oben steht
  let drag = null;
  sheet.addEventListener("pointerdown", (e) => {
    const body = api.body;
    const onHead = !body.contains(e.target);
    if (!onHead && body.scrollTop > 0) return;
    if (e.target.closest("input,select,textarea")) return;
    drag = { id: e.pointerId, sy: e.clientY, y0: y, vt: velocityTracker(), active: onHead, onHead };
    anim && anim.stop();
  });
  sheet.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dy = e.clientY - drag.sy;
    if (!drag.active) { if (dy > 10) { drag.active = true; drag.sy = e.clientY; sheet.setPointerCapture(e.pointerId); } else return; }
    let ny = drag.y0 + (e.clientY - drag.sy);
    if (ny < 0) ny = rubberband(ny, H);
    drag.vt.add(ny); apply(ny);
  });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const was = drag.active, v = drag.vt.get(); drag = null;
    if (!was) { // nur getippt: unterbrochene Öffnen-Animation fortsetzen
      if (!closed && Math.abs(y) > 0.5) anim = spring({ from: y, to: 0, damping: 1, response: 0.3, onUpdate: apply });
      return;
    }
    if (y + project(v) > H * 0.5) close(v);
    else anim = spring({ from: y, to: 0, velocity: v, damping: 0.8, response: 0.3, onUpdate: apply });
  };
  sheet.addEventListener("pointerup", end); sheet.addEventListener("pointercancel", end);
  return api;
}

/* Eigene Dialoge statt confirm()/prompt() – die werden in manchen Web-Ansichten blockiert. */
function confirmSheet({ title, message = "", action = "Löschen", destructive = true }) {
  return new Promise((resolve) => {
    const root = $("#sheetRoot");
    const scrim = h(`<div class="scrim"></div>`);
    const as = h(`<div class="action-sheet" role="alertdialog" aria-label="${esc(title)}">
        <div class="as-group">
          <div class="as-msg"><b>${esc(title)}</b>${message ? `<span>${esc(message)}</span>` : ""}</div>
          <button class="as-btn ${destructive ? "red" : ""}" data-ok>${esc(action)}</button>
        </div>
        <button class="as-btn as-cancel" data-no>Abbrechen</button></div>`);
    root.append(scrim, as);
    const H = as.offsetHeight + 20;
    let anim, y = H;
    const apply = (v) => { y = v; as.style.transform = `translateY(${v}px)`; scrim.style.opacity = String(Math.max(0, 1 - v / H)); };
    apply(H); anim = spring({ from: H, to: 0, damping: 1, response: 0.32, onUpdate: apply });
    let done = false;
    const finish = (ok) => {
      if (done) return; done = true; if (ok) haptic();
      anim.stop(); spring({ from: y, to: H, damping: 1, response: 0.28, onUpdate: apply, onDone: () => { scrim.remove(); as.remove(); } });
      resolve(ok);
    };
    $("[data-ok]", as).addEventListener("click", () => finish(true));
    $("[data-no]", as).addEventListener("click", () => finish(false));
    scrim.addEventListener("click", () => finish(false));
  });
}
function askText({ title, label = "Name", value = "", placeholder = "", confirmLabel = "Sichern", multiline = false, footer = "" }) {
  return new Promise((resolve) => {
    let v = value, done = false;
    openSheet({
      title, confirmLabel,
      onConfirm: () => { const t = v.trim(); if (!t) { toast("Bitte etwas eingeben"); return false; } done = true; resolve(t); },
      onClose: () => { if (!done) resolve(null); },
      build: (body) => {
        body.innerHTML = multiline
          ? `<textarea class="ta" placeholder="${esc(placeholder)}" style="margin-top:.5rem">${esc(value)}</textarea>`
          : `<div class="group" style="margin-top:.5rem"><div class="field"><label>${esc(label)}</label><input type="text" value="${esc(value)}" placeholder="${esc(placeholder)}" autocomplete="off"></div></div>`;
        if (footer) body.insertAdjacentHTML("beforeend", `<p class="section-footer">${esc(footer)}</p>`);
        const inp = $("input,textarea", body);
        inp.addEventListener("input", (e) => (v = e.target.value));
        setTimeout(() => { try { inp.focus(); } catch {} }, 380);
      },
    });
  });
}

/* =====================================================================
   KATEGORIEN-LISTEN: Nummern & Schlüsselcodes (gleicher Aufbau)
   ===================================================================== */
const telHref = (n) => "tel:" + String(n).replace(/[^\d+]/g, "");
const HANDLE = '<span class="handle" aria-label="Verschieben"><svg viewBox="0 0 24 24"><path d="M4 8h16M4 12h16M4 16h16"/></svg></span>';

const LIST_CFG = {
  nummern: {
    title: "Nummern", newTitle: "Neue Nummer", editTitle: "Nummer bearbeiten", deleteLabel: "Nummer löschen",
    sectionLabel: "Kontakt", groupPlaceholder: "z. B. Kliniken", defaultGroup: "Leitstellen",
    fields: [
      { k: "name", label: "Name", ph: "z. B. ZLS Gießen" },
      { k: "number", label: "Nummer", ph: "0641 …", type: "tel" },
      { k: "note", label: "Notiz", ph: "optional" },
    ],
    sub: (c) => (c.number ? esc(c.number) : "Keine Nummer") + (c.note ? " · " + esc(c.note) : ""),
    editSub: (c) => (c.number ? esc(c.number) : "Keine Nummer"),
    right: (c) => c.number ? `<a class="round" href="${telHref(c.number)}" aria-label="${esc(c.name)} anrufen">${ICON.call}</a>` : `<span class="round off">${ICON.call}</span>`,
    empty: "Noch keine Nummern. Tippe auf +.",
    footer: "Mit + fügst du Nummern hinzu. Unter „Bearbeiten“ kannst du Einträge und Kategorien verschieben.",
  },
  codes: {
    title: "Schlüsselcodes", newTitle: "Neuer Schlüsselcode", editTitle: "Code bearbeiten", deleteLabel: "Code löschen",
    sectionLabel: "Schlüsselcode", groupPlaceholder: "z. B. Wetzlar", defaultGroup: null,
    fields: [
      { k: "name", label: "Objekt", ph: "z. B. Seniorenheim Am Park" },
      { k: "code", label: "Code", ph: "z. B. 4711", mono: true },
      { k: "note", label: "Notiz", ph: "z. B. Kasten links vom Eingang" },
    ],
    sub: (c) => (c.note ? esc(c.note) : ""),
    editSub: (c) => (c.code ? "Code " + esc(c.code) : "Kein Code"),
    right: (c) => `<span class="keycode ${c.code ? "" : "none"}">${c.code ? esc(c.code) : "–"}</span>`,
    copyField: "code",
    empty: "Noch keine Schlüsselcodes. Tippe auf +, lege eine Kategorie wie „Wetzlar“ an und trage den Code ein.",
    footer: "Antippen kopiert den Code. Schlüsselcodes werden nur auf diesem Gerät gespeichert.",
  },
};
ui.edit = {};

function renderCatList(p, tabKey) {
  const cfg = LIST_CFG[tabKey], L = LISTS[tabKey];
  const editing = () => !!ui.edit[tabKey];
  const draw = () => {
    setNav(rootNav([
      { label: editing() ? "Fertig" : "Bearbeiten", bold: editing(), onClick: () => { ui.edit[tabKey] = !editing(); draw(); } },
      ...(editing() ? [] : [{ icon: ICON.plus, aria: cfg.newTitle, onClick: () => itemSheet(tabKey, null, draw) }]),
    ]));
    editing() ? drawEdit() : drawNormal();
  };

  const drawNormal = () => {
    const shown = L.groups.filter((g) => L.items.some((c) => c.group === g));
    p.innerHTML = `<h1 class="large-title">${esc(cfg.title)}</h1>` + (shown.length ? shown.map((g) => `
      <div class="section-header">${esc(g)}</div>
      <div class="group">${L.items.map((c, i) => c.group !== g ? "" : `
        <div class="cell ${cfg.copyField ? "tappable" : ""}" data-i="${i}">
          <div class="grow"><div class="t">${esc(c.name || "Ohne Namen")}</div>${cfg.sub(c) ? `<div class="s">${cfg.sub(c)}</div>` : ""}</div>
          ${cfg.right(c)}
        </div>`).join("")}</div>`).join("")
      : `<p class="section-footer">${esc(cfg.empty)}</p>`) +
      `<p class="section-footer" style="margin-top:1rem">${esc(cfg.footer)}</p>`;
    if (cfg.copyField) $$(".cell[data-i]", p).forEach((cell) => cell.addEventListener("click", () => {
      const v = L.items[+cell.dataset.i][cfg.copyField]; if (v) { haptic(); copy(v); }
    }));
  };

  const drawEdit = () => {
    const rows = [];
    L.groups.forEach((g) => {
      const members = L.items.map((c, i) => [c, i]).filter(([c]) => c.group === g);
      rows.push(`<div class="ed-item ed-head" data-type="g" data-g="${esc(g)}">
        <button class="del-btn" data-gdel aria-label="Kategorie löschen">−</button>
        <button class="ed-gname" data-gren>${esc(g)}</button><button class="del-confirm" data-gdel-ok>Löschen</button>${HANDLE}</div>`);
      if (!members.length) rows.push(`<div class="ed-item ed-cell ed-empty only" data-type="e">Leer – Eintrag hierher ziehen</div>`);
      members.forEach(([c, i], k) => rows.push(`
        <div class="ed-item ed-cell ${k === 0 ? "first" : ""} ${k === members.length - 1 ? "last" : ""}" data-type="c" data-i="${i}">
          <button class="del-btn" data-cdel aria-label="Löschen">−</button>
          <div class="grow" data-edit><div class="t">${esc(c.name || "Ohne Namen")}</div><div class="s">${cfg.editSub(c)}</div></div>
          <button class="del-confirm" data-cdel-ok>Löschen</button>${HANDLE}</div>`));
    });
    p.innerHTML = `<h1 class="large-title">${esc(cfg.title)}</h1>
      ${rows.length ? `<div class="edit-list">${rows.join("")}</div>` : `<p class="section-footer">Noch keine Kategorien.</p>`}
      <button class="btn block" data-newgroup style="margin-top:1.5rem">Neue Kategorie</button>
      <p class="section-footer">Am Griff ≡ ziehen: Einträge innerhalb oder in eine andere Kategorie, Kategorien samt Inhalt nach oben oder unten. Kategorienamen antippen zum Umbenennen.</p>`;

    const list = $(".edit-list", p);
    $("[data-newgroup]", p).addEventListener("click", async () => {
      const n = await askText({ title: "Neue Kategorie", placeholder: cfg.groupPlaceholder, confirmLabel: "Hinzufügen" }); if (!n) return;
      if (L.groups.includes(n)) return toast("Kategorie gibt es schon");
      L.groups.push(n); L.save(); drawEdit();
    });
    if (!list) return;
    // iOS-Muster: Minus blendet „Löschen“ ein; ein Tipp woanders bricht ab.
    const clearReveal = () => $$(".ed-item.reveal", list).forEach((x) => x.classList.remove("reveal"));
    list.addEventListener("click", async (e) => {
      const item = e.target.closest(".ed-item"); if (!item) return;
      const open = $(".ed-item.reveal", list);
      if (e.target.closest("[data-cdel],[data-gdel]")) {
        const was = item.classList.contains("reveal"); clearReveal();
        if (!was) item.classList.add("reveal");
        return;
      }
      if (open && !e.target.closest("[data-cdel-ok],[data-gdel-ok]")) { clearReveal(); return; }
      if (item.dataset.type === "c") {
        const i = +item.dataset.i;
        if (e.target.closest("[data-cdel-ok]")) {
          const name = L.items[i].name || "Eintrag";
          L.items.splice(i, 1); L.save(); haptic(); drawEdit(); toast(`„${name}“ gelöscht`);
        } else if (e.target.closest("[data-edit]")) itemSheet(tabKey, i, draw);
      } else if (item.dataset.type === "g") {
        const g = item.dataset.g, n = L.items.filter((c) => c.group === g).length;
        if (e.target.closest("[data-gdel-ok]")) {
          if (n && !(await confirmSheet({ title: `Kategorie „${g}“ löschen?`, message: `Auch ${n} Eintr${n > 1 ? "äge" : "ag"} darin ${n > 1 ? "werden" : "wird"} gelöscht.`, action: "Kategorie löschen" }))) return clearReveal();
          L.items = L.items.filter((c) => c.group !== g); L.groups = L.groups.filter((x) => x !== g);
          L.save(); haptic(); drawEdit();
        } else if (e.target.closest("[data-gren]")) {
          const nn = await askText({ title: "Kategorie umbenennen", value: g });
          if (!nn || nn === g) return;
          if (L.groups.includes(nn)) return toast("Kategorie gibt es schon");
          L.groups = L.groups.map((x) => (x === g ? nn : x)); L.items.forEach((c) => { if (c.group === g) c.group = nn; });
          L.save(); drawEdit();
        }
      }
    });
    enableReorder(list, (els) => {
      let g = null; const ni = [], ng = [];
      els.forEach((el) => {
        if (el.dataset.type === "g") { g = el.dataset.g; ng.push(g); }
        else if (el.dataset.type === "c") { const c = L.items[+el.dataset.i]; c.group = g; ni.push(c); }
      });
      L.items = ni; L.groups = ng; L.save(); drawEdit();
    });
  };
  draw();
}
RENDER.nummern = (p) => renderCatList(p, "nummern");
RENDER.codes = (p) => renderCatList(p, "codes");

function itemSheet(tabKey, index, refresh) {
  const cfg = LIST_CFG[tabKey], L = LISTS[tabKey], isNew = index == null;
  const blank = { group: L.groups.includes(cfg.defaultGroup) ? cfg.defaultGroup : (L.groups[0] || null) };
  cfg.fields.forEach((f) => (blank[f.k] = ""));
  const c = isNew ? blank : { ...L.items[index] };
  const groupCell = (g, sel) => `<div class="cell tappable" data-g="${esc(g)}"><div class="grow t">${esc(g)}</div><span class="tick" style="color:var(--blue);font-weight:700;${sel ? "" : "opacity:0"}">✓</span></div>`;
  openSheet({
    title: isNew ? cfg.newTitle : cfg.editTitle,
    confirmLabel: "Sichern",
    onConfirm: () => {
      const [a, b] = cfg.fields;
      if (!String(c[a.k]).trim() && !String(c[b.k]).trim()) { toast(`${a.label} oder ${b.label} eingeben`); return false; }
      if (!c.group) { toast("Bitte eine Kategorie wählen"); return false; }
      if (isNew) L.items.push(c); else L.items[index] = c;
      L.save(); refresh(); toast("Gespeichert");
    },
    build: (body, api) => {
      body.innerHTML = `
        <div class="section-header">Kategorie</div>
        <div class="group" data-grplist>${L.groups.map((g) => groupCell(g, g === c.group)).join("")}
          <div class="cell tappable" data-g="__new"><div class="grow t" style="color:var(--blue)">Neue Kategorie …</div></div></div>
        <div class="section-header">${esc(cfg.sectionLabel)}</div>
        <div class="group">${cfg.fields.map((f) => `
          <div class="field"><label>${esc(f.label)}</label><input data-f="${f.k}" type="${f.type || "text"}" ${f.type === "tel" ? 'inputmode="tel"' : ""} placeholder="${esc(f.ph)}" value="${esc(c[f.k])}" autocomplete="off" ${f.mono ? 'style="font-family:ui-monospace,Menlo,monospace"' : ""}></div>`).join("")}
        </div>
        ${isNew ? "" : `<button class="btn tinted-red block" data-del style="margin-top:1.5rem">${esc(cfg.deleteLabel)}</button>`}`;
      const glist = $("[data-grplist]", body);
      const mark = () => $$(".cell[data-g]", glist).forEach((x) => { const t = $(".tick", x); if (t) t.style.opacity = x.dataset.g === c.group ? 1 : 0; });
      glist.addEventListener("click", async (e) => {
        const x = e.target.closest(".cell[data-g]"); if (!x) return;
        if (x.dataset.g === "__new") {
          const n = await askText({ title: "Neue Kategorie", placeholder: cfg.groupPlaceholder, confirmLabel: "Hinzufügen" }); if (!n) return;
          if (!L.groups.includes(n)) { L.groups.push(n); L.save(); x.before(h(groupCell(n, true))); }
          c.group = n; mark(); return;
        }
        c.group = x.dataset.g; mark();
      });
      $$("input[data-f]", body).forEach((inp) => inp.addEventListener("input", (e) => (c[inp.dataset.f] = e.target.value)));
      $("[data-del]", body)?.addEventListener("click", async () => {
        if (!(await confirmSheet({ title: `„${L.items[index].name || "Eintrag"}“ löschen?`, action: cfg.deleteLabel }))) return;
        L.items.splice(index, 1); L.save(); refresh(); api.close();
      });
    },
  });
}

/* Drag & Drop wie in iOS-Listen: Zeile folgt 1:1 dem Finger (Griff-Versatz bleibt),
   die anderen weichen aus, beim Loslassen federt sie in ihren Platz. */
function enableReorder(list, onCommit) {
  list.addEventListener("pointerdown", (e) => {
    const handle = e.target.closest(".handle"); if (!handle) return;
    e.preventDefault();
    const item = handle.closest(".ed-item"), isGroup = item.dataset.type === "g";
    const items = $$(".ed-item", list);
    let units;
    if (isGroup) { units = []; items.forEach((it) => { if (it.dataset.type === "g") units.push({ els: [it] }); else units[units.length - 1].els.push(it); }); }
    else units = items.map((it) => ({ els: [it] }));
    units.forEach((u) => {
      const a = u.els[0].getBoundingClientRect(), b = u.els[u.els.length - 1].getBoundingClientRect();
      u.top = a.top + scrollY; u.h = b.bottom - a.top;
    });
    const d = units.find((u) => u.els.includes(item));
    const others = units.filter((u) => u !== d), base = units[0].top;
    const startDocY = e.clientY + scrollY;
    let lastClientY = e.clientY, dy = 0, target = -1, seq = units, raf = 0;
    handle.setPointerCapture(e.pointerId);
    d.els.forEach((el) => el.classList.add("lifted"));
    others.forEach((u) => u.els.forEach((el) => el.classList.add("shifting")));
    haptic();

    const layout = () => {
      const center = d.top + d.h / 2 + dy;
      let t = others.filter((u) => u.top + u.h / 2 < center).length;
      if (!isGroup) t = Math.max(1, t); // Kontakte immer unter einer Kategorie
      if (t !== target) {
        if (target !== -1) haptic();
        target = t; seq = others.slice(); seq.splice(t, 0, d);
        let y = base; seq.forEach((u) => { u.newTop = y; y += u.h; });
        others.forEach((u) => { const s = u.newTop - u.top; u.els.forEach((el) => (el.style.transform = s ? `translateY(${s}px)` : "")); });
      }
      d.els.forEach((el) => (el.style.transform = `translateY(${dy}px) scale(1.02)`));
    };
    const autoScroll = () => {
      const edge = 90, bottomEdge = innerHeight - (parseFloat(getComputedStyle(document.documentElement).fontSize) * 3.25) - edge;
      let v = 0;
      if (lastClientY < edge + 40) v = -Math.ceil((edge + 40 - lastClientY) / 8);
      else if (lastClientY > bottomEdge) v = Math.ceil((lastClientY - bottomEdge) / 8);
      if (v) { scrollBy(0, v); dy = lastClientY + scrollY - startDocY; layout(); }
      raf = requestAnimationFrame(autoScroll);
    };
    raf = requestAnimationFrame(autoScroll);
    layout();

    const move = (ev) => { if (ev.pointerId !== e.pointerId) return; lastClientY = ev.clientY; dy = ev.clientY + scrollY - startDocY; layout(); };
    const up = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      cancelAnimationFrame(raf);
      handle.removeEventListener("pointermove", move); handle.removeEventListener("pointerup", up); handle.removeEventListener("pointercancel", up);
      const to = d.newTop - d.top;
      spring({ from: dy, to, damping: 1, response: 0.28,
        onUpdate: (y) => d.els.forEach((el) => (el.style.transform = `translateY(${y}px) scale(${1 + 0.02 * Math.min(1, Math.abs(y - to) / 20)})`)),
        onDone: () => onCommit(seq.flatMap((u) => u.els)) });
    };
    handle.addEventListener("pointermove", move); handle.addEventListener("pointerup", up); handle.addEventListener("pointercancel", up);
  });
}

/* =====================================================================
   TOOLS: Puls/AF-Tapper + CPR-Metronom
   ===================================================================== */
RENDER.tools = (p) => {
  setNav(rootNav());
  p.innerHTML = `<h1 class="large-title">Tools</h1>`;
  const body = h(`<div></div>`);
  p.append(segmented([["tapper", "Puls / AF zählen"], ["cpr", "CPR-Metronom"]], ui.toolsSeg, (k) => {
    ui.toolsSeg = k; cleanupTools(); swapBody(body, k === "tapper" ? renderTapper : renderCpr);
  }), body);
  (ui.toolsSeg === "tapper" ? renderTapper : renderCpr)(body);
};

const tapCfg = {
  puls: { label: "Puls", unit: "Schläge / min", min: 10, timeout: 3000, cls: "puls" },
  af: { label: "Atemfrequenz", unit: "Atemzüge / min", min: 4, timeout: 15000, cls: "af" },
};
const taps = { puls: [], af: [] };
function tapResult(kind) {
  const arr = taps[kind], cfg = tapCfg[kind];
  if (arr.length < cfg.min) return null;
  const rate = Math.round(((arr.length - 1) * 60000) / (arr[arr.length - 1] - arr[0]));
  const iv = arr.slice(1).map((t, i) => t - arr[i]);
  const mean = iv.reduce((a, b) => a + b, 0) / iv.length;
  const sd = Math.sqrt(iv.reduce((a, b) => a + (b - mean) ** 2, 0) / iv.length);
  return { rate, irregular: kind === "puls" && sd / mean > 0.15 };
}
function renderTapper(el) {
  el.innerHTML = `
    <div class="tapgrid">${["puls", "af"].map((k) => `
      <div class="tapper" id="tp-${k}">
        <div class="kind">${tapCfg[k].label}</div>
        <div class="num">–</div>
        <div class="unit">${tapCfg[k].unit}</div>
        <button class="tapbtn ${tapCfg[k].cls}" data-kind="${k}" aria-label="${tapCfg[k].label} tippen">TAP<span class="ring"></span></button>
        <div class="dots">${"<i></i>".repeat(tapCfg[k].min)}</div>
        <div class="info"></div>
        <button class="linkbtn" data-reset="${k}">Neu messen</button>
      </div>`).join("")}</div>
    <p class="section-footer" style="margin-top:1rem">Bei jedem gefühlten Pulsschlag bzw. jeder Einatmung tippen – Puls mind. ${tapCfg.puls.min}×, AF mind. ${tapCfg.af.min}×. Je länger, desto genauer. Nach ${tapCfg.puls.timeout / 1000} s (Puls) bzw. ${tapCfg.af.timeout / 1000} s (AF) Pause beginnt automatisch eine neue Messung.</p>`;
  const update = (k) => {
    const box = $("#tp-" + k, el), cfg = tapCfg[k], r = tapResult(k), n = taps[k].length;
    $(".num", box).textContent = r ? r.rate : "–";
    $$(".dots i", box).forEach((d, i) => d.classList.toggle("on", i < n));
    $(".dots", box).classList.toggle("done", n >= cfg.min);
    $(".info", box).innerHTML = n === 0 ? "Bereit" : n < cfg.min ? `noch ${cfg.min - n}×` : `${n} Taps${r.irregular ? " · <b>unregelmäßig?</b>" : ""}`;
  };
  $$(".tapbtn", el).forEach((b) => {
    const k = b.dataset.kind, ring = $(".ring", b);
    b.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      const now = performance.now(), arr = taps[k];
      if (arr.length && now - arr[arr.length - 1] > tapCfg[k].timeout) arr.length = 0;
      arr.push(now);
      b.classList.add("down"); haptic();
      ring.classList.remove("go"); void ring.offsetWidth; ring.classList.add("go");
      update(k);
    });
    const up = () => b.classList.remove("down");
    b.addEventListener("pointerup", up); b.addEventListener("pointercancel", up); b.addEventListener("pointerleave", up);
  });
  $$("[data-reset]", el).forEach((b) => b.addEventListener("click", () => { taps[b.dataset.reset].length = 0; update(b.dataset.reset); }));
  update("puls"); update("af");
}

/* ---- CPR-Metronom (Web Audio, Lookahead-Scheduler) ---- */
const cpr = {
  bpm: store.get("cprBpm", 110), mode: store.get("cprMode", "30:2"),
  running: false, ctx: null, nextTime: 0, count: 0, timer: null, raf: null, queue: [],
  startedAt: 0, cycleStart: 0, adrenAt: null, shocks: 0, lastVent: 0, wakeLock: null, clock: null,
};
const MODES = {
  "30:2": { comp: 30, t: "30 : 2", s: "Erwachsene" },
  "15:2": { comp: 15, t: "15 : 2", s: "Kinder" },
  kont: { comp: 0, t: "Kontinuierlich", s: "Atemweg gesichert · 10 Beatmungen/min" },
};
const VENT_PAUSE = 4;
function beep(time, freq, dur, vol = 0.6) {
  const o = cpr.ctx.createOscillator(), g = cpr.ctx.createGain();
  o.frequency.value = freq; o.type = "square";
  g.gain.setValueAtTime(vol, time); g.gain.exponentialRampToValueAtTime(0.001, time + dur);
  o.connect(g).connect(cpr.ctx.destination); o.start(time); o.stop(time + dur + 0.02);
}
function scheduler() {
  const ctx = cpr.ctx, interval = 60 / cpr.bpm, m = MODES[cpr.mode];
  while (cpr.nextTime < ctx.currentTime + 0.12) {
    const t = cpr.nextTime;
    if (m.comp && cpr.count === m.comp) {
      beep(t, 440, 0.35, 0.5); beep(t + VENT_PAUSE / 2, 440, 0.35, 0.5);
      cpr.queue.push({ t, type: "vent" }); cpr.count = 0; cpr.nextTime = t + VENT_PAUSE; continue;
    }
    cpr.count++;
    beep(t, cpr.count === 1 && m.comp ? 1320 : 1000, 0.05);
    cpr.queue.push({ t, type: "beat", n: cpr.count });
    if (!m.comp && t - cpr.lastVent >= 6) { cpr.lastVent = t; beep(t + interval / 2, 440, 0.3, 0.4); cpr.queue.push({ t: t + interval / 2, type: "ventc" }); }
    cpr.nextTime += interval;
  }
}
function drawLoop() {
  const c = $("#cprCircle");
  if (!c || !cpr.ctx) return;
  while (cpr.queue.length && cpr.queue[0].t <= cpr.ctx.currentTime) {
    const ev = cpr.queue.shift();
    if (ev.type === "beat") {
      c.className = "cpr-circle beat"; $(".big", c).textContent = MODES[cpr.mode].comp ? ev.n : "●"; $(".lbl", c).textContent = "Drücken";
      setTimeout(() => c.classList.remove("beat"), 110);
    } else if (ev.type === "vent") { c.className = "cpr-circle vent"; $(".big", c).textContent = "2×"; $(".lbl", c).textContent = "Beatmen"; }
    else { c.classList.add("vent"); $(".lbl", c).textContent = "Beatmung"; setTimeout(() => c.classList.remove("vent"), 400); }
  }
  cpr.raf = requestAnimationFrame(drawLoop);
}
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
function updateClocks() {
  const now = Date.now(), tot = $("#tTotal"); if (!tot) return;
  if (cpr.startedAt) tot.textContent = fmt((now - cpr.startedAt) / 1000);
  if (cpr.cycleStart) {
    const left = 120 - (now - cpr.cycleStart) / 1000;
    $("#tCycle").textContent = left > 0 ? fmt(left) : "Analyse";
    $("#tCycle").parentElement.classList.toggle("alert", left <= 10);
  }
  if (cpr.adrenAt) { const s = (now - cpr.adrenAt) / 1000; $("#tAdren").textContent = fmt(s); $("#tAdren").parentElement.classList.toggle("alert", s >= 180); }
}
async function cprStart() {
  cpr.ctx = cpr.ctx || new (window.AudioContext || window.webkitAudioContext)();
  try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch {}
  await cpr.ctx.resume();
  cpr.running = true; cpr.count = 0; cpr.queue = [];
  cpr.nextTime = cpr.ctx.currentTime + 0.1; cpr.lastVent = cpr.nextTime;
  if (!cpr.startedAt) cpr.startedAt = Date.now();
  if (!cpr.cycleStart) cpr.cycleStart = Date.now();
  cpr.timer = setInterval(scheduler, 25); scheduler();
  cancelAnimationFrame(cpr.raf); cpr.raf = requestAnimationFrame(drawLoop);
  try { cpr.wakeLock = await navigator.wakeLock?.request("screen"); } catch {}
}
// iOS gibt die Display-Sperre beim App-Wechsel frei → bei laufender Reanimation neu anfordern
document.addEventListener("visibilitychange", async () => {
  if (document.visibilityState === "visible" && cpr.running) { try { cpr.wakeLock = await navigator.wakeLock?.request("screen"); } catch {} }
});
function cprStop() {
  cpr.running = false; clearInterval(cpr.timer); cancelAnimationFrame(cpr.raf);
  try { cpr.wakeLock?.release(); } catch {} cpr.wakeLock = null;
}
function cleanupTools() {
  if (cpr.running && !(ui.tab === "tools" && ui.toolsSeg === "cpr" && $("#cprCircle"))) cprStop();
  if (!(ui.tab === "tools" && ui.toolsSeg === "cpr")) { clearInterval(cpr.clock); cpr.clock = null; }
}
function renderCpr(el) {
  el.innerHTML = `
    <div class="cpr-wrap"><div id="cprCircle" class="cpr-circle"><div><div class="big">${cpr.bpm}</div><div class="lbl">pro Minute</div></div></div></div>
    <button id="cprToggle" class="btn ${cpr.running ? "tinted-red" : "red"} block" style="font-size:1.25rem;padding:1rem">${cpr.running ? "Stopp" : "Start"}</button>
    <div class="section-header">Tempo</div>
    <div class="group"><div class="cell"><div class="grow t"><span id="bpmV">${cpr.bpm}</span> / min</div>
      <div class="stepper"><button data-d="-5" aria-label="Langsamer">−</button><button data-d="5" aria-label="Schneller">+</button></div></div></div>
    <p class="section-footer">Leitlinie: 100–120/min, Drucktiefe 5–6 cm (Kinder ⅓ des Thorax).</p>
    <div class="section-header">Modus</div>
    <div class="group" id="modes">${Object.entries(MODES).map(([k, m]) => `
      <div class="cell tappable chk ${k === cpr.mode ? "sel" : ""}" data-m="${k}"><div class="grow"><div class="t">${m.t}</div><div class="s">${m.s}</div></div><span class="tick">✓</span></div>`).join("")}</div>
    <div class="section-header">Timer</div>
    <div class="timers">
      <div class="timer"><div class="tl">Gesamt</div><div class="tv" id="tTotal">0:00</div></div>
      <div class="timer"><div class="tl">2-min-Zyklus</div><div class="tv" id="tCycle">2:00</div></div>
      <div class="timer"><div class="tl">Seit Adrenalin</div><div class="tv" id="tAdren">–</div></div>
      <div class="timer"><div class="tl">Schocks</div><div class="tv" id="tShock">${cpr.shocks}</div></div>
    </div>
    <div class="btn-row" style="margin-top:.625rem">
      <button class="btn" id="bAdren">Adrenalin</button>
      <button class="btn" id="bShock">Schock +1</button>
      <button class="btn" id="bCycle">Neuer Zyklus</button>
      <button class="btn tinted-red" id="bReset">Zurücksetzen</button>
    </div>
    <p class="section-footer">Ton läuft auch im Stumm-Modus (iOS 17+), das Display bleibt an. Der Adrenalin-Timer wird nach 3 min rot.</p>`;
  $("#cprToggle", el).addEventListener("click", async () => {
    haptic();
    if (cpr.running) cprStop(); else await cprStart();
    const b = $("#cprToggle", el); b.textContent = cpr.running ? "Stopp" : "Start"; b.className = `btn ${cpr.running ? "tinted-red" : "red"} block`;
    if (!cpr.running) { const c = $("#cprCircle", el); c.className = "cpr-circle"; $(".big", c).textContent = cpr.bpm; $(".lbl", c).textContent = "pro Minute"; }
  });
  $$(".stepper button", el).forEach((b) => b.addEventListener("click", () => {
    cpr.bpm = Math.max(100, Math.min(120, cpr.bpm + Number(b.dataset.d)));
    store.set("cprBpm", cpr.bpm); $("#bpmV", el).textContent = cpr.bpm;
    if (!cpr.running) $("#cprCircle .big", el).textContent = cpr.bpm;
  }));
  $$("#modes .cell", el).forEach((c) => c.addEventListener("click", () => {
    cpr.mode = c.dataset.m; cpr.count = 0; store.set("cprMode", cpr.mode);
    $$("#modes .cell", el).forEach((x) => x.classList.toggle("sel", x === c));
  }));
  $("#bCycle", el).addEventListener("click", () => { cpr.cycleStart = Date.now(); updateClocks(); });
  $("#bAdren", el).addEventListener("click", () => { cpr.adrenAt = Date.now(); haptic(); updateClocks(); toast("Adrenalin-Zeit gesetzt"); });
  $("#bShock", el).addEventListener("click", () => { cpr.shocks++; haptic(); $("#tShock", el).textContent = cpr.shocks; cpr.cycleStart = Date.now(); updateClocks(); });
  $("#bReset", el).addEventListener("click", async () => {
    if (!(await confirmSheet({ title: "Alle CPR-Timer zurücksetzen?", message: "Gesamtzeit, Zyklus, Adrenalin und Schocks werden auf null gesetzt.", action: "Zurücksetzen" }))) return;
    cprStop(); Object.assign(cpr, { startedAt: 0, cycleStart: 0, adrenAt: null, shocks: 0 }); renderCpr(el);
  });
  clearInterval(cpr.clock); cpr.clock = setInterval(updateClocks, 250); updateClocks();
  if (cpr.running) { cancelAnimationFrame(cpr.raf); cpr.raf = requestAnimationFrame(drawLoop); }
}

/* =====================================================================
   PZC + IVENA
   ===================================================================== */
const rmiLookup = new Map(RMI.flatMap(([cat, items]) => items.map(([c, l]) => [c, { label: l, cat }])));
const pzcAgeStr = () => pzc.infant ? "00" : (pzc.age === "" || pzc.age == null) ? null : String(Math.max(0, Math.min(99, parseInt(pzc.age, 10) || 0))).padStart(2, "0");
const pzcCode = () => { const a = pzcAgeStr(); return pzc.rmi && a && pzc.urg ? `${pzc.rmi}${a}${pzc.urg}` : null; };
const savePzc = () => store.set("pzc", pzc);
const regionName = () => (IVENA_REGIONS.find(([id]) => id === config.region) || [0, "Hessen"])[1];
function ivenaUrl(code) {
  const r = `anonymous_oe%5B%5D=${impRegion(config.region)}`;
  return code ? `${IVENA_BASE}?si=&auswahl_ueber_pzc=1&pzc=${encodeURIComponent(code)}&${r}` : `${IVENA_BASE}?${r}`;
}
function rememberPzc() {
  const c = pzcCode(); if (!c) return;
  recentPzc = [c, ...recentPzc.filter((x) => x !== c)].slice(0, 6); store.set("recentPzc", recentPzc);
}

RENDER.pzc = (p) => {
  setNav(rootNav());
  p.innerHTML = `<h1 class="large-title">PZC</h1>`;
  const body = h(`<div></div>`);
  p.append(segmented([["builder", "PZC erstellen"], ["klinik", "Kliniken"]], ui.pzcSeg, (k) => {
    ui.pzcSeg = k; swapBody(body, k === "builder" ? renderPzcBuilder : renderKlinik);
  }), body);
  (ui.pzcSeg === "builder" ? renderPzcBuilder : renderKlinik)(body);
};

function pzcHeroHtml() {
  const a = pzcAgeStr(), info = pzc.rmi ? rmiLookup.get(pzc.rmi) : null;
  const part = (s, n) => (s ? esc(s) : `<span class="ph">${"–".repeat(n)}</span>`);
  return `<div class="pzc-code" aria-label="PZC">${part(pzc.rmi, 3)}<span class="gap"></span>${part(a, 2)}<span class="gap"></span>${part(pzc.urg, 1)}</div>
    <div class="pzc-parts"><span>RMI</span><span>Alter</span><span>Dr.</span></div>
    <div class="pzc-label">${info ? esc(info.label) : '<span class="muted">Rückmeldeindikation wählen</span>'}</div>`;
}

function renderPzcBuilder(el) {
  el.innerHTML = `
    <div class="card pzc-hero" id="pzcHero">${pzcHeroHtml()}</div>
    <a class="btn filled block ivena-btn" id="pIvena" target="_blank" rel="noopener" style="margin-top:.75rem;text-decoration:none">In IVENA anzeigen</a>
    <div class="btn-row" style="margin-top:.5rem"><button class="btn" id="pCopy">Kopieren</button><button class="btn" id="pClear">Leeren</button></div>
    <p class="section-footer" id="pRegion">Gebiet: ${esc(regionName())} · änderbar unter „Kliniken“</p>

    <div class="section-header">Dringlichkeit</div>
    <div class="urg">${PZC_URGENCY.map((u) => `<button class="${u.cls} ${pzc.urg === u.d ? "sel" : ""}" data-u="${u.d}"><span class="dot"></span>${u.d} · ${u.label}</button>`).join("")}</div>
    <p class="section-footer" id="urgDesc">${pzc.urg ? esc(PZC_URGENCY[pzc.urg - 1].desc) : "1 = sofort · 2 = stationär · 3 = ambulant"}</p>

    <div class="section-header">Alter</div>
    <div class="age-row">
      <input class="age-input" type="number" inputmode="numeric" id="pAge" placeholder="Jahre" min="0" max="99" value="${pzc.infant ? "" : esc(pzc.age)}" ${pzc.infant ? "disabled" : ""}>
      <button class="chip ${pzc.infant ? "sel" : ""}" id="pInfant">Säugling &lt; 1 J.</button>
    </div>

    <div id="recentWrap"></div>

    <div class="section-header">Rückmeldeindikation</div>
    <input type="search" class="search" id="pSearch" placeholder="Suchen – z. B. Stroke, 332, Hypo" style="margin-bottom:.6rem" autocomplete="off">
    <div class="group" id="rmiList"></div>
    <p class="section-footer">Codeliste: PZC Bund/Brandenburg V1.0 (2022) – IVENA zeigt die gültige Bezeichnung zur Kontrolle an. Säuglinge 0–11 Monate = Alter 00.</p>`;

  const list = $("#rmiList", el);
  const rowHtml = ([c, l]) => `<div class="cell tappable rmi ${pzc.rmi === c ? "sel" : ""}" data-rmi="${c}"><span class="code">${c}</span><span class="grow">${esc(l)}</span><span class="check">✓</span></div>`;
  const drawList = (q) => {
    q = q.trim().toLowerCase();
    if (!q) list.innerHTML = RMI.map(([cat, items]) => `<details class="cat" ${items.some(([c]) => c === pzc.rmi) ? "open" : ""}><summary class="cell tappable"><span class="grow t">${esc(cat)}</span><span class="chev">›</span></summary>${items.map(rowHtml).join("")}</details>`).join("");
    else {
      const hits = RMI.flatMap(([cat, items]) => items.filter(([c, l]) => String(c).startsWith(q) || l.toLowerCase().includes(q) || cat.toLowerCase().includes(q)));
      list.innerHTML = hits.length ? hits.map(rowHtml).join("") : `<div class="cell muted">Kein Treffer</div>`;
    }
  };
  const drawRecent = () => {
    $("#recentWrap", el).innerHTML = recentPzc.length ? `<div class="section-header">Zuletzt verwendet</div><div class="chips">${recentPzc.map((c) => `<button class="chip mono" data-recent="${esc(c)}">${esc(c.slice(0, 3))} ${esc(c.slice(3, 5))} ${esc(c[5])}</button>`).join("")}</div>` : "";
    $$("[data-recent]", el).forEach((b) => b.addEventListener("click", () => {
      const c = b.dataset.recent; pzc.rmi = Number(c.slice(0, 3)); const a = c.slice(3, 5);
      pzc.infant = a === "00"; pzc.age = pzc.infant ? "" : String(Number(a)); pzc.urg = Number(c[5]);
      savePzc(); renderPzcBuilder(el); scrollTo({ top: 0, behavior: reducedMotion() ? "auto" : "smooth" });
    }));
  };
  const refresh = () => {
    savePzc();
    $("#pzcHero", el).innerHTML = pzcHeroHtml();
    const code = pzcCode(), a = $("#pIvena", el);
    a.href = ivenaUrl(code);
    a.classList.toggle("filled", !!code);
    a.textContent = code ? "In IVENA anzeigen" : "IVENA öffnen (ohne PZC)";
    $("#pCopy", el).disabled = !code;
  };
  drawList(""); drawRecent(); refresh();

  list.addEventListener("click", (e) => {
    const r = e.target.closest("[data-rmi]"); if (!r) return;
    pzc.rmi = Number(r.dataset.rmi); haptic();
    $$(".rmi", list).forEach((x) => x.classList.toggle("sel", x === r));
    refresh(); scrollTo({ top: 0, behavior: reducedMotion() ? "auto" : "smooth" });
  });
  $("#pSearch", el).addEventListener("input", (e) => drawList(e.target.value));
  $$(".urg button", el).forEach((b) => b.addEventListener("click", () => {
    pzc.urg = Number(b.dataset.u); haptic();
    $$(".urg button", el).forEach((x) => x.classList.toggle("sel", x === b));
    $("#urgDesc", el).textContent = PZC_URGENCY[pzc.urg - 1].desc; refresh();
  }));
  $("#pAge", el).addEventListener("input", (e) => { pzc.age = e.target.value; refresh(); });
  $("#pInfant", el).addEventListener("click", (e) => {
    pzc.infant = !pzc.infant; e.currentTarget.classList.toggle("sel", pzc.infant);
    const a = $("#pAge", el); a.disabled = pzc.infant; a.value = pzc.infant ? "" : pzc.age; refresh();
  });
  $("#pIvena", el).addEventListener("click", () => { rememberPzc(); drawRecent(); });
  $("#pCopy", el).addEventListener("click", () => { rememberPzc(); drawRecent(); copy(pzcCode()); });
  $("#pClear", el).addEventListener("click", () => {
    Object.assign(pzc, { rmi: null, age: "", infant: false, urg: null }); savePzc(); renderPzcBuilder(el);
  });
}

function haversine(a, b, c, d) {
  const R = 6371, r = Math.PI / 180, dLat = (c - a) * r, dLon = (d - b) * r;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
let lastPos = null, hospFilter = null, lastRoute = null, lastSosi = null;
/* Fahrstrecke über OSRM (OpenStreetMap-Routing, ohne Schlüssel). Eine Anfrage liefert alle Kliniken.
   Ergebnis: { km: [], min: [] } in Reihenfolge von hospitals, oder null (dann Luftlinie). */
const ROUTERS = ["https://routing.openstreetmap.de/routed-car/table/v1/driving/", "https://router.project-osrm.org/table/v1/driving/"];
async function fetchRoutes(pos) {
  const coords = [`${pos.lon},${pos.lat}`, ...hospitals.map((h) => `${h.lon},${h.lat}`)].join(";");
  for (const base of ROUTERS) {
    try {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 7000);
      const r = await fetch(`${base}${coords}?sources=0&annotations=distance,duration`, { signal: ctl.signal });
      clearTimeout(t);
      const j = await r.json();
      if (j.code !== "Ok") continue;
      return { km: j.distances[0].slice(1).map((d) => (d == null ? null : d / 1000)), min: j.durations[0].slice(1).map((d) => (d == null ? null : d / 60)), n: hospitals.length };
    } catch { /* nächsten Server versuchen */ }
  }
  return null;
}
const sosiRange = (s) => { const a = Math.round(s.lo / 60), b = Math.max(a, Math.round(s.hi / 60)); return a === b ? `${a} min` : `${a}–${b} min`; };
const fmtMin = (m) => (m < 60 ? `${Math.round(m)} min` : `${Math.floor(m / 60)} h ${String(Math.round(m % 60)).padStart(2, "0")}`);
const capOf = (x, k) => { const c = (HOSPITAL_INFO[x.name] || {}).caps || {}; const v = c[k]; return v == null ? null : typeof v === "object" ? v : { v }; };
const HOSP_FILTERS = [["hkl", "Herzkatheter"], ["stroke", "Stroke Unit"], ["trauma", "Trauma"], ["nch", "Neurochirurgie"], ["paed", "Kinder"], ["geb", "Geburtshilfe"], ["psych", "Psychiatrie"], ["gefaess", "Gefäßchirurgie"]];
const SHORT_CAP = { hkl: "HKL", stroke: "Stroke", trauma: "Trauma", nch: "NCH", paed: "Kinder", geb: "Geburt", psych: "Psych" };
function hospTags(x) {
  return Object.keys(SHORT_CAP).filter((k) => capOf(x, k)?.v === 1).map((k) => {
    let t = SHORT_CAP[k];
    const d = capOf(x, k).d || "";
    if (k === "trauma") { const m = d.match(/überregional|regional|lokal/); if (m) t += " " + { "überregional": "überreg.", regional: "reg.", lokal: "lokal" }[m[0]]; }
    if (k === "stroke" && /überregional/.test(d)) t += " überreg.";
    return `<span class="htag">${t}</span>`;
  }).join("");
}
const mapsUrl = (x) => `https://maps.apple.com/?daddr=${Number(x.lat)},${Number(x.lon)}&dirflg=d`;
function renderKlinik(el) {
  const code = pzcCode(), info = pzc.rmi ? rmiLookup.get(pzc.rmi) : null;
  const route = lastRoute && lastRoute.n === hospitals.length ? lastRoute : null;
  let list = hospitals.map((x, i) => {
    const air = lastPos ? haversine(lastPos.lat, lastPos.lon, x.lat, x.lon) : null;
    const km = route && route.km[i] != null ? route.km[i] : air, min = route ? route.min[i] : null;
    const sosi = config.devSosi && lastSosi && lastSosi.length === hospitals.length ? lastSosi[i] : null;
    return { ...x, i, km, min, sosi, sortKey: min ?? (km != null ? km * 1.2 : null) };
  });
  if (hospFilter) list = list.filter((x) => capOf(x, hospFilter)?.v === 1);
  if (lastPos) list.sort((a, b) => a.sortKey - b.sortKey);
  el.innerHTML = `
    <div class="group">
      <div class="cell"><div class="grow"><div class="s">Aktueller PZC</div>
        <div class="t" style="font-family:ui-monospace,Menlo,monospace;font-weight:600;font-size:1.25rem">${code ? `${code.slice(0, 3)} ${code.slice(3, 5)} ${code[5]}` : "–"}</div>
        <div class="s">${info && code ? esc(info.label) : "Kein vollständiger PZC – IVENA zeigt dann die Gebietsübersicht."}</div></div></div>
      <div class="field"><label for="kRegion">IVENA-Gebiet</label>
        <select id="kRegion">${IVENA_REGIONS.map(([id, n]) => `<option value="${id}" ${id === config.region ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></div>
    </div>
    <a class="btn filled block ivena-btn" id="kIvena" href="${ivenaUrl(code)}" target="_blank" rel="noopener" style="margin-top:.75rem;text-decoration:none">${code ? "Aufnahmebereite Kliniken in IVENA" : "IVENA-Übersicht öffnen"}</a>
    <p class="section-footer">IVENA zeigt live, welche Klinik für diesen PZC im gewählten Gebiet aufnahmebereit ist.</p>

    <div class="section-header" style="display:flex;justify-content:space-between;align-items:center">
      <span>Kliniken${lastPos ? (route ? " · Fahrstrecke" : " · Luftlinie") : ""}</span>
      <button class="linkbtn" id="kLoc" style="padding:0;font-size:.8125rem;text-transform:none">${lastPos ? "Aktualisieren" : "Nach Entfernung sortieren"}</button>
    </div>
    <div class="hscroll cat-chips" id="kFilter">${[[null, "Alle"], ...HOSP_FILTERS].map(([k, l]) => `<button class="chip ${hospFilter === k ? "sel" : ""}" data-k="${k ?? ""}">${l}</button>`).join("")}</div>
    <div class="group">${list.length ? list.map((x) => `
      <div class="cell tappable hosp-row" data-h="${x.i}">
        <div class="grow"><div class="t">${esc(x.name)}</div><div class="s">${esc(x.city)}</div>${HOSPITAL_INFO[x.name] ? `<div class="htags">${hospTags(x)}</div>` : ""}</div>
        ${x.km != null ? `<span class="dist">${x.min != null ? `<b>${fmtMin(x.min)}</b><br>` : ""}${x.km.toFixed(1).replace(".", ",")} km${x.sosi ? `<br><span class="sosi-chip">SoSi ${sosiRange(x.sosi)}</span>` : ""}</span>` : ""}
        <a class="round blue" href="${mapsUrl(x)}" target="_blank" rel="noopener" aria-label="Navigation starten">${ICON.nav}</a>
      </div>`).join("") : `<div class="cell"><div class="grow s">Keine Klinik mit diesem Merkmal in deiner Liste.</div></div>`}</div>
    <p class="section-footer">${lastPos ? (route ? "Fahrstrecke und -zeit für PKW ohne Sonderrechte (OpenStreetMap-Routing), sortiert nach Fahrzeit. " + (config.devSosi ? (lastSosi ? "SoSi = geschätzte Fahrzeit mit Sonderrechten (Entwicklung). " : "SoSi-Schätzung wird berechnet … ") : "") : "Fahrstrecke gerade nicht abrufbar (kein Netz?) – angezeigt wird die Luftlinie. ") : ""}Antippen zeigt Fachabteilungen und Notfall-Kompetenzen, der blaue Knopf startet die Navigation. Kliniken änderst du in den Einstellungen.</p>`;
  $$("#kFilter .chip", el).forEach((b) => b.addEventListener("click", () => { hospFilter = b.dataset.k || null; haptic(); renderKlinik(el); }));
  $$(".hosp-row", el).forEach((r) => r.addEventListener("click", (e) => {
    if (e.target.closest("a")) return;
    const x = hospitals[+r.dataset.h];
    pushPage((pg) => renderHospital(pg, +r.dataset.h, () => renderKlinik(el)), detailNav(x.name, "PZC"));
  }));
  $("#kRegion", el).addEventListener("change", (e) => {
    config.region = Number(e.target.value); store.set("config", config);
    $("#kIvena", el).href = ivenaUrl(code); toast("Gebiet: " + regionName());
  });
  $("#kIvena", el).addEventListener("click", () => rememberPzc());
  $("#kLoc", el).addEventListener("click", () => {
    if (!navigator.geolocation) return toast("Standort nicht verfügbar");
    toast("Standort wird bestimmt …");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        // nur neu zeichnen, solange die Klinikliste noch zu sehen ist (nicht nach Wechsel zu „PZC erstellen“)
        const showing = () => el.isConnected && ui.tab === "pzc" && ui.pzcSeg === "klinik";
        lastPos = { lat: pos.coords.latitude, lon: pos.coords.longitude }; lastRoute = null;
        if (showing()) renderKlinik(el); toast("Fahrstrecken werden berechnet …");
        lastRoute = await fetchRoutes(lastPos);
        if (showing()) renderKlinik(el);
        if (!lastRoute) return toast("Fahrstrecke nicht verfügbar – Luftlinie");
        if (config.devSosi) {
          lastSosi = await sosiForAll(lastPos, hospitals);
          if (showing()) renderKlinik(el);
        }
      },
      () => toast("Standortfreigabe fehlt"), { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
  });
}

/* =====================================================================
   KINDER
   ===================================================================== */
RENDER.kinder = (p) => {
  setNav(rootNav());
  const s = store.get("kidAge", { val: "", unit: "J" });
  p.innerHTML = `
    <h1 class="large-title">Kinder</h1>
    <div class="group"><div class="cell tappable" id="kPat"><div class="letter sm">PAT</div><div class="grow"><div class="t">Pädiatrisches Beurteilungsdreieck</div><div class="s">Aussehen · Atemarbeit · Hautdurchblutung</div></div><span class="chev">›</span></div></div>
    <div class="section-header">Rechner nach Alter</div>
    <div class="age-row">
      <input class="age-input" type="number" inputmode="decimal" id="kAge" placeholder="Alter" value="${esc(s.val)}">
      <div id="kUnitWrap" style="width:10rem"></div>
    </div>
    <div class="age-row" style="margin-top:.5rem">
      <input class="age-input" type="number" inputmode="decimal" id="kKg" placeholder="Gewicht in kg (optional)">
    </div>
    <div id="kOut"></div>
    <div class="section-header">Normwerte</div>
    <div class="card hscroll" style="padding:.25rem .5rem .5rem;overflow-x:auto">
      <table class="vt" id="kTable"><tr><th>Alter</th><th>HF</th><th>AF</th><th>RR sys</th><th>kg</th></tr>
        ${PEDS_TABLE.map((r, i) => `<tr data-r="${i}"><td>${r.age}</td><td>${r.hf}</td><td>${r.af}</td><td>${r.rr}</td><td>${r.kg}</td></tr>`).join("")}</table>
    </div>
    <p class="section-footer">Orientierungswerte – Trend und Gesamteindruck (pädiatrisches Beurteilungsdreieck) zählen mehr als Einzelwerte. Gewicht nach APLS, Dosierungen nach ERC 2021. Maßgeblich sind die Vorgaben des ÄLRD.</p>`;
  let unit = s.unit;
  const segEl = segmented([["M", "Monate"], ["J", "Jahre"]], unit, (k) => { unit = k; calc(); });
  segEl.style.margin = "0"; $("#kUnitWrap", p).append(segEl);
  const out = $("#kOut", p);
  const calc = () => {
    const val = parseFloat($("#kAge", p).value);
    store.set("kidAge", { val: $("#kAge", p).value, unit });
    $$("#kTable tr", p).forEach((r) => r.classList.remove("hl"));
    if (isNaN(val)) { out.innerHTML = ""; return; }
    if (val < 0) { out.innerHTML = `<p class="section-footer">Bitte ein Alter ab 0 eingeben.</p>`; return; }
    const years = unit === "M" ? val / 12 : val, months = unit === "M" ? val : val * 12;
    const est = months < 12 ? 0.5 * months + 4 : years <= 5 ? 2 * years + 8 : 3 * years + 7;
    const kgIn = parseFloat($("#kKg", p).value), kg = !isNaN(kgIn) && kgIn > 0 ? kgIn : est;
    const r = (x, d = 0) => x.toLocaleString("de-DE", { maximumFractionDigits: d, minimumFractionDigits: d });
    const ri = months < 1 ? 0 : months < 12 ? 1 : years < 3 ? 2 : years < 6 ? 3 : years <= 12 ? 4 : 5, row = PEDS_TABLE[ri];
    $(`#kTable tr[data-r="${ri}"]`, p).classList.add("hl");
    const items = [
      ["Gewicht", `${r(kg, 1)} kg${isNaN(kgIn) ? " (geschätzt)" : ""}`],
      ["Herzfrequenz", row.hf + " /min"], ["Atemfrequenz", row.af + " /min"], ["RR systolisch", row.rr + " mmHg"],
      ...(years >= 1 && years <= 10 ? [["RR sys Untergrenze", `${Math.round(70 + 2 * years)} mmHg`]] : []),
      ["Tubus ID", years >= 1 ? `${r(years / 4 + 3.5, 1)} mit / ${r(years / 4 + 4, 1)} ohne Cuff` : "3,0–3,5 mit Cuff"],
    ];
    const drugs = [
      ["Defibrillation 4 J/kg", `${Math.round(Math.min(4 * kg, 360))} J`],
      ["Adrenalin 10 µg/kg", `${r(Math.min(0.01 * kg, 1), 2)} mg`],
      ["Amiodaron 5 mg/kg", `${Math.round(Math.min(5 * kg, 300))} mg`],
      ["Volumenbolus 10 ml/kg", `${Math.round(10 * kg)} ml`],
      ["Glukose 0,2 g/kg", `${r(2 * kg)} ml G10`],
    ];
    const g = (arr) => `<div class="group kv">${arr.map(([k, v]) => `<div class="cell"><div class="grow t">${k}</div><div class="val">${v}</div></div>`).join("")}</div>`;
    out.innerHTML = `<div class="section-header">Werte</div>${g(items)}<div class="section-header">Reanimation · 15 : 2</div>${g(drugs)}`;
  };
  $("#kPat", p).addEventListener("click", () => pushPage((pg) => renderPat(pg), detailNav("Beurteilungsdreieck", "Kinder")));
  $("#kAge", p).addEventListener("input", calc);
  $("#kKg", p).addEventListener("input", calc);
  calc();
};

/* =====================================================================
   SCHEMATA + RECHNER
   ===================================================================== */
const CALCS = [
  { id: "gcs", title: "Glasgow Coma Scale", sub: "GCS 3–15", type: "points", groups: [
    ["Augen öffnen", [[4, "spontan"], [3, "auf Ansprache"], [2, "auf Schmerzreiz"], [1, "keine Reaktion"]]],
    ["Verbale Reaktion", [[5, "orientiert"], [4, "verwirrt"], [3, "inadäquate Worte"], [2, "unverständliche Laute"], [1, "keine"]]],
    ["Motorische Reaktion", [[6, "befolgt Aufforderungen"], [5, "gezielte Schmerzabwehr"], [4, "ungezielte Abwehr / Wegziehen"], [3, "Beugesynergismen"], [2, "Strecksynergismen"], [1, "keine"]]],
  ], interpret: (s) => (s <= 8 ? "Schwere Bewusstseinsstörung – Atemwegssicherung erwägen" : s <= 12 ? "Mittelschwere Bewusstseinsstörung" : "Leichte bzw. keine Störung") },
  { id: "apgar", title: "APGAR", sub: "Neugeborene · nach 1, 5, 10 min", type: "points", groups: [
    ["Atmung", [[0, "keine"], [1, "unregelmäßig, flach"], [2, "regelmäßig, schreit"]]],
    ["Puls", [[0, "kein"], [1, "< 100 /min"], [2, "> 100 /min"]]],
    ["Grundtonus", [[0, "schlaff"], [1, "träge Flexion"], [2, "aktive Bewegung"]]],
    ["Aussehen", [[0, "blau / blass"], [1, "Stamm rosig, Extremitäten blau"], [2, "rosig"]]],
    ["Reflexe", [[0, "keine"], [1, "Grimassieren"], [2, "Schreien, Husten, Niesen"]]],
  ], interpret: (s) => (s >= 7 ? "Lebensfrisch" : s >= 4 ? "Mäßige Depression" : "Schwere Depression") },
  { id: "news2", title: "NEWS2", sub: "National Early Warning Score · Verschlechterungsrisiko", type: "points", groups: [
    ["Atemfrequenz", [[3, "≤ 8 /min"], [1, "9–11 /min"], [0, "12–20 /min"], [2, "21–24 /min"], [3, "≥ 25 /min"]]],
    ["SpO₂", [[3, "≤ 91 %"], [2, "92–93 %"], [1, "94–95 %"], [0, "≥ 96 %"]]],
    ["Sauerstoffgabe", [[2, "ja – O₂ läuft"], [0, "nein – Raumluft"]]],
    ["Temperatur", [[3, "≤ 35,0 °C"], [1, "35,1–36,0 °C"], [0, "36,1–38,0 °C"], [1, "38,1–39,0 °C"], [2, "≥ 39,1 °C"]]],
    ["RR systolisch", [[3, "≤ 90 mmHg"], [2, "91–100 mmHg"], [1, "101–110 mmHg"], [0, "111–219 mmHg"], [3, "≥ 220 mmHg"]]],
    ["Herzfrequenz", [[3, "≤ 40 /min"], [1, "41–50 /min"], [0, "51–90 /min"], [1, "91–110 /min"], [2, "111–130 /min"], [3, "≥ 131 /min"]]],
    ["Bewusstsein", [[0, "wach (A)"], [3, "neu verwirrt, reagiert nur auf Ansprache / Schmerz oder gar nicht (CVPU)"]]],
  ], note: "Werte nach der NEWS2-Tabelle im Hessenalgorithmus Sepsis (K19). Vorerkrankungen wie COPD (chronisch niedrige SpO₂) bei der Bewertung berücksichtigen.",
  algo: "K19",
  interpret: (s, sel) => (s >= 7 ? "Hohes Risiko – Notarzt, kritisch krank" : s >= 5 ? "Mittleres Risiko – an Sepsis denken (K19), NA-Nachforderung prüfen" : sel.includes(3) ? "Geringes bis mittleres Risiko – ein Parameter mit 3 Punkten" : "Geringes Risiko") },
  { id: "qsofa", title: "qSOFA", sub: "Sepsis-Screening", type: "check", items: [
    "Atemfrequenz ≥ 22 /min", "RR systolisch ≤ 100 mmHg", "Veränderter Bewusstseinszustand (GCS < 15)",
  ], newer: { to: "news2", text: "Der NEWS2-Score ist aktueller und wird im Hessenalgorithmus Sepsis (K19) verwendet. qSOFA allein gilt als Screening als zu wenig empfindlich." },
  interpret: (n) => (n >= 2 ? "Erhöhtes Risiko – bei Infektverdacht an Sepsis denken (PZC 373)" : "qSOFA negativ – Sepsis damit nicht ausgeschlossen") },
  { id: "fast4d", title: "FAST-4D", sub: "Schlaganfall · Konzept Mittelhessen", type: "check", items: [
    "Face – Gesichtslähmung", "Arm – Absinken / Pronation", "Speech – Sprach-/Sprechstörung",
    "Doppelbilder", "Gesichtsfelddefekt", "Dreh-/Schwankschwindel", "Dysmetrie / Ataxie",
  ], extra: "Time: Symptombeginn bzw. „last seen well“ dokumentieren.",
  interpret: (n) => (n === 0 ? "Kein Symptom ausgewählt" : n >= 4 ? "≥ 4: ggf. direkt endovaskuläres Zentrum (Thrombektomie)" : "Stroke-Verdacht → Stroke Unit (≤ 24 h nächste, > 24 h nächste freie)") },
  { id: "nexus", title: "NEXUS", sub: "HWS-Verletzung unwahrscheinlich?", type: "check", items: [
    "Kein Druckschmerz über der HWS-Mittellinie", "Kein fokal-neurologisches Defizit", "Normale Vigilanz",
    "Keine Intoxikation", "Keine ablenkende, schmerzhafte Verletzung",
  ], interpret: (n, t) => (n === t ? "Alle erfüllt – HWS-Verletzung unwahrscheinlich" : `${t - n} nicht erfüllt – HWS-Verletzung möglich`) },
  { id: "skips", title: "S-KIPS", sub: "Indikation Beckenschlinge", type: "check", items: [
    "Schock (hämodynamisch instabil) – Pflicht", "Kinematik passend", "Inspektion auffällig", "Palpation auffällig", "Schmerzen im Becken",
  ], interpret: (n, t, sel) => (sel[0] && n >= 2 ? "Indikation zur Beckenschlinge gegeben" : !sel[0] ? "Kein Schock – keine Indikation nach S-KIPS" : "Schock, aber noch kein weiteres Kriterium") },
  { id: "si", title: "Schockindex", sub: "HF ÷ RR systolisch", type: "si" },
  { id: "o2", title: "Sauerstoffrechner", sub: "Flascheninhalt und Reichweite", type: "o2" },
  { id: "map", title: "Mittlerer arterieller Blutdruck", sub: "MAD aus Systole und Diastole", type: "map" },
  { id: "ccsr", title: "Canadian C-Spine Rule", sub: "HWS-Immobilisation / Bildgebung nötig?", type: "ccsr" },
];

/* Slider-Zeile im iOS-Stil: diskrete Werte, Beschriftung „Label: Wert“ */
function sliderCell(label, values, value, fmt, onChange) {
  let i = Math.max(0, values.indexOf(value));
  const el = h(`<div class="cell slider-cell"><div class="sl-label">${esc(label)}: <b></b></div>
    <input type="range" class="ios" min="0" max="${values.length - 1}" step="1" value="${i}" aria-label="${esc(label)}"></div>`);
  const inp = $("input", el), out = $("b", el);
  const paint = () => { out.textContent = fmt(values[i]); inp.style.setProperty("--p", (i / (values.length - 1)) * 100 + "%"); };
  inp.addEventListener("input", () => { const n = +inp.value; if (n !== i) { i = n; paint(); onChange(values[i]); } });
  paint();
  return el;
}
const range = (a, b, s = 1) => Array.from({ length: Math.round((b - a) / s) + 1 }, (_, k) => +(a + k * s).toFixed(2));
const deNum = (x, d = 0) => x.toLocaleString("de-DE", { maximumFractionDigits: d });

function renderO2(p, head) {
  const st = store.get("o2calc", { size: 10, bar: 200, flow: 10 });
  p.innerHTML = head + `<div class="section-header">Berechnung des Flascheninhalts</div><div class="group" id="g1"></div>
    <div class="section-header">Berechnung des Sauerstoffverbrauchs</div><div class="group" id="g2"></div>
    <p class="section-footer">Inhalt = Flaschengröße × Druck. Rechnung bis zur leeren Flasche – Restdruck als Reserve einplanen und rechtzeitig wechseln.</p>`;
  const vol = h(`<div class="cell result-big"><div class="grow">Gesamtvolumen:</div><div class="val"></div></div>`);
  const dur = h(`<div class="cell result-big"><div class="grow">Sauerstoff für circa:</div><div class="val"></div></div>`);
  const upd = () => {
    store.set("o2calc", st);
    const v = st.size * st.bar, min = Math.floor(v / st.flow), hh = Math.floor(min / 60), mm = min % 60;
    $(".val", vol).textContent = `${deNum(v)} Liter`;
    $(".val", dur).textContent = v <= 0 ? "kein Vorrat"
      : hh ? `${hh} ${hh === 1 ? "Stunde" : "Stunden"}${mm ? ` ${mm} Min.` : ""}` : `${mm} ${mm === 1 ? "Minute" : "Minuten"}`;
  };
  $("#g1", p).append(
    sliderCell("Flaschengröße", [0.8, 1, 2, 2.5, 3, 5, 10, 11], st.size, (x) => `${deNum(x, 1)} Liter`, (x) => { st.size = x; upd(); }),
    sliderCell("Flaschendruck", range(0, 300, 10), st.bar, (x) => `${x} bar`, (x) => { st.bar = x; upd(); }), vol);
  $("#g2", p).append(
    sliderCell("Flow", [0.5, ...range(1, 15), 20, 25], st.flow, (x) => `${deNum(x, 1)} l/min`, (x) => { st.flow = x; upd(); }), dur);
  upd();
}

function renderMap(p, head) {
  const st = store.get("mapcalc", { sys: 120, dia: 80 });
  p.innerHTML = head + `<div class="section-header">Berechnung</div><div class="group" id="g1"></div>
    <div class="section-header">Ergebnis</div><div class="group kv" id="g2"></div>
    <p class="section-footer">MAD ≈ Diastole + (Systole − Diastole) ÷ 3. Für eine ausreichende Organperfusion wird meist ein MAD ≥ 65 mmHg angestrebt.</p>`;
  const res = h(`<div class="cell result-big"><div class="grow">MAD:</div><div class="val"></div></div>`);
  const txt = h(`<div class="cell"><div class="grow s" style="margin:0"></div></div>`);
  const upd = () => {
    store.set("mapcalc", st);
    if (st.dia > st.sys) { $(".val", res).textContent = "–"; $(".grow", txt).textContent = "Diastole größer als Systole – Werte prüfen"; $(".grow", txt).style.color = "var(--orange)"; return; }
    const m = st.dia + (st.sys - st.dia) / 3;
    $(".val", res).textContent = `${deNum(m, 1)} mmHg`;
    const [c, t] = m < 65 ? ["var(--red)", "Erniedrigt – Organperfusion gefährdet"] : m > 105 ? ["var(--orange)", "Erhöht"] : ["var(--green)", "Im Zielbereich (65–105 mmHg)"];
    Object.assign($(".grow", txt), { textContent: t }); $(".grow", txt).style.color = c;
  };
  $("#g1", p).append(
    sliderCell("Systole", range(40, 250), st.sys, (x) => `${x} mmHg`, (x) => { st.sys = x; upd(); }),
    sliderCell("Diastole", range(20, 150), st.dia, (x) => `${x} mmHg`, (x) => { st.dia = x; upd(); }));
  $("#g2", p).append(res, txt);
  upd();
}

const CCSR_HIGH = [
  ["Alter ≥ 65 Jahre", ""],
  ["Gefährlicher Unfallmechanismus", "Sturz ≥ 1 m bzw. 5 Stufen, axiale Stauchung (z. B. Kopfsprung), Hochrasanz > 100 km/h, Überschlag, Herausschleudern, Quad-/Motorradunfall, Fahrradkollision"],
  ["Parästhesien in den Extremitäten", ""],
];
const CCSR_LOW = [
  ["Einfacher Auffahrunfall", "nicht: in Gegenverkehr geschoben, von Bus/Lkw getroffen, Überschlag, Hochgeschwindigkeit"],
  ["Sitzend angetroffen", ""],
  ["Zu irgendeinem Zeitpunkt gehfähig", ""],
  ["Nackenschmerz erst verzögert aufgetreten", ""],
  ["Kein Druckschmerz über der HWS-Mittellinie", ""],
];
function renderCcsr(p, head) {
  const hi = CCSR_HIGH.map(() => false), lo = CCSR_LOW.map(() => false);
  let rot = null;
  const list = (arr, key, warn) => `<div class="group">${arr.map(([t, s], i) => `<div class="cell tappable chk${warn ? " warn" : ""}" data-k="${key}" data-i="${i}"><span class="box">✓</span><div class="grow"><div class="t">${esc(t)}</div>${s ? `<div class="s">${esc(s)}</div>` : ""}</div></div>`).join("")}</div>`;
  p.innerHTML = head + `<div class="score-bar"><div class="st" id="cTxt"></div><div class="sv" id="cV" style="font-size:1.75rem"></div></div>
    <div class="section-header">1 · Hochrisikofaktor vorhanden?</div>${list(CCSR_HIGH, "hi", true)}
    <div class="section-header">2 · Niedrigrisikofaktor vorhanden?</div>${list(CCSR_LOW, "lo", false)}
    <p class="section-footer">Mindestens einer muss zutreffen, damit die Beweglichkeit sicher geprüft werden kann.</p>
    <div id="step3"><div class="section-header">3 · Aktive Rotation 45° nach links und rechts möglich?</div><div id="rotSeg"></div>
    <p class="section-footer">Patient dreht den Kopf selbst – nicht passiv bewegen.</p></div>
    <div class="notice"><span class="ico">ⓘ</span><span>Gilt nur für wache (GCS 15), stabile Patient:innen ab 16 Jahren nach stumpfem Trauma. Nicht anwendbar bei penetrierendem Trauma, akuter Lähmung, bekannter WS-Erkrankung oder Schwangerschaft.</span></div>
    <button class="btn block" id="cReset" style="margin-top:1.5rem">Zurücksetzen</button>`;
  const segWrap = $("#rotSeg", p);
  const mkSeg = () => { segWrap.innerHTML = ""; const s = segmented([["ja", "Ja"], ["nein", "Nein"]], rot, (k) => { rot = k; haptic(); upd(); }); s.style.margin = "0"; segWrap.append(s); };
  const upd = () => {
    const anyHi = hi.some(Boolean), anyLo = lo.some(Boolean);
    $("#step3", p).style.opacity = anyHi || !anyLo ? ".4" : "1";
    $("#step3", p).style.pointerEvents = anyHi || !anyLo ? "none" : "";
    let txt, ok = null;
    if (anyHi) { txt = "Hochrisiko → Immobilisation / Bildgebung"; ok = false; }
    else if (!anyLo) txt = "Kein Hochrisiko. Gibt es einen Niedrigrisikofaktor? (sonst Immobilisation)";
    else if (!rot) txt = "Jetzt aktive Rotation prüfen";
    else if (rot === "nein") { txt = "Rotation nicht möglich → Immobilisation / Bildgebung"; ok = false; }
    else { txt = "HWS-Bildgebung nicht erforderlich – Immobilisation verzichtbar"; ok = true; }
    $("#cTxt", p).textContent = txt;
    const v = $("#cV", p);
    v.textContent = ok === null ? "…" : ok ? "✓" : "!";
    v.style.color = ok === null ? "var(--label-2)" : ok ? "var(--green)" : "var(--red)";
  };
  $$(".chk", p).forEach((o) => o.addEventListener("click", () => {
    const arr = o.dataset.k === "hi" ? hi : lo; arr[+o.dataset.i] = !arr[+o.dataset.i];
    o.classList.toggle("sel"); haptic(); upd();
  }));
  $("#cReset", p).addEventListener("click", () => { hi.fill(false); lo.fill(false); rot = null; $$(".chk", p).forEach((x) => x.classList.remove("sel")); mkSeg(); upd(); scrollTo({ top: 0, behavior: "smooth" }); });
  mkSeg(); upd();
}

/* Neunerregel – Regionen antippen, Summe in % KOF */
function renderBurn(p, s) {
  let age = "erw", palms = 0;
  const sel = new Set();
  p.innerHTML = `<h1 class="large-title">${esc(s.title)}</h1><p class="subtitle">${esc(s.sub)}</p>
    <div class="score-bar"><div class="st" id="bTxt">Verbrannte Regionen antippen</div><div class="sv" id="bV">0 %</div></div>
    <div id="bSeg"></div><div class="group" id="bList" style="margin-top:.75rem"></div>
    <div class="section-header">Kleine Areale</div>
    <div class="group"><div class="field"><label for="bPalm">Handflächen</label><input id="bPalm" type="number" inputmode="numeric" min="0" placeholder="Anzahl (je ≈ 1 %)"></div></div>
    <p class="section-footer">Handfläche des Patienten inkl. Finger ≈ 1 % KOF.</p>
    <div class="notice"><span class="ico">ⓘ</span><span>Nur Verbrennungen ab <b>Grad 2</b> mitzählen – reine Rötung (Grad 1) nicht. Kinder: pro Lebensjahr ab 1 J. Kopf −1 %, jedes Bein +0,5 %; ab ca. 10 J. Erwachsenenwerte. Brandverletztenzentrum v. a. bei großer Ausdehnung oder Beteiligung von Gesicht, Händen, Füßen, Genitalien, Gelenken oder Inhalationstrauma erwägen.</span></div>
    <button class="btn block" id="bReset" style="margin-top:1.5rem">Zurücksetzen</button>`;
  const list = $("#bList", p);
  const draw = () => {
    list.innerHTML = BURN_REGIONS[age].map(([n, v], i) => `<div class="cell tappable chk warn${sel.has(i) ? " sel" : ""}" data-i="${i}"><span class="box">✓</span><span class="grow t">${esc(n)}</span><span class="val" style="font-variant-numeric:tabular-nums">${v} %</span></div>`).join("");
    $$(".chk", list).forEach((o) => o.addEventListener("click", () => { const i = +o.dataset.i; sel.has(i) ? sel.delete(i) : sel.add(i); o.classList.toggle("sel"); haptic(); upd(); }));
  };
  const upd = () => {
    const sum = Math.min(100, [...sel].reduce((a, i) => a + BURN_REGIONS[age][i][1], 0) + palms);
    $("#bV", p).textContent = `${sum} %`;
    $("#bTxt", p).textContent = sum === 0 ? "Verbrannte Regionen antippen" : `% KOF (Grad 2–3) · ${age === "erw" ? "Erwachsene" : age === "kind" ? "Kind ~ 5 J." : "Säugling"}`;
  };
  const seg = segmented([["erw", "Erwachsene"], ["kind", "Kind ~ 5 J."], ["sgl", "Säugling"]], age, (k) => { age = k; sel.clear(); draw(); upd(); });
  seg.style.margin = "0"; $("#bSeg", p).append(seg);
  $("#bPalm", p).addEventListener("input", (e) => { palms = Math.max(0, parseInt(e.target.value) || 0); upd(); });
  $("#bReset", p).addEventListener("click", () => { sel.clear(); palms = 0; $("#bPalm", p).value = ""; draw(); upd(); scrollTo({ top: 0, behavior: "smooth" }); });
  draw(); upd();
}

/* Pädiatrisches Beurteilungsdreieck */
const PAT_RESULT = {
  "": ["Stabil – weiter mit xABCDE", "var(--green)"],
  a: ["Primäre ZNS-Störung oder systemisches Problem (z. B. Hypoglykämie, Intoxikation, Krampfanfall, Sepsis)", "var(--orange)"],
  b: ["Respiratorische Belastung (Distress)", "var(--orange)"],
  c: ["Kompensierter Schock", "var(--orange)"],
  ab: ["Respiratorisches Versagen", "var(--red)"],
  ac: ["Dekompensierter Schock", "var(--red)"],
  bc: ["Respiratorische Belastung mit Kreislaufzeichen – an Schock denken, engmaschig neu beurteilen", "var(--orange)"],
  abc: ["Kardiopulmonales Versagen – sofort handeln", "var(--red)"],
};
function renderPat(p) {
  const sel = PAT_SIDES.map((s) => s.items.map(() => false));
  p.innerHTML = `<h1 class="large-title">Beurteilungsdreieck</h1><p class="subtitle">Pädiatrischer Ersteindruck in wenigen Sekunden – ohne Anfassen</p>
    <div class="score-bar"><div class="st" id="pTxt"></div></div>
    <svg class="pat-tri" viewBox="0 0 160 140" aria-hidden="true">
      <line id="triA" x1="80" y1="12" x2="14" y2="122"/><line id="triB" x1="80" y1="12" x2="146" y2="122"/><line id="triC" x1="14" y1="122" x2="146" y2="122"/>
      <text x="38" y="66" style="text-anchor:end">Aussehen</text><text x="122" y="66" style="text-anchor:start">Atmung</text><text x="80" y="138">Haut</text></svg>
    <p class="section-footer" style="margin-top:0;text-align:center">Antippen, was <b>auffällig</b> ist.</p>
    ${PAT_SIDES.map((s, si) => `<div class="section-header">${esc(s.title)} · ${esc(s.sub)}</div><div class="group">${s.items.map(([t, d], i) => `<div class="cell tappable chk warn" data-s="${si}" data-i="${i}"><span class="box">✓</span><div class="grow"><div class="t">${esc(t)}</div>${d ? `<div class="s">${esc(d)}</div>` : ""}</div></div>`).join("")}</div>`).join("")}
    <button class="btn block" id="pReset" style="margin-top:1.5rem">Zurücksetzen</button>`;
  const upd = () => {
    const bad = PAT_SIDES.map((s, si) => sel[si].some(Boolean));
    ["triA", "triB", "triC"].forEach((id, i) => $("#" + id, p).classList.toggle("bad", bad[i]));
    const [t, c] = PAT_RESULT[PAT_SIDES.filter((_, i) => bad[i]).map((s) => s.id).join("")];
    const el = $("#pTxt", p); el.textContent = t; el.style.color = c;
  };
  $$(".chk", p).forEach((o) => o.addEventListener("click", () => {
    const s = +o.dataset.s, i = +o.dataset.i; sel[s][i] = !sel[s][i]; o.classList.toggle("sel"); haptic(); upd();
  }));
  $("#pReset", p).addEventListener("click", () => { sel.forEach((a) => a.fill(false)); $$(".chk", p).forEach((x) => x.classList.remove("sel")); upd(); scrollTo({ top: 0, behavior: "smooth" }); });
  upd();
}

RENDER.schema = (p) => {
  setNav(rootNav());
  p.innerHTML = `<h1 class="large-title">Schemata</h1>`;
  const body = h(`<div></div>`);
  const draw = (b) => {
    if (ui.schemaSeg === "kinder") { // Kinder-Bereich (früher eigener Reiter)
      RENDER.kinder(b); $("h1.large-title", b)?.remove();
      return;
    }
    b.innerHTML = ui.schemaSeg === "schemata"
      ? `<div class="group">${SCHEMES.map((s) => `<div class="cell tappable" data-s="${s.id}"><div class="letter sm">${esc(s.abbr || s.title.replace(/[^A-Za-z0-9]/g, "").slice(0, 5))}</div><div class="grow"><div class="t">${esc(s.title)}</div><div class="s">${esc(s.sub)}</div></div><span class="chev">›</span></div>`).join("")}</div>`
      : `<div class="group">${CALCS.map((c) => `<div class="cell tappable" data-c="${c.id}"><div class="grow"><div class="t">${esc(c.title)}</div><div class="s">${esc(c.sub)}</div></div><span class="chev">›</span></div>`).join("")}</div>`;
    $$("[data-s]", b).forEach((r) => r.addEventListener("click", () => {
      const s = SCHEMES.find((x) => x.id === r.dataset.s);
      pushPage((pg) => renderSchemeDetail(pg, s), detailNav(s.title, "Schemata"));
    }));
    $$("[data-c]", b).forEach((r) => r.addEventListener("click", () => {
      const c = CALCS.find((x) => x.id === r.dataset.c);
      pushPage((pg) => renderCalc(pg, c), detailNav(c.title, "Rechner"));
    }));
  };
  p.append(segmented([["schemata", "Schemata"], ["rechner", "Rechner"], ["kinder", "Kinder"]], ui.schemaSeg, (k) => { ui.schemaSeg = k; swapBody(body, draw); }), body);
  draw(body);
};

function renderSchemeDetail(p, s) {
  if (s.type === "burn") return renderBurn(p, s);
  p.innerHTML = `<h1 class="large-title">${esc(s.title)}</h1><p class="subtitle">${esc(s.sub)}</p>
    <div class="group">${s.items.map(([l, t, d]) => `<div class="cell scheme-item"><div class="letter">${esc(l)}</div><div class="grow"><div class="t">${esc(t)}</div><div class="s">${esc(d)}</div></div></div>`).join("")}</div>
    ${s.note ? `<div class="notice"><span class="ico">ⓘ</span><span>${esc(s.note)}</span></div>` : ""}`;
}

function renderCalc(p, c) {
  const head = `<h1 class="large-title">${esc(c.title)}</h1><p class="subtitle">${esc(c.sub)}</p>`;
  if (c.type === "o2") return renderO2(p, head);
  if (c.type === "map") return renderMap(p, head);
  if (c.type === "ccsr") return renderCcsr(p, head);
  if (c.type === "si") {
    p.innerHTML = head + `<div class="score-bar"><div class="st" id="cTxt">HF und RR eingeben</div><div class="sv" id="cV">–</div></div>
      <div class="group"><div class="field"><label for="siHf">HF</label><input id="siHf" type="number" inputmode="numeric" placeholder="/min"></div>
      <div class="field"><label for="siRr">RR sys</label><input id="siRr" type="number" inputmode="numeric" placeholder="mmHg"></div></div>
      <p class="section-footer">SI &gt; 1 spricht für relevanten Volumenmangel bzw. Schock. Bei Kindern, Älteren und unter Betablockern eingeschränkt aussagekräftig.</p>`;
    const calc = () => {
      const hf = +$("#siHf", p).value, rr = +$("#siRr", p).value;
      if (!hf || !rr) { $("#cV", p).textContent = "–"; $("#cTxt", p).textContent = "HF und RR eingeben"; return; }
      const si = hf / rr; $("#cV", p).textContent = si.toFixed(2).replace(".", ",");
      $("#cTxt", p).textContent = si > 1 ? "Schock wahrscheinlich" : si >= 0.7 ? "Grenzwertig" : "Normal";
    };
    $("#siHf", p).addEventListener("input", calc); $("#siRr", p).addEventListener("input", calc);
    return;
  }
  if (c.type === "points") {
    const sel = c.groups.map(() => null);
    p.innerHTML = head + `<div class="score-bar"><div class="st" id="cTxt"></div><div class="sv" id="cV">–</div></div>` +
      c.groups.map(([g, opts], gi) => `<div class="section-header">${esc(g)}</div><div class="group">${opts.map(([pt, l]) => `<div class="cell tappable opt" data-g="${gi}" data-p="${pt}"><span class="pts">${pt}</span><span class="grow t">${esc(l)}</span><span class="tick">✓</span></div>`).join("")}</div>`).join("") +
      (c.note ? `<p class="section-footer">${esc(c.note)}</p>` : "") +
      (c.algo && typeof ALGO_BY_ID !== "undefined" && ALGO_BY_ID[c.algo] ? `<div class="group" style="margin-top:1rem"><div class="cell tappable" id="cAlgo"><div class="letter sm">${esc(c.algo)}</div><div class="grow"><div class="t">${esc(ALGO_BY_ID[c.algo].title)}</div><div class="s">Zum Algorithmus</div></div><span class="chev">›</span></div></div>` : "") +
      `<button class="btn block" id="cReset" style="margin-top:1.5rem">Zurücksetzen</button>`;
    const upd = () => {
      const chosen = sel.filter((x) => x != null).length, sum = sel.reduce((a, b) => a + (b ?? 0), 0);
      $("#cV", p).textContent = chosen ? sum : "–";
      $("#cTxt", p).textContent = chosen === sel.length ? c.interpret(sum, sel) : `${chosen} von ${sel.length} ausgewählt`;
    };
    $("#cAlgo", p)?.addEventListener("click", () => openAlgo(c.algo, c.title));
    $$(".opt", p).forEach((o) => o.addEventListener("click", () => {
      const g = +o.dataset.g; sel[g] = +o.dataset.p; haptic();
      $$(`.opt[data-g="${g}"]`, p).forEach((x) => x.classList.toggle("sel", x === o)); upd();
    }));
    $("#cReset", p).addEventListener("click", () => { sel.fill(null); $$(".opt", p).forEach((x) => x.classList.remove("sel")); upd(); scrollTo({ top: 0, behavior: "smooth" }); });
    return upd();
  }
  const sel = c.items.map(() => false);
  p.innerHTML = head + `<div class="score-bar"><div class="st" id="cTxt"></div><div class="sv" id="cV">0</div></div>
    ${c.newer ? `<div class="notice newer tappable" id="cNewer" role="link" tabindex="0"><span class="ico">ⓘ</span><span class="grow">${esc(c.newer.text)}<span class="go">Zum ${esc(CALCS.find((x) => x.id === c.newer.to)?.title || "")}-Rechner ›</span></span></div>` : ""}
    <div class="group">${c.items.map((it, i) => `<div class="cell tappable chk" data-i="${i}"><span class="box">✓</span><span class="grow t">${esc(it)}</span></div>`).join("")}</div>
    ${c.extra ? `<p class="section-footer">${esc(c.extra)}</p>` : ""}
    <button class="btn block" id="cReset" style="margin-top:1.5rem">Zurücksetzen</button>`;
  const upd = () => { const n = sel.filter(Boolean).length; $("#cV", p).textContent = n; $("#cTxt", p).textContent = c.interpret(n, sel.length, sel); };
  $$(".chk", p).forEach((o) => o.addEventListener("click", () => { sel[+o.dataset.i] = !sel[+o.dataset.i]; o.classList.toggle("sel"); haptic(); upd(); }));
  $("#cReset", p).addEventListener("click", () => { sel.fill(false); $$(".chk", p).forEach((x) => x.classList.remove("sel")); upd(); });
  const nw = $("#cNewer", p);
  if (nw) {
    const go = () => { const t = CALCS.find((x) => x.id === c.newer.to); if (!t) return; haptic(); pushPage((pg) => renderCalc(pg, t), detailNav(t.title, c.title)); };
    nw.addEventListener("click", go);
    nw.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
  }
  upd();
}

/* =====================================================================
   EINSTELLUNGEN (Sheet)
   ===================================================================== */
/* Einstellungen sind in Unterpunkte gegliedert: Startseite mit vier Punkten,
   Antippen öffnet die Unterseite im selben Sheet (der Pfeil oben links führt zurück). */
const SETTINGS_PAGES = [
  ["design", "Funktionen und Design", "Darstellung, Reiter, Zusatzfunktionen und Entwicklung"],
  ["kliniken", "Kliniken und IVENA", "IVENA-Gebiet und Kliniken für die Navigation"],
  ["daten", "Daten teilen und sichern", "Alles sichern und übernehmen, teilen, zurücksetzen"],
  ["ueber", "Über und Rückmeldung", "Rückmeldung, Neuigkeiten, Nutzungszählung"],
];
function openSettings() {
  openSheet({
    title: "Einstellungen",
    build: (body, api) => {
      let page = null, rootScroll = 0;
      const head = body.parentElement.querySelector(".sheet-head"), headTitle = $(".h", head);
      const backSlot = h(`<div style="justify-self:start;display:flex"></div>`);
      head.children[0].replaceWith(backSlot);
      const setHead = () => {
        const entry = SETTINGS_PAGES.find(([k]) => k === page);
        headTitle.textContent = entry ? entry[1] : "Einstellungen";
        backSlot.replaceChildren(...(entry ? [navButton({ icon: ICON.back, aria: "Zurück zu den Einstellungen", onClick: () => go(null) })] : []));
      };
      const go = (to) => {
        const forward = to != null;
        if (forward) rootScroll = body.scrollTop;
        page = to; setHead(); draw();
        body.scrollTop = forward ? 0 : rootScroll;
        if (!reducedMotion()) body.animate([{ transform: `translateX(${forward ? 30 : -30}%)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 260, easing: "cubic-bezier(.2,.8,.2,1)" });
      };
      const pages = {
        design: () => `
          <div class="section-header">Darstellung</div>
          <div id="sTheme"></div>
          <div class="section-header">Reiter</div>
          <div class="group">${TABS.map((t) => {
            const fixed = FIXED_TABS.includes(t), on = fixed || !(config.hiddenTabs || []).includes(t);
            const sub = { nummern: "Telefonnummern", codes: "Schlüsselcodes", algo: "Hessenalgorithmen", tools: "Puls/AF, CPR-Metronom – immer sichtbar", pzc: "PZC, IVENA und Kliniken", schema: "Schemata, Rechner und Kinder" }[t];
            return `<label class="cell switch-cell"><div class="grow"><div class="t">${esc(TITLES[t])}</div><div class="s">${esc(sub)}</div></div>
              <input type="checkbox" class="ios-switch" data-tabsw="${t}" ${on ? "checked" : ""} ${fixed ? "disabled" : ""}></label>`;
          }).join("")}</div>
          <p class="section-footer">Ausgeblendete Reiter verschwinden nur aus der Leiste – deine Daten darin bleiben gespeichert und sind nach dem Einblenden wieder da.</p>
          <div class="section-header">Zusatzfunktionen</div>
          <div class="group">
            <label class="cell switch-cell"><div class="grow"><div class="t">Einsatztagebuch</div>
              <div class="s">Dienste und Einsätze festhalten, Highlights und Statistik. Zeigt rechts unten den Reiter „Einsätze“.</div></div>
              <input type="checkbox" class="ios-switch" id="sEtb" ${config.etbBeta ? "checked" : ""}></label>
          </div>
          <p class="section-footer">Die Daten bleiben nur auf diesem Gerät – bitte regelmäßig ein Backup speichern (im Reiter über ⋯). Ausschalten blendet den Reiter nur aus, die Einträge bleiben erhalten.</p>
          <div class="section-header">Entwicklung</div>
          <div class="group">
            <label class="cell switch-cell"><div class="grow"><div class="t">Fahrzeit mit Sonderrechten <span class="dev-tag">Entwicklung</span></div>
              <div class="s">Schätzt in der Klinikliste die Fahrzeit mit Sonder- und Wegerechten (Ampeln, innerorts/außerorts)</div></div>
              <input type="checkbox" class="ios-switch" id="sSosi" ${config.devSosi ? "checked" : ""}></label>
            ${config.devSosi ? `<div class="cell tappable" id="sSosiReset"><div class="grow"><div class="t" style="color:var(--blue)">Kalibrierung zurücksetzen</div><div class="s">${sosiCalib().n} eingetragene Fahrten</div></div></div>` : ""}
          </div>
          <p class="section-footer">Grobe Schätzung, noch in Entwicklung. Grundlage: OpenStreetMap-Routing und Ampeln aus OpenStreetMap. Durch eingetragene echte Fahrzeiten (Klinik-Detailseite) wird sie genauer.</p>
`,
        kliniken: () => `
          <div class="section-header">IVENA</div>
          <div class="group"><div class="field"><label for="sRegion">Gebiet</label>
            <select id="sRegion">${IVENA_REGIONS.map(([id, n]) => `<option value="${id}" ${id === config.region ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></div></div>
          <p class="section-footer">Wird beim Öffnen von IVENA vorausgewählt.</p>
          <div class="section-header">Kliniken für Navigation</div>
          <div class="group" id="sHosp">${hospitals.map((x, i) => `<div class="cell tappable" data-h="${i}"><div class="grow"><div class="t">${esc(x.name || "Ohne Namen")}</div><div class="s">${esc(x.city)}</div></div><span class="chev">›</span></div>`).join("")}
            <div class="cell tappable" data-h="new"><div class="grow t" style="color:var(--blue)">Klinik hinzufügen …</div></div></div>
`,
        daten: () => `
          <div class="section-header">Alles sichern und übernehmen</div>
          <div class="group">
            <div class="cell tappable" id="sAllSave"><div class="grow"><div class="t" style="color:var(--blue)">Alles sichern</div><div class="s">Als Datei, z. B. in „Dateien“ oder iCloud Drive</div></div></div>
            <div class="cell tappable" id="sAllCopy"><div class="grow t" style="color:var(--blue)">Alles in Zwischenablage kopieren</div></div>
            <div class="cell tappable" id="sAllLoad"><div class="grow"><div class="t" style="color:var(--blue)">Alles übernehmen …</div><div class="s">Aus einer gesicherten Datei</div></div></div>
            <div class="cell tappable" id="sAllPaste"><div class="grow t" style="color:var(--blue)">Alles aus Zwischenablage übernehmen</div></div>
          </div>
          <input type="file" id="sAllFile" accept=".json,application/json" hidden>
          <p class="section-footer">Für dich selbst, z. B. beim Handywechsel: Nummern, Schlüsselcodes, Kliniken mit Notizen, Einsatztagebuch und Einstellungen. Die Sicherung ist nicht verschlüsselt und enthält deine Schlüsselcodes – bitte nicht weitergeben.</p>
          <div class="section-header">Mit Kolleg:innen teilen</div>
          <div class="group">
            <div class="cell tappable" id="sExp"><div class="grow t" style="color:var(--blue)">Nummern & Kliniken kopieren</div></div>
            <div class="cell tappable" id="sExpCodes"><div class="grow t" style="color:var(--blue)">Schlüsselcodes kopieren</div></div>
            <div class="cell tappable" id="sImp"><div class="grow t" style="color:var(--blue)">Aus Zwischenablage einfügen</div></div>
          </div>
          <p class="section-footer">Kopierte Daten z. B. per Messenger schicken – der Empfänger fügt sie hier ein. Schlüsselcodes werden getrennt geteilt, damit sie nicht versehentlich mitgehen.</p>
          <div class="group" style="margin-top:1.5rem"><div class="cell tappable" id="sReset"><div class="grow t" style="color:var(--red)">Alles zurücksetzen</div></div></div>
`,
        ueber: () => `
          <div class="section-header">Rückmeldung</div>
          <div class="group"><div class="cell tappable" id="sFeedback"><div class="grow"><div class="t" style="color:var(--blue)">Rückmeldung senden …</div><div class="s">Verbesserungsvorschlag, Fehler oder veraltete Informationen</div></div><span class="chev">›</span></div></div>
          <div class="section-header">Über</div>
          <div class="group"><div class="cell tappable" id="sWhatsNew"><div class="grow"><div class="t" style="color:var(--blue)">Neuigkeiten anzeigen</div><div class="s">Was sich mit dem letzten Update geändert hat</div></div><span class="chev">›</span></div>
            <div class="cell tappable" id="sNews"><div class="grow"><div class="t" style="color:var(--blue)">Willkommensseite anzeigen</div><div class="s">RD Pocket ${esc(APP_VERSION)}</div></div><span class="chev">›</span></div>
            <label class="cell switch-cell"><div class="grow"><div class="t">Anonyme Nutzungszählung</div>
              <div class="s">Zählt beim Öffnen anonym mit, wie viele die App nutzen</div></div>
              <input type="checkbox" class="ios-switch" id="sStats" ${config.noStats ? "" : "checked"}></label></div>
          <p class="section-footer">Über GoatCounter (Open Source), ohne Cookies und ohne Geräte-Kennung. Übertragen werden nur App-Version, Bildschirmgröße und Browser – keine Eingaben, keine Nummern, keine Einsätze.</p>
          <p class="disclaimer">RD Pocket ist eine private Merkhilfe und kein Medizinprodukt. Alle Angaben ohne Gewähr – maßgeblich sind die SOPs und Vorgaben des ÄLRD Lahn-Dill.</p>
`,
      };
      const draw = () => {
        body.innerHTML = page ? pages[page]() : `
          ${ON_OLD_HOST ? `<div class="group" style="margin-top:.75rem"><div class="cell tappable" id="sMove" role="button"><div class="grow"><div class="t" style="color:var(--blue)">RD Pocket ist umgezogen</div><div class="s">Neue Adresse: ${esc(NEW_URL.replace(/^https:\/\/|\/$/g, ""))} – so nimmst du alles mit</div></div><span class="chev">›</span></div></div>` : ""}
          <div class="group" style="margin-top:.75rem"><div class="cell tappable" id="sShare" role="button" tabindex="0"><div class="grow"><div class="t" style="color:var(--blue)">RD Pocket teilen</div><div class="s">QR-Code und Link für Kolleg:innen</div></div><span class="chev">›</span></div></div>
          <div class="group" style="margin-top:.75rem">${SETTINGS_PAGES.map(([k, t, sub]) => `<div class="cell tappable" data-spage="${k}" role="button" tabindex="0"><div class="grow"><div class="t">${esc(t)}</div><div class="s">${esc(sub)}</div></div><span class="chev">›</span></div>`).join("")}</div>
          <p class="disclaimer">RD Pocket ${esc(APP_VERSION)} · private Merkhilfe, kein Medizinprodukt.</p>`;
        if (page === "design") {
          const ts = segmented([["auto", "Automatisch"], ["dark", "Dunkel"], ["light", "Hell"]], config.theme, (k) => { config.theme = k; store.set("config", config); applyTheme(); });
          ts.style.margin = "0"; $("#sTheme", body).append(ts);
        }
        $$("[data-spage]", body).forEach((c) => {
          c.addEventListener("click", () => { haptic(); go(c.dataset.spage); });
          c.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(c.dataset.spage); } });
        });
        $("#sMove", body)?.addEventListener("click", moveSheet);
        $("#sShare", body)?.addEventListener("click", () => { haptic(); shareSheet(); });
        $("#sShare", body)?.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); shareSheet(); } });
        $("#sFeedback", body)?.addEventListener("click", feedbackSheet);
        $("#sStats", body)?.addEventListener("change", (e) => { config.noStats = !e.target.checked; store.set("config", config); haptic(); });
        $("#sEtb", body)?.addEventListener("change", (e) => {
          config.etbBeta = e.target.checked; store.set("config", config); haptic();
          const vis = applyTabVisibility();
          if (config.etbBeta) { try { navigator.storage?.persist?.(); } catch {} toast("Reiter „Einsätze“ ist jetzt rechts unten"); }
          else if (!vis.includes(ui.tab)) showTab("tools", { animate: false });
        });
        $$("[data-tabsw]", body).forEach((sw) => sw.addEventListener("change", () => {
          const t = sw.dataset.tabsw, hidden = new Set(config.hiddenTabs || []);
          sw.checked ? hidden.delete(t) : hidden.add(t);
          config.hiddenTabs = TABS.filter((x) => hidden.has(x)); store.set("config", config); haptic();
          const vis = applyTabVisibility();
          if (!vis.includes(ui.tab)) showTab("tools", { animate: false });
        }));
        $("#sSosi", body)?.addEventListener("change", (e) => {
          config.devSosi = e.target.checked; store.set("config", config); lastSosi = null; draw();
          if (ui.tab === "pzc") showTab("pzc", { animate: false });
        });
        $("#sSosiReset", body)?.addEventListener("click", async () => {
          if (!(await confirmSheet({ title: "Kalibrierung zurücksetzen?", message: "Alle eingetragenen Fahrzeiten werden gelöscht.", action: "Zurücksetzen" }))) return;
          store.set("sosiCal", []); draw();
        });
        $("#sRegion", body)?.addEventListener("change", (e) => { config.region = Number(e.target.value); store.set("config", config); if (ui.tab === "pzc") showTab("pzc", { animate: false }); });
        $$("[data-h]", body).forEach((c) => c.addEventListener("click", () => hospitalSheet(c.dataset.h === "new" ? null : +c.dataset.h, draw)));
        $("#sAllSave", body)?.addEventListener("click", allSave);
        $("#sAllCopy", body)?.addEventListener("click", allCopy);
        $("#sAllLoad", body)?.addEventListener("click", () => $("#sAllFile", body).click());
        $("#sAllFile", body)?.addEventListener("change", async (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) allRestore(await f.text()); });
        $("#sAllPaste", body)?.addEventListener("click", async () => {
          let txt = ""; try { txt = await navigator.clipboard.readText(); } catch {}
          if (!txt) txt = (await askText({ title: "Sicherung einfügen", multiline: true, placeholder: "Kopierte Sicherung hier einfügen", confirmLabel: "Weiter" })) || "";
          if (txt) allRestore(txt);
        });
        $("#sExp", body)?.addEventListener("click", () => copy(JSON.stringify({ rdpocket: 2, contacts: LISTS.nummern.items, groups: LISTS.nummern.groups, hospitals, region: config.region })));
        $("#sExpCodes", body)?.addEventListener("click", () => copy(JSON.stringify({ rdpocket: 2, codes: LISTS.codes.items, codeGroups: LISTS.codes.groups })));
        $("#sImp", body)?.addEventListener("click", async () => {
          let txt = ""; try { txt = await navigator.clipboard.readText(); } catch {}
          if (!txt) txt = (await askText({ title: "Daten einfügen", multiline: true, placeholder: "Kopierte RD-Pocket-Daten hier einfügen", confirmLabel: "Weiter" })) || "";
          if (!txt) return;
          try {
            const d = JSON.parse(txt);
            if (d?.app === ALL_APP) return allRestore(txt);
            const hasNum = Array.isArray(d.contacts), hasCodes = Array.isArray(d.codes);
            if (!d.rdpocket || (!hasNum && !hasCodes)) throw 0;
            const what = hasCodes ? "Deine Schlüsselcodes werden" : "Deine Nummern und Kliniken werden";
            if (!(await confirmSheet({ title: "Daten übernehmen?", message: `${what} durch die eingefügten Daten ersetzt.`, action: "Ersetzen" }))) return;
            if (hasNum) {
              const L = LISTS.nummern; L.items = impList(d.contacts, impContact); L.groups = Array.isArray(d.groups) ? impStrList(d.groups, 100) : [...CONTACT_GROUPS]; L.save();
              if (Array.isArray(d.hospitals)) { hospitals = impList(d.hospitals, impHospital); lastRoute = null; lastSosi = null; } if (d.region) config.region = impRegion(d.region);
              store.set("hospitalsV2", hospitals); store.set("config", config);
            }
            if (hasCodes) { const L = LISTS.codes; L.items = impList(d.codes, impCode); L.groups = Array.isArray(d.codeGroups) ? impStrList(d.codeGroups, 100) : []; L.save(); }
            toast("Übernommen"); draw(); showTab(ui.tab, { animate: false });
          } catch { toast("Keine gültigen RD-Pocket-Daten"); }
        });
        $("#sWhatsNew", body)?.addEventListener("click", () => { api.close(); setTimeout(() => whatsNew({ force: true }), 350); });
        $("#sNews", body)?.addEventListener("click", () => { api.close(); setTimeout(() => welcome({ force: true }), 350); });
        $("#sReset", body)?.addEventListener("click", async () => {
          if (!(await confirmSheet({ title: "Alles zurücksetzen?", message: "Alle eigenen Nummern, Schlüsselcodes, Kliniken und Einstellungen werden gelöscht. Das lässt sich nicht rückgängig machen. Das Einsatztagebuch bleibt erhalten – es hat im Reiter „Einsätze“ unter ⋯ eine eigene Löschfunktion.", action: "Alles löschen" }))) return;
          Object.keys(localStorage).filter((k) => k.startsWith(STORE_PREFIX) && k !== STORE_PREFIX + "etb").forEach((k) => localStorage.removeItem(k));
          location.reload();
        });
      };
      draw();
    },
  });
}

/* =====================================================================
   IMPORT-PRÜFUNG – fremde Daten nie ungeprüft übernehmen
   Jede Sicherung oder eingefügte Datei kann präpariert sein. Jeder Eintrag wird
   auf die erwarteten Typen gebracht (Text bleibt Text, Zahl bleibt Zahl). Was nicht
   passt, fällt weg. Texte werden bei der Anzeige ohnehin mit esc() maskiert.
   ===================================================================== */
const impObj = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const impStr = (v, max = 2000) => (typeof v === "string" || typeof v === "number" ? String(v).slice(0, max) : "");
const impNum = (v) => { const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v.replace(",", ".")) : NaN; return Number.isFinite(n) ? n : null; };
const impStrList = (a, max = 200) => (Array.isArray(a) ? a.map((x) => impStr(x, max).trim()).filter(Boolean) : []);
/* Werte ohne eigene Prüfung (Rechner-Eingaben, zuletzt genutzt …): nur Zahlen, Wahrheitswerte
   und kurze Texte ohne HTML-Sonderzeichen – damit kann nichts in die Anzeige ausbrechen */
function impPlain(v, depth = 0) {
  if (v == null || typeof v === "boolean") return true;
  if (typeof v === "number") return Number.isFinite(v);
  if (typeof v === "string") return v.length <= 300 && !/[<>"'`&\\]/.test(v);
  if (depth > 3) return false;
  if (Array.isArray(v)) return v.length <= 500 && v.every((x) => impPlain(x, depth + 1));
  return impObj(v) && Object.keys(v).length <= 100 && Object.entries(v).every(([k, x]) => /^\w{1,40}$/.test(k) && impPlain(x, depth + 1));
}
/* Unbekannte Zusatzfelder eines Eintrags nur behalten, wenn sie harmlos sind */
const impKeep = (o) => Object.fromEntries(Object.entries(o).filter(([k, v]) => /^\w{1,40}$/.test(k) && impPlain(v)));
const impContact = (c) => ({ ...impKeep(c), group: impStr(c.group, 100), name: impStr(c.name, 200), number: impStr(c.number, 60), note: impStr(c.note, 500) });
const impCode = (c) => ({ ...impKeep(c), group: impStr(c.group, 100), name: impStr(c.name, 200), code: impStr(c.code, 100), note: impStr(c.note, 500) });
function impHospital(x) {
  const lat = impNum(x.lat), lon = impNum(x.lon);
  if (lat == null || lon == null || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return { ...impKeep(x), name: impStr(x.name, 200), city: impStr(x.city, 200), lat, lon, ...(x.note ? { note: impStr(x.note, 500) } : {}) };
}
const impList = (a, fn) => (Array.isArray(a) ? a.filter(impObj).map(fn).filter(Boolean) : []);
const impRegion = (r) => (IVENA_REGIONS.some(([id]) => id === Number(r)) ? Number(r) : 144001);
function impConfig(c) {
  const o = impKeep(c);
  o.theme = ["auto", "dark", "light"].includes(c.theme) ? c.theme : "auto";
  o.region = impRegion(c.region);
  ["noStats", "etbBeta", "devSosi"].forEach((k) => { if (k in c) o[k] = c[k] === true; });
  if (Array.isArray(c.hiddenTabs)) o.hiddenTabs = c.hiddenTabs.filter((t) => TABS.includes(t));
  return o;
}
function impPzc(p) {
  const urg = Number(p.urg), rmi = Number(p.rmi);
  return { rmi: rmiLookup.has(rmi) ? rmi : null, age: /^\d{1,2}$/.test(String(p.age ?? "")) ? String(p.age) : "", infant: p.infant === true, urg: [1, 2, 3].includes(urg) ? urg : null };
}
/* Komplettsicherung: jeder Bereich mit eigener Prüfung, alles Übrige nur wenn harmlos */
function impAllData(d) {
  const out = {};
  for (const [k, v] of Object.entries(d)) {
    if (!/^\w{1,40}$/.test(k) || ALL_SKIP.includes(k)) continue;
    if (k === "contacts") out[k] = impList(v, impContact);
    else if (k === "codes") out[k] = impList(v, impCode);
    else if (k === "hospitalsV2") out[k] = impList(v, impHospital);
    else if (k === "groups" || k === "codeGroups") out[k] = impStrList(v, 100);
    else if (k === "config") out[k] = impConfig(v);
    else if (k === "etb") out[k] = etCleanData(v);
    else if (k === "pzc") out[k] = impPzc(impObj(v) ? v : {});
    else if (k === "recentPzc") out[k] = (Array.isArray(v) ? v : []).filter((c) => typeof c === "string" && /^\d{6}$/.test(c)).slice(0, 20);
    else if (k === "fbName") out[k] = impStr(v, 100);
    else if (impPlain(v)) out[k] = v;
  }
  return out;
}

/* =====================================================================
   ALLES SICHERN / ÜBERNEHMEN – sämtliche eigenen Daten in einer Datei
   Gesichert wird der ganze Gerätespeicher der App ohne Präfix, neue Bereiche sind
   dadurch automatisch dabei. Übernehmen ersetzt alles und startet die App neu.
   ===================================================================== */
const ALL_APP = "RD Pocket Komplettsicherung";
const ALL_SKIP = ["seenVersion", "welcomeSeen", "tab", "moveHint"]; // gehört zum Gerät, nicht zu den Daten
const allKeys = () => Object.keys(localStorage).filter((k) => k.startsWith(STORE_PREFIX)).map((k) => k.slice(STORE_PREFIX.length)).filter((k) => !ALL_SKIP.includes(k));
const allObj = () => ({ app: ALL_APP, format: 1, version: APP_VERSION, exported: new Date().toISOString(), data: Object.fromEntries(allKeys().map((k) => [k, store.get(k, null)]).filter(([, v]) => v != null)) });
function allCounts(d) {
  return [["Nummern", d.contacts], ["Schlüsselcodes", d.codes], ["Kliniken", d.hospitalsV2], ["Dienste", d.etb?.shifts], ["Einsätze", d.etb?.missions]].map(([l, a]) => [l, a?.length || 0]);
}
/* Das Einsatztagebuch ist mit gesichert → dort nicht mehr an ein Backup erinnern */
function allMarkSaved() {
  if (!ETB.load().shifts.length) return;
  ETB.d.settings.lastBackup = new Date().toISOString(); store.set("etb", ETB.d); etbRefresh();
}
async function allSave() {
  if (await etSaveFile(`RD-Pocket-Alles-${etIsoDay(new Date())}.json`, JSON.stringify(allObj()), "application/json")) { allMarkSaved(); toast("Sicherung erstellt"); return true; }
  return false;
}
async function allCopy() {
  const txt = JSON.stringify(allObj());
  try { await navigator.clipboard.writeText(txt); allMarkSaved(); toast("Alles kopiert"); }
  catch { askText({ title: "Sicherung", value: txt, multiline: true, confirmLabel: "Fertig", footer: "Text markieren und kopieren." }); }
}
/* Liest eine Sicherung; liefert die Daten oder wirft eine verständliche Meldung */
function allParse(text) {
  let o; try { o = JSON.parse(text); } catch { throw new Error("Das ist keine gültige Sicherung"); }
  if (o?.app === "RD Pocket Einsatztagebuch") throw new Error("Das ist nur ein Einsatztagebuch-Backup – bitte im Reiter „Einsätze“ unter ⋯ wiederherstellen");
  if (o?.rdpocket) throw new Error("Das sind geteilte Daten – bitte „Aus Zwischenablage einfügen“ nutzen");
  const isObj = (x) => !!x && typeof x === "object" && !Array.isArray(x);
  if (o?.app !== ALL_APP || !isObj(o.data)) throw new Error("Das ist keine Komplettsicherung aus RD Pocket");
  if (o.format > 1) throw new Error("Die Sicherung stammt aus einer neueren Version – bitte erst RD Pocket aktualisieren");
  const d = o.data, list = (x) => Array.isArray(x) && x.every(isObj);
  const ok = list(d.contacts) && list(d.hospitalsV2) && (d.codes == null || list(d.codes))
    && ["groups", "codeGroups"].every((k) => d[k] == null || (Array.isArray(d[k]) && d[k].every((g) => typeof g === "string")))
    && (d.config == null || isObj(d.config)) && (d.etb == null || (isObj(d.etb) && list(d.etb.shifts) && list(d.etb.missions)));
  if (!ok) throw new Error("Die Sicherung ist beschädigt oder unvollständig");
  return { ...o, data: impAllData(d) };
}
/* Ersetzt alle Daten. Klappt das Speichern nicht ganz, wird der alte Stand wiederhergestellt. */
function allApply(data) {
  const old = allKeys().map((k) => [STORE_PREFIX + k, localStorage.getItem(STORE_PREFIX + k)]);
  const clear = () => allKeys().forEach((k) => localStorage.removeItem(STORE_PREFIX + k));
  try {
    clear();
    Object.entries(data).forEach(([k, v]) => { if (!ALL_SKIP.includes(k)) localStorage.setItem(STORE_PREFIX + k, JSON.stringify(v)); });
    return true;
  } catch { clear(); old.forEach(([k, v]) => localStorage.setItem(k, v)); return false; }
}
function allRestore(text) {
  let o; try { o = allParse(text); } catch (e) { return toast(e.message, 4000); }
  const now = Object.fromEntries(allCounts(allObj().data)), counts = allCounts(o.data), own = now["Schlüsselcodes"] + now["Dienste"] > 0;
  openSheet({
    title: "Alles übernehmen",
    build: (body) => {
      const when = o.exported && !isNaN(Date.parse(o.exported)) ? ` vom ${new Date(o.exported).toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" })}` : "";
      body.innerHTML = `<p class="wc-text" style="margin:.5rem .25rem 1rem">Sicherung${esc(when)}</p>
        <div class="group kv">${counts.map(([l, n]) => `<div class="cell"><div class="grow"><div class="t">${l}</div><div class="s">bisher auf diesem Gerät: ${now[l]}</div></div><span class="val">${n}</span></div>`).join("")}</div>
        <p class="section-footer">Dazu kommen Kategorien, Klinik-Notizen und Einstellungen. Alles, was bisher auf diesem Gerät steht, wird ersetzt und nicht zusammengeführt.</p>
        <button class="btn ${own ? "tinted-red" : "filled"} block" id="allGo" style="margin-top:1rem">Alles übernehmen</button>`;
      $("#allGo", body).addEventListener("click", async () => {
        if (own && !(await confirmSheet({ title: "Vorhandene Daten ersetzen?", message: `Auf diesem Gerät stehen ${now["Schlüsselcodes"]} Schlüsselcodes und ${now["Dienste"]} Dienste. Sie werden durch die Sicherung ersetzt. Das lässt sich nicht rückgängig machen.`, action: "Ersetzen" }))) return;
        if (!allApply(o.data)) return toast("Nicht genug Speicher – deine bisherigen Daten sind unverändert", 4000);
        store.set("welcomeSeen", true);
        if (!store.get("seenVersion", null)) store.set("seenVersion", APP_VERSION); // neue App: keine Neuigkeiten von früher zeigen
        try { sessionStorage.setItem(STORE_PREFIX + "restored", "1"); } catch {}
        location.reload();
      });
    },
  });
}

/* =====================================================================
   APP TEILEN – QR-Code und Link. Der Code ist fest hinterlegt (funktioniert offline)
   und gehört zu SHARE_URL: bei neuer Adresse neu erzeugen.
   ===================================================================== */
const SHARE_URL = "https://rd-pocket.de";
const SHARE_QR = "M0 0h7v1h-7zM8 0h2v1h-2zM12 0h1v1h-1zM14 0h1v1h-1zM16 0h1v1h-1zM18 0h7v1h-7zM0 1h1v1h-1zM6 1h1v1h-1zM8 1h1v1h-1zM11 1h1v1h-1zM13 1h2v1h-2zM18 1h1v1h-1zM24 1h1v1h-1zM0 2h1v1h-1zM2 2h3v1h-3zM6 2h1v1h-1zM9 2h3v1h-3zM15 2h2v1h-2zM18 2h1v1h-1zM20 2h3v1h-3zM24 2h1v1h-1zM0 3h1v1h-1zM2 3h3v1h-3zM6 3h1v1h-1zM11 3h3v1h-3zM18 3h1v1h-1zM20 3h3v1h-3zM24 3h1v1h-1zM0 4h1v1h-1zM2 4h3v1h-3zM6 4h1v1h-1zM9 4h2v1h-2zM12 4h1v1h-1zM16 4h1v1h-1zM18 4h1v1h-1zM20 4h3v1h-3zM24 4h1v1h-1zM0 5h1v1h-1zM6 5h1v1h-1zM9 5h1v1h-1zM12 5h1v1h-1zM14 5h1v1h-1zM16 5h1v1h-1zM18 5h1v1h-1zM24 5h1v1h-1zM0 6h7v1h-7zM8 6h1v1h-1zM10 6h1v1h-1zM12 6h1v1h-1zM14 6h1v1h-1zM16 6h1v1h-1zM18 6h7v1h-7zM9 7h2v1h-2zM12 7h1v1h-1zM16 7h1v1h-1zM1 8h1v1h-1zM6 8h4v1h-4zM11 8h5v1h-5zM17 8h1v1h-1zM23 8h2v1h-2zM5 9h1v1h-1zM8 9h1v1h-1zM11 9h1v1h-1zM14 9h2v1h-2zM19 9h5v1h-5zM0 10h1v1h-1zM3 10h2v1h-2zM6 10h1v1h-1zM8 10h1v1h-1zM10 10h1v1h-1zM12 10h1v1h-1zM14 10h5v1h-5zM20 10h2v1h-2zM23 10h2v1h-2zM3 11h1v1h-1zM5 11h1v1h-1zM9 11h2v1h-2zM12 11h1v1h-1zM14 11h2v1h-2zM18 11h1v1h-1zM21 11h1v1h-1zM24 11h1v1h-1zM0 12h3v1h-3zM5 12h2v1h-2zM9 12h2v1h-2zM12 12h3v1h-3zM16 12h3v1h-3zM24 12h1v1h-1zM0 13h5v1h-5zM9 13h3v1h-3zM13 13h1v1h-1zM15 13h2v1h-2zM19 13h1v1h-1zM23 13h1v1h-1zM0 14h1v1h-1zM2 14h1v1h-1zM6 14h1v1h-1zM8 14h1v1h-1zM10 14h3v1h-3zM15 14h3v1h-3zM19 14h3v1h-3zM23 14h2v1h-2zM0 15h1v1h-1zM2 15h2v1h-2zM5 15h1v1h-1zM7 15h1v1h-1zM10 15h3v1h-3zM14 15h6v1h-6zM21 15h2v1h-2zM24 15h1v1h-1zM0 16h1v1h-1zM3 16h1v1h-1zM6 16h1v1h-1zM9 16h1v1h-1zM14 16h7v1h-7zM22 16h1v1h-1zM8 17h1v1h-1zM14 17h1v1h-1zM16 17h1v1h-1zM20 17h1v1h-1zM0 18h7v1h-7zM8 18h1v1h-1zM11 18h1v1h-1zM13 18h2v1h-2zM16 18h1v1h-1zM18 18h1v1h-1zM20 18h1v1h-1zM24 18h1v1h-1zM0 19h1v1h-1zM6 19h1v1h-1zM10 19h2v1h-2zM15 19h2v1h-2zM20 19h1v1h-1zM24 19h1v1h-1zM0 20h1v1h-1zM2 20h3v1h-3zM6 20h1v1h-1zM10 20h1v1h-1zM12 20h9v1h-9zM22 20h3v1h-3zM0 21h1v1h-1zM2 21h3v1h-3zM6 21h1v1h-1zM10 21h2v1h-2zM13 21h1v1h-1zM15 21h1v1h-1zM17 21h2v1h-2zM23 21h2v1h-2zM0 22h1v1h-1zM2 22h3v1h-3zM6 22h1v1h-1zM10 22h2v1h-2zM13 22h2v1h-2zM16 22h2v1h-2zM21 22h2v1h-2zM24 22h1v1h-1zM0 23h1v1h-1zM6 23h1v1h-1zM8 23h2v1h-2zM12 23h3v1h-3zM16 23h1v1h-1zM18 23h3v1h-3zM24 23h1v1h-1zM0 24h7v1h-7zM11 24h3v1h-3zM16 24h3v1h-3zM21 24h1v1h-1zM24 24h1v1h-1z";
function shareSheet() {
  openSheet({
    title: "RD Pocket teilen",
    build: (body) => {
      body.innerHTML = `<div class="sh-qr"><svg viewBox="-4 -4 33 33" role="img" aria-label="QR-Code zu rd-pocket.de" shape-rendering="crispEdges"><path d="${SHARE_QR}"/></svg></div>
        <p class="sh-link">${esc(SHARE_URL.replace("https://", ""))}</p>
        <p class="sh-hint">Mit der Kamera scannen oder den Link öffnen, dann „Teilen“ → „Zum Home-Bildschirm“.</p>
        ${navigator.share ? `<button class="btn filled block" id="shGo">Link teilen</button>` : ""}
        <button class="btn block" id="shCopy" style="margin-top:.6rem">Link kopieren</button>
        <p class="section-footer">Geteilt wird nur die App. Deine Nummern, Schlüsselcodes und Einsätze bleiben auf deinem Gerät.</p>`;
      $("#shGo", body)?.addEventListener("click", () => navigator.share({ title: "RD Pocket", url: SHARE_URL }).catch((e) => { if (e?.name !== "AbortError") copy(SHARE_URL); }));
      $("#shCopy", body).addEventListener("click", () => copy(SHARE_URL));
    },
  });
}

/* =====================================================================
   UMZUG auf rd-pocket.de – nur unter der alten Adresse (github.io).
   Der Hinweis erscheint beim Öffnen, höchstens alle 3 Tage, bis man „umgezogen“ antippt.
   Der Weg steht außerdem dauerhaft oben in den Einstellungen.
   ===================================================================== */
const MOVE_EVERY = 3 * 864e5;
function moveSheet() {
  const addr = NEW_URL.replace(/^https:\/\/|\/$/g, "");
  openSheet({
    title: "RD Pocket ist umgezogen",
    onClose: () => store.set("moveHint", { ...store.get("moveHint", {}), t: Date.now() }),
    build: (body, api) => {
      const step = (n, title, text, btn = "") => `<div class="mv-step"><span class="mv-n">${n}</span><div class="grow"><b>${title}</b><p>${text}</p>${btn}</div></div>`;
      body.innerHTML = `<p class="mv-lead">Die neue Adresse ist <b>${esc(addr)}</b>. Deine eigenen Daten ziehen nicht von selbst mit. So nimmst du sie mit:</p>
        ${step(1, "Alles sichern", isIOS ? "Tippe auf den Knopf und wähle „In Dateien sichern“." : "Tippe auf den Knopf und speichere die Datei.", `<button class="btn filled block" id="mvSave">Alles sichern</button>`)}
        ${step(2, "Neue App installieren", isIOS ? `Öffne <b>${esc(addr)}</b> in Safari. Dann auf Teilen tippen und „Zum Home-Bildschirm“ wählen.` : `Öffne <b>${esc(addr)}</b> im Browser und lege die Seite auf deinen Startbildschirm.`, `<button class="btn block" id="mvCopy">Adresse kopieren</button>`)}
        ${step(3, "Alles übernehmen", "Öffne die neue App <b>vom Home-Bildschirm</b> und tippe auf „Daten aus der alten App übernehmen“. Wähle dort die gesicherte Datei aus. Später geht das auch unter Einstellungen → Daten teilen und sichern.")}
        ${step(4, "Prüfen und aufräumen", "Wenn in der neuen App alles da ist, kannst du die alte vom Home-Bildschirm löschen.")}
        <p class="section-footer">Nichts Eigenes eingetragen? Dann reicht Schritt 2. Die Sicherung ist nicht verschlüsselt und enthält deine Schlüsselcodes – bitte nicht weitergeben.</p>
        <button class="btn block" id="mvDone" style="margin-top:1rem">Ich bin schon umgezogen</button>
        <p class="section-footer">Dann erscheint dieser Hinweis nicht mehr von selbst. Du findest ihn weiter in den Einstellungen.</p>`;
      $("#mvSave", body).addEventListener("click", async (e) => { const b = e.currentTarget; if (await allSave()) { b.textContent = "Gesichert ✓"; b.classList.remove("filled"); } });
      $("#mvCopy", body).addEventListener("click", () => copy(NEW_URL));
      $("#mvDone", body).addEventListener("click", () => { store.set("moveHint", { done: true }); api.close(); });
    },
  });
}
function moveHint() {
  const m = store.get("moveHint", {});
  if (!ON_OLD_HOST || m.done || Date.now() - (m.t || 0) < MOVE_EVERY) return;
  // erst nach Willkommensseite und Neuigkeiten, nie über einem offenen Fenster oder während einer Reanimation
  const t = setInterval(() => {
    if (cpr.running || $(".welcome") || $(".wn-banner") || $("#sheetRoot").children.length) return;
    clearInterval(t); moveSheet();
  }, 500);
}

function renderHospital(p, index, refreshList) {
  const x = hospitals[index], inf = HOSPITAL_INFO[x.name];
  const capRow = ([k, label]) => {
    const c = capOf(x, k);
    const [cls, sym] = c == null ? ["unk", "?"] : c.v ? ["yes", "✓"] : ["no", "–"];
    return `<div class="cell cap-row ${cls}"><span class="cap-sym">${sym}</span><div class="grow"><div class="t">${label}</div>${c?.d ? `<div class="s">${esc(c.d)}</div>` : ""}</div></div>`;
  };
  const sosiBlock = () => {
    const s = config.devSosi && lastSosi && lastSosi.length === hospitals.length ? lastSosi[index] : null;
    if (!config.devSosi) return "";
    if (!s) return `<div class="section-header">Fahrzeit mit Sonderrechten <span class="dev-tag">Entwicklung</span></div><p class="section-footer" style="margin-top:0">In der Klinikliste „Nach Entfernung sortieren“ antippen, dann wird hier die Schätzung angezeigt.</p>`;
    const row = (l, v) => `<div class="cell"><div class="grow t">${l}</div><div class="val">${v}</div></div>`;
    return `<div class="section-header">Fahrzeit mit Sonderrechten <span class="dev-tag">Entwicklung</span></div>
      <div class="group kv">
        ${row("Strecke", `${s.km.toFixed(1).replace(".", ",")} km`)}
        ${row("Fahrzeit laut Routing", fmtMin(s.osrm / 60))}
        ${row("Ampeln / Kreuzungen mit Ampel", s.signals == null ? "außerhalb Datenbereich" : s.signals)}
        ${row("Anteil innerorts (Zeit)", `${Math.round(s.urbanShare * 100)} %`)}
        ${row("Ohne Sonderrechte, realistisch", `ca. ${fmtMin(s.normal / 60)}`)}
        <div class="cell sosi-res"><div class="grow t"><b>Mit Sonderrechten</b></div><div class="val"><b>${sosiRange(s)}</b></div></div>
        ${row("Kalibrierung", s.n >= 2 ? `Faktor ${s.k.toFixed(2).replace(".", ",")} aus ${s.n} Fahrten` : `noch keine (${s.n}/2 Fahrten)`)}
        <div class="cell tappable" id="hCal"><div class="grow t" style="color:var(--blue)">Tatsächliche Fahrzeit mit Sonderrechten eintragen …</div></div>
      </div>
      <p class="section-footer">Grobe Schätzung aus Routing, Ampeln (OpenStreetMap) und Straßentyp – keine verlässliche Vorhersage. Trag nach Fahrten zu dieser Klinik vom gleichen Startort die echte Zeit ein, dann passt sich die Schätzung an.</p>`;
  };
  const draw = () => {
    p.innerHTML = `
      <h1 class="large-title" style="font-size:1.75rem">${esc(x.name)}</h1><p class="subtitle">${esc(x.city)}</p>
      <div class="btn-row" style="margin-bottom:.5rem">
        <a class="btn filled" href="${mapsUrl(x)}" target="_blank" rel="noopener" style="text-decoration:none">${ICON.nav} Navigation</a>
        <button class="btn" id="hEdit">Bearbeiten</button>
      </div>
      ${sosiBlock()}
      ${inf ? `
        ${inf.note ? `<div class="notice"><span class="ico">ⓘ</span><span>${esc(inf.note)}</span></div>` : ""}
        ${inf.phone ? `<div class="section-header">Telefon</div><div class="group">${inf.phone.map(([l, n]) => `<a class="cell tappable" href="tel:${n.replace(/[^\d+]/g, "")}" style="text-decoration:none"><div class="grow"><div class="s">${esc(l)}</div><div class="t" style="color:var(--blue)">${esc(n)}</div></div></a>`).join("")}</div>` : ""}
        <div class="section-header">Notfall-Kompetenzen</div>
        <div class="group">${HOSP_CAPS.map(capRow).join("")}</div>
        <p class="section-footer">✓ vorhanden · – nicht vorhanden bzw. nicht aufgeführt · ? keine Angabe gefunden</p>
        <div class="section-header">Fachabteilungen</div>
        <div class="algo-card"><ul class="ac-ul">${inf.depts.map((d) => `<li>${esc(d)}</li>`).join("")}</ul></div>
        ${inf.centers ? `<div class="section-header">Zentren</div><div class="algo-card"><ul class="ac-ul">${inf.centers.map((d) => `<li>${esc(d)}</li>`).join("")}</ul></div>` : ""}`
      : `<div class="notice"><span class="ico">ⓘ</span><span>Für diese Klinik sind keine Fachabteilungen hinterlegt. Eigene Infos kannst du unten als Notiz speichern.</span></div>`}
      <div class="section-header">Eigene Notizen</div>
      <div class="group"><textarea class="ta" id="hNote" rows="3" placeholder="z. B. Herzkatheter nur bis 16 Uhr, Zufahrt Notaufnahme über …">${esc(x.note || "")}</textarea></div>
      <p class="section-footer">${inf ? `Stand 11/2026, recherchiert auf ${esc(inf.src)} – ohne Gewähr. Aktuelle Aufnahmebereitschaft immer über IVENA bzw. die Leitstelle.` : ""}</p>`;
    $("#hCal", p)?.addEventListener("click", async () => {
      const s = lastSosi[index];
      const v = await askText({ title: "Tatsächliche Fahrzeit", label: "Minuten", placeholder: "z. B. 12", confirmLabel: "Eintragen",
        footer: `Fahrzeit mit Sonderrechten vom aktuellen Standort bis ${x.name}. Geschätzt waren ${sosiRange(s)}.` });
      const min = parseFloat(String(v ?? "").replace(",", "."));
      if (!(min > 0 && min < 240)) { if (v != null) toast("Bitte Minuten als Zahl eingeben"); return; }
      const runs = store.get("sosiCal", []); runs.push({ pred: s.pred, actual: min * 60, h: x.name, t: Date.now() }); store.set("sosiCal", runs.slice(-50));
      lastSosi = lastSosi.map((e) => (e ? { ...e, ...rescale(e) } : e)); refreshList(); draw(); toast("Fahrzeit gespeichert");
    });
    $("#hNote", p).addEventListener("change", (e) => { hospitals[index].note = e.target.value.trim(); store.set("hospitalsV2", hospitals); toast("Notiz gespeichert"); });
    $("#hEdit", p).addEventListener("click", () => hospitalSheet(index, (r) => { refreshList(); if (!r?.deleted && hospitals[index]) { Object.assign(x, hospitals[index]); draw(); } else popPage(); }));
  };
  draw();
}

/* =====================================================================
   WILLKOMMENSSEITE – erscheint einmal pro Gerät beim ersten Öffnen
   ===================================================================== */
const APP_VERSION = "v39";

/* =====================================================================
   NEUIGKEITEN – Banner nach einem Update, erscheint pro Version einmal
   Bei neuer Version: APP_VERSION erhöhen und oben in CHANGELOG eintragen.
   ===================================================================== */
const CHANGELOG = [
  { v: "v35", date: "23.12.2026", items: [
    "Neu: RD Pocket teilen – QR-Code und Link für Kolleg:innen, direkt oben in den Einstellungen",
  ] },
  { v: "v34", date: "23.12.2026", items: [
    "RD Pocket hat eine neue, kürzere Adresse: rd-pocket.de. Unter der alten Adresse führt dich die App Schritt für Schritt durch den Umzug",
  ] },
  { v: "v33", date: "23.12.2026", items: [
    "Neu: Alles sichern und übernehmen – Nummern, Schlüsselcodes, Kliniken, Einsatztagebuch und Einstellungen in einer Datei, z. B. für den Handywechsel (Einstellungen → Daten teilen und sichern)",
  ] },
  { v: "v32", date: "23.12.2026", items: [
    "Einsatztagebuch: Tags sind überall antippbar und zeigen alle Einsätze mit diesem Tag über alle Jahre",
    "Einsatztagebuch: Die Auswertung lässt sich nach Tags filtern",
    "Einsatztagebuch: Beim erneuten Import (Henri oder CSV) werden vorhandene Dienste erkannt – wahlweise nur Neues hinzufügen oder Vorhandenes aktualisieren. Tags bleiben dabei erhalten",
  ] },
  { v: "v31", date: "21.12.2026", items: [
    "Fehler behoben: „Alles zurücksetzen“ löscht das Einsatztagebuch nicht mehr mit",
    "Kliniken: Nach dem Löschen einer Klinik auf ihrer Seite geht es zurück zur Liste; Fahrzeiten werden nach Änderungen neu berechnet",
    "Hinweis, wenn der Gerätespeicher voll ist und nicht gespeichert werden konnte",
    "Kleinere Korrekturen: CPR-Metronom hält das Display auch nach einem App-Wechsel an, MAD- und Kinder-Rechner, Wochenraster und Trinkgeld im Einsatztagebuch",
  ] },
  { v: "v30", date: "21.12.2026", items: [
    "Einstellungen aufgeräumt: vier Unterpunkte – Funktionen und Design, Kliniken und IVENA, Daten teilen und sichern, Über und Rückmeldung",
  ] },
  { v: "v28", date: "13.12.2026", items: [
    "Einsatztagebuch: Tags für Einsätze, z. B. #EVM – beim Einsatz unter „Tags“ setzen, in der Auswertung zählen und antippen für alle Einsätze mit diesem Tag",
  ] },
  { v: "v27", date: "13.12.2026", items: [
    "Kliniken: DRK-Kinderklinik Siegen ergänzt (Abteilungen, Notfall-Kompetenzen, Telefon, Navigation)",
  ] },
  { v: "v26", date: "01.12.2026", items: [
    "qSOFA: Hinweis, dass der NEWS2-Score aktueller ist – antippen öffnet direkt den NEWS2-Rechner",
  ] },
  { v: "v25", date: "01.12.2026", items: [
    "Neuer Rechner: NEWS2-Score (Schemata → Rechner) mit Bewertung und Sprung zum Sepsis-Algorithmus",
    "Algorithmen: Unterstrichene Scores und Schemata wie GCS, NEWS2, ABCDE, SAMPLER oder 4 H's & HITS antippen – öffnet direkt den passenden Rechner bzw. das Schema",
  ] },
  { v: "v24", date: "29.11.2026", items: [
    "Wer mehrere Updates verpasst hat, bekommt die Neuigkeiten jetzt in einem einzigen Banner zusammengefasst",
  ] },
  { v: "v23", date: "29.11.2026", items: [
    "Einsatztagebuch im neuen Design: Jahresübersicht mit Wochenraster, Kalender-Kacheln bei den Diensten, Monatsdiagramm in der Auswertung und „Gemerkt“ statt Sternen",
  ] },
  { v: "v22", date: "29.11.2026", items: [
    "Einsatztagebuch: Henri-Export direkt importieren – die ZIP-Datei aus Henri (oder deren JSON) unter ⋯ → „Henri-Export importieren“",
  ] },
  { v: "v21", date: "29.11.2026", items: [
    "Einsatztagebuch: Dienste und Einsätze aus einer CSV-Tabelle importieren (⋯ → „Aus CSV importieren“). Spalten werden automatisch erkannt und lassen sich zuordnen",
  ] },
  { v: "v20", date: "29.11.2026", items: [
    "Beta: Einsatztagebuch – Dienste und Einsätze festhalten, Highlights markieren, eigene Statistik. Einschalten unter Einstellungen → Beta, dann erscheint rechts unten der Reiter „Einsätze“",
    "Die Daten bleiben nur auf diesem Gerät – Backup über ⋯ im Reiter „Einsätze“",
  ] },
  { v: "v19", date: "29.11.2026", items: [
    "Neuigkeiten-Banner verschwindet nicht mehr bei leichter Berührung – zum Schließen „Verstanden“, ✕ oder deutlich nach oben wischen",
  ] },
  { v: "v18", date: "29.11.2026", items: [
    "Neu: Dieses Banner zeigt nach einem Update einmalig, was sich geändert hat",
    "Neuigkeiten lassen sich jederzeit unter Einstellungen → Über erneut anzeigen",
  ] },
  { v: "v17", date: "29.11.2026", items: [
    "„Kinder“ ist jetzt unter Schemata zu finden – die Leiste unten ist aufgeräumter",
    "Einstellungen → Reiter: nicht benötigte Reiter ausblenden (Tools bleibt immer). Deine Daten bleiben dabei erhalten",
  ] },
  { v: "v16", date: "19.11.2026", items: [
    "Willkommensseite beim ersten Öffnen",
  ] },
];
const verNum = (v) => parseInt(String(v || "").replace(/\D/g, ""), 10) || 0;
function whatsNew({ force = false } = {}) {
  const seen = store.get("seenVersion", null);
  if (!force) {
    if (seen === APP_VERSION) return;
    // Erstes Öffnen: Willkommensseite statt Neuigkeiten
    if (!store.get("welcomeSeen", false)) { store.set("seenVersion", APP_VERSION); return; }
  }
  // erst als gelesen merken, wenn geschlossen – oder wenn man die App nach mind. 2 s verlässt
  const shownAt = Date.now();
  const markSeen = () => { if (!force) store.set("seenVersion", APP_VERSION); };
  const onHide = () => { if (document.visibilityState === "hidden" && Date.now() - shownAt > 2000) markSeen(); };
  document.addEventListener("visibilitychange", onHide);
  // Alle verpassten Versionen (z. B. v16 und v17) werden zu EINEM Banner zusammengefasst – nie mehrere übereinander
  const entries = force ? CHANGELOG.slice(0, 1) : seen == null ? CHANGELOG.slice(0, 2) : CHANGELOG.filter((e) => verNum(e.v) > verNum(seen));
  const items = [...new Set(entries.flatMap((e) => e.items))];
  if (!items.length) { markSeen(); return; }
  const vers = entries.map((e) => e.v).sort((a, b) => verNum(a) - verNum(b));
  const kicker = vers.length > 1 ? `Updates ${vers[0]} – ${vers[vers.length - 1]}` : `Update · ${vers[0]}`;
  $$(".wn-banner").forEach((b) => b.remove());
  const el = h(`<div class="wn-banner" role="dialog" aria-label="Neuigkeiten">
      <div class="wn-grab" aria-hidden="true"></div>
      <div class="wn-head"><div><div class="wn-kicker">${esc(kicker)}</div><div class="wn-title">Neuigkeiten</div></div>
        <button class="wn-x" aria-label="Schließen">✕</button></div>
      <div class="wn-body">${vers.length > 1 ? `<div class="wn-ver">Alles seit deinem letzten Öffnen</div>` : ""}
        <ul>${items.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></div>
      <button class="btn filled block wn-ok">Verstanden</button></div>`);
  document.body.append(el);
  const close = () => {
    if (el._closing) return; el._closing = true;
    markSeen(); document.removeEventListener("visibilitychange", onHide);
    if (reducedMotion()) return el.remove();
    el.animate([{ transform: "none", opacity: 1 }, { transform: "translateY(-30px) scale(.97)", opacity: 0 }], { duration: 200, easing: "ease-in" }).onfinish = () => el.remove();
  };
  $(".wn-ok", el).addEventListener("click", close);
  $(".wn-x", el).addEventListener("click", close);
  // Nach oben wegwischen: das Kärtchen folgt dem Finger und schließt nur bei einem deutlichen Wisch
  // (mind. 1/3 der Höhe oder schneller Schwung). Leichtes Berühren oder kurzes Ziehen federt zurück.
  let drag = null, back = null;
  const setY = (y) => { el.style.transform = y ? `translateY(${y}px)` : ""; el.style.opacity = String(Math.max(0.3, 1 + y / (el.offsetHeight * 1.5))); };
  el.addEventListener("pointerdown", (e) => {
    if (e.target.closest("button") || el._closing) return;
    const body = $(".wn-body", el);
    if (body.contains(e.target) && body.scrollHeight > body.clientHeight) return; // Liste scrollen statt wischen
    back && back.stop();
    drag = { id: e.pointerId, y0: e.clientY, y: 0, active: false, vt: velocityTracker() };
  });
  el.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dy = e.clientY - drag.y0;
    if (!drag.active) { if (Math.abs(dy) < 12) return; drag.active = true; try { el.setPointerCapture(e.pointerId); } catch {} }
    drag.y = dy < 0 ? dy : rubberband(dy, 300, 0.3); // nach unten nur widerwillig
    drag.vt.add(drag.y); setY(drag.y);
  });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    if (!d.active) return;
    const v = d.vt.get();
    if (d.y < -el.offsetHeight / 3 || (d.y < -30 && v < -900)) {
      el._closing = true; markSeen(); document.removeEventListener("visibilitychange", onHide);
      if (reducedMotion()) return el.remove();
      el.animate([{ transform: `translateY(${d.y}px)`, opacity: el.style.opacity }, { transform: `translateY(${-el.offsetHeight - 40}px)`, opacity: 0 }], { duration: 220, easing: "ease-in" }).onfinish = () => el.remove();
    } else {
      back = spring({ from: d.y, to: 0, velocity: v, damping: 0.8, response: 0.35, onUpdate: setY });
    }
  };
  el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
  if (!reducedMotion()) el.animate([{ transform: "translateY(-40px) scale(.96)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 420, easing: "cubic-bezier(.2,.9,.25,1.15)" });
  haptic();
}

function welcome({ force = false } = {}) {
  if (!force && store.get("welcomeSeen", false)) return;
  if ($(".welcome")) return;
  const shownAt = Date.now();
  const markSeen = () => { if (!force) store.set("welcomeSeen", true); };
  // gilt als gesehen, wenn geschlossen – oder wenn man die App nach mind. 2 s verlässt
  const onHide = () => { if (document.visibilityState === "hidden" && Date.now() - shownAt > 2000) markSeen(); };
  document.addEventListener("visibilitychange", onHide);
  // iPhone: Safari und die App auf dem Home-Bildschirm haben getrennte Speicher → Daten erst in der installierten App übernehmen
  const installFirst = isIOS && !isStandalone(), canMove = ON_NEW_HOST && !installFirst && !force;
  const el = h(`<div class="welcome" role="dialog" aria-modal="true" aria-labelledby="wcTitle">
      <div class="wc-inner">
        <img class="wc-icon" src="icon-512.png" alt="">
        <h1 class="wc-title" id="wcTitle">Herzlich Willkommen bei RD Pocket</h1>
        <p class="wc-text">Diese App kann nur durch eure Rückmeldungen besser werden.</p>
        <p class="wc-text">Wenn dir etwas auffällt – ein Fehler, eine veraltete Nummer oder Information oder eine Idee für etwas Neues –, schick bitte eine kurze Rückmeldung. Danke!</p>
        <div class="wc-hint">
          <span class="wc-hint-ic">${ICON.gear}</span>
          <div>Rückmeldungen kannst du jederzeit über das <b>Zahnrad oben links</b> → <b>Rückmeldung senden</b> schicken.</div>
        </div>
        ${ON_NEW_HOST && installFirst ? `<p class="wc-text wc-move"><b>Zuerst installieren:</b> Teilen → „Zum Home-Bildschirm“. Öffne die App danach von dort, sonst landen deine Daten nur in Safari.</p>` : ""}
      </div>
      <div class="wc-actions">
        <button class="btn filled block wc-go">Los geht’s</button>
        ${canMove ? `<button class="btn block wc-mv">Daten aus der alten App übernehmen</button><input type="file" class="wc-file" accept=".json,application/json" hidden>` : `<button class="btn block wc-fb">Rückmeldung senden</button>`}
      </div></div>`);
  document.body.append(el);
  const close = (then) => {
    if (el._closing) return; el._closing = true;
    markSeen(); document.removeEventListener("visibilitychange", onHide);
    const done = () => { el.remove(); then && then(); };
    if (reducedMotion()) return done();
    el.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "scale(1.04)" }], { duration: 240, easing: "ease-in" }).onfinish = done;
  };
  $(".wc-go", el).addEventListener("click", () => close());
  $(".wc-fb", el)?.addEventListener("click", () => close(() => feedbackSheet()));
  $(".wc-mv", el)?.addEventListener("click", () => $(".wc-file", el).click());
  $(".wc-file", el)?.addEventListener("change", async (e) => {
    const f = e.target.files[0]; e.target.value = ""; if (!f) return;
    const txt = await f.text();
    try { allParse(txt); } catch (err) { return toast(err.message, 4000); } // Willkommensseite offen lassen, damit man es noch mal versuchen kann
    close(() => allRestore(txt));
  });
  if (!reducedMotion()) {
    el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: "ease-out" });
    $(".wc-inner", el).animate([{ opacity: 0, transform: "translateY(24px)" }, { opacity: 1, transform: "none" }], { duration: 520, delay: 80, easing: "cubic-bezier(.2,.9,.25,1)", fill: "backwards" });
  }
}

/* Rückmeldung per Mail (öffnet die Mail-App mit fertigem Betreff und Text) */
const FEEDBACK_TO = ["juqujuqujuqu", "gmail.com"].join("@");
const FEEDBACK_KINDS = [["idee", "Verbesserungsvorschlag"], ["fehler", "Fehler"], ["veraltet", "Veraltete Informationen"]];
function feedbackSheet() {
  let kind = "idee", text = "", name = store.get("fbName", "");
  openSheet({
    title: "Rückmeldung",
    confirmLabel: "Senden",
    onConfirm: () => {
      if (!text.trim()) { toast("Bitte kurz beschreiben"); return false; }
      store.set("fbName", name.trim());
      const label = FEEDBACK_KINDS.find(([k]) => k === kind)[1];
      const tabName = TITLES[ui.tab] || ui.tab;
      const body = `${text.trim()}\n\n—\nArt: ${label}\n${name.trim() ? `Von: ${name.trim()}\n` : ""}Zuletzt geöffnet: ${tabName}\nApp: RD Pocket ${APP_VERSION}\nGerät: ${navigator.userAgent}`;
      location.href = `mailto:${FEEDBACK_TO}?subject=${encodeURIComponent(`RD Pocket TEST – ${label}`)}&body=${encodeURIComponent(body)}`;
      toast("Mail-App wird geöffnet …");
    },
    build: (body) => {
      body.innerHTML = `
        <div class="section-header">Art</div><div id="fbKind"></div>
        <div class="section-header">Beschreibung</div>
        <textarea class="ta" id="fbText" rows="6" placeholder="Was ist dir aufgefallen? Bei veralteten Infos bitte angeben, wo (z. B. „Kliniken → Klinikum Wetzlar“ oder „Algorithmen → K9“)."></textarea>
        <div class="group" style="margin-top:.75rem"><div class="field"><label for="fbName">Name</label><input id="fbName" type="text" placeholder="optional" value="${esc(name)}" autocomplete="name"></div></div>
        <p class="section-footer">„Senden“ öffnet deine Mail-App mit fertigem Betreff – dort nur noch abschicken. Mitgeschickt werden App-Version und Gerätetyp, keine Nummern, Codes oder Standortdaten.</p>`;
      const seg = segmented(FEEDBACK_KINDS.map(([k, l]) => [k, l === "Veraltete Informationen" ? "Veraltet" : l === "Verbesserungsvorschlag" ? "Vorschlag" : l]), kind, (k) => { kind = k; haptic(); });
      seg.style.margin = "0"; $("#fbKind", body).append(seg);
      $("#fbText", body).addEventListener("input", (e) => (text = e.target.value));
      $("#fbName", body).addEventListener("input", (e) => (name = e.target.value));
    },
  });
}

function hospitalSheet(index, refresh) {
  const isNew = index == null;
  const x = isNew ? { name: "", city: "", lat: "", lon: "" } : { ...hospitals[index] };
  openSheet({
    title: isNew ? "Neue Klinik" : "Klinik bearbeiten",
    confirmLabel: "Sichern",
    onConfirm: () => {
      const lat = parseFloat(String(x.lat).replace(",", ".")), lon = parseFloat(String(x.lon).replace(",", "."));
      if (!x.name.trim() || isNaN(lat) || isNaN(lon)) { toast("Name und Koordinaten angeben"); return false; }
      const v = { name: x.name.trim(), city: x.city.trim(), lat, lon, ...(x.note ? { note: x.note } : {}) };
      // Fahrstrecken gehören zu Position und Reihenfolge der Kliniken – bei neuen Koordinaten neu berechnen lassen
      if (isNew || v.lat !== hospitals[index].lat || v.lon !== hospitals[index].lon) { lastRoute = null; lastSosi = null; }
      if (isNew) hospitals.push(v); else hospitals[index] = v;
      store.set("hospitalsV2", hospitals); refresh(); if (ui.tab === "pzc" && ui.pzcSeg === "klinik") showTab("pzc", { animate: false });
    },
    build: (body, api) => {
      body.innerHTML = `
        <div class="group" style="margin-top:.5rem">
          <div class="field"><label for="hN">Name</label><input id="hN" type="text" value="${esc(x.name)}" placeholder="Klinikname"></div>
          <div class="field"><label for="hC">Ort</label><input id="hC" type="text" value="${esc(x.city)}" placeholder="Ort"></div>
          <div class="field"><label for="hLat">Breite</label><input id="hLat" type="text" inputmode="decimal" value="${esc(x.lat)}" placeholder="50,5585"></div>
          <div class="field"><label for="hLon">Länge</label><input id="hLon" type="text" inputmode="decimal" value="${esc(x.lon)}" placeholder="8,5040"></div>
        </div>
        <p class="section-footer">Koordinaten z. B. in Apple Karten: Ort lange drücken → Koordinaten kopieren.</p>
        ${isNew ? "" : `<button class="btn tinted-red block" id="hDel" style="margin-top:1.5rem">Klinik löschen</button>`}`;
      [["hN", "name"], ["hC", "city"], ["hLat", "lat"], ["hLon", "lon"]].forEach(([id, f]) => $("#" + id, body).addEventListener("input", (e) => (x[f] = e.target.value)));
      $("#hDel", body)?.addEventListener("click", async () => {
        if (!(await confirmSheet({ title: `„${hospitals[index].name}“ löschen?`, action: "Klinik löschen" }))) return;
        hospitals.splice(index, 1); store.set("hospitalsV2", hospitals); lastRoute = null; lastSosi = null; refresh({ deleted: true }); api.close();
      });
    },
  });
}

/* =====================================================================
   NUTZUNGSZÄHLUNG (GoatCounter) – anonym, ohne Cookies, ohne Geräte-ID.
   Ein Aufruf beim Öffnen der App (und erneut, wenn sie nach ≥ 1 h aus dem
   Hintergrund zurückkommt). Auswertung: https://<GC_CODE>.goatcounter.com
   Abschaltbar unter Einstellungen → Über → „Anonyme Nutzungszählung“.
   ===================================================================== */
const GC_CODE = "rd-pocket";
/* Pfad in der Auswertung: /app und /browser = rd-pocket.de, /alt/… = alte GitHub-Adresse, /andere/… = z. B. pages.dev */
const gcPath = (standalone) => (ON_NEW_HOST ? "" : ON_OLD_HOST ? "/alt" : "/andere") + (location.pathname.replace(/[^/]*$/, "").replace(/^\/rd-pocket/, "") || "/") + (standalone ? "app" : "browser");
let gcLast = 0;
function countVisit() {
  if (config.noStats || !navigator.onLine || !/^https:$/.test(location.protocol) || /^(localhost|127\.|192\.168\.)/.test(location.hostname)) return;
  if (Date.now() - gcLast < 3600e3) return;
  gcLast = Date.now();
  const standalone = isStandalone();
  const q = new URLSearchParams({ p: gcPath(standalone), t: `RD Pocket ${APP_VERSION} (${standalone ? "Home-Bildschirm" : "Browser"})`, r: "", s: `${screen.width},${screen.height},${devicePixelRatio || 1}`, rnd: Math.random().toString(36).slice(2) });
  try { new Image().src = `https://${GC_CODE}.goatcounter.com/count?${q}`; } catch {}
}

/* =====================================================================
   Start
   ===================================================================== */
if (!applyTabVisibility().includes(ui.tab)) ui.tab = "tools";
showTab(ui.tab, { animate: false });
setTimeout(() => { whatsNew(); welcome(); moveHint(); }, 300);
try { // nach „Alles übernehmen“ startet die App neu – dann kurz bestätigen
  if (sessionStorage.getItem(STORE_PREFIX + "restored")) { sessionStorage.removeItem(STORE_PREFIX + "restored"); setTimeout(() => toast("Alles übernommen", 3000), 400); }
} catch {}
setTimeout(countVisit, 1500);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") countVisit(); });
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then((reg) => {
    // iOS holt die App oft nur aus dem Hintergrund zurück, statt sie neu zu starten → dann selbst nach Updates schauen
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") reg.update().catch(() => {}); });
  }).catch(() => {});
  // Neue Version aktiv → einmal neu laden (nicht während einer laufenden Reanimation)
  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController || reloading) return;
    const go = () => { if (reloading) return; reloading = true; location.reload(); };
    // nicht während einer Reanimation und nicht, solange die Willkommensseite offen ist
    const busy = () => cpr.running || !!$(".welcome") || !!$(".wn-banner");
    if (!busy()) return go();
    const t = setInterval(() => { if (!busy()) { clearInterval(t); go(); } }, 500);
  });
}
