// Nur für die lokale Vorschau (dev/serve.py): ersetzt supabase-js durch eine Attrappe im Browser-Speicher.
// Keine Verbindung zur echten Datenbank. Daten liegen in localStorage unter „mock-db“.
// Rolle wählen: ?rolle=admin (Standard, lädt die Start-Aufgaben hoch) oder ?rolle=theke. Admin-Login an der Theke: admin@demo.local, beliebiges Passwort.
(() => {
  const STORE = 'mock-db-v3', ADMIN = 'admin@demo.local', THEKE = 'theke@demo.local';
  const role = new URLSearchParams(location.search).get('rolle') || 'admin';
  const uuid = () => crypto.randomUUID();
  const load = () => { try { return JSON.parse(localStorage.getItem(STORE)); } catch { return null; } };
  const db = load() || seed();
  const persist = () => localStorage.setItem(STORE, JSON.stringify(db));
  const listeners = [];
  const notify = table => setTimeout(() => listeners.filter(l => l.table === table).forEach(l => l.cb({})), 50);

  function seed() {
    const art = [['Natural Power Syrup', 'syrup'], ['Body Lab Syrup', 'syrup'], ['Body Lab Whey Protein', 'shaker'], ['Body Lab Complex Protein', 'tub'], ['Kaffee', 'coffee'], ['Espresso', 'espresso'], ['Barista', 'milk']]
      .map(([name, icon], i) => ({ id: uuid(), name, icon, einheit: 'Stk.', aktiv: true, sort: (i + 1) * 10, created_at: new Date().toISOString() }));
    const names = ['Karim', 'Lena', 'Marco', 'Sarah'], gr = [null, 'Eigenverbrauch Team', 'Probe für Kunden', null, 'Kaputt / abgelaufen'];
    const rows = [], now = new Date();
    for (let d = 1; d < 420; d++) {
      const day = new Date(now - d * 864e5);
      const season = [5, 5, 4, 3, 3, 2, 2, 2, 3, 3, 3, 3][day.getMonth()]; // Jänner–März mehr los
      for (let k = 0; k < 1 + (d * 7) % season; k++) {
        const a = art[(d * 3 + k * 5) % art.length], t = new Date(day); t.setHours(8 + (k * 4 + d) % 13, (d * 17 + k * 11) % 60);
        rows.push({ id: uuid(), tag: t.toLocaleDateString('sv'), artikel_id: a.id, artikel: a.name, menge: 1 + (d + k) % 2, einheit: a.einheit,
          mitarbeiter: names[(d + k) % names.length], grund: gr[(d + k * 2) % gr.length], notiz: (d + k) % 5 === 0 ? 'Geschmack Vanille' : null,
          erstellt_von: THEKE, created_at: t.toISOString() });
      }
    }
    const ago = n => new Date(now - n * 864e5).toLocaleDateString('sv');
    const supplies = [ // Nachkauf-Liste: Beispielbestände, damit Warnungen sichtbar sind
      { id: 'stifte', name: 'Stifte (Check-in)', unit: 'Stk.', stock: 3, warn_at: 5, every_days: 60, last_bought: ago(50), note: '', sort: 1 },
      { id: 'klebezettel-gross', name: 'Klebezettel groß', unit: 'Block', stock: 4, warn_at: 2, every_days: 60, last_bought: ago(20), note: '', sort: 2 },
      { id: 'klebezettel-klein', name: 'Klebezettel klein', unit: 'Block', stock: 2, warn_at: 2, every_days: 60, last_bought: ago(40), note: '', sort: 3 },
      { id: 'heftklammern', name: 'Heftklammern', unit: 'Packung', stock: 1, warn_at: 1, every_days: 90, last_bought: ago(95), note: '', sort: 4 },
    ].map(r => ({ ...r, updated_at: now.toISOString() }));
    return { admins: [{ email: ADMIN }], studio: [], done: [], ausbuch_artikel: art, ausbuchungen: rows, supplies };
  }
  const cmp = (a, b) => (a ?? '') < (b ?? '') ? -1 : (a ?? '') > (b ?? '') ? 1 : 0;
  const likeRe = p => new RegExp('^' + p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.') + '$');

  class Query {
    constructor(table, user) { this.t = table; this.user = user; this.f = []; this.ord = []; this.op = 'select'; this.lim = Infinity; }
    select() { if (this.op === 'select') this.op = 'select'; this.ret = true; return this; }
    eq(c, v) { this.f.push(r => r[c] === v); return this; }
    gte(c, v) { this.f.push(r => cmp(r[c], v) >= 0); return this; }
    lte(c, v) { this.f.push(r => cmp(r[c], v) <= 0); return this; }
    like(c, p) { const re = likeRe(p); this.f.push(r => re.test(r[c])); return this; }
    in(c, vs) { this.f.push(r => vs.includes(r[c])); return this; }
    order(c, o = {}) { this.ord.push([c, o.ascending !== false]); return this; }
    limit(n) { this.lim = n; return this; }
    range(a, b) { this.off = a; this.lim = b - a + 1; return this; }
    maybeSingle() { this.single1 = 'maybe'; return this; }
    single() { this.single1 = 'one'; return this; }
    insert(v) { this.op = 'insert'; this.v = [].concat(v); return this; }
    upsert(v) { this.op = 'upsert'; this.v = [].concat(v); return this; }
    update(v) { this.op = 'update'; this.v = v; return this; }
    delete() { this.op = 'delete'; return this; }
    then(res, rej) { return new Promise(r => setTimeout(r, 40)).then(() => this.run()).then(res, rej); }
    isAdmin() { return db.admins.some(a => a.email === this.user?.email); }
    run() {
      if (!this.user) return { data: null, error: { message: 'nicht angemeldet' } };
      const T = db[this.t]; if (!T) return { data: null, error: { code: 'PGRST205', message: 'table not found in schema cache' } };
      const match = r => this.f.every(f => f(r));
      const adminOnly = ['studio', 'ausbuch_artikel'].includes(this.t) && this.op !== 'select';
      if (adminOnly && !this.isAdmin()) return { data: null, error: { message: 'Keine Berechtigung (nur Admin)' } };
      let out;
      if (this.op === 'select') {
        out = T.filter(match);
        for (const [c, asc] of this.ord.slice().reverse()) out.sort((a, b) => asc ? cmp(a[c], b[c]) : cmp(b[c], a[c]));
        out = out.slice(this.off || 0, (this.off || 0) + this.lim);
      } else if (this.op === 'insert' || this.op === 'upsert') {
        const key = this.t === 'done' ? 'key' : 'id';
        out = this.v.map(v => {
          if (this.t === 'ausbuch_artikel' && T.some(r => r.name === v.name && r.id !== v.id)) throw { code: '23505', message: 'duplicate key' };
          const row = { ...(this.t.startsWith('ausbuch') ? { id: uuid(), created_at: new Date().toISOString(), ...(this.t === 'ausbuch_artikel' ? { aktiv: true, einheit: 'Stk.', sort: 0 } : {}) } : {}), ...v };
          if (this.t === 'ausbuchungen') { row.erstellt_von = this.user.email; row.menge = +row.menge; row.einheit ||= 'Stk.'; }
          const i = T.findIndex(r => r[key] === row[key]);
          if (i >= 0 && this.op === 'upsert') T[i] = { ...T[i], ...row }; else T.push(row);
          return row;
        });
      } else if (this.op === 'update') {
        out = T.filter(match); out.forEach(r => Object.assign(r, this.v));
      } else if (this.op === 'delete') {
        out = T.filter(match);
        if (this.t === 'ausbuchungen' && !this.isAdmin() && out.some(r => r.erstellt_von !== this.user.email || Date.now() - Date.parse(r.created_at) > 12 * 3600e3)) return { data: null, error: { message: 'Keine Berechtigung' } };
        db[this.t] = T.filter(r => !match(r));
      }
      if (this.op !== 'select') { persist(); notify(this.t); }
      if (this.single1) { if (this.single1 === 'one' && out.length !== 1) return { data: null, error: { message: 'not single' } }; return { data: out[0] ?? null, error: null }; }
      return { data: out, error: null };
    }
  }
  const wrap = q => { const run = q.run.bind(q); q.run = () => { try { return run(); } catch (e) { return { data: null, error: e }; } }; return q; };

  window.supabase = {
    createClient(url, key, opts = {}) {
      const persistSession = opts.auth?.persistSession !== false;
      let user = persistSession ? { email: role === 'admin' ? ADMIN : THEKE } : null;
      return {
        auth: {
          getSession: async () => ({ data: { session: user ? { user } : null } }),
          signInWithPassword: async ({ email }) => (user = { email: email.toLowerCase() }, { data: { user }, error: null }),
          signOut: async () => { user = null; return {}; },
        },
        from: t => wrap(new Query(t, user)),
        rpc: async (fn, a) => { // nur supply_step (Nachkauf − / +)
          await new Promise(r => setTimeout(r, 40));
          const r = fn === 'supply_step' && user && db.supplies.find(x => x.id === a.p_id);
          if (!r) return { data: null, error: { code: 'PGRST202', message: 'function not found' } };
          r.stock = Math.max(0, (r.stock ?? 0) + a.p_delta); persist(); notify('supplies'); return { data: r.stock, error: null };
        },
        channel: () => { const ch = { on: (_, o, cb) => (listeners.push({ table: o.table, cb }), ch), subscribe: () => ch }; return ch; },
      };
    },
  };
  console.info('[Vorschau] Supabase-Attrappe aktiv – Rolle:', role, '· Daten zurücksetzen: localStorage.removeItem("mock-db-v2")');
})();
