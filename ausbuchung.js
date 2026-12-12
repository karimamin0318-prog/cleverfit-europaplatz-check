// Ausbuchungsliste: verbrauchte Artikel (Syrup, Protein, Kaffee …) ausbuchen – ersetzt die Word-Liste.
// Eigene Datei, nutzt aus app.js: views, render, ui, cloud, sb, esc, $, today, fmtDate, replay, UI_ICON.
// Daten: Supabase-Tabellen ausbuch_artikel + ausbuchungen (supabase/ausbuchung.sql).
{
const AB_NAME_KEY = 'cf-ab-name'; // zuletzt eingetragener Name auf diesem Gerät
const GRUENDE = ['Eigenverbrauch Team', 'Probe für Kunden', 'Kaputt / abgelaufen', 'Event / Aktion', 'Sonstiges'];
const ab = { month: today().slice(0, 7), artikel: [], rows: [], loaded: '', loading: false, err: '',
  fArtikel: '', fName: '', q: '', manage: false, live: false };
const num = n => (+n).toLocaleString('de-AT', { maximumFractionDigits: 2 });
const monthRange = m => { const [y, mo] = m.split('-').map(Number); return [m + '-01', new Date(Date.UTC(y, mo, 0)).toISOString().slice(0, 10)]; };
const monthName = m => new Date(m + '-15T12:00').toLocaleDateString('de-AT', { month: 'long', year: 'numeric' });
const shiftMonth = (m, d) => { const [y, mo] = m.split('-').map(Number), t = new Date(Date.UTC(y, mo - 1 + d, 15)); return t.toISOString().slice(0, 7); };
const weekday = s => new Date(s + 'T12:00').toLocaleDateString('de-AT', { weekday: 'long' });
const myName = () => { try { return localStorage.getItem(AB_NAME_KEY) || ''; } catch { return ''; } };
const writer = () => cloud.admin || sb; // Admin an der Theke schreibt über die Admin-Anmeldung
// Eigene Einträge der letzten 12 Stunden darf auch die Theke löschen (wie die Regel in der Datenbank)
const canDelete = r => ui.admin || (r.erstellt_von === cloud.email?.toLowerCase() && Date.now() - Date.parse(r.created_at) < 12 * 3600e3);
const missingTable = e => e && (e.code === '42P01' || e.code === 'PGRST205' || /does not exist|schema cache/i.test(e.message || ''));
const ICON = {
  box: '<svg class="glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 7.5 12 3.5l8.5 4v9L12 20.5l-8.5-4z"/><path d="M3.5 7.5 12 11.5l8.5-4M12 11.5v9"/></svg>',
  prev: '<svg class="glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  next: '<svg class="glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
  up: '<svg class="glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 14l6-6 6 6"/></svg>',
  down: '<svg class="glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 10l6 6 6-6"/></svg>',
  print: '<svg class="glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 9V3.5h10V9M7 17H4.5V9h15v8H17"/><path d="M7 14h10v6.5H7z"/></svg>',
};

async function abLoad(force = false) {
  if (!cloud.ready || ab.loading || (!force && ab.loaded === ab.month)) return;
  ab.loading = true;
  const [from, to] = monthRange(ab.month), month = ab.month;
  try {
    const [art, rows] = await Promise.all([
      sb.from('ausbuch_artikel').select('*').order('sort').order('name'),
      sb.from('ausbuchungen').select('*').gte('tag', from).lte('tag', to).order('tag', { ascending: false }).order('created_at', { ascending: false }).limit(5000),
    ]);
    const e = art.error || rows.error;
    if (e) throw e;
    ab.artikel = art.data; ab.rows = rows.data; ab.loaded = month; ab.err = '';
  } catch (e) {
    ab.err = missingTable(e) ? 'setup' : (e.message || String(e));
    ab.loaded = month;
  }
  ab.loading = false;
  if (ab.month !== month) return abLoad(); // Monat wurde während des Ladens gewechselt
  if (!ab.live && !ab.err) { // Einträge anderer Geräte live übernehmen
    ab.live = true;
    sb.channel('ausbuchung')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ausbuchungen' }, () => abReload())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ausbuch_artikel' }, () => abReload())
      .subscribe();
  }
  if (ui.tab === 'ausbuchung' && !document.querySelector('dialog[open]')) render();
}
let reloadTimer;
const abReload = () => { clearTimeout(reloadTimer); reloadTimer = setTimeout(() => abLoad(true), 300); };

const filtered = () => {
  const q = ab.q.trim().toLowerCase();
  return ab.rows.filter(r => (!ab.fArtikel || r.artikel === ab.fArtikel) && (!ab.fName || r.mitarbeiter === ab.fName)
    && (!q || [r.artikel, r.mitarbeiter, r.grund, r.notiz].some(v => v?.toLowerCase().includes(q))));
};
const totals = rows => { // Summe je Artikel (+ Einheit), meistverbraucht zuerst
  const m = new Map();
  for (const r of rows) { const k = r.artikel + '\u0000' + r.einheit, t = m.get(k) || { artikel: r.artikel, einheit: r.einheit, menge: 0, n: 0 }; t.menge += +r.menge; t.n++; m.set(k, t); }
  return [...m.values()].sort((a, b) => b.n - a.n || a.artikel.localeCompare(b.artikel));
};

function rowHtml(r) {
  const time = new Date(r.created_at).toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit' });
  return `<div class="ab-row">
    <span class="ab-qty"><b>${num(r.menge)}</b><small>${esc(r.einheit)}</small></span>
    <div class="ab-body"><span class="title">${esc(r.artikel)}</span>
      <div class="meta">${esc(r.mitarbeiter)}${r.grund ? ' · ' + esc(r.grund) : ''}${r.notiz ? ' · <i>' + esc(r.notiz) + '</i>' : ''}</div></div>
    <span class="ab-time" title="eingetragen">${time}</span>
    ${canDelete(r) ? `<button class="btn small ghost ab-del" data-abdel="${r.id}" aria-label="Eintrag löschen" title="Eintrag löschen">${UI_ICON.trash}</button>` : '<span class="ab-del-ph"></span>'}
  </div>`;
}

function manageHtml() {
  const rows = ab.artikel.map((a, i) => `<tr class="${a.aktiv ? '' : 'off'}">
    <td><input data-abart="${a.id}" data-field="name" value="${esc(a.name)}" maxlength="80" aria-label="Name"></td>
    <td class="ab-unit"><input data-abart="${a.id}" data-field="einheit" value="${esc(a.einheit)}" maxlength="20" aria-label="Einheit"></td>
    <td><button class="btn small ghost" data-abmove="${a.id}" data-dir="-1" ${i ? '' : 'disabled'} aria-label="nach oben">${ICON.up}</button>
      <button class="btn small ghost" data-abmove="${a.id}" data-dir="1" ${i < ab.artikel.length - 1 ? '' : 'disabled'} aria-label="nach unten">${ICON.down}</button>
      <button class="btn small ghost" data-abactive="${a.id}">${a.aktiv ? 'Ausblenden' : 'Einblenden'}</button>
      <button class="btn small ghost" data-abartdel="${a.id}">Löschen</button></td></tr>`).join('');
  return `<div class="admin-sec ab-manage"><h3>Artikel verwalten</h3>
    <p class="meta">Name und Einheit direkt ändern (wird beim Verlassen des Feldes gespeichert). „Ausblenden“ nimmt einen Artikel aus der Auswahl, alte Einträge bleiben.</p>
    <table>${rows}</table>
    <form class="row ab-add" id="abAddForm"><label>Neuer Artikel<input name="name" required maxlength="80" placeholder="z.B. Body Lab Riegel"></label>
      <label class="ab-unit">Einheit<input name="einheit" value="Stk." maxlength="20"></label><button class="btn small">Hinzufügen</button></form></div>`;
}

views.ausbuchung = function () {
  abLoad();
  const head = `<div class="page-head"><h2>Ausbuchungsliste</h2>
    <div class="row">${ui.admin && !ab.err ? `<button class="btn ghost" data-abmanage>${ab.manage ? 'Fertig' : 'Artikel verwalten'}</button>` : ''}
    <button class="btn" data-abnew="" ${ab.err ? 'disabled' : ''}>${UI_ICON.plus}Ausbuchen</button></div></div>`;
  if (ab.err === 'setup') return head + `<div class="admin-sec"><h3>Noch nicht eingerichtet</h3>
    <p>Die Tabellen für die Ausbuchungsliste fehlen in der Datenbank. Ein Admin führt einmal <b>supabase/ausbuchung.sql</b> im Supabase-Dashboard unter „SQL Editor“ aus.</p></div>`;
  if (ab.err) return head + `<div class="admin-sec"><h3>Keine Verbindung</h3><p class="meta">${esc(ab.err)}</p>
    <button class="btn small" data-abretry>Nochmal laden</button></div>`;
  if (ab.loaded !== ab.month) return head + '<div class="empty">Lädt …</div>';

  const list = filtered(), all = totals(ab.rows);
  const monthCount = new Map(all.map(t => [t.artikel, t]));
  const tiles = ab.artikel.filter(a => a.aktiv).map(a => { const t = monthCount.get(a.name);
    return `<button class="ab-tile" data-abnew="${a.id}"><span class="ab-tile-n">${esc(a.name)}</span>
      <span class="ab-tile-k">${t ? `${num(t.menge)} ${esc(t.einheit)} · ${monthName(ab.month).split(' ')[0]}` : 'noch nichts'}</span><span class="ab-plus">${UI_ICON.plus}</span></button>`; }).join('');
  const names = [...new Set(ab.rows.map(r => r.mitarbeiter))].sort((a, b) => a.localeCompare(b));
  const artNames = [...new Set([...ab.artikel.map(a => a.name), ...ab.rows.map(r => r.artikel)])];
  if (ab.fName && !names.includes(ab.fName)) names.push(ab.fName);
  const opt = (v, cur, label = v) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(label)}</option>`;
  const isNow = ab.month === today().slice(0, 7);
  const filters = `<div class="ab-filters">
    <div class="ab-month"><button class="btn small ghost" data-abmonth="-1" aria-label="Vormonat">${ICON.prev}</button>
      <b>${monthName(ab.month)}</b>
      <button class="btn small ghost" data-abmonth="1" ${isNow ? 'disabled' : ''} aria-label="Nächster Monat">${ICON.next}</button></div>
    <select data-abf="artikel" aria-label="Artikel filtern">${opt('', ab.fArtikel, 'Alle Artikel')}${artNames.map(n => opt(n, ab.fArtikel)).join('')}</select>
    <select data-abf="name" aria-label="Mitarbeiter filtern">${opt('', ab.fName, 'Alle Mitarbeiter')}${names.map(n => opt(n, ab.fName)).join('')}</select>
    <input type="search" data-abf="q" value="${esc(ab.q)}" placeholder="Suchen (Notiz, Grund …)" aria-label="Suchen">
    <span class="grow"></span>
    <button class="btn small ghost" data-abcsv>${UI_ICON.download}CSV</button>
    <button class="btn small ghost" data-abprint>${ICON.print}Drucken</button></div>`;
  const sum = totals(list);
  const summary = `<section class="pane ab-sum"><span class="pane-k">Summe ${ab.fArtikel || ab.fName || ab.q ? '(gefiltert)' : monthName(ab.month)}</span>
    <b class="big">${list.length} <small>Einträge</small></b>
    <table>${sum.map(t => `<tr><td>${esc(t.artikel)}</td><td class="n">${num(t.menge)} <small>${esc(t.einheit)}</small></td></tr>`).join('') || '<tr><td class="meta">Keine Einträge.</td></tr>'}</table></section>`;
  const byDay = new Map();
  for (const r of list) (byDay.get(r.tag) || byDay.set(r.tag, []).get(r.tag)).push(r);
  const days = [...byDay].map(([d, rs]) => `<div class="ab-day"><div class="ab-day-h"><b>${d === today() ? 'Heute' : weekday(d)}</b><span>${fmtDate(d)}</span>
      <span class="grow"></span><span class="pane-k">${rs.length} Eintr${rs.length === 1 ? 'ag' : 'äge'}</span></div>
    <div class="list">${rs.map(rowHtml).join('')}</div></div>`).join('')
    || `<div class="empty">${ab.rows.length ? 'Nichts gefunden.' : 'Diesen Monat noch nichts ausgebucht.'}</div>`;
  return head + (ab.manage && ui.admin ? manageHtml() : '')
    + (tiles ? `<div class="ab-tiles">${tiles}<button class="ab-tile other" data-abnew="other"><span class="ab-tile-n">Anderer Artikel</span><span class="ab-tile-k">frei eintragen</span><span class="ab-plus">${UI_ICON.plus}</span></button></div>` : '')
    + filters + `<div class="ab-grid"><div class="ab-days">${days}</div>${summary}</div>`
    + `<div class="ab-print-head"><b>clever<span>fit</span> Europaplatz · Ausbuchungsliste ${monthName(ab.month)}</b>
       ${ab.fArtikel || ab.fName || ab.q ? `<span>Filter: ${esc([ab.fArtikel, ab.fName, ab.q].filter(Boolean).join(', '))}</span>` : ''}</div>`;
};

// --- Eintragen ---
const dlg = document.createElement('dialog');
dlg.id = 'abDlg';
dlg.innerHTML = `<form method="dialog" id="abForm">
  <h3>Ausbuchen</h3>
  <label>Artikel<select name="artikel" required></select></label>
  <label id="abOtherF">Anderer Artikel<input name="other" maxlength="80" placeholder="Was wurde verbraucht?"></label>
  <div class="row">
    <label>Menge<span class="ab-step"><button type="button" data-step="-1" aria-label="weniger">−</button><input name="menge" type="number" min="0.01" step="any" value="1" required inputmode="decimal"><button type="button" data-step="1" aria-label="mehr">+</button></span></label>
    <label class="ab-unit">Einheit<input name="einheit" maxlength="20" required></label>
    <label>Datum<input name="tag" type="date" required></label>
  </div>
  <label>Mitarbeiter<input name="mitarbeiter" maxlength="60" required autocomplete="off" list="abNames" placeholder="Dein Name"></label>
  <datalist id="abNames"></datalist>
  <label>Grund (optional)<select name="grund"><option value="">—</option>${GRUENDE.map(g => `<option>${g}</option>`).join('')}</select></label>
  <label>Notiz (optional)<input name="notiz" maxlength="300" placeholder="z.B. Geschmack, Kunde, Charge"></label>
  <p class="err" id="abErr"></p>
  <div class="row end"><button type="button" class="btn ghost" onclick="this.closest('dialog').close()">Abbrechen</button><button class="btn" id="abSave">Ausbuchen</button></div>
</form>`;
document.body.append(dlg);
const f = dlg.querySelector('form').elements;
const syncArtikel = () => {
  const other = f.artikel.value === 'other', a = ab.artikel.find(a => a.id === f.artikel.value);
  $('#abOtherF').hidden = !other; f.other.required = other;
  if (a) f.einheit.value = a.einheit; else if (other && !f.einheit.value) f.einheit.value = 'Stk.';
};
f.artikel.onchange = syncArtikel;
dlg.querySelector('.ab-step').onclick = e => {
  const b = e.target.closest('[data-step]'); if (!b) return;
  f.menge.value = Math.max(1, Math.round((+f.menge.value || 0) + +b.dataset.step));
};
function openEntry(id) {
  const act = ab.artikel.filter(a => a.aktiv);
  f.artikel.innerHTML = act.map(a => `<option value="${a.id}">${esc(a.name)}</option>`).join('') + '<option value="other">Anderer Artikel …</option>';
  f.artikel.value = id && (id === 'other' || act.some(a => a.id === id)) ? id : act[0]?.id || 'other';
  f.other.value = ''; f.einheit.value = ''; f.menge.value = 1; f.tag.value = today(); f.tag.max = today();
  f.mitarbeiter.value = myName(); f.grund.value = ''; f.notiz.value = ''; $('#abErr').textContent = '';
  $('#abNames').innerHTML = [...new Set(ab.rows.map(r => r.mitarbeiter))].map(n => `<option value="${esc(n)}">`).join('');
  syncArtikel();
  dlg.showModal();
  (id ? (f.mitarbeiter.value ? f.menge : f.mitarbeiter) : f.artikel).focus();
}
dlg.querySelector('form').onsubmit = async e => {
  if (e.submitter?.value === 'cancel') return;
  e.preventDefault();
  const a = ab.artikel.find(a => a.id === f.artikel.value), menge = +String(f.menge.value).replace(',', '.');
  if (!(menge > 0)) return $('#abErr').textContent = 'Menge muss größer als 0 sein.';
  const row = { tag: f.tag.value, artikel_id: a?.id || null, artikel: (a?.name || f.other.value).trim(), menge,
    einheit: f.einheit.value.trim() || 'Stk.', mitarbeiter: f.mitarbeiter.value.trim(), grund: f.grund.value || null, notiz: f.notiz.value.trim() || null };
  if (!row.artikel || !row.mitarbeiter) return $('#abErr').textContent = 'Artikel und Name ausfüllen.';
  $('#abSave').disabled = true;
  const { data, error } = await sb.from('ausbuchungen').insert(row).select().single(); // immer als Gerätekonto, damit die Theke ihn löschen kann
  $('#abSave').disabled = false;
  if (error) return $('#abErr').textContent = 'Nicht gespeichert: ' + (error.message || error);
  try { localStorage.setItem(AB_NAME_KEY, row.mitarbeiter); } catch {}
  if (data.tag.slice(0, 7) === ab.month && !ab.rows.some(r => r.id === data.id)) ab.rows.unshift(data);
  ab.rows.sort((x, y) => y.tag.localeCompare(x.tag) || y.created_at.localeCompare(x.created_at));
  dlg.close(); render();
  replay(document.querySelector(`[data-abdel="${data.id}"]`)?.closest('.ab-row'), 'ab-new');
};

// --- Artikel verwalten (nur Admin) ---
async function artUpdate(id, patch) {
  const { error } = await writer().from('ausbuch_artikel').update(patch).eq('id', id);
  if (error) alert('Nicht gespeichert: ' + (error.code === '23505' ? 'Diesen Artikel gibt es schon.' : error.message));
  await abLoad(true);
}

// --- CSV (öffnet in Excel) ---
function csv() {
  const cell = v => { const s = String(v ?? ''); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const lines = [['Datum', 'Uhrzeit', 'Artikel', 'Menge', 'Einheit', 'Mitarbeiter', 'Grund', 'Notiz']]
    .concat(filtered().slice().reverse().map(r => [fmtDate(r.tag), new Date(r.created_at).toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit' }),
      r.artikel, num(r.menge), r.einheit, r.mitarbeiter, r.grund, r.notiz]));
  const blob = new Blob(['﻿' + lines.map(l => l.map(cell).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `ausbuchungen-${ab.month}.csv` });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// --- Events (nur eigene data-ab*-Attribute; app.js ignoriert sie) ---
const view = $('#view');
view.addEventListener('click', async e => {
  const el = e.target.closest('[data-abnew],[data-abmonth],[data-abdel],[data-abmanage],[data-abmove],[data-abactive],[data-abartdel],[data-abcsv],[data-abprint],[data-abretry]');
  if (!el || el.disabled) return;
  const d = el.dataset;
  if (d.abnew !== undefined) openEntry(d.abnew);
  else if (d.abmonth) { ab.month = shiftMonth(ab.month, +d.abmonth); render(); }
  else if (d.abretry !== undefined) { ab.err = ''; ab.loaded = ''; render(); }
  else if (d.abmanage !== undefined) { ab.manage = !ab.manage; render(); }
  else if (d.abcsv !== undefined) csv();
  else if (d.abprint !== undefined) print();
  else if (d.abdel) {
    const r = ab.rows.find(r => r.id === d.abdel);
    if (!r || !confirm(`Eintrag löschen?\n${num(r.menge)} ${r.einheit} ${r.artikel} – ${r.mitarbeiter}, ${fmtDate(r.tag)}`)) return;
    const { error } = await (ui.admin ? writer() : sb).from('ausbuchungen').delete().eq('id', r.id);
    if (error) return alert('Nicht gelöscht: ' + error.message);
    ab.rows = ab.rows.filter(x => x.id !== r.id); render();
  }
  else if (d.abmove) {
    const i = ab.artikel.findIndex(a => a.id === d.abmove), j = i + +d.dir, list = ab.artikel.slice();
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    await Promise.all(list.map((a, k) => a.sort !== (k + 1) * 10 && writer().from('ausbuch_artikel').update({ sort: (k + 1) * 10 }).eq('id', a.id)).filter(Boolean));
    await abLoad(true);
  }
  else if (d.abactive) { const a = ab.artikel.find(a => a.id === d.abactive); artUpdate(a.id, { aktiv: !a.aktiv }); }
  else if (d.abartdel) {
    const a = ab.artikel.find(a => a.id === d.abartdel);
    if (!confirm(`„${a.name}“ löschen?\nAlte Einträge bleiben mit ihrem Namen erhalten. Zum Verstecken lieber „Ausblenden“.`)) return;
    const { error } = await writer().from('ausbuch_artikel').delete().eq('id', a.id);
    if (error) alert('Nicht gelöscht: ' + error.message);
    await abLoad(true);
  }
});
view.addEventListener('change', e => {
  const d = e.target.dataset;
  if (d.abart) {
    const v = e.target.value.trim(), a = ab.artikel.find(a => a.id === d.abart);
    if (!v) { e.target.value = a[d.field]; return; }
    if (v !== a[d.field]) artUpdate(a.id, { [d.field]: v });
  }
  else if (d.abf === 'artikel') { ab.fArtikel = e.target.value; render(); }
  else if (d.abf === 'name') { ab.fName = e.target.value; render(); }
});
view.addEventListener('input', e => { if (e.target.dataset.abf === 'q') { ab.q = e.target.value; caret = e.target.selectionStart ?? 0; render(); } });
view.addEventListener('submit', async e => {
  if (e.target.id !== 'abAddForm') return;
  e.preventDefault();
  const fe = e.target.elements, name = fe.name.value.trim();
  if (!name) return;
  const sort = Math.max(0, ...ab.artikel.map(a => a.sort)) + 10;
  const { error } = await writer().from('ausbuch_artikel').insert({ name, einheit: fe.einheit.value.trim() || 'Stk.', sort });
  if (error) return alert('Nicht gespeichert: ' + (error.code === '23505' ? 'Diesen Artikel gibt es schon.' : error.message));
  await abLoad(true);
});
// Suchfeld behält beim Neuzeichnen (Tippen, minütliches Auffrischen) Fokus und Cursor
let focusKey = null, caret = 0;
document.addEventListener('focusin', e => { focusKey = view.contains(e.target) && e.target.dataset?.abf || null; });
document.addEventListener('pointerdown', e => { if (!e.target.closest?.('[data-abf]')) focusKey = null; }, true); // woanders hingetippt
new MutationObserver(() => {
  if (ui.tab !== 'ausbuchung' || !focusKey || view.contains(document.activeElement)) return;
  const el = view.querySelector(`[data-abf="${focusKey}"]`);
  if (!el) return;
  el.focus({ preventScroll: true });
  if (el.type === 'search') try { el.setSelectionRange(caret, caret); } catch {}
}).observe(view, { childList: true });
}
