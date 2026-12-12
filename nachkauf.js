// --- Nachkauf: Verbrauchsmaterial (Stifte, Klebezettel, Heftklammern …) mit Bestand, Intervall und Warnungen ---
// Eigene Datei, nutzt die Helfer aus app.js (esc, today, dayNum, fmtDate, cloud, sb, ui, views, render, UI_ICON).
// Daten: Tabelle „supplies“ in Supabase (supabase/migrations/20261212_nachkauf.sql). Fehlt die Tabelle noch,
// läuft die Liste nur auf diesem Gerät (localStorage), damit sie sich vor dem Einspielen testen lässt.
const SUP_KEY = 'cfcheck-nachkauf';
const SUP_SEED = [
  { id: 'stifte', name: 'Stifte (Check-in)', unit: 'Stk.', stock: null, warn_at: 5, every_days: 60, last_bought: null, note: '', sort: 1 },
  { id: 'klebezettel-gross', name: 'Klebezettel groß', unit: 'Block', stock: null, warn_at: 2, every_days: 60, last_bought: null, note: '', sort: 2 },
  { id: 'klebezettel-klein', name: 'Klebezettel klein', unit: 'Block', stock: null, warn_at: 2, every_days: 60, last_bought: null, note: '', sort: 3 },
  { id: 'heftklammern', name: 'Heftklammern', unit: 'Packung', stock: null, warn_at: 1, every_days: 90, last_bought: null, note: '', sort: 4 },
];
const sup = { items: [], mode: '', note: '', noteAdmin: false, started: false, queue: Promise.resolve() }; // noteAdmin: Technik-Hinweis nur für Admins

const supNum = v => v === '' || v == null || isNaN(+v) ? null : +v;
const supFmt = v => v == null ? '–' : String(+(+v).toFixed(2)).replace('.', ',');
const supNorm = r => ({ id: r.id, name: r.name || 'Artikel', unit: r.unit || 'Stk.', stock: supNum(r.stock), warn_at: supNum(r.warn_at),
  every_days: supNum(r.every_days), last_bought: r.last_bought || null, note: r.note || '', sort: +r.sort || 0 });

// Status: 2 = jetzt nachkaufen (leer / Intervall fällig), 1 = bald (unter Warnwert / fällig in wenigen Tagen), 0 = ok
function supStatus(it) {
  const s = { level: 0, badges: [], left: null };
  const add = (level, text) => { s.level = Math.max(s.level, level); s.badges.push([level, text]); };
  if (it.stock == null) s.badges.push([1, 'Bitte zählen']); // orange, zählt aber nicht als „bald nachkaufen“
  else if (it.stock <= 0) add(2, 'leer');
  else if (it.warn_at != null && it.stock <= it.warn_at) add(1, 'bald leer');
  if (it.every_days && it.last_bought) {
    s.left = it.every_days - (dayNum(today()) - dayNum(it.last_bought));
    const soon = Math.min(7, Math.max(2, Math.round(it.every_days * .15)));
    if (s.left < 0) add(2, `Nachkauf überfällig seit ${-s.left} T.`);
    else if (s.left === 0) add(2, 'Nachkauf heute fällig');
    else if (s.left <= soon) add(1, `Nachkauf in ${s.left} T.`);
  }
  return s;
}
{ // Selbsttest der Warnregeln (meldet sich nur in der Konsole, wenn etwas nicht stimmt)
  const ago = n => new Date(Date.parse(today() + 'T12:00Z') - n * 864e5).toISOString().slice(0, 10);
  const lv = it => supStatus({ stock: null, warn_at: null, every_days: null, last_bought: null, ...it }).level;
  console.assert(lv({}) === 0 && lv({ stock: 0 }) === 2 && lv({ stock: 2, warn_at: 2 }) === 1 && lv({ stock: 3, warn_at: 2 }) === 0, 'Nachkauf: Bestandsregel');
  console.assert(lv({ stock: 9, every_days: 60, last_bought: ago(61) }) === 2 && lv({ stock: 9, every_days: 60, last_bought: ago(60) }) === 2
    && lv({ stock: 9, every_days: 60, last_bought: ago(55) }) === 1 && lv({ stock: 9, every_days: 60, last_bought: ago(10) }) === 0, 'Nachkauf: Intervallregel');
}
// Alle Artikel mit Handlungsbedarf, dringendste zuerst
const supAlerts = () => sup.items.map(it => [it, supStatus(it)]).filter(([, s]) => s.level).sort((a, b) => b[1].level - a[1].level);

// --- Laden / Speichern ---
function supLocal() {
  let l = null; try { l = JSON.parse(localStorage.getItem(SUP_KEY)); } catch {}
  sup.items = (Array.isArray(l) ? l : SUP_SEED).map(supNorm);
}
const supCache = () => { try { localStorage.setItem(SUP_KEY, JSON.stringify(sup.items)); } catch {} };
const supSort = () => sup.items.sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name, 'de'));
async function supLoad() {
  if (!cloud.ready) { supLocal(); sup.mode = 'local'; return; }
  const { data, error } = await sb.from('supplies').select('*');
  if (error) {
    const missing = /supplies|42P01|PGRST205/.test((error.code || '') + ' ' + (error.message || ''));
    if (sup.mode !== 'local') supLocal(); // lokaler Stand bleibt, solange die Datenbank nicht erreichbar ist
    sup.mode = 'local';
    sup.noteAdmin = missing;
    sup.note = missing ? 'Die Nachkauf-Liste ist in der Datenbank noch nicht eingerichtet (Migration supabase/migrations/20261212_nachkauf.sql). Bis dahin wird sie nur auf diesem Gerät gespeichert.'
      : 'Keine Verbindung zur Datenbank – zeige den Stand dieses Geräts.';
    return;
  }
  sup.mode = 'cloud'; sup.note = ''; sup.noteAdmin = false;
  sup.items = data.map(supNorm); supSort(); supCache();
}
// Änderungen nacheinander hochschicken; schlägt etwas fehl: Hinweis + Stand neu laden
function supPush(fn) {
  supCache();
  if (sup.mode !== 'cloud') return;
  sup.queue = sup.queue.then(fn).then(r => { if (r?.error) throw r.error; })
    .catch(async e => { sup.note = '⚠ Nachkauf-Änderung nicht gespeichert: ' + (e.message || e); await supLoad().catch(() => {}); supRefreshView(); });
}
const supAdminDb = () => cloud.admin || sb;
function supSetStock(id, stock, extra = {}) {
  const it = sup.items.find(x => x.id === id); if (!it) return;
  Object.assign(it, { stock: stock == null ? null : Math.max(0, stock) }, extra);
  supPush(() => sb.from('supplies').update({ stock: it.stock, ...extra, updated_at: new Date().toISOString() }).eq('id', id));
  supRefreshView();
}
// − / +: als Differenz an die Datenbank, damit zwei Geräte gleichzeitig zählen können, ohne sich zu überschreiben
function supStep(id, delta) {
  const it = sup.items.find(x => x.id === id);
  if (!it || (delta < 0 && !(it.stock > 0))) return; // bei „?“ oder 0 kein Minus: sonst stünde fälschlich „leer“ da
  it.stock = Math.max(0, (it.stock ?? 0) + delta);
  supPush(async () => {
    const r = await sb.rpc('supply_step', { p_id: id, p_delta: delta });
    // shortcut: Funktion fehlt, bis supabase/migrations/20261213_audit.sql eingespielt ist; dann wie früher den ganzen Wert schreiben
    if (r.error?.code === 'PGRST202') return sb.from('supplies').update({ stock: it.stock, updated_at: new Date().toISOString() }).eq('id', id);
    if (!r.error && r.data != null) it.stock = +r.data;
    return r;
  });
  supRefreshView();
}
function supSaveItem(it) {
  const i = sup.items.findIndex(x => x.id === it.id);
  if (i < 0) sup.items.push(it); else sup.items[i] = it;
  supSort();
  supPush(() => supAdminDb().from('supplies').upsert({ ...it, updated_at: new Date().toISOString() }));
  supRefreshView();
}
function supDelete(id) {
  sup.items = sup.items.filter(x => x.id !== id);
  supPush(() => supAdminDb().from('supplies').delete().eq('id', id));
  supRefreshView();
}

// --- Ansicht ---
const SUP_LVL = ['', 'soon', 'now'];
const supBadge = ([lvl, t]) => `<span class="badge ${['', 'amber', 'red'][lvl]}">${esc(t)}</span>`;
function supRow(it) {
  const s = supStatus(it);
  const plan = it.every_days ? `alle ${it.every_days} Tage` + (it.last_bought ? ` · zuletzt ${fmtDate(it.last_bought)}` + (s.left > 0 ? ` · nächster Kauf in ${s.left} Tag${s.left === 1 ? '' : 'en'}` : '') : ' · Kaufdatum fehlt') : 'kein Intervall';
  const warn = it.warn_at != null ? ` · Warnung ab ${supFmt(it.warn_at)} ${esc(it.unit)}` : '';
  return `<div class="sup ${SUP_LVL[s.level]}" data-sup-row="${esc(it.id)}">
    <div class="sup-body"><b class="sup-name">${esc(it.name)}</b>
      <div class="meta">${s.badges.map(supBadge).join('')}${plan}${warn}${it.note ? ` · ${esc(it.note)}` : ''}</div></div>
    <div class="sup-stock" role="group" aria-label="Bestand ${esc(it.name)}">
      <button class="sup-step" data-sup-step="-1" data-sup="${esc(it.id)}" aria-label="Eins weniger" ${it.stock > 0 ? '' : 'disabled'}>−</button>
      <label class="sup-val"><input type="number" min="0" step="1" inputmode="numeric" data-sup-stock="${esc(it.id)}" value="${it.stock ?? ''}" placeholder="?" aria-label="Bestand"><small>${esc(it.unit)}</small></label>
      <button class="sup-step" data-sup-step="1" data-sup="${esc(it.id)}" aria-label="Eins mehr">+</button></div>
    <div class="sup-act"><button class="btn small ${s.level ? '' : 'ghost'}" data-sup-buy="${esc(it.id)}">${UI_ICON.check}Nachgekauft</button>
      <button class="btn small ghost admin-only" data-sup-edit="${esc(it.id)}">Bearbeiten</button></div></div>`;
}
views.nachkauf = function () {
  const st = sup.items.map(supStatus), n = l => st.filter(s => s.level === l).length;
  const now = n(2), soon = n(1), unk = sup.items.filter((it, i) => !st[i].level && it.stock == null).length;
  const tile = (cls, k, v) => `<div class="pane ${cls}"><span class="pane-k">${k}</span><b class="big ${v ? '' : 'zero'}">${v}</b></div>`;
  const list = [...sup.items].sort((a, b) => supStatus(b).level - supStatus(a).level); // dringendste oben, sonst gespeicherte Reihenfolge
  return `<div class="page-head"><h2>Nachkauf</h2><div class="row"><button class="btn small ghost" data-sup-copy ${now + soon ? '' : 'disabled'}>Einkaufsliste kopieren</button>
      <button class="btn admin-only" data-sup-edit="">${UI_ICON.plus}Neuer Artikel</button></div></div>
    ${sup.note && (!sup.noteAdmin || ui.admin) ? `<div class="sup-note">${esc(sup.note)}</div>` : ''}
    <div class="sup-sum">${tile('now', '<span class="lg">Jetzt nachkaufen</span><span class="sh">Jetzt</span>', now)}${tile('soon', 'Bald', soon)}
      ${tile('unk', '<span class="lg">Bestand unbekannt</span><span class="sh">Zählen</span>', unk)}${tile('ok', 'Alles gut', sup.items.length - now - soon - unk)}</div>
    <div class="list sup-list">${list.map(supRow).join('') || '<div class="empty">Noch keine Artikel. Admin: „Neuer Artikel“.</div>'}</div>
    <p class="meta sup-help">Bestand mit − / + anpassen, sobald etwas aufgebraucht ist. „Nachgekauft“ setzt den neuen Bestand und startet das Intervall neu.
      ${ui.admin ? '' : 'Artikel anlegen und ändern geht über den Admin-Login.'}</p>`;
};
// Dashboard: schmale Warnleiste über der Tafel, nur wenn etwas nachzukaufen ist
const supDashboard = views.dashboard;
views.dashboard = function () {
  const a = supAlerts(), html = supDashboard.call(this);
  if (!a.length) return html;
  const lvl = a[0][1].level, names = a.slice(0, 3).map(([it, s]) => `<b>${esc(it.name)}</b> ${esc(s.badges.filter(([l]) => l).map(([, t]) => t).join(', '))}`);
  return `<button class="sup-alert ${SUP_LVL[lvl]}" data-tab="nachkauf"><span class="sa-k">${lvl === 2 ? 'Nachkaufen' : 'Bald nachkaufen'}</span>
    <span class="sa-t">${names.join(' · ')}${a.length > 3 ? ` · + ${a.length - 3} weitere` : ''}</span><span class="sa-go">Zur Liste →</span></button>${html}`;
};

// Zahl am Menüpunkt: wie viele Artikel jetzt/bald nachgekauft werden müssen
function supNavBadge() {
  const b = document.querySelector('#tabs [data-tab="nachkauf"]'); if (!b) return;
  const a = supAlerts(); let c = b.querySelector('.nav-count');
  if (!a.length) return c?.remove();
  if (!c) { c = document.createElement('i'); c.className = 'nav-count'; b.append(c); }
  c.textContent = a.length; c.classList.toggle('soon', a[0][1].level < 2);
  b.title = a.length + ' Artikel nachkaufen';
}
function supRefreshView() {
  supNavBadge();
  const a = document.activeElement;
  if (a?.dataset?.supStock !== undefined || document.querySelector('dialog[open]')) return; // Eingabe nicht unterbrechen
  if (ui.tab === 'nachkauf' || ui.tab === 'dashboard') render();
}

// --- Dialoge (werden hier erzeugt, damit index.html klein bleibt) ---
document.body.insertAdjacentHTML('beforeend', `
  <dialog id="supBuyDlg"><form method="dialog" id="supBuyForm">
    <h3>Nachgekauft: <span id="supBuyName"></span></h3>
    <label>Bestand jetzt (nach dem Einkauf)<input name="stock" type="number" min="0" step="1" inputmode="numeric" required></label>
    <label>Gekauft am<input name="date" type="date" required></label>
    <div class="row end"><button type="button" class="btn ghost" onclick="this.closest('dialog').close()">Abbrechen</button><button class="btn">Speichern</button></div>
  </form></dialog>
  <dialog id="supEditDlg"><form method="dialog" id="supEditForm">
    <h3 id="supEditTitle">Artikel</h3>
    <label>Name<input name="name" required placeholder="z. B. Heftklammern"></label>
    <div class="row"><label>Einheit<input name="unit" placeholder="Stk., Packung, Block …"></label>
      <label>Bestand jetzt<input name="stock" type="number" min="0" step="any"></label></div>
    <div class="row"><label>Warnen ab Bestand<input name="warn_at" type="number" min="0" step="any" placeholder="z. B. 2"></label>
      <label>Nachkaufen alle … Tage<input name="every_days" type="number" min="1" step="1" placeholder="leer = kein Intervall"></label></div>
    <label>Zuletzt gekauft<input name="last_bought" type="date"></label>
    <label>Notiz<input name="note" placeholder="z. B. bei Büro-Lieferant bestellen"></label>
    <div class="row end"><button type="button" class="btn ghost danger" id="supDel">Löschen</button><span class="grow"></span>
      <button type="button" class="btn ghost" onclick="this.closest('dialog').close()">Abbrechen</button><button class="btn">Speichern</button></div>
  </form></dialog>`);
let supEditing = null, supBuying = null;
function supOpenBuy(id) {
  const it = sup.items.find(x => x.id === id); if (!it) return;
  supBuying = id; const f = $('#supBuyForm').elements;
  $('#supBuyName').textContent = it.name; f.stock.value = it.stock ?? ''; f.date.value = today();
  $('#supBuyDlg').showModal(); f.stock.select();
}
$('#supBuyForm').onsubmit = () => {
  const f = $('#supBuyForm').elements;
  supSetStock(supBuying, supNum(f.stock.value), { last_bought: f.date.value || today() });
};
function supOpenEdit(id) {
  const it = sup.items.find(x => x.id === id), f = $('#supEditForm').elements;
  supEditing = it?.id || null;
  $('#supEditTitle').textContent = it ? 'Artikel bearbeiten' : 'Neuer Artikel';
  for (const k of ['name', 'unit', 'stock', 'warn_at', 'every_days', 'last_bought', 'note']) f[k].value = it?.[k] ?? (k === 'unit' ? 'Stk.' : '');
  $('#supDel').hidden = !it;
  $('#supEditDlg').showModal();
}
$('#supEditForm').onsubmit = () => {
  const f = $('#supEditForm').elements, old = sup.items.find(x => x.id === supEditing);
  const slug = f.name.value.trim().toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30);
  supSaveItem(supNorm({ id: supEditing || (slug || 'artikel') + '-' + uid(), name: f.name.value.trim(), unit: f.unit.value.trim(),
    stock: f.stock.value, warn_at: f.warn_at.value, every_days: f.every_days.value ? Math.max(1, Math.round(+f.every_days.value)) : null,
    last_bought: f.last_bought.value, note: f.note.value.trim(), sort: old?.sort ?? Math.max(0, ...sup.items.map(x => x.sort)) + 1 }));
};
$('#supDel').onclick = () => {
  if (!supEditing || !confirm('Artikel wirklich löschen?')) return;
  $('#supEditDlg').close(); supDelete(supEditing);
};

// --- Bedienung in der Liste ---
$('#view').addEventListener('click', e => {
  const el = e.target.closest('[data-sup-step],[data-sup-buy],[data-sup-edit],[data-sup-copy]'); if (!el) return;
  const d = el.dataset;
  if (d.supStep) supStep(d.sup, +d.supStep);
  else if (d.supBuy) supOpenBuy(d.supBuy);
  else if (d.supEdit !== undefined) { if (ui.admin) supOpenEdit(d.supEdit); }
  else if (d.supCopy !== undefined) {
    const txt = 'Nachkauf ' + fmtDate(today()) + '\n' + supAlerts().map(([it, s]) => `- ${it.name}${it.stock != null ? ` (noch ${supFmt(it.stock)} ${it.unit})` : ''}: ${s.badges.filter(([l]) => l).map(([, t]) => t).join(', ')}`).join('\n');
    const done = () => { el.textContent = 'Kopiert ✓'; setTimeout(() => { el.textContent = 'Einkaufsliste kopieren'; }, 1800); };
    navigator.clipboard?.writeText(txt).then(done, () => prompt('Einkaufsliste:', txt)) ?? prompt('Einkaufsliste:', txt);
  }
});
$('#view').addEventListener('change', e => {
  const id = e.target.dataset?.supStock; if (id === undefined) return;
  e.target.blur(); supSetStock(id, supNum(e.target.value));
});
$('#view').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset?.supStock !== undefined) e.target.blur(); });

// --- Start: nach der Anmeldung laden, live abgleichen und jede Minute nachsehen ---
supLocal(); supNavBadge();
async function supStart() {
  if (sup.started || !cloud.ready) return;
  sup.started = true;
  await supLoad().catch(() => {}); supRefreshView();
  if (sup.mode === 'cloud') sb.channel('studio-check-nachkauf')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'supplies' }, () => supLoad().then(() => quiet() && supRefreshView()))
    .subscribe();
}
const supWait = setInterval(() => { if (cloud.ready) { clearInterval(supWait); supStart(); } }, 500);
setInterval(() => { if (sup.started) supLoad().then(() => quiet() && supRefreshView()).catch(() => {}); else supNavBadge(); }, 60000);
