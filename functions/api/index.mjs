/**
 * AnimaSom Agenda — API
 * Event management suite: events, clients, dashboard stats, revenue reports.
 * Auth: credentials stored in Postgres (scrypt hash + salt), seeded with
 * animasom / animasom on first run -> HMAC-signed session token.
 */
import pg from 'pg';
import crypto from 'node:crypto';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

function json(data, statusCode = 200) {
  return { statusCode, headers: { 'Content-Type': 'application/json', ...CORS }, body: JSON.stringify(data) };
}

// ---- Auth ----------------------------------------------------------------
const AUTH_USER = 'animasom';
const AUTH_PASS = 'animasom'; // initial password, seeded into the database on first run
const SECRET = crypto.createHash('sha256').update('animasom-agenda::' + (process.env.OPENKBS_API_KEY || 'dev-secret')).digest();
const TOKEN_TTL_MS = 1000 * 60 * 60 * 12; // 12h

function b64url(buf) { return Buffer.from(buf).toString('base64url'); }
function hashPass(password, salt) { return crypto.scryptSync(String(password), salt, 32).toString('hex'); }
const passVersion = row => row.hash.slice(0, 16);
function signToken(username, pv) {
  const payload = b64url(JSON.stringify({ u: username, exp: Date.now() + TOKEN_TTL_MS, pv }));
  const sig = b64url(crypto.createHmac('sha256', SECRET).update(payload).digest());
  return `${payload}.${sig}`;
}
function verifyToken(token, pv) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  const expected = b64url(crypto.createHmac('sha256', SECRET).update(payload).digest());
  const a = Buffer.from(sig); const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    if (data.exp < Date.now()) return null;
    if (data.pv !== pv) return null; // password changed -> old sessions die
    return data;
  } catch { return null; }
}

// ---- DB ------------------------------------------------------------------
let pool;
function getPool() {
  if (!pool && process.env.DATABASE_URL) {
    pool = new pg.Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: true },
      max: 1,
      idleTimeoutMillis: 60_000,
      connectionTimeoutMillis: 8_000,
    });
    pool.on('error', (err) => console.error('[pg] idle connection dropped:', err.message));
  }
  return pool;
}

let schemaReady = false;
async function ensureSchema(db) {
  if (schemaReady) return;
  await db.query(`
    CREATE TABLE IF NOT EXISTS events (
      id            TEXT PRIMARY KEY,
      title         TEXT NOT NULL,
      client_name   TEXT NOT NULL DEFAULT '',
      client_phone  TEXT NOT NULL DEFAULT '',
      client_email  TEXT NOT NULL DEFAULT '',
      event_type    TEXT NOT NULL DEFAULT 'Aniversário',
      event_date    DATE NOT NULL,
      start_time    TEXT NOT NULL DEFAULT '',
      end_time      TEXT NOT NULL DEFAULT '',
      location      TEXT NOT NULL DEFAULT '',
      guests        INTEGER NOT NULL DEFAULT 0,
      package       TEXT NOT NULL DEFAULT '',
      price         NUMERIC(12,2) NOT NULL DEFAULT 0,
      deposit       NUMERIC(12,2) NOT NULL DEFAULT 0,
      status        TEXT NOT NULL DEFAULT 'confirmado',
      payment_status TEXT NOT NULL DEFAULT 'por_pagar',
      notes         TEXT NOT NULL DEFAULT '',
      created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS events_date_idx ON events (event_date);
    CREATE INDEX IF NOT EXISTS events_status_idx ON events (status);
    CREATE INDEX IF NOT EXISTS events_client_idx ON events (client_name);
    ALTER TABLE events ADD COLUMN IF NOT EXISTS zone TEXT NOT NULL DEFAULT '';
    CREATE TABLE IF NOT EXISTS app_auth (
      id         INTEGER PRIMARY KEY DEFAULT 1,
      username   TEXT NOT NULL,
      salt       TEXT NOT NULL,
      hash       TEXT NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS venues (
      id         TEXT PRIMARY KEY,
      name       TEXT NOT NULL,
      zone       TEXT NOT NULL DEFAULT '',
      visit_date DATE,
      notes      TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS venues_name_idx ON venues (name);
  `);
  schemaReady = true;
}

async function getAuth(db) {
  const { rows } = await db.query('SELECT * FROM app_auth WHERE id = 1');
  if (rows.length) return rows[0];
  const salt = crypto.randomBytes(16).toString('hex');
  const ins = await db.query(
    'INSERT INTO app_auth (id, username, salt, hash) VALUES (1, $1, $2, $3) ON CONFLICT (id) DO NOTHING RETURNING *',
    [AUTH_USER, salt, hashPass(AUTH_PASS, salt)]);
  if (ins.rows.length) return ins.rows[0];
  return (await db.query('SELECT * FROM app_auth WHERE id = 1')).rows[0];
}

async function changePassword(db, row, body) {
  const current = String(body.current_password ?? '');
  const next = String(body.new_password ?? '');
  const calc = Buffer.from(hashPass(current, row.salt));
  const stored = Buffer.from(row.hash);
  if (!(calc.length === stored.length && crypto.timingSafeEqual(calc, stored))) {
    return json({ error: 'A palavra-passe atual está incorreta.' }, 400);
  }
  if (next.length < 6) return json({ error: 'A nova palavra-passe deve ter pelo menos 6 caracteres.' }, 400);
  if (next.length > 120) return json({ error: 'A nova palavra-passe é demasiado longa.' }, 400);
  if (next === current) return json({ error: 'A nova palavra-passe tem de ser diferente da atual.' }, 400);
  const salt = crypto.randomBytes(16).toString('hex');
  await db.query('UPDATE app_auth SET salt = $1, hash = $2, updated_at = now() WHERE id = 1',
    [salt, hashPass(next, salt)]);
  return json({ ok: true });
}

const EVENT_FIELDS = ['title','client_name','client_phone','client_email','event_type','event_date','start_time','end_time','location','zone','guests','package','price','deposit','status','payment_status','notes'];

function cleanEvent(input, existing = {}) {
  const e = {};
  for (const f of EVENT_FIELDS) {
    e[f] = input[f] !== undefined ? input[f] : (existing[f] !== undefined ? existing[f] : '');
  }
  e.title = String(e.title || '').trim();
  e.guests = parseInt(e.guests, 10) || 0;
  e.price = Number(e.price) || 0;
  e.deposit = Number(e.deposit) || 0;
  // Estado segue o formulário de referência (Confirmado / Realizado);
  // o pagamento deriva do estado: Realizado = pago, Confirmado = por pagar.
  e.status = e.status === 'concluido' ? 'concluido' : 'confirmado';
  e.payment_status = e.status === 'concluido' ? 'pago' : 'por_pagar';
  if (!e.title) throw new Error('O título do evento é obrigatório.');
  if (!e.event_date) throw new Error('A data do evento é obrigatória.');
  return e;
}

function rowToEvent(r) {
  const date = r.event_date instanceof Date ? r.event_date.toISOString().slice(0, 10) : String(r.event_date).slice(0, 10);
  // Auto-move: once the event date has passed (Europe/Lisbon), the event counts as
  // realized everywhere (lists, dashboard, reports) without touching the stored row.
  const done = r.status === 'concluido' || (date && date < todayISO());
  return {
    ...r, event_date: date, guests: Number(r.guests), price: Number(r.price), deposit: Number(r.deposit),
    status: done ? 'concluido' : r.status,
    payment_status: done ? 'pago' : r.payment_status,
  };
}
const todayISO = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Lisbon' });

// ---- Handlers ------------------------------------------------------------
async function listEvents(db, body) {
  const where = []; const params = [];
  if (body.status === 'concluido') {
    params.push(todayISO()); where.push(`(status = 'concluido' OR event_date < $${params.length}::date)`);
  } else if (body.status === 'confirmado') {
    params.push(todayISO()); where.push(`(status = 'confirmado' AND event_date >= $${params.length}::date)`);
  } else if (body.status) { params.push(body.status); where.push(`status = $${params.length}`); }
  if (body.event_type) { params.push(body.event_type); where.push(`event_type = $${params.length}`); }
  if (body.from) { params.push(body.from); where.push(`event_date >= $${params.length}`); }
  if (body.to) { params.push(body.to); where.push(`event_date <= $${params.length}`); }
  if (body.q) {
    params.push(`%${body.q}%`);
    where.push(`(title ILIKE $${params.length} OR client_name ILIKE $${params.length} OR location ILIKE $${params.length})`);
  }
  const dir = body.order === 'desc' ? 'DESC' : 'ASC';
  const sql = `SELECT * FROM events ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY event_date ${dir}, start_time ${dir}`;
  const { rows } = await db.query(sql, params);
  return json({ events: rows.map(rowToEvent) });
}

async function getEvent(db, body) {
  const { rows } = await db.query('SELECT * FROM events WHERE id = $1', [body.id]);
  if (!rows.length) return json({ error: 'not_found' }, 200);
  return json({ event: rowToEvent(rows[0]) });
}

async function createEvent(db, body) {
  const e = cleanEvent(body.event || body);
  const id = crypto.randomUUID();
  const cols = ['id', ...EVENT_FIELDS];
  const vals = [id, ...EVENT_FIELDS.map(f => e[f])];
  const ph = vals.map((_, i) => `$${i + 1}`);
  const { rows } = await db.query(
    `INSERT INTO events (${cols.join(',')}) VALUES (${ph.join(',')}) RETURNING *`, vals);
  return json({ event: rowToEvent(rows[0]) });
}

async function updateEvent(db, body) {
  const { rows: cur } = await db.query('SELECT * FROM events WHERE id = $1', [body.id]);
  if (!cur.length) return json({ error: 'not_found' }, 200);
  const e = cleanEvent(body.event || body, rowToEvent(cur[0]));
  const sets = EVENT_FIELDS.map((f, i) => `${f} = $${i + 1}`);
  const vals = EVENT_FIELDS.map(f => e[f]);
  vals.push(body.id);
  const { rows } = await db.query(
    `UPDATE events SET ${sets.join(',')}, updated_at = now() WHERE id = $${vals.length} RETURNING *`, vals);
  return json({ event: rowToEvent(rows[0]) });
}

async function deleteEvent(db, body) {
  await db.query('DELETE FROM events WHERE id = $1', [body.id]);
  return json({ ok: true });
}

async function dashboard(db) {
  const today = new Date().toISOString().slice(0, 10);
  const monthStart = today.slice(0, 7) + '-01';
  const [counts, revenue, upcoming, byType, byMonth, payStatus] = await Promise.all([
    db.query(`SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE event_date >= $1)::int AS upcoming,
        COUNT(*) FILTER (WHERE event_date >= $2 AND event_date < ($2::date + interval '1 month'))::int AS this_month,
        COUNT(*) FILTER (WHERE status = 'pendente')::int AS pending,
        COUNT(*) FILTER (WHERE status = 'confirmado' AND event_date >= $1)::int AS confirmed,
        COUNT(*) FILTER (WHERE status = 'concluido' OR event_date < $1)::int AS completed,
        COUNT(*) FILTER (WHERE status = 'cancelado')::int AS cancelled
      FROM events`, [today, monthStart]),
    db.query(`SELECT
        COALESCE(SUM(price),0) AS total_revenue,
        COALESCE(SUM(price) FILTER (WHERE event_date >= $1 AND event_date < ($1::date + interval '1 month')),0) AS month_revenue,
        COALESCE(SUM(deposit),0) AS total_deposits,
        COALESCE(SUM(price - deposit) FILTER (WHERE payment_status <> 'pago'),0) AS outstanding
      FROM events WHERE status <> 'cancelado'`, [monthStart]),
    db.query(`SELECT * FROM events WHERE event_date >= $1 AND status <> 'cancelado' ORDER BY event_date ASC, start_time ASC LIMIT 6`, [today]),
    db.query(`SELECT event_type, COUNT(*)::int AS count, COALESCE(SUM(price),0) AS revenue FROM events WHERE status <> 'cancelado' GROUP BY event_type ORDER BY count DESC`),
    db.query(`SELECT to_char(event_date,'YYYY-MM') AS month, COUNT(*)::int AS count, COALESCE(SUM(price),0) AS revenue FROM events WHERE status <> 'cancelado' GROUP BY month ORDER BY month ASC`),
    db.query(`SELECT payment_status, COUNT(*)::int AS count, COALESCE(SUM(price),0) AS value FROM events WHERE status <> 'cancelado' GROUP BY payment_status`),
  ]);
  return json({
    counts: counts.rows[0],
    revenue: {
      total_revenue: Number(revenue.rows[0].total_revenue),
      month_revenue: Number(revenue.rows[0].month_revenue),
      total_deposits: Number(revenue.rows[0].total_deposits),
      outstanding: Number(revenue.rows[0].outstanding),
    },
    upcoming: upcoming.rows.map(rowToEvent),
    byType: byType.rows.map(r => ({ ...r, count: Number(r.count), revenue: Number(r.revenue) })),
    byMonth: byMonth.rows.map(r => ({ ...r, count: Number(r.count), revenue: Number(r.revenue) })),
    payStatus: payStatus.rows.map(r => ({ ...r, count: Number(r.count), value: Number(r.value) })),
  });
}

async function listClients(db) {
  const { rows } = await db.query(`
    SELECT client_name AS name,
      MAX(client_phone) AS phone, MAX(client_email) AS email,
      COUNT(*)::int AS events,
      COALESCE(SUM(price),0) AS total_spent,
      MAX(event_date) AS last_event
    FROM events WHERE client_name <> '' GROUP BY client_name ORDER BY total_spent DESC`);
  return json({ clients: rows.map(r => ({ ...r, events: Number(r.events), total_spent: Number(r.total_spent) })) });
}

// ---- Locais (venues log) ---------------------------------------------------
const VENUE_FIELDS = ['name', 'zone', 'visit_date', 'notes'];

function cleanVenue(input, existing = {}) {
  const v = {};
  for (const f of VENUE_FIELDS) {
    v[f] = input[f] !== undefined ? input[f] : (existing[f] !== undefined ? existing[f] : '');
  }
  v.name = String(v.name || '').trim();
  v.zone = String(v.zone || '').trim();
  v.notes = String(v.notes || '');
  const d = String(v.visit_date || '').slice(0, 10);
  v.visit_date = /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null;
  if (!v.name) throw new Error('O nome do local é obrigatório.');
  return v;
}

function rowToVenue(r) {
  const d = r.visit_date instanceof Date ? r.visit_date.toISOString().slice(0, 10)
    : (r.visit_date ? String(r.visit_date).slice(0, 10) : null);
  return { ...r, visit_date: d };
}

async function listVenues(db, body) {
  const where = []; const params = [];
  if (body.q) {
    params.push(`%${body.q}%`);
    where.push(`(name ILIKE $${params.length} OR zone ILIKE $${params.length} OR notes ILIKE $${params.length})`);
  }
  const sql = `SELECT * FROM venues ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY name ASC`;
  const { rows } = await db.query(sql, params);
  return json({ venues: rows.map(rowToVenue) });
}

async function getVenue(db, body) {
  const { rows } = await db.query('SELECT * FROM venues WHERE id = $1', [body.id]);
  if (!rows.length) return json({ error: 'not_found' }, 200);
  return json({ venue: rowToVenue(rows[0]) });
}

async function createVenue(db, body) {
  const v = cleanVenue(body.venue || body);
  const id = crypto.randomUUID();
  const cols = ['id', ...VENUE_FIELDS];
  const vals = [id, ...VENUE_FIELDS.map(f => v[f])];
  const ph = vals.map((_, i) => `$${i + 1}`);
  const { rows } = await db.query(
    `INSERT INTO venues (${cols.join(',')}) VALUES (${ph.join(',')}) RETURNING *`, vals);
  return json({ venue: rowToVenue(rows[0]) });
}

async function updateVenue(db, body) {
  const { rows: cur } = await db.query('SELECT * FROM venues WHERE id = $1', [body.id]);
  if (!cur.length) return json({ error: 'not_found' }, 200);
  const v = cleanVenue(body.venue || body, rowToVenue(cur[0]));
  const sets = VENUE_FIELDS.map((f, i) => `${f} = $${i + 1}`);
  const vals = VENUE_FIELDS.map(f => v[f]);
  vals.push(body.id);
  const { rows } = await db.query(
    `UPDATE venues SET ${sets.join(',')}, updated_at = now() WHERE id = $${vals.length} RETURNING *`, vals);
  return json({ venue: rowToVenue(rows[0]) });
}

async function deleteVenue(db, body) {
  await db.query('DELETE FROM venues WHERE id = $1', [body.id]);
  return json({ ok: true });
}

// ---- Router --------------------------------------------------------------
export const handler = async (event) => {
  const method = event.requestContext?.http?.method || event.httpMethod || 'POST';
  if (method === 'OPTIONS') return { statusCode: 204, headers: CORS, body: '' };

  let body = {};
  try { body = event.body ? JSON.parse(event.body) : {}; } catch { return json({ error: 'invalid_json' }, 400); }
  const { action } = body;

  try {
    if (action === 'login') {
      const { username, password } = body;
      const db = getPool();
      if (!db) return json({ error: 'database_unavailable' }, 503);
      await ensureSchema(db);
      const row = await getAuth(db);
      const calc = Buffer.from(hashPass(password ?? '', row.salt));
      const stored = Buffer.from(row.hash);
      const okPass = calc.length === stored.length && crypto.timingSafeEqual(calc, stored);
      if (username === row.username && okPass) {
        return json({ token: signToken(username, passVersion(row)), user: { username, name: 'AnimaSom', role: 'admin' } });
      }
      return json({ error: 'invalid_credentials' }, 401);
    }

    if (action === 'status') {
      return json({ postgres: !!process.env.DATABASE_URL, storage: !!process.env.STORAGE_BUCKET, projectId: process.env.OPENKBS_PROJECT_ID });
    }

    // Protected actions
    const db = getPool();
    if (!db) return json({ error: 'database_unavailable' }, 503);
    await ensureSchema(db);
    const authRow = await getAuth(db);
    const auth = verifyToken(body.token, passVersion(authRow));
    if (!auth) return json({ error: 'unauthorized' }, 401);

    switch (action) {
      case 'me': return json({ user: { username: auth.u, name: 'AnimaSom', role: 'admin' } });
      case 'auth.change': return await changePassword(db, authRow, body);
      case 'events.list': return await listEvents(db, body);
      case 'events.get': return await getEvent(db, body);
      case 'events.create': return await createEvent(db, body);
      case 'events.update': return await updateEvent(db, body);
      case 'events.delete': return await deleteEvent(db, body);
      case 'dashboard': return await dashboard(db);
      case 'clients.list': return await listClients(db);
      case 'venues.list': return await listVenues(db, body);
      case 'venues.get': return await getVenue(db, body);
      case 'venues.create': return await createVenue(db, body);
      case 'venues.update': return await updateVenue(db, body);
      case 'venues.delete': return await deleteVenue(db, body);
      default: return json({ error: 'unknown_action' }, 400);
    }
  } catch (error) {
    console.error('[api]', error);
    return json({ error: error.message || 'server_error' }, 500);
  }
};