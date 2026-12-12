// Einheitliche Auswahl-Menüs und Kalender für die ganze App.
// Jedes <select> und jedes <input type="date"> bekommt automatisch einen eigenen Auslöser im App-Look.
// Das native Feld bleibt unsichtbar im Formular: Werte, form.elements, required, „change“/„input“ funktionieren wie vorher.
// Wer ein Feld nativ lassen will: Attribut data-native setzen.
(() => {
  const SEL = 'select:not([multiple]):not([size]):not([data-native]), input[type="date"]:not([data-native])';
  const LOC = 'de-AT';
  const WD = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
  const MONTHS = Array.from({ length: 12 }, (_, i) => new Date(2026, i, 15).toLocaleDateString(LOC, { month: 'long' }));
  const MONTHS_SHORT = Array.from({ length: 12 }, (_, i) => new Date(2026, i, 15).toLocaleDateString(LOC, { month: 'short' }).replace('.', ''));
  const HAS_POPOVER = typeof HTMLElement.prototype.showPopover === 'function';
  const sheetMq = matchMedia('(max-width: 560px)'), fineMq = matchMedia('(pointer: fine)');
  const ICON_CHEV = '<svg class="ui-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 9.5 12 15l5.5-5.5"/></svg>';
  const ICON_CAL = '<svg class="ui-ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>';
  const ICON_CHECK = '<svg class="ui-check" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 10 17.5 19 7"/></svg>';
  const ICON_L = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 6 8.5 12l6 6"/></svg>';
  const ICON_R = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 6l6 6-6 6"/></svg>';
  const escH = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const pad = n => String(n).padStart(2, '0');
  const iso = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
  const parse = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3], 12) : null; };
  const isoOf = d => iso(d.getFullYear(), d.getMonth(), d.getDate());
  const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return isoOf(d); };
  const addMonths = (s, n) => { const d = parse(s), day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return isoOf(d); };
  const todayIso = () => { try { if (typeof today === 'function') return today(); } catch {} return isoOf(new Date()); }; // eslint-disable-line no-undef
  const fmtLong = s => s.split('-').reverse().join('.'); // wie überall in der App: 12.12.2026
  const fmtAria = s => parse(s).toLocaleDateString(LOC, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const fire = el => { el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
  let uid = 0, open = null;

  // ---------- Auslöser einbauen ----------
  function enhance(el) {
    if (el._ui || el.closest('.ui-pop')) return;
    const isDate = el.type === 'date', id = 'ui' + (++uid);
    const P = isDate ? HTMLInputElement.prototype : HTMLSelectElement.prototype;
    const hadFocus = document.activeElement === el; // z. B. nach dem Neuzeichnen wieder fokussiert
    const wrap = document.createElement('span');
    wrap.className = 'ui-pick ' + (isDate ? 'ui-date' : 'ui-select');
    el.before(wrap); wrap.append(el);
    el.classList.add('ui-native'); el.tabIndex = -1; el.setAttribute('aria-hidden', 'true');
    const trigger = document.createElement('button');
    trigger.type = 'button'; trigger.className = 'ui-trigger'; trigger.id = id + 't';
    trigger.setAttribute('aria-haspopup', isDate ? 'dialog' : 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    if (!isDate) trigger.setAttribute('role', 'combobox');
    trigger.innerHTML = `<span class="ui-val"></span>${isDate ? ICON_CAL : ICON_CHEV}`;
    wrap.append(trigger);
    const ui = el._ui = { el, wrap, trigger, isDate, id, name: labelText(el) };
    const nativeVal = Object.getOwnPropertyDescriptor(P, 'value');
    ui.setNative = v => nativeVal.set.call(el, v);
    ui.sync = () => sync(ui);
    // Werte, die der App-Code direkt setzt (el.value = …), sofort im Auslöser zeigen
    for (const k of isDate ? ['value', 'valueAsDate', 'valueAsNumber'] : ['value', 'selectedIndex']) {
      const d = Object.getOwnPropertyDescriptor(P, k);
      if (d?.set) Object.defineProperty(el, k, { configurable: true, get() { return d.get.call(this); }, set(v) { d.set.call(this, v); ui.sync(); } });
    }
    new MutationObserver(ui.sync).observe(el, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['disabled', 'selected', 'label', 'value', 'min', 'max', 'required'] });
    el.addEventListener('change', ui.sync);
    el.addEventListener('focus', () => trigger.focus({ preventScroll: true })); // Label-Klick, Formularprüfung, App-Fokus → Auslöser
    el.addEventListener('invalid', () => { wrap.classList.add('invalid'); });
    if (isDate) el.addEventListener('click', e => e.preventDefault()); // nie den Chrome-Kalender öffnen
    if (el.form && !el.form._uiReset) { el.form._uiReset = true; el.form.addEventListener('reset', () => setTimeout(() => el.form.querySelectorAll('.ui-native').forEach(n => n._ui?.sync()))); }
    trigger.addEventListener('click', () => (open?.ui === ui ? close(true) : show(ui)));
    trigger.addEventListener('keydown', e => onTriggerKey(e, ui));
    ui.sync();
    if (hadFocus) trigger.focus({ preventScroll: true });
  }

  function labelText(el) {
    const own = el.getAttribute('aria-label'); if (own) return own;
    const l = el.labels?.[0]; if (!l) return '';
    const c = l.cloneNode(true);
    c.querySelectorAll('.ui-pick, select, input, textarea, button, datalist').forEach(n => n.remove());
    return c.textContent.replace(/\s+/g, ' ').trim();
  }

  function sync(ui) {
    const { el, trigger, wrap } = ui;
    let text, empty = false;
    if (ui.isDate) { empty = !el.value; text = empty ? 'Datum wählen' : fmtLong(el.value); }
    else { const o = el.options[el.selectedIndex]; text = o ? (o.label || o.text) : ''; empty = !o; }
    trigger.querySelector('.ui-val').textContent = text;
    trigger.title = text.length > 24 ? text : '';
    trigger.setAttribute('aria-label', ui.name ? `${ui.name}: ${text}` : text);
    trigger.disabled = el.disabled;
    wrap.classList.toggle('empty', empty);
    if (el.checkValidity()) wrap.classList.remove('invalid');
    if (open?.ui === ui && !ui.isDate && !open.busy) renderList(open);
  }

  // ---------- Aufklappen / Schließen ----------
  function show(ui, opts = {}) {
    if (ui.el.disabled) return;
    close(false);
    const host = ui.wrap.closest('dialog[open]') || document.body; // in offenen Dialogen bleiben, sonst wäre es dort nicht bedienbar
    const pop = document.createElement('div');
    pop.className = 'ui-pop' + (sheetMq.matches ? ' sheet' : '') + (ui.isDate ? ' cal' : ' menu');
    pop.id = ui.id + 'p';
    if (HAS_POPOVER) pop.popover = 'manual';
    pop.innerHTML = `<div class="ui-panel" ${ui.isDate ? `role="dialog" aria-modal="false" aria-label="${escH(ui.name || 'Datum')} wählen"` : ''}>
      ${sheetMq.matches ? `<div class="ui-sheet-head"><b>${escH(ui.name || (ui.isDate ? 'Datum' : 'Auswählen'))}</b><button type="button" class="ui-x" data-ui="close" aria-label="Schließen">×</button></div>` : ''}
      <div class="ui-body"></div></div>`;
    host.append(pop);
    if (HAS_POPOVER) pop.showPopover();
    const st = open = { ui, pop, panel: pop.querySelector('.ui-panel'), body: pop.querySelector('.ui-body') };
    ui.wrap.classList.add('open');
    ui.trigger.setAttribute('aria-expanded', 'true');
    ui.trigger.setAttribute('aria-controls', pop.id);
    pop.addEventListener('keydown', e => onPopKey(e, st));
    pop.addEventListener('click', e => onPopClick(e, st));
    pop.addEventListener('pointerdown', e => { if (e.target === pop) { e.preventDefault(); close(true); } }); // Klick auf den Hintergrund (Handy)
    if (ui.isDate) openCal(st); else openList(st, opts);
    place(st);
  }

  function close(focus) {
    const st = open; if (!st) return;
    open = null;
    st.pop.remove();
    st.ui.wrap.classList.remove('open');
    st.ui.trigger.setAttribute('aria-expanded', 'false');
    st.ui.trigger.removeAttribute('aria-activedescendant');
    st.ui.trigger.removeAttribute('aria-controls');
    if (focus && st.ui.trigger.isConnected) st.ui.trigger.focus({ preventScroll: true });
  }

  function place(st) {
    const { pop, ui } = st;
    if (pop.classList.contains('sheet')) return;
    const r = ui.trigger.getBoundingClientRect(), vw = innerWidth, vh = innerHeight, gap = 6, edge = 8;
    if (!ui.isDate) pop.style.minWidth = Math.max(r.width, 180) + 'px';
    pop.style.maxHeight = '';
    const below = vh - r.bottom - gap - edge, above = r.top - gap - edge;
    const ph = pop.offsetHeight, pw = pop.offsetWidth;
    const down = ph <= below || (below >= above && !(ui.isDate && ph <= above));
    let top;
    if (ui.isDate) { // Kalender nie abschneiden (keine Scrollleiste): notfalls in den Bildschirm schieben
      top = down ? r.bottom + gap : r.top - gap - ph;
      top = Math.max(edge, Math.min(top, vh - ph - edge));
    } else {
      pop.style.maxHeight = Math.max(160, down ? below : above) + 'px';
      const h = Math.min(ph, parseFloat(pop.style.maxHeight));
      top = down ? r.bottom + gap : Math.max(edge, r.top - gap - h);
    }
    pop.style.top = top + 'px';
    pop.style.left = Math.max(edge, Math.min(r.left, vw - pw - edge)) + 'px';
    pop.classList.toggle('up', !down);
  }

  // ---------- Auswahl-Menü ----------
  function openList(st, { typed = '' } = {}) {
    const { ui, body } = st, n = ui.el.options.length;
    st.search = n > 9;
    body.innerHTML = (st.search ? `<div class="ui-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg><input type="search" placeholder="Suchen …" aria-label="Suchen" autocomplete="off" role="combobox" aria-controls="${ui.id}l" aria-expanded="true"></div>` : '')
      + `<div class="ui-list" role="listbox" id="${ui.id}l" ${ui.name ? `aria-label="${escH(ui.name)}"` : ''}></div>`;
    st.q = '';
    st.act = ui.el.selectedIndex;
    renderList(st);
    st.input = body.querySelector('.ui-search input');
    if (st.input) {
      st.input.addEventListener('input', () => { st.q = st.input.value; renderList(st); st.act = visible(st)[0] ?? -1; mark(st); });
      if (fineMq.matches || typed) { st.input.focus({ preventScroll: true }); if (typed) { st.input.value = typed; st.input.dispatchEvent(new Event('input')); } }
    } else if (typed) typeahead(st, typed);
    mark(st, true);
  }

  const norm = s => s.toLocaleLowerCase(LOC).normalize('NFD').replace(/[̀-ͯ]/g, '');
  function renderList(st) {
    const { ui, body } = st, list = body.querySelector('.ui-list'), q = norm(st.q || '');
    let html = '', lastGroup = null;
    [...ui.el.options].forEach((o, i) => {
      const txt = o.label || o.text;
      if (q && !norm(txt).includes(q)) return;
      const g = o.parentElement.tagName === 'OPTGROUP' ? o.parentElement : null;
      if (g && g !== lastGroup) html += `<div class="ui-group" role="presentation">${escH(g.label)}</div>`;
      lastGroup = g;
      html += `<div class="ui-opt${i === ui.el.selectedIndex ? ' sel' : ''}" role="option" id="${ui.id}o${i}" data-i="${i}" aria-selected="${i === ui.el.selectedIndex}"${o.disabled || g?.disabled ? ' aria-disabled="true"' : ''}>${ICON_CHECK}<span>${escH(txt) || '&nbsp;'}</span></div>`;
    });
    list.innerHTML = html || '<div class="ui-none">Nichts gefunden</div>';
    mark(st);
  }

  const visible = st => [...st.body.querySelectorAll('.ui-opt:not([aria-disabled])')].map(n => +n.dataset.i);
  function mark(st, center = false) {
    const { ui, body } = st, owner = st.input || ui.trigger;
    body.querySelectorAll('.ui-opt.act').forEach(n => n.classList.remove('act'));
    const n = st.act >= 0 && body.querySelector(`[data-i="${st.act}"]`);
    if (!n) { owner.removeAttribute('aria-activedescendant'); return; }
    n.classList.add('act');
    owner.setAttribute('aria-activedescendant', n.id);
    const list = body.querySelector('.ui-list');
    if (center) list.scrollTop = n.offsetTop - list.clientHeight / 2 + n.offsetHeight / 2;
    else n.scrollIntoView({ block: 'nearest' });
  }

  function choose(st, i) {
    const { ui } = st, o = ui.el.options[i];
    if (!o || o.disabled) return;
    const changed = ui.el.selectedIndex !== i;
    st.busy = true;
    if (changed) ui.el.selectedIndex = i;
    close(true);
    if (changed) fire(ui.el);
  }

  let buf = '', bufT = 0;
  function typeahead(st, ch) {
    clearTimeout(bufT); buf += ch.toLowerCase(); bufT = setTimeout(() => { buf = ''; }, 700);
    const opts = [...st.ui.el.options], start = buf.length > 1 ? st.act : st.act + 1;
    for (let k = 0; k < opts.length; k++) {
      const i = (Math.max(0, start) + k) % opts.length;
      if (!opts[i].disabled && norm(opts[i].label || opts[i].text).startsWith(norm(buf))) { st.act = i; return mark(st); }
    }
  }

  function moveAct(st, key) {
    const v = visible(st); if (!v.length) return;
    let p = v.indexOf(st.act);
    if (key === 'ArrowDown') p = p < 0 ? 0 : Math.min(v.length - 1, p + 1);
    else if (key === 'ArrowUp') p = p < 0 ? v.length - 1 : Math.max(0, p - 1);
    else if (key === 'Home') p = 0;
    else if (key === 'End') p = v.length - 1;
    else if (key === 'PageDown') p = Math.min(v.length - 1, Math.max(0, p) + 8);
    else if (key === 'PageUp') p = Math.max(0, p - 8);
    st.act = v[p]; mark(st);
  }

  // ---------- Kalender ----------
  function openCal(st) {
    const v = st.ui.el.value;
    st.focus = parse(v) ? v : clamp(st, todayIso());
    st.mode = 'days';
    renderCal(st);
    focusDay(st);
  }
  const lim = st => ({ min: st.ui.el.min || '', max: st.ui.el.max || '' });
  const outOfRange = (st, s) => { const { min, max } = lim(st); return (min && s < min) || (max && s > max); };
  const clamp = (st, s) => { const { min, max } = lim(st); return min && s < min ? min : max && s > max ? max : s; };

  function renderCal(st) {
    const { ui, body } = st, f = parse(st.focus), y = f.getFullYear(), m = f.getMonth();
    const sel = ui.el.value, tdy = todayIso();
    if (st.mode === 'months') {
      const { min, max } = lim(st);
      body.innerHTML = `<div class="ui-cal-head"><button type="button" class="ui-nav" data-ui="py" aria-label="Voriges Jahr">${ICON_L}</button>
        <button type="button" class="ui-cal-title" data-ui="days" aria-label="Zurück zur Tagesansicht">${y}</button>
        <button type="button" class="ui-nav" data-ui="ny" aria-label="Nächstes Jahr">${ICON_R}</button></div>
        <div class="ui-months">${MONTHS.map((n, i) => {
          const last = iso(y, i, new Date(y, i + 1, 0).getDate()), first = iso(y, i, 1);
          const off = (min && last < min) || (max && first > max);
          return `<button type="button" data-month="${i}" class="${i === m ? 'sel' : ''}${sel && sel.slice(0, 7) === first.slice(0, 7) ? ' cur' : ''}${tdy.slice(0, 7) === first.slice(0, 7) ? ' today' : ''}" ${off ? 'disabled' : ''} aria-label="${n} ${y}">${MONTHS_SHORT[i]}</button>`;
        }).join('')}</div>`;
      (body.querySelector('.ui-months .sel:not([disabled])') || body.querySelector('.ui-cal-title')).focus({ preventScroll: true });
      return;
    }
    const first = new Date(y, m, 1, 12), lead = (first.getDay() + 6) % 7, start = new Date(y, m, 1 - lead, 12);
    let cells = '';
    for (let k = 0; k < 42; k++) {
      const d = new Date(start); d.setDate(start.getDate() + k);
      const s = isoOf(d), off = outOfRange(st, s), we = k % 7 > 4;
      cells += (k % 7 === 0 ? '<div class="ui-row" role="row">' : '')
        + `<button type="button" role="gridcell" class="ui-day${d.getMonth() !== m ? ' out' : ''}${s === sel ? ' sel' : ''}${s === tdy ? ' today' : ''}${we ? ' we' : ''}" data-d="${s}" tabindex="${s === st.focus ? 0 : -1}" aria-label="${fmtAria(s)}${s === tdy ? ', heute' : ''}" aria-selected="${s === sel}"${off ? ' aria-disabled="true"' : ''}>${d.getDate()}</button>`
        + (k % 7 === 6 ? '</div>' : '');
    }
    const t = clamp(st, tdy), canToday = !outOfRange(st, tdy);
    body.innerHTML = `<div class="ui-cal-head"><button type="button" class="ui-nav" data-ui="pm" aria-label="Voriger Monat">${ICON_L}</button>
        <button type="button" class="ui-cal-title" data-ui="months" aria-label="${MONTHS[m]} ${y}, Monat wählen" aria-live="polite">${MONTHS[m]} <span>${y}</span></button>
        <button type="button" class="ui-nav" data-ui="nm" aria-label="Nächster Monat">${ICON_R}</button></div>
      <div class="ui-grid" role="grid" aria-label="${MONTHS[m]} ${y}"><div class="ui-row ui-wd" role="row">${WD.map((w, i) => `<span role="columnheader" class="${i > 4 ? 'we' : ''}">${w}</span>`).join('')}</div>${cells}</div>
      <div class="ui-cal-foot"><button type="button" class="ui-link" data-ui="today" ${canToday ? '' : 'disabled'} data-d="${t}">Heute</button>
        ${ui.el.required ? '' : '<button type="button" class="ui-link muted" data-ui="clear">Leeren</button>'}</div>`;
  }
  function focusDay(st) { st.body.querySelector(`.ui-day[data-d="${st.focus}"]`)?.focus({ preventScroll: true }); }
  function goTo(st, s) {
    const before = st.focus.slice(0, 7); st.focus = s;
    if (s.slice(0, 7) !== before) renderCal(st);
    else st.body.querySelectorAll('.ui-day').forEach(b => { b.tabIndex = b.dataset.d === s ? 0 : -1; });
    focusDay(st);
  }
  function pickDate(st, s) {
    if (outOfRange(st, s)) return;
    const { ui } = st, changed = ui.el.value !== s;
    st.busy = true;
    if (changed) ui.el.value = s;
    close(true);
    if (changed) fire(ui.el);
  }

  // ---------- Tastatur und Klicks ----------
  function onTriggerKey(e, ui) {
    const k = e.key;
    if (open?.ui === ui && !ui.isDate) {
      if (k === 'Tab') { close(false); return; }
      if (['ArrowDown', 'ArrowUp', 'Home', 'End', 'PageUp', 'PageDown', 'Enter', ' ', 'Escape'].includes(k) || k.length === 1) { e.stopPropagation(); return onListKey(e, open); }
      return;
    }
    if (k === 'Enter' || k === ' ' || k === 'ArrowDown' || k === 'ArrowUp' || (k === 'F4') || (e.altKey && k === 'ArrowDown')) {
      e.preventDefault(); e.stopPropagation(); show(ui);
    } else if (!ui.isDate && k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault(); e.stopPropagation(); show(ui, { typed: k });
    } else if (k.startsWith('Arrow')) e.stopPropagation(); // Layout-Editor soll Pfeile nicht abfangen
  }

  function onListKey(e, st) {
    const k = e.key;
    if (k === 'Escape') { e.preventDefault(); close(true); return; }
    if (['ArrowDown', 'ArrowUp', 'Home', 'End', 'PageUp', 'PageDown'].includes(k)) {
      if (st.input && (k === 'Home' || k === 'End')) return; // im Suchfeld: Cursor bewegen
      e.preventDefault(); return moveAct(st, k);
    }
    if (k === 'Enter' || (k === ' ' && !st.input)) { e.preventDefault(); if (st.act >= 0) choose(st, st.act); return; }
    if (k === 'Tab') { e.preventDefault(); close(true); return; }
    if (!st.input && k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); typeahead(st, k); }
  }

  function onPopKey(e, st) {
    e.stopPropagation(); // nichts an die App (Layout-Pfeile, Escape) durchreichen
    if (!st.ui.isDate) { if (e.target === st.input || e.target.closest('.ui-list')) onListKey(e, st); else if (e.key === 'Escape') { e.preventDefault(); close(true); } return; }
    const k = e.key, day = e.target.closest?.('.ui-day');
    if (k === 'Escape') {
      e.preventDefault();
      if (st.mode === 'months') { st.mode = 'days'; renderCal(st); return focusDay(st); }
      return close(true);
    }
    if (k === 'Tab') { // Fokus im Kalender halten
      const f = [...st.panel.querySelectorAll('button:not([disabled]):not([tabindex="-1"])')];
      const i = f.indexOf(document.activeElement);
      e.preventDefault();
      (f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length] || f[0])?.focus();
      return;
    }
    if (st.mode === 'months') {
      const mb = e.target.closest?.('[data-month]'); if (!mb) return;
      const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 }[k];
      if (d) { e.preventDefault(); const all = [...st.body.querySelectorAll('[data-month]')]; all[Math.max(0, Math.min(11, +mb.dataset.month + d))].focus(); }
      return;
    }
    if (!day) return;
    const f = st.focus, dow = (parse(f).getDay() + 6) % 7;
    const next = { ArrowLeft: () => addDays(f, -1), ArrowRight: () => addDays(f, 1), ArrowUp: () => addDays(f, -7), ArrowDown: () => addDays(f, 7),
      Home: () => addDays(f, -dow), End: () => addDays(f, 6 - dow),
      PageUp: () => addMonths(f, e.shiftKey ? -12 : -1), PageDown: () => addMonths(f, e.shiftKey ? 12 : 1) }[k];
    if (next) { e.preventDefault(); goTo(st, next()); return; }
    if (k === 'Enter' || k === ' ') { e.preventDefault(); pickDate(st, day.dataset.d); }
  }

  function onPopClick(e, st) {
    const t = e.target.closest('button, .ui-opt'); if (!t) return;
    if (t.matches('.ui-opt')) { if (!t.hasAttribute('aria-disabled')) choose(st, +t.dataset.i); return; }
    const a = t.dataset.ui;
    if (a === 'close') return close(true);
    if (!st.ui.isDate) return;
    if (t.matches('.ui-day')) return pickDate(st, t.dataset.d);
    if (t.dataset.month) { st.focus = clamp(st, iso(parse(st.focus).getFullYear(), +t.dataset.month, 1)); st.mode = 'days'; renderCal(st); focusDay(st); return place(st); }
    if (a === 'pm' || a === 'nm') { st.focus = addMonths(st.focus, a === 'pm' ? -1 : 1); renderCal(st); st.body.querySelector(`[data-ui="${a}"]`).focus(); return place(st); }
    if (a === 'py' || a === 'ny') { st.focus = addMonths(st.focus, a === 'py' ? -12 : 12); renderCal(st); st.body.querySelector(`[data-ui="${a}"]`).focus(); return; }
    if (a === 'months') { st.mode = 'months'; renderCal(st); return place(st); }
    if (a === 'days') { st.mode = 'days'; renderCal(st); focusDay(st); return place(st); }
    if (a === 'today') return pickDate(st, t.dataset.d);
    if (a === 'clear') { const ch = st.ui.el.value !== ''; st.busy = true; st.ui.el.value = ''; close(true); if (ch) fire(st.ui.el); }
  }

  // Mausrad im Kalender: runter = nächster Monat, rauf = voriger (in der Monatsübersicht: Jahre)
  let wheelT = 0, wheelSum = 0;
  document.addEventListener('wheel', e => {
    const st = open; if (!st?.ui.isDate || !st.panel.contains(e.target)) return;
    e.preventDefault();
    wheelSum += e.deltaY;
    if (Math.abs(wheelSum) < 40 || Date.now() - wheelT < 220) return;
    const dir = wheelSum > 0 ? 1 : -1; wheelSum = 0; wheelT = Date.now();
    st.focus = addMonths(st.focus, st.mode === 'months' ? dir * 12 : dir);
    renderCal(st);
    if (st.mode === 'days') focusDay(st);
    place(st);
  }, { passive: false });
  // Klick auf die Beschriftung: nicht den Browser-Kalender öffnen, sondern nur den eigenen Auslöser fokussieren
  document.addEventListener('click', e => {
    const l = e.target.closest?.('label'); if (!l || e.target.closest('.ui-pick, .ui-pop')) return;
    const c = l.control; if (!c?._ui) return;
    e.preventDefault(); c._ui.trigger.focus();
  }, true);
  document.addEventListener('mousemove', e => {
    const o = open && !open.ui.isDate && e.target.closest?.('.ui-opt:not([aria-disabled])');
    if (o && +o.dataset.i !== open.act) { open.act = +o.dataset.i; mark(open); }
  }, { passive: true });
  // Außerhalb tippen schließt
  document.addEventListener('pointerdown', e => {
    if (open && !open.panel.contains(e.target) && !open.ui.wrap.contains(e.target) && e.target !== open.pop) close(false);
  }, true);
  // Escape in einem Dialog schließt zuerst nur das Menü, nicht den ganzen Dialog
  document.addEventListener('cancel', e => { if (open) { e.preventDefault(); close(true); } }, true);
  addEventListener('resize', () => { if (open) { if (open.pop.classList.contains('sheet') !== sheetMq.matches) close(false); else place(open); } });
  document.addEventListener('scroll', e => { if (open && !open.pop.contains(e.target)) place(open); }, true);

  // ---------- Zahlenfelder: eigene Pfeile rauf/runter + Mausrad ----------
  // Felder, die schon eigene −/+ Knöpfe haben (Bestand in der Liste, Menge beim Ausbuchen), bleiben wie sie sind.
  const NUM = 'input[type="number"]:not([data-native])';
  function enhanceNum(el) {
    if (el._num || el.closest('.ab-step, .sup-stock, .ui-pop')) return;
    el._num = true;
    const hadFocus = document.activeElement === el;
    const wrap = document.createElement('span');
    wrap.className = 'ui-num';
    el.before(wrap); wrap.append(el);
    wrap.insertAdjacentHTML('beforeend', `<span class="ui-num-btns" aria-hidden="true">
      <button type="button" tabindex="-1" data-num="1" title="Mehr">${ICON_CHEV}</button>
      <button type="button" tabindex="-1" data-num="-1" title="Weniger">${ICON_CHEV}</button></span>`);
    let rep = 0;
    const stop = () => { clearTimeout(rep); clearInterval(rep); rep = 0; };
    wrap.querySelectorAll('[data-num]').forEach(b => {
      b.addEventListener('pointerdown', e => {
        if (e.button !== 0 || el.disabled || el.readOnly) return;
        e.preventDefault(); // Fokus bleibt, wo er ist
        const dir = +b.dataset.num; stepNum(el, dir);
        stop(); rep = setTimeout(() => { rep = setInterval(() => stepNum(el, dir), 70); }, 400); // gedrückt halten = schnell zählen
      });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach(t => b.addEventListener(t, stop));
    });
    wrap.addEventListener('wheel', e => {
      if (el.disabled || el.readOnly || !e.deltaY) return;
      e.preventDefault();
      const now = Date.now();
      if (now - (el._wT || 0) > 250) el._wS = 0;
      el._wS = (el._wS || 0) + (e.deltaMode ? e.deltaY * 40 : e.deltaY); el._wT = now;
      if (Math.abs(el._wS) < 40) return;
      stepNum(el, el._wS < 0 ? 1 : -1); el._wS = 0; // Rad nach oben = mehr
    }, { passive: false });
    if (hadFocus) el.focus({ preventScroll: true });
  }
  function stepNum(el, dir) {
    const before = el.value, st = el.getAttribute('step');
    if (st === 'any' || !st) { // stepUp() geht bei step="any" nicht: dann in Einerschritten
      const min = el.min !== '' ? +el.min : -Infinity, max = el.max !== '' ? +el.max : Infinity;
      const n = el.value === '' ? Math.max(min, 0) : Math.round((+el.value + dir) * 1000) / 1000; // leer → bei 0 bzw. Minimum anfangen
      el.value = String(Math.min(max, Math.max(min, n)));
    } else {
      try { dir > 0 ? el.stepUp() : el.stepDown(); } catch { return; }
    }
    if (el.value !== before) fire(el);
  }

  // ---------- Automatisch auf alles anwenden, auch auf später gezeichnete Bereiche ----------
  const scan = root => {
    if (root.nodeType !== 1) return;
    if (root.matches(SEL)) enhance(root);
    root.querySelectorAll(SEL).forEach(enhance);
    if (root.matches(NUM)) enhanceNum(root);
    root.querySelectorAll(NUM).forEach(enhanceNum);
  };
  new MutationObserver(muts => {
    for (const m of muts) m.addedNodes.forEach(scan);
    if (open && !open.ui.el.isConnected) close(false); // Bereich wurde neu gezeichnet
  }).observe(document.documentElement, { childList: true, subtree: true });
  scan(document.body);
  window.uiPicker = { enhance, close: () => close(false), isOpen: () => !!open };
})();
