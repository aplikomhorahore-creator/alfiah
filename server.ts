import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';

type BookingStatus = 'Menunggu' | 'Diproses' | 'Disetujui' | 'Ditolak';
type AdminRole = 'primary' | 'secondary';

interface AdminRecord {
  id: string;
  email: string;
  name: string;
  role: AdminRole;
  passwordHash: string;
  salt: string;
  createdAt: number;
  createdBy: string | null;
}

interface RoomRecord {
  id: string;
  name: string;
  isDefault: boolean;
  createdAt: number;
}

interface BlockRecord {
  open: boolean;
  why?: string;
  updatedAt: number;
  updatedBy?: string;
}

interface BookingPublic {
  id: string;
  v: string;
  d: string;
  s: string;
  e: string;
  st: BookingStatus;
  note: string;
  ts: number;
  updatedAt: number;
}

interface BookingDetail {
  n: string;
  o: string;
  p: string;
  k: string;
}

interface StoreData {
  admins: AdminRecord[];
  rooms: Record<string, RoomRecord>;
  blocks: Record<string, BlockRecord>;
  bookings: Record<string, BookingPublic>;
  details: Record<string, BookingDetail>;
}

interface SessionData {
  adminId: string;
  email: string;
  name: string;
  role: AdminRole;
  expiresAt: number;
}

interface AuthedRequest extends Request {
  session?: SessionData;
  sessionToken?: string;
}

const DEFAULT_ROOMS: Record<string, RoomRecord> = {
  '0': { id: '0', name: 'Aula Fakultas Hukum', isDefault: true, createdAt: 0 },
  '1': { id: '1', name: 'Ruang Sidang (Moot Court)', isDefault: true, createdAt: 0 },
  '2': { id: '2', name: 'Ruang Seminar', isDefault: true, createdAt: 0 },
  '3': { id: '3', name: 'Ruang Kelas Besar', isDefault: true, createdAt: 0 },
};

const HOLIDAYS: Record<string, string> = {};
(
  '2026-01-01 Tahun Baru 2026|2026-01-16 Isra Mikraj|2026-02-16 Cuti bersama Imlek|2026-02-17 Tahun Baru Imlek|' +
  '2026-03-18 Cuti bersama Nyepi|2026-03-19 Hari Raya Nyepi|2026-03-20 Cuti bersama Idulfitri|2026-03-21 Idulfitri|' +
  '2026-03-22 Idulfitri|2026-03-23 Cuti bersama Idulfitri|2026-03-24 Cuti bersama Idulfitri|2026-04-03 Wafat Isa Almasih|' +
  '2026-04-05 Paskah|2026-05-01 Hari Buruh|2026-05-14 Kenaikan Isa Almasih|2026-05-15 Cuti bersama Kenaikan Isa Almasih|' +
  '2026-05-27 Iduladha|2026-05-28 Cuti bersama Iduladha|2026-05-31 Hari Raya Waisak|2026-06-01 Hari Lahir Pancasila|' +
  '2026-06-16 Tahun Baru Islam|2026-08-17 Hari Kemerdekaan RI|2026-08-25 Maulid Nabi|2026-12-24 Cuti bersama Natal|' +
  '2026-12-25 Hari Raya Natal|2027-01-01 Tahun Baru 2027|2027-01-05 Isra Mikraj|2027-02-06 Tahun Baru Imlek|' +
  '2027-03-08 Libur nasional|2027-03-09 Cuti bersama|2027-03-10 Idulfitri|2027-03-11 Idulfitri|' +
  '2027-03-12 Cuti bersama|2027-03-15 Cuti bersama|2027-03-25 Cuti bersama|2027-03-26 Wafat Isa Almasih|2027-03-28 Paskah'
)
  .split('|')
  .forEach((entry) => {
    HOLIDAYS[entry.slice(0, 10)] = entry.slice(11);
  });

const CORE_SESSIONS: ReadonlyArray<readonly [string, string, string]> = [
  ['Pagi', '08:00', '12:00'],
  ['Siang', '13:00', '17:00'],
  ['Malam', '18:00', '21:00'],
];

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_LOGIN_ATTEMPTS = 8;
const LOGIN_WINDOW_MS = 10 * 60 * 1000;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const CODE_REGEX = /^FH-[A-Z2-9]{6}$/;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const sessions = new Map<string, SessionData>();
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function ensureDefaultStore(): StoreData {
  return {
    admins: [],
    rooms: { ...DEFAULT_ROOMS },
    blocks: {},
    bookings: {},
    details: {},
  };
}

function loadStore(): StoreData {
  try {
    if (!fs.existsSync(STORE_PATH)) {
      return ensureDefaultStore();
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoreData>;
    return {
      admins: Array.isArray(parsed.admins) ? parsed.admins : [],
      rooms: { ...DEFAULT_ROOMS, ...(parsed.rooms && typeof parsed.rooms === 'object' ? parsed.rooms : {}) },
      blocks: parsed.blocks && typeof parsed.blocks === 'object' ? parsed.blocks : {},
      bookings: parsed.bookings && typeof parsed.bookings === 'object' ? parsed.bookings : {},
      details: parsed.details && typeof parsed.details === 'object' ? parsed.details : {},
    };
  } catch {
    return ensureDefaultStore();
  }
}

let store: StoreData = loadStore();

function saveStore(nextStore: StoreData): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tempPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(nextStore, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tempPath, STORE_PATH);
  store = nextStore;
}

function getTodayIsoJakarta(): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(new Date());
}

function hashPassword(password: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

function verifyPassword(password: string, admin: AdminRecord): boolean {
  const computed = crypto.scryptSync(password, admin.salt, 64);
  const stored = Buffer.from(admin.passwordHash, 'hex');
  if (computed.length !== stored.length) return false;
  return crypto.timingSafeEqual(computed, stored);
}

function sanitizeString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function normalizeEmail(value: unknown): string {
  return sanitizeString(value, 160).toLowerCase();
}

function isValidCalendarDate(dateStr: string): boolean {
  if (!DATE_REGEX.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function getDayOfWeekUtc(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function getDateAvailability(venueId: string, dateStr: string): { status: string; reason: string } {
  const today = getTodayIsoJakarta();
  const block = store.blocks[`${venueId}_${dateStr}`];
  if (dateStr < today) return { status: 'past', reason: 'Tanggal sudah lewat' };
  if (block && block.open === false) return { status: 'blk', reason: block.why || 'Ditutup oleh admin' };
  if (!(block && block.open === true)) {
    if (HOLIDAYS[dateStr]) return { status: 'red', reason: HOLIDAYS[dateStr] };
    if (getDayOfWeekUtc(dateStr) === 0) return { status: 'red', reason: 'Hari Minggu' };
  }
  const dayBookings = Object.values(store.bookings).filter((b) => b.v === venueId && b.d === dateStr);
  const approved = dayBookings.filter((b) => b.st === 'Disetujui');
  if (
    approved.length > 0 &&
    CORE_SESSIONS.every((sess) => approved.some((b) => b.s < sess[2] && sess[1] < b.e))
  ) {
    return { status: 'booked', reason: 'Penuh' };
  }
  if (approved.length > 0) return { status: 'part', reason: 'Sebagian terisi' };
  if (dayBookings.some((b) => b.st === 'Menunggu' || b.st === 'Diproses')) {
    return { status: 'pend', reason: 'Ada pengajuan sedang diproses' };
  }
  return { status: 'free', reason: 'Kosong' };
}

function generateBookingCode(): string {
  for (let attempt = 0; attempt < 20; attempt++) {
    const bytes = crypto.randomBytes(6);
    const suffix = Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
    const code = `FH-${suffix}`;
    if (!store.bookings[code]) return code;
  }
  throw new Error('Gagal membuat kode unik pengajuan.');
}

function sanitizeAdmin(admin: AdminRecord) {
  return {
    id: admin.id,
    email: admin.email,
    name: admin.name,
    role: admin.role,
    createdAt: admin.createdAt,
  };
}

function createSession(admin: AdminRecord): string {
  const token = crypto.randomBytes(32).toString('base64url');
  sessions.set(token, {
    adminId: admin.id,
    email: admin.email,
    name: admin.name,
    role: admin.role,
    expiresAt: Date.now() + SESSION_TTL_MS,
  });
  return token;
}

function revokeSessionsForAdmin(adminId: string): void {
  for (const [token, sess] of sessions.entries()) {
    if (sess.adminId === adminId) {
      sessions.delete(token);
    }
  }
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  return token.length >= 20 ? token : null;
}

function getValidSession(token: string | null): SessionData | null {
  if (!token) return null;
  const sess = sessions.get(token);
  if (!sess) return null;
  if (sess.expiresAt <= Date.now()) {
    sessions.delete(token);
    return null;
  }
  const stillExists = store.admins.find((a) => a.id === sess.adminId);
  if (!stillExists) {
    sessions.delete(token);
    return null;
  }
  sess.email = stillExists.email;
  sess.name = stillExists.name;
  sess.role = stillExists.role;
  return sess;
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  const session = getValidSession(token);
  if (!session || !token) {
    res.status(401).json({ error: 'Sesi admin tidak valid atau sudah berakhir. Silakan masuk kembali.' });
    return;
  }
  req.session = session;
  req.sessionToken = token;
  next();
}

function requirePrimaryAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireAdmin(req, res, () => {
    if (req.session?.role !== 'primary') {
      res.status(403).json({ error: 'Hanya Admin Utama yang dapat mengelola akun admin.' });
      return;
    }
    next();
  });
}

function getRateLimitKey(req: Request, email: string): string {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  return `${ip}|${email}`;
}

function checkLoginRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    return true;
  }
  return entry.count < MAX_LOGIN_ATTEMPTS;
}

function recordFailedLogin(key: string): void {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    loginAttempts.set(key, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

function clearLoginAttempts(key: string): void {
  loginAttempts.delete(key);
}

// Periodically clean expired sessions & rate limit entries
setInterval(() => {
  const now = Date.now();
  for (const [token, sess] of sessions.entries()) {
    if (sess.expiresAt <= now) sessions.delete(token);
  }
  for (const [key, entry] of loginAttempts.entries()) {
    if (entry.resetAt <= now) loginAttempts.delete(key);
  }
}, 15 * 60 * 1000).unref();

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.use(express.json({ limit: '64kb' }));

  // Public state: NEVER includes admin hashes or booking PII details
  app.get('/api/public/state', (_req, res) => {
    const publicRooms = Object.values(store.rooms)
      .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id))
      .map((r) => ({ id: r.id, name: r.name, isDefault: r.isDefault }));

    res.json({
      today: getTodayIsoJakarta(),
      hasPrimaryAdmin: store.admins.length > 0,
      rooms: publicRooms,
      blocks: store.blocks,
      bookings: store.bookings,
    });
  });

  // Public single-booking status lookup by code (NO PII returned)
  app.get('/api/public/bookings/:code', (req, res) => {
    const code = sanitizeString(req.params.code, 20).toUpperCase();
    if (!CODE_REGEX.test(code)) {
      res.status(400).json({ error: 'Format kode tidak valid. Gunakan format seperti FH-ABC123.' });
      return;
    }
    const booking = store.bookings[code];
    if (!booking) {
      res.status(404).json({ error: 'Kode tidak ditemukan. Periksa kembali penulisannya.' });
      return;
    }
    res.json({ booking });
  });

  // Public booking submission (validates strictly and isolates applicant PII in details)
  app.post('/api/public/bookings', (req, res) => {
    const v = sanitizeString(req.body?.v, 40);
    const d = sanitizeString(req.body?.d, 10);
    const s = sanitizeString(req.body?.s, 5);
    const e = sanitizeString(req.body?.e, 5);
    const n = sanitizeString(req.body?.n, 120);
    const o = sanitizeString(req.body?.o, 140);
    const p = sanitizeString(req.body?.p, 32);
    const k = sanitizeString(req.body?.k, 160);

    if (!v || !store.rooms[v]) {
      res.status(400).json({ error: 'Tempat yang dipilih tidak valid.' });
      return;
    }
    if (!isValidCalendarDate(d)) {
      res.status(400).json({ error: 'Tanggal pengajuan tidak valid.' });
      return;
    }
    if (!TIME_REGEX.test(s) || !TIME_REGEX.test(e) || e <= s) {
      res.status(400).json({ error: 'Jam selesai harus setelah jam mulai.' });
      return;
    }
    if (!n || !o || !p || !k) {
      res.status(400).json({ error: 'Lengkapi semua isian terlebih dahulu.' });
      return;
    }

    const avail = getDateAvailability(v, d);
    if (!['free', 'part', 'pend'].includes(avail.status)) {
      res.status(409).json({ error: 'Tanggal ini tidak tersedia untuk diajukan.' });
      return;
    }

    const hasConflict = Object.values(store.bookings).some(
      (b) => b.v === v && b.d === d && b.st === 'Disetujui' && b.s < e && s < b.e
    );
    if (hasConflict) {
      res.status(409).json({ error: 'Jam itu sudah terisi oleh kegiatan yang disetujui. Pilih jam lain.' });
      return;
    }

    const code = generateBookingCode();
    const now = Date.now();
    const booking: BookingPublic = {
      id: code,
      v,
      d,
      s,
      e,
      st: 'Menunggu',
      note: '',
      ts: now,
      updatedAt: now,
    };
    const detail: BookingDetail = { n, o, p, k };

    saveStore({
      ...store,
      bookings: { ...store.bookings, [code]: booking },
      details: { ...store.details, [code]: detail },
    });

    res.status(201).json({ code, booking });
  });

  // One-time primary admin bootstrap (self-created email & password)
  app.post('/api/auth/setup', (req, res) => {
    if (store.admins.length > 0) {
      res.status(409).json({
        error: 'Akun Admin Utama sudah dibuat sebelumnya. Silakan masuk menggunakan email dan kata sandi.',
      });
      return;
    }
    const email = normalizeEmail(req.body?.email);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const name = sanitizeString(req.body?.name, 80) || 'Admin Utama';

    if (!EMAIL_REGEX.test(email)) {
      res.status(400).json({ error: 'Masukkan alamat email yang valid.' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Kata sandi harus terdiri dari 8 hingga 128 karakter.' });
      return;
    }

    const { hash, salt } = hashPassword(password);
    const admin: AdminRecord = {
      id: `adm_${crypto.randomUUID()}`,
      email,
      name,
      role: 'primary',
      passwordHash: hash,
      salt,
      createdAt: Date.now(),
      createdBy: null,
    };

    saveStore({
      ...store,
      admins: [admin],
    });

    const token = createSession(admin);
    res.status(201).json({
      token,
      admin: sanitizeAdmin(admin),
    });
  });

  // Admin email + password sign in
  app.post('/api/auth/login', (req, res) => {
    if (store.admins.length === 0) {
      res.status(409).json({ error: 'Belum ada akun Admin Utama. Silakan buat akun terlebih dahulu.' });
      return;
    }
    const email = normalizeEmail(req.body?.email);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      res.status(400).json({ error: 'Masukkan email dan kata sandi.' });
      return;
    }

    const rateKey = getRateLimitKey(req, email);
    if (!checkLoginRateLimit(rateKey)) {
      res.status(429).json({ error: 'Terlalu banyak percobaan masuk gagal. Coba lagi beberapa menit lagi.' });
      return;
    }

    const admin = store.admins.find((a) => a.email === email);
    if (!admin || !verifyPassword(password, admin)) {
      recordFailedLogin(rateKey);
      res.status(401).json({ error: 'Email atau kata sandi tidak sesuai.' });
      return;
    }

    clearLoginAttempts(rateKey);
    const token = createSession(admin);
    res.json({
      token,
      admin: sanitizeAdmin(admin),
    });
  });

  app.post('/api/auth/logout', (req: AuthedRequest, res) => {
    const token = extractBearerToken(req);
    if (token) sessions.delete(token);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAdmin, (req: AuthedRequest, res) => {
    const admin = store.admins.find((a) => a.id === req.session!.adminId);
    if (!admin) {
      res.status(401).json({ error: 'Akun admin tidak ditemukan.' });
      return;
    }
    res.json({ admin: sanitizeAdmin(admin) });
  });

  app.post('/api/auth/change-password', requireAdmin, (req: AuthedRequest, res) => {
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!currentPassword || !newPassword) {
      res.status(400).json({ error: 'Lengkapi kata sandi lama dan kata sandi baru.' });
      return;
    }
    if (newPassword.length < 8 || newPassword.length > 128) {
      res.status(400).json({ error: 'Kata sandi baru harus terdiri dari 8 hingga 128 karakter.' });
      return;
    }

    const adminIndex = store.admins.findIndex((a) => a.id === req.session!.adminId);
    if (adminIndex === -1) {
      res.status(404).json({ error: 'Akun admin tidak ditemukan.' });
      return;
    }
    const admin = store.admins[adminIndex];
    if (!verifyPassword(currentPassword, admin)) {
      res.status(401).json({ error: 'Kata sandi saat ini tidak sesuai.' });
      return;
    }

    const { hash, salt } = hashPassword(newPassword);
    const updatedAdmins = [...store.admins];
    updatedAdmins[adminIndex] = { ...admin, passwordHash: hash, salt };
    saveStore({ ...store, admins: updatedAdmins });

    res.json({ ok: true });
  });

  // Protected admin overview (includes isolated PII details and sanitized admin list)
  app.get('/api/admin/overview', requireAdmin, (_req, res) => {
    const roomList = Object.values(store.rooms)
      .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id))
      .map((r) => ({ id: r.id, name: r.name, isDefault: r.isDefault }));

    res.json({
      bookings: store.bookings,
      details: store.details,
      blocks: store.blocks,
      rooms: roomList,
      admins: store.admins.map(sanitizeAdmin),
    });
  });

  // Update booking status & admin note
  app.patch('/api/admin/bookings/:code', requireAdmin, (req, res) => {
    const code = sanitizeString(req.params.code, 20).toUpperCase();
    const st = sanitizeString(req.body?.st, 20) as BookingStatus;
    const note = sanitizeString(req.body?.note, 500);

    const existing = store.bookings[code];
    if (!existing) {
      res.status(404).json({ error: 'Permohonan tidak ditemukan.' });
      return;
    }
    if (!['Menunggu', 'Diproses', 'Disetujui', 'Ditolak'].includes(st)) {
      res.status(400).json({ error: 'Status tidak valid.' });
      return;
    }
    if (st === 'Ditolak' && !note) {
      res.status(400).json({ error: 'Isi alasan penolakan di kolom catatan.' });
      return;
    }
    if (st === 'Disetujui') {
      const conflict = Object.entries(store.bookings).some(
        ([k, other]) =>
          k !== code &&
          other.v === existing.v &&
          other.d === existing.d &&
          other.st === 'Disetujui' &&
          other.s < existing.e &&
          existing.s < other.e
      );
      if (conflict) {
        res.status(409).json({
          error: 'Jam ini bentrok dengan peminjaman lain yang sudah disetujui.',
        });
        return;
      }
    }

    const updated: BookingPublic = {
      ...existing,
      st,
      note,
      updatedAt: Date.now(),
    };
    saveStore({
      ...store,
      bookings: { ...store.bookings, [code]: updated },
    });

    res.json({ booking: updated });
  });

  app.delete('/api/admin/bookings/:code', requireAdmin, (req, res) => {
    const code = sanitizeString(req.params.code, 20).toUpperCase();
    if (!store.bookings[code]) {
      res.status(404).json({ error: 'Permohonan tidak ditemukan.' });
      return;
    }
    const nextBookings = { ...store.bookings };
    const nextDetails = { ...store.details };
    delete nextBookings[code];
    delete nextDetails[code];
    saveStore({
      ...store,
      bookings: nextBookings,
      details: nextDetails,
    });
    res.json({ ok: true });
  });

  // Open / close a date for a venue
  app.put('/api/admin/blocks', requireAdmin, (req: AuthedRequest, res) => {
    const v = sanitizeString(req.body?.v, 40);
    const d = sanitizeString(req.body?.d, 10);
    const open = Boolean(req.body?.open);
    const why = sanitizeString(req.body?.why, 200);

    if (!v || !store.rooms[v]) {
      res.status(400).json({ error: 'Tempat tidak valid.' });
      return;
    }
    if (!isValidCalendarDate(d)) {
      res.status(400).json({ error: 'Tanggal tidak valid.' });
      return;
    }
    if (!open && !why) {
      res.status(400).json({ error: 'Isi alasan penutupan terlebih dahulu.' });
      return;
    }

    const key = `${v}_${d}`;
    const record: BlockRecord = open
      ? { open: true, updatedAt: Date.now(), updatedBy: req.session!.email }
      : { open: false, why, updatedAt: Date.now(), updatedBy: req.session!.email };

    saveStore({
      ...store,
      blocks: { ...store.blocks, [key]: record },
    });

    res.json({ key, block: record });
  });

  app.delete('/api/admin/blocks', requireAdmin, (req, res) => {
    const v = sanitizeString(req.query?.v, 40);
    const d = sanitizeString(req.query?.d, 10);
    const key = `${v}_${d}`;
    if (!store.blocks[key]) {
      res.json({ ok: true });
      return;
    }
    const nextBlocks = { ...store.blocks };
    delete nextBlocks[key];
    saveStore({ ...store, blocks: nextBlocks });
    res.json({ ok: true });
  });

  // Add / delete custom rooms
  app.post('/api/admin/rooms', requireAdmin, (req, res) => {
    const name = sanitizeString(req.body?.name, 100);
    if (!name) {
      res.status(400).json({ error: 'Isi nama ruang terlebih dahulu.' });
      return;
    }
    const id = `r${Date.now().toString(36)}`;
    const room: RoomRecord = {
      id,
      name,
      isDefault: false,
      createdAt: Date.now(),
    };
    saveStore({
      ...store,
      rooms: { ...store.rooms, [id]: room },
    });
    res.status(201).json({ room: { id: room.id, name: room.name, isDefault: false } });
  });

  app.delete('/api/admin/rooms/:id', requireAdmin, (req, res) => {
    const id = sanitizeString(req.params.id, 40);
    const room = store.rooms[id];
    if (!room) {
      res.status(404).json({ error: 'Ruang tidak ditemukan.' });
      return;
    }
    if (room.isDefault) {
      res.status(400).json({ error: 'Ruang bawaan tidak dapat dihapus.' });
      return;
    }
    const nextRooms = { ...store.rooms };
    delete nextRooms[id];
    saveStore({ ...store, rooms: nextRooms });
    res.json({ ok: true });
  });

  // Secondary admin management (Admin Utama only)
  app.post('/api/admin/admins', requirePrimaryAdmin, (req: AuthedRequest, res) => {
    const email = normalizeEmail(req.body?.email);
    const name = sanitizeString(req.body?.name, 80) || 'Admin 2';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!EMAIL_REGEX.test(email)) {
      res.status(400).json({ error: 'Masukkan alamat email yang valid.' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Kata sandi harus terdiri dari 8 hingga 128 karakter.' });
      return;
    }
    if (store.admins.some((a) => a.email === email)) {
      res.status(409).json({ error: 'Email tersebut sudah terdaftar sebagai admin.' });
      return;
    }

    const { hash, salt } = hashPassword(password);
    const newAdmin: AdminRecord = {
      id: `adm_${crypto.randomUUID()}`,
      email,
      name,
      role: 'secondary',
      passwordHash: hash,
      salt,
      createdAt: Date.now(),
      createdBy: req.session!.adminId,
    };

    saveStore({
      ...store,
      admins: [...store.admins, newAdmin],
    });

    res.status(201).json({ admin: sanitizeAdmin(newAdmin) });
  });

  app.patch('/api/admin/admins/:id/password', requirePrimaryAdmin, (req, res) => {
    const id = sanitizeString(req.params.id, 80);
    const newPassword = typeof req.body?.password === 'string' ? req.body.password : '';

    if (newPassword.length < 8 || newPassword.length > 128) {
      res.status(400).json({ error: 'Kata sandi baru harus terdiri dari 8 hingga 128 karakter.' });
      return;
    }
    const idx = store.admins.findIndex((a) => a.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Admin tidak ditemukan.' });
      return;
    }
    if (store.admins[idx].role === 'primary') {
      res.status(400).json({ error: 'Gunakan formulir Ganti Kata Sandi untuk Admin Utama.' });
      return;
    }

    const { hash, salt } = hashPassword(newPassword);
    const updatedAdmins = [...store.admins];
    updatedAdmins[idx] = { ...updatedAdmins[idx], passwordHash: hash, salt };
    saveStore({ ...store, admins: updatedAdmins });
    revokeSessionsForAdmin(id);

    res.json({ ok: true });
  });

  app.delete('/api/admin/admins/:id', requirePrimaryAdmin, (req, res) => {
    const id = sanitizeString(req.params.id, 80);
    const target = store.admins.find((a) => a.id === id);
    if (!target) {
      res.status(404).json({ error: 'Admin tidak ditemukan.' });
      return;
    }
    if (target.role === 'primary') {
      res.status(400).json({ error: 'Admin Utama tidak dapat dihapus.' });
      return;
    }
    saveStore({
      ...store,
      admins: store.admins.filter((a) => a.id !== id),
    });
    revokeSessionsForAdmin(id);
    res.json({ ok: true });
  });

  // Unknown API route handler
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint tidak ditemukan.' });
  });

  // Express error handler (no stack traces leaked)
  app.use((err: Error & { type?: string }, _req: Request, res: Response, _next: NextFunction) => {
    if (err?.type === 'entity.parse.failed') {
      res.status(400).json({ error: 'Format data tidak valid.' });
      return;
    }
    console.error('Server error:', err.message);
    res.status(500).json({ error: 'Terjadi kesalahan pada server. Coba lagi nanti.' });
  });

  // Vite dev middleware in development, static dist in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server berjalan di http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Gagal memulai server:', err);
  process.exit(1);
});
