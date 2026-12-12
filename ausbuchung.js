// Ausbuchungsliste: verbrauchte Artikel (Syrup, Protein, Kaffee …) ausbuchen – ersetzt die Word-Liste.
// Eigene Datei, nutzt aus app.js: views, render, ui, cloud, sb, esc, $, today, fmtDate, replay, UI_ICON.
// Daten: Supabase-Tabellen ausbuch_artikel + ausbuchungen (supabase/ausbuchung.sql).
// Drei Ansichten: Heute (Plus/Minus je Artikel) · Verlauf (alle Tage, nach Monat) · Statistik (Monate/Jahre).
{
const AB_NAME_KEY = 'cf-ab-name'; // zuletzt gewählter Name auf diesem Gerät
const GRUENDE = ['Eigenverbrauch Team', 'Probe für Kunden', 'Kaputt / abgelaufen', 'Event / Aktion', 'Sonstiges'];
const MONTHS = ['Jän', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
const ab = { mode: 'heute', month: today().slice(0, 7), year: +today().slice(0, 4), artikel: [], rows: [], loaded: '', loading: false, err: '',
  stats: null, fArtikel: '', fName: '', q: '', manage: false, live: false, name: '' };
try { ab.name = localStorage.getItem(AB_NAME_KEY) || ''; } catch {}

// Symbole im Linienstil der App
const AB_ICONS = {
  syrup: ['Sirup-Flasche', '<path d="M10 2.5h4M12 2.5v3M9.5 5.5h5v3l1.5 2v10.5h-8V10.5l1.5-2z"/><path d="M8 14h8"/>'],
  shaker: ['Protein-Shaker', '<path d="M7 7.5h10l-1.2 13.5H8.2zM7.5 7.5V5.5a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v2M10 4.5V2.5h4v2M8 12h8"/>'],
  tub: ['Protein-Dose', '<rect x="5" y="7" width="14" height="14" rx="2"/><path d="M4 4.5h16V7H4zM8.5 12.5h7M8.5 15.5h5"/>'],
  coffee: ['Kaffee', '<path d="M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 10.5h1.5a2.5 2.5 0 0 1 0 5H17M8.5 3v3M12.5 3v3"/>'],
  espresso: ['Espresso', '<path d="M6 11h10v2.5a4 4 0 0 1-4 4h-2a4 4 0 0 1-4-4zM16 12h1a2 2 0 0 1 0 4h-1.5M3.5 20h15M9 5.5c0 1.5 1.5 1.5 1.5 3M12.5 5.5c0 1.5 1.5 1.5 1.5 3"/>'],
  milk: ['Milch / Barista', '<path d="M8.5 2.5h7v3l2 3v12.5h-11V8.5l2-3zM6.5 8.5h11M9.5 13.5h5"/>'],
  bar: ['Riegel', '<rect x="2.5" y="8" width="19" height="8" rx="1.5"/><path d="M7 8v8M17 8v8M2.5 12h2M19.5 12h2"/>'],
  can: ['Getränk', '<path d="M7.5 4.5h9l.5 2v13l-.5 2h-9l-.5-2v-13zM9.5 2.5h5M7 9h10M7 16h10"/>'],
  water: ['Wasser', '<path d="M12 3c3.5 4.5 6 7.6 6 11a6 6 0 0 1-12 0c0-3.4 2.5-6.5 6-11z"/>'],
  towel: ['Handtuch', '<path d="M5 4.5h14v15H5zM5 9h14M9 4.5v15"/>'],
  box: ['Sonstiges', '<path d="M3.5 7.5 12 3.5l8.5 4v9L12 20.5l-8.5-4z"/><path d="M3.5 7.5 12 11.5l8.5-4M12 11.5v9"/>'],
};
const guessAbIcon = name => { const s = name.toLowerCase();
  return /syrup|sirup/.test(s) ? 'syrup' : /complex|dose/.test(s) ? 'tub' : /protein|whey|shake/.test(s) ? 'shaker' : /espresso/.test(s) ? 'espresso'
    : /kaffee|coffee|cappu|latte/.test(s) ? 'coffee' : /barista|milch|milk/.test(s) ? 'milk' : /riegel|bar\b|snack/.test(s) ? 'bar'
    : /wasser|water/.test(s) ? 'water' : /drink|getränk|dose|energy/.test(s) ? 'can' : /handtuch|towel/.test(s) ? 'towel' : 'box'; };
const iconOf = a => AB_ICONS[a?.icon] ? a.icon : guessAbIcon(a?.name || a?.artikel || '');
const abIcon = key => `<svg class="glyph" viewBox="0 0 24 24" aria-hidden="true">${(AB_ICONS[key] || AB_ICONS.box)[1]}</svg>`;
const svg = p => `<svg class="glyph" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const ICON = { prev: svg('<path d="M15 5l-7 7 7 7"/>'), next: svg('<path d="M9 5l7 7-7 7"/>'), up: svg('<path d="M6 14l6-6 6 6"/>'),
  down: svg('<path d="M6 10l6 6 6-6"/>'), minus: svg('<path d="M5 12h14"/>'), plus: svg('<path d="M12 5v14M5 12h14"/>'),
  print: svg('<path d="M7 9V3.5h10V9M7 17H4.5V9h15v8H17"/><path d="M7 14h10v6.5H7z"/>'), user: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>') };

const num = n => (+n).toLocaleString('de-AT', { maximumFractionDigits: 2 });
const isoDay = d => d.toISOString().slice(0, 10);
const addDays = (s, n) => isoDay(new Date(Date.parse(s + 'T12:00Z') + n * 864e5));
const monthRange = m => { const [y, mo] = m.split('-').map(Number); return [m + '-01', isoDay(new Date(Date.UTC(y, mo, 0)))]; };
const monthName = m => new Date(m + '-15T12:00').toLocaleDateString('de-AT', { month: 'long', year: 'numeric' });
const shiftMonth = (m, d) => { const [y, mo] = m.split('-').map(Number); return isoDay(new Date(Date.UTC(y, mo - 1 + d, 15))).slice(0, 7); };
const weekday = s => new Date(s + 'T12:00').toLocaleDateString('de-AT', { weekday: 'long' });
const timeOfRow = r => new Date(r.created_at).toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit' });
const writer = () => cloud.admin || sb; // Admin an der Theke schreibt über die Admin-Anmeldung
const me = () => cloud.email?.toLowerCase();
// Eigene Einträge der letzten 12 Stunden darf auch die Theke ändern/löschen (wie die Regel in der Datenbank)
const mine = r => r.erstellt_von === me() && Date.now() - Date.parse(r.created_at) < 12 * 3600e3;
const canDelete = r => ui.admin || mine(r);
const missingTable = e => e && (e.code === '42P01' || e.code === 'PGRST205' || /does not exist|schema cache/i.test(e.message || ''));
const setName = n => { ab.name = n.trim().slice(0, 60); try { localStorage.setItem(AB_NAME_KEY, ab.name); } catch {} };

// Supabase liefert höchstens 1000 Zeilen pro Abfrage: in Seiten holen
async function fetchRows(from, to, cols = '*') {
  const out = [];
  for (let off = 0; ; off += 1000) {
    const { data, error } = await sb.from('ausbuchungen').select(cols).gte('tag', from).lte('tag', to)
      .order('tag', { ascending: false }).order('created_at', { ascending: false }).range(off, off + 999);
    if (error) throw error;
    out.push(...data);
    if (data.length < 1000) return out;
  }
}
const loadKey = () => ab.mode === 'heute' ? 'h' + today() : ab.mode === 'verlauf' ? 'm' + ab.month : 'y' + ab.year;
async function abLoad(force = false) {
  if (!cloud.ready || ab.loading || (!force && ab.loaded === loadKey())) return;
  ab.loading = true;
  const key = loadKey();
  try {
    const art = await sb.from('ausbuch_artikel').select('*').order('sort').order('name');
    if (art.error) throw art.error;
    ab.artikel = art.data;
    if (ab.mode === 'heute') ab.rows = await fetchRows(addDays(today(), -30), today()); // 30 Tage: Namen + „zuletzt“
    else if (ab.mode === 'verlauf') ab.rows = await fetchRows(...monthRange(ab.month));
    else ab.stats = await fetchRows('2000-01-01', today(), 'tag,artikel,menge,einheit,created_at'); // Statistik über alle Jahre
    ab.err = '';
  } catch (e) { ab.err = missingTable(e) ? 'setup' : (e.message || String(e)); }
  ab.loaded = key; ab.loading = false;
  if (loadKey() !== key) return abLoad(); // Ansicht/Monat wurde während des Ladens gewechselt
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
const abReload = () => { clearTimeout(reloadTimer); reloadTimer = setTimeout(() => { if (!pending) abLoad(true); }, 400); };

// --- Plus/Minus: schnell, ohne Dialog. Plus erhöht den eigenen Eintrag von heute (gleicher Name, ohne Notiz), sonst neuer Eintrag. ---
let queue = Promise.resolve(), pending = 0;
const enqueue = fn => { pending++; queue = queue.then(fn).catch(e => { abToast('Nicht gespeichert: ' + (e.message || e), true); ab.loaded = ''; })
  .finally(() => { if (!--pending) abLoad(true); }); };
const todayRows = () => ab.rows.filter(r => r.tag === today());
function plus(a) {
  if (!ab.name) return askName();
  const name = ab.name;
  let r = todayRows().find(r => r.artikel_id === a.id && r.mitarbeiter === name && !r.notiz && !r.grund && mine(r));
  if (r) { r.menge = +r.menge + 1; const tmp = r; enqueue(async () => {
    const { error } = await sb.from('ausbuchungen').update({ menge: tmp.menge }).eq('id', tmp.id); if (error) throw error; }); }
  else {
    r = { id: 'tmp' + Math.random(), tag: today(), artikel_id: a.id, artikel: a.name, menge: 1, einheit: a.einheit, mitarbeiter: name,
      grund: null, notiz: null, erstellt_von: me(), created_at: new Date().toISOString() };
    ab.rows.unshift(r);
    const tmp = r; enqueue(async () => {
      const sent = tmp.menge;
      const { data, error } = await sb.from('ausbuchungen').insert({ tag: tmp.tag, artikel_id: a.id, artikel: a.name, menge: sent, einheit: a.einheit, mitarbeiter: name }).select().single();
      if (error) throw error;
      tmp.id = data.id; tmp.created_at = data.created_at;
      if (tmp.menge !== sent) { const u = await sb.from('ausbuchungen').update({ menge: tmp.menge }).eq('id', data.id); if (u.error) throw u.error; } // währenddessen weiter gedrückt
    });
  }
  render(); bump(a.id);
}
function minus(a) {
  const list = todayRows().filter(r => r.artikel_id === a.id && canDelete(r));
  const r = list.find(r => r.mitarbeiter === ab.name) || list[0]; // zuerst der eigene, neuester zuerst
  if (!r) return abToast(todayRows().some(r => r.artikel_id === a.id) ? 'Ältere Einträge kann nur ein Admin ändern.' : 'Heute noch nichts ausgebucht.');
  const tmp = r, client = () => ui.admin ? writer() : sb;
  if (+r.menge > 1) { r.menge = +r.menge - 1; enqueue(async () => {
    const { error } = await client().from('ausbuchungen').update({ menge: tmp.menge }).eq('id', tmp.id); if (error) throw error; }); }
  else { ab.rows = ab.rows.filter(x => x !== r); enqueue(async () => {
    const { error } = await client().from('ausbuchungen').delete().eq('id', tmp.id); if (error) throw error; }); }
  render(); bump(a.id);
}
const bump = id => replay(document.querySelector(`[data-abcount="${id}"]`), 'ab-bump');
function abToast(msg, bad = false) {
  let t = $('#abToast');
  if (!t) { t = Object.assign(document.createElement('div'), { id: 'abToast', role: 'status' }); document.body.append(t); }
  t.textContent = msg; t.className = 'ab-toast show' + (bad ? ' bad' : '');
  clearTimeout(abToast.t); abToast.t = setTimeout(() => t.classList.remove('show'), 2600);
}
const askName = () => { abToast('Zuerst oben deinen Namen wählen.'); const el = $('[data-abnamein]'); el?.focus(); replay(el?.closest('.ab-who'), 'ab-shake'); };

// --- Ansichten ---
function dayHead(d, extra = '') {
  return `<div class="ab-day-h"><b>${fmtDate(d)}</b><span>${d === today() ? 'Heute · ' : ''}${weekday(d)}</span><span class="grow"></span>${extra}</div>`;
}
function rowHtml(r) {
  return `<div class="ab-row">
    <span class="ab-ico">${abIcon(iconOf(ab.artikel.find(a => a.id === r.artikel_id) || r))}</span>
    <div class="ab-body"><span class="title">${esc(r.artikel)}</span>
      <div class="meta">${esc(r.mitarbeiter)}${r.grund ? ' · ' + esc(r.grund) : ''}${r.notiz ? ' · <i>' + esc(r.notiz) + '</i>' : ''}</div></div>
    <span class="ab-qty"><b>${num(r.menge)}</b><small>${esc(r.einheit)}</small></span>
    <span class="ab-time" title="eingetragen">${timeOfRow(r)}</span>
    ${canDelete(r) ? `<button class="btn small ghost ab-del" data-abdel="${r.id}" aria-label="Eintrag löschen" title="Eintrag löschen">${UI_ICON.trash}</button>` : '<span class="ab-del-ph"></span>'}
  </div>`;
}
const modeSeg = () => `<div class="seg small ab-modes">${[['heute', 'Heute'], ['verlauf', 'Verlauf'], ['statistik', 'Statistik']].map(([k, l]) =>
  `<button data-abmode="${k}" class="${ab.mode === k ? 'active' : ''}">${l}</button>`).join('')}</div>`;

function heuteView() {
  const tr = todayRows(), recent = [...new Set(ab.rows.map(r => r.mitarbeiter))].slice(0, 8);
  if (ab.name && !recent.includes(ab.name)) recent.unshift(ab.name);
  const who = `<div class="ab-who"><span class="ab-who-k">${ICON.user}Wer bucht aus?</span>
    ${recent.map(n => `<button class="ab-chip ${n === ab.name ? 'active' : ''}" data-abname="${esc(n)}">${esc(n)}</button>`).join('')}
    <input data-abnamein placeholder="${recent.length ? 'Anderer Name …' : 'Dein Name'}" maxlength="60" aria-label="Name eingeben" list="abNames">
    <datalist id="abNames">${recent.map(n => `<option value="${esc(n)}">`).join('')}</datalist></div>`;
  const items = ab.artikel.filter(a => a.aktiv).map(a => {
    const its = tr.filter(r => r.artikel_id === a.id), total = its.reduce((s, r) => s + +r.menge, 0), last = its[0];
    return `<div class="ab-item ${total ? 'has' : ''}">
      <span class="ab-ico big">${abIcon(iconOf(a))}</span>
      <div class="ab-body"><span class="title">${esc(a.name)}</span>
        <div class="meta">${last ? `zuletzt ${timeOfRow(last)} · ${esc(last.mitarbeiter)}` : 'heute noch nichts'}</div></div>
      <button class="ab-pm" data-abminus="${a.id}" aria-label="${esc(a.name)} weniger" ${total ? '' : 'disabled'}>${ICON.minus}</button>
      <span class="ab-count" data-abcount="${a.id}"><b>${num(total)}</b><small>${esc(a.einheit)}</small></span>
      <button class="ab-pm plus" data-abplus="${a.id}" aria-label="${esc(a.name)} ausbuchen">${ICON.plus}</button></div>`;
  }).join('');
  const sum = tr.reduce((s, r) => s + +r.menge, 0);
  return `<div class="ab-today">${dayHead(today(), `<span class="pane-k">${num(sum)} ausgebucht</span>`)}</div>${who}
    <div class="ab-items">${items || '<div class="empty">Noch keine Artikel. Ein Admin legt sie unter „Artikel verwalten“ an.</div>'}</div>
    <div class="ab-more"><button class="btn ghost small" data-abnew="other">${UI_ICON.plus}Anderer Artikel / mit Notiz</button>
      <span class="grow"></span><button class="btn small" data-abmode="verlauf">Ganze Liste ansehen ${ICON.next}</button></div>
    ${tr.length ? `<h3 class="ab-h3">Heute eingetragen</h3><div class="list">${tr.map(rowHtml).join('')}</div>` : ''}`;
}

const filtered = () => {
  const q = ab.q.trim().toLowerCase();
  return ab.rows.filter(r => (!ab.fArtikel || r.artikel === ab.fArtikel) && (!ab.fName || r.mitarbeiter === ab.fName)
    && (!q || [r.artikel, r.mitarbeiter, r.grund, r.notiz].some(v => v?.toLowerCase().includes(q))));
};
const totals = rows => { // Summe je Artikel (+ Einheit), meistverbraucht zuerst
  const m = new Map();
  for (const r of rows) { const k = r.artikel + '\u0000' + r.einheit, t = m.get(k) || { artikel: r.artikel, einheit: r.einheit, menge: 0 }; t.menge += +r.menge; m.set(k, t); }
  return [...m.values()].sort((a, b) => b.menge - a.menge || a.artikel.localeCompare(b.artikel));
};
function verlaufView() {
  const list = filtered();
  const names = [...new Set(ab.rows.map(r => r.mitarbeiter))].sort((a, b) => a.localeCompare(b));
  const artNames = [...new Set([...ab.artikel.map(a => a.name), ...ab.rows.map(r => r.artikel)])];
  if (ab.fName && !names.includes(ab.fName)) names.push(ab.fName);
  const opt = (v, cur, label = v) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(label)}</option>`;
  const nowM = today().slice(0, 7), months = Array.from({ length: 24 }, (_, i) => shiftMonth(nowM, -i));
  if (!months.includes(ab.month)) months.push(ab.month);
  const filters = `<div class="ab-filters">
    <div class="ab-month"><button class="btn small ghost" data-abmonth="-1" aria-label="Vormonat">${ICON.prev}</button>
      <select data-abf="month" aria-label="Monat wählen">${months.map(m => opt(m, ab.month, monthName(m))).join('')}</select>
      <button class="btn small ghost" data-abmonth="1" ${ab.month >= nowM ? 'disabled' : ''} aria-label="Nächster Monat">${ICON.next}</button></div>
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
  const days = [...byDay].map(([d, rs]) => `<div class="ab-day">${dayHead(d, `<span class="pane-k">${rs.length} Eintr${rs.length === 1 ? 'ag' : 'äge'}</span>`)}
    <div class="list">${rs.map(rowHtml).join('')}</div></div>`).join('')
    || `<div class="empty">${ab.rows.length ? 'Nichts gefunden.' : 'In diesem Monat nichts ausgebucht.'}</div>`;
  return filters + `<div class="ab-grid"><div class="ab-days">${days}</div>${summary}</div>`
    + `<div class="ab-print-head"><b>clever<span>fit</span> Europaplatz · Ausbuchungsliste ${monthName(ab.month)}</b>
       ${ab.fArtikel || ab.fName || ab.q ? `<span>Filter: ${esc([ab.fArtikel, ab.fName, ab.q].filter(Boolean).join(', '))}</span>` : ''}</div>`;
}

const r1 = v => num(Math.round(v * 10) / 10);
function statistikView() {
  const rows = ab.stats || [], y = String(ab.year), nowM = today().slice(0, 7);
  const years = [...new Set([...rows.map(r => r.tag.slice(0, 4)), today().slice(0, 4)])].sort();
  const art = new Map(); // Summe je Artikel und Monat im gewählten Jahr
  for (const r of rows) if (r.tag.startsWith(y)) {
    const t = art.get(r.artikel) || { artikel: r.artikel, einheit: r.einheit, m: Array(12).fill(0) };
    t.m[+r.tag.slice(5, 7) - 1] += +r.menge; art.set(r.artikel, t);
  }
  const order = new Map(ab.artikel.map((a, i) => [a.name, i]));
  const list = [...art.values()].sort((a, b) => (order.get(a.artikel) ?? 99) - (order.get(b.artikel) ?? 99) || a.artikel.localeCompare(b.artikel));
  // Monate zählen ab dem ersten Eintrag bis jetzt (laufender Monat zählt mit)
  const first = rows.length ? rows[rows.length - 1].tag.slice(0, 7) : nowM;
  const ym = i => `${y}-${String(i + 1).padStart(2, '0')}`;
  const active = MONTHS.map((_, i) => ym(i) >= first && ym(i) <= nowM), nAct = active.filter(Boolean).length || 1;
  const monthTot = MONTHS.map((_, i) => list.reduce((s, t) => s + t.m[i], 0)), yearTot = monthTot.reduce((a, b) => a + b, 0);
  // Ø je Kalendermonat über alle Jahre (alle Jänner …) – zeigt saisonale Unterschiede, sobald es mehrere Jahre gibt
  const byYM = new Map(); for (const r of rows) byYM.set(r.tag.slice(0, 7), (byYM.get(r.tag.slice(0, 7)) || 0) + +r.menge);
  const calAvg = MONTHS.map((_, i) => { const mm = String(i + 1).padStart(2, '0'), ys = years.filter(yy => `${yy}-${mm}` >= first && `${yy}-${mm}` <= nowM);
    return ys.length ? ys.reduce((s, yy) => s + (byYM.get(`${yy}-${mm}`) || 0), 0) / ys.length : null; });
  let nAll = 0; for (let m = first; m <= nowM; m = shiftMonth(m, 1)) nAll++;
  const overallAvg = [...byYM.values()].reduce((a, b) => a + b, 0) / (nAll || 1);
  const maxCell = Math.max(1, ...list.flatMap(t => t.m));
  const cell = (v, i) => `<td class="n ${active[i] ? '' : 'off'}" style="--h:${(v / maxCell).toFixed(2)}">${v ? num(v) : active[i] ? '0' : ''}</td>`;
  const sumOf = t => t.m.reduce((a, b) => a + b, 0), top = [...list].sort((a, b) => sumOf(b) - sumOf(a))[0];
  const table = list.length ? `<div class="ab-stat-wrap"><table class="ab-stat"><thead><tr><th>Artikel</th>${MONTHS.map(m => `<th>${m}</th>`).join('')}<th>Summe</th><th>Ø / Monat</th></tr></thead>
    <tbody>${list.map(t => `<tr><td><span class="ab-ico">${abIcon(iconOf(ab.artikel.find(a => a.name === t.artikel) || t))}</span>${esc(t.artikel)}</td>
      ${t.m.map(cell).join('')}<td class="n b">${num(sumOf(t))}</td><td class="n b">${r1(sumOf(t) / nAct)}</td></tr>`).join('')}</tbody>
    <tfoot><tr><td>Gesamt ${y}</td>${monthTot.map((v, i) => `<td class="n ${active[i] ? '' : 'off'}">${active[i] ? num(v) : ''}</td>`).join('')}<td class="n b">${num(yearTot)}</td><td class="n b">${r1(yearTot / nAct)}</td></tr>
      <tr class="avg"><td>Ø alle Jahre</td>${calAvg.map(v => `<td class="n">${v === null ? '' : r1(v)}</td>`).join('')}<td></td><td class="n b">${r1(overallAvg)}</td></tr></tfoot></table></div>`
    : `<div class="empty">${y}: noch keine Ausbuchungen.</div>`;
  const yi = years.indexOf(y);
  return `<div class="ab-filters"><div class="ab-month"><button class="btn small ghost" data-abyear="-1" ${yi > 0 ? '' : 'disabled'} aria-label="Vorjahr">${ICON.prev}</button>
      <b>${y}</b><button class="btn small ghost" data-abyear="1" ${yi < years.length - 1 ? '' : 'disabled'} aria-label="Nächstes Jahr">${ICON.next}</button></div>
    <span class="meta">Mengen je Monat. „Ø / Monat“ zählt nur Monate seit dem ersten Eintrag. „Ø alle Jahre“ vergleicht z.B. alle Jänner miteinander.</span></div>
    <div class="ab-kpis"><div class="pane"><span class="pane-k">Gesamt ${y}</span><b class="big">${num(yearTot)}</b></div>
      <div class="pane"><span class="pane-k">Ø pro Monat ${y}</span><b class="big">${r1(yearTot / nAct)}</b></div>
      <div class="pane"><span class="pane-k">Stärkster Monat</span><b class="big">${yearTot ? MONTHS[monthTot.indexOf(Math.max(...monthTot))] : '–'}</b></div>
      <div class="pane"><span class="pane-k">Meist ausgebucht</span><b class="big sm">${esc(top?.artikel || '–')}</b></div></div>
    ${table}`;
}

function manageHtml() {
  const iconOpts = cur => Object.entries(AB_ICONS).map(([k, [l]]) => `<option value="${k}" ${k === cur ? 'selected' : ''}>${l}</option>`).join('');
  const rows = ab.artikel.map((a, i) => `<tr class="${a.aktiv ? '' : 'off'}">
    <td class="ab-rank">${i + 1}</td>
    <td class="ab-ic"><span class="ab-ico">${abIcon(iconOf(a))}</span></td>
    <td><input data-abart="${a.id}" data-field="name" value="${esc(a.name)}" maxlength="80" aria-label="Name"></td>
    <td><select data-abart="${a.id}" data-field="icon" aria-label="Symbol">${iconOpts(iconOf(a))}</select></td>
    <td class="ab-unit"><input data-abart="${a.id}" data-field="einheit" value="${esc(a.einheit)}" maxlength="20" aria-label="Einheit"></td>
    <td><button class="btn small ghost" data-abmove="${a.id}" data-dir="-1" ${i ? '' : 'disabled'} aria-label="nach oben">${ICON.up}</button>
      <button class="btn small ghost" data-abmove="${a.id}" data-dir="1" ${i < ab.artikel.length - 1 ? '' : 'disabled'} aria-label="nach unten">${ICON.down}</button>
      <button class="btn small ghost" data-abactive="${a.id}">${a.aktiv ? 'Ausblenden' : 'Einblenden'}</button>
      <button class="btn small ghost" data-abartdel="${a.id}">Löschen</button></td></tr>`).join('');
  return `<div class="admin-sec ab-manage"><h3>Artikel verwalten</h3>
    <p class="meta">Die Reihenfolge hier ist die Reihenfolge auf der Heute-Seite (oben = am häufigsten). Name, Symbol und Einheit direkt ändern. „Ausblenden“ nimmt einen Artikel aus der Auswahl, alte Einträge bleiben.</p>
    <table>${rows}</table>
    <form class="row ab-add" id="abAddForm"><label>Neuer Artikel<input name="name" required maxlength="80" placeholder="z.B. Body Lab Riegel"></label>
      <label class="ab-unit">Einheit<input name="einheit" value="Stk." maxlength="20"></label><button class="btn small">Hinzufügen</button></form></div>`;
}

views.ausbuchung = function () {
  abLoad();
  const head = `<div class="page-head ab-head"><h2>Ausbuchung</h2>${ab.err ? '' : modeSeg()}<span class="grow"></span>
    ${ui.admin && !ab.err ? `<button class="btn ghost small" data-abmanage>${ab.manage ? 'Fertig' : 'Artikel verwalten'}</button>` : ''}</div>`;
  if (ab.err === 'setup') return head + `<div class="admin-sec"><h3>Noch nicht eingerichtet</h3>
    <p>Die Tabellen für die Ausbuchungsliste fehlen in der Datenbank. Ein Admin führt einmal <b>supabase/ausbuchung.sql</b> im Supabase-Dashboard unter „SQL Editor“ aus.</p></div>`;
  if (ab.err) return head + `<div class="admin-sec"><h3>Keine Verbindung</h3><p class="meta">${esc(ab.err)}</p>
    <button class="btn small" data-abretry>Nochmal laden</button></div>`;
  if (ab.loaded !== loadKey()) return head + '<div class="empty">Lädt …</div>';
  return head + (ab.manage && ui.admin ? manageHtml() : '')
    + (ab.mode === 'heute' ? heuteView() : ab.mode === 'verlauf' ? verlaufView() : statistikView());
};

// --- Eintragen mit Details (anderer Artikel, Notiz, Grund, anderes Datum) ---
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
  <label>Mitarbeiter<input name="mitarbeiter" maxlength="60" required autocomplete="off" list="abDlgNames" placeholder="Dein Name"></label>
  <datalist id="abDlgNames"></datalist>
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
  f.mitarbeiter.value = ab.name; f.grund.value = ''; f.notiz.value = ''; $('#abErr').textContent = '';
  $('#abDlgNames').innerHTML = [...new Set(ab.rows.map(r => r.mitarbeiter))].map(n => `<option value="${esc(n)}">`).join('');
  syncArtikel();
  dlg.showModal();
  (f.artikel.value === 'other' ? f.other : f.menge).focus();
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
  setName(row.mitarbeiter);
  const shown = ab.mode === 'heute' ? data.tag >= addDays(today(), -30) : ab.mode === 'verlauf' && data.tag.slice(0, 7) === ab.month;
  if (shown && !ab.rows.some(r => r.id === data.id)) ab.rows.unshift(data);
  ab.rows.sort((x, y) => y.tag.localeCompare(x.tag) || y.created_at.localeCompare(x.created_at));
  dlg.close(); render(); abToast(`${num(data.menge)} ${data.einheit} ${data.artikel} ausgebucht.`);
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
  const lines = [['Datum', 'Wochentag', 'Uhrzeit', 'Artikel', 'Menge', 'Einheit', 'Mitarbeiter', 'Grund', 'Notiz']]
    .concat(filtered().slice().reverse().map(r => [fmtDate(r.tag), weekday(r.tag), timeOfRow(r), r.artikel, num(r.menge), r.einheit, r.mitarbeiter, r.grund, r.notiz]));
  const blob = new Blob(['﻿' + lines.map(l => l.map(cell).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `ausbuchungen-${ab.month}.csv` });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// --- Events (nur eigene data-ab*-Attribute; app.js ignoriert sie) ---
const view = $('#view');
const SEL = '[data-abplus],[data-abminus],[data-abname],[data-abmode],[data-abnew],[data-abmonth],[data-abyear],[data-abdel],[data-abmanage],[data-abmove],[data-abactive],[data-abartdel],[data-abcsv],[data-abprint],[data-abretry]';
view.addEventListener('click', async e => {
  const el = e.target.closest(SEL);
  if (!el || el.disabled) return;
  const d = el.dataset, art = id => ab.artikel.find(a => a.id === id);
  if (d.abplus) plus(art(d.abplus));
  else if (d.abminus) minus(art(d.abminus));
  else if (d.abname !== undefined) { setName(d.abname); render(); }
  else if (d.abmode) { if (ab.mode !== d.abmode) { ab.mode = d.abmode; render(); replay(view, 'enter'); window.scrollTo({ top: 0 }); } }
  else if (d.abnew !== undefined) openEntry(d.abnew);
  else if (d.abmonth) { ab.month = shiftMonth(ab.month, +d.abmonth); render(); }
  else if (d.abyear) { ab.year += +d.abyear; render(); }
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
  else if (d.abactive) { const a = art(d.abactive); artUpdate(a.id, { aktiv: !a.aktiv }); }
  else if (d.abartdel) {
    const a = art(d.abartdel);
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
  else if (d.abnamein !== undefined) { if (e.target.value.trim()) { setName(e.target.value); render(); } }
  else if (d.abf === 'month') { ab.month = e.target.value; render(); }
  else if (d.abf === 'artikel') { ab.fArtikel = e.target.value; render(); }
  else if (d.abf === 'name') { ab.fName = e.target.value; render(); }
});
view.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset.abnamein !== undefined) { e.preventDefault(); e.target.blur(); } });
view.addEventListener('input', e => { if (e.target.dataset.abf === 'q') { ab.q = e.target.value; caret = e.target.selectionStart ?? 0; render(); } });
view.addEventListener('submit', async e => {
  if (e.target.id !== 'abAddForm') return;
  e.preventDefault();
  const fe = e.target.elements, name = fe.name.value.trim();
  if (!name) return;
  const sort = Math.max(0, ...ab.artikel.map(a => a.sort)) + 10;
  const { error } = await writer().from('ausbuch_artikel').insert({ name, einheit: fe.einheit.value.trim() || 'Stk.', sort, icon: guessAbIcon(name) });
  if (error) return alert('Nicht gespeichert: ' + (error.code === '23505' ? 'Diesen Artikel gibt es schon.' : error.message));
  await abLoad(true);
});
// Suchfeld behält beim Neuzeichnen (Tippen, minütliches Auffrischen) Fokus und Cursor
let focusKey = null, caret = 0;
document.addEventListener('focusin', e => { const t = e.target.closest?.('.ui-pick')?.querySelector('.ui-native') || e.target; focusKey = view.contains(t) && t.dataset?.abf || null; }); // eigenes Menü: Feld dahinter zählt
document.addEventListener('pointerdown', e => { if (!e.target.closest?.('[data-abf]')) focusKey = null; }, true); // woanders hingetippt
new MutationObserver(() => {
  if (ui.tab !== 'ausbuchung' || !focusKey || view.contains(document.activeElement)) return;
  const el = view.querySelector(`[data-abf="${focusKey}"]`);
  if (!el) return;
  el.focus({ preventScroll: true });
  if (el.type === 'search') try { el.setSelectionRange(caret, caret); } catch {}
}).observe(view, { childList: true });
}
