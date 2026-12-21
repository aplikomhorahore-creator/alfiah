import type { BlockRecord, BookingPublic } from './types';

export const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

export const DAY_HEADERS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'] as const;

export interface SessionPreset {
  label: string;
  start: string;
  end: string;
}

export const SESSION_PRESETS: readonly SessionPreset[] = [
  { label: 'Pagi', start: '08:00', end: '12:00' },
  { label: 'Siang', start: '13:00', end: '17:00' },
  { label: 'Malam', start: '18:00', end: '21:00' },
  { label: 'Sepanjang hari', start: '08:00', end: '17:00' },
];

export const HOLIDAYS: Record<string, string> = {};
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

export type DayStatusType = 'past' | 'blk' | 'red' | 'booked' | 'part' | 'pend' | 'free';

export interface DayInfo {
  type: DayStatusType;
  why: string;
}

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function toIsoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
}

export function getLocalTodayIso(): string {
  const now = new Date();
  return toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
}

export function formatDateId(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  const year = Number(parts[0]);
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  return `${day} ${MONTH_NAMES[monthIdx] || ''} ${year}`;
}

export function formatShortDateId(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  return `${day} ${(MONTH_NAMES[monthIdx] || '').slice(0, 3)}`;
}

export function getDayInfo(
  venueId: string,
  dateIso: string,
  todayIso: string,
  blocks: Record<string, BlockRecord>,
  bookings: Record<string, BookingPublic>
): DayInfo {
  const block = blocks[`${venueId}_${dateIso}`];
  if (dateIso < todayIso) {
    return { type: 'past', why: 'Tanggal sudah lewat' };
  }
  if (block && block.open === false) {
    return { type: 'blk', why: block.why || 'Ditutup oleh admin' };
  }
  if (!(block && block.open === true)) {
    if (HOLIDAYS[dateIso]) {
      return { type: 'red', why: HOLIDAYS[dateIso] };
    }
    const dayOfWeek = new Date(`${dateIso}T00:00:00`).getDay();
    if (dayOfWeek === 0) {
      return { type: 'red', why: 'Hari Minggu' };
    }
  }

  const dayBookings = Object.values(bookings).filter((b) => b.v === venueId && b.d === dateIso);
  const approved = dayBookings.filter((b) => b.st === 'Disetujui');
  const timesSummary = approved.map((b) => `${b.s}–${b.e}`).join(', ');

  if (
    approved.length > 0 &&
    SESSION_PRESETS.slice(0, 3).every((sess) => approved.some((b) => b.s < sess.end && sess.start < b.e))
  ) {
    return { type: 'booked', why: `Penuh: ${timesSummary}` };
  }
  if (approved.length > 0) {
    return { type: 'part', why: `Terisi pukul ${timesSummary}; jam lain masih bisa` };
  }
  if (dayBookings.some((b) => b.st === 'Menunggu' || b.st === 'Diproses')) {
    return { type: 'pend', why: 'Ada pengajuan sedang diproses; jam lain masih bisa' };
  }
  return { type: 'free', why: 'Kosong' };
}

export function getMonthNotes(
  venueId: string,
  year: number,
  monthIndex: number,
  todayIso: string,
  blocks: Record<string, BlockRecord>,
  bookings: Record<string, BookingPublic>
): Array<{ dateIso: string; label: string; why: string; type: DayStatusType }> {
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const list: Array<{ dateIso: string; label: string; why: string; type: DayStatusType }> = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const dateIso = toIsoDate(year, monthIndex, d);
    const info = getDayInfo(venueId, dateIso, todayIso, blocks, bookings);
    if (info.type === 'past' || info.type === 'free' || info.why === 'Hari Minggu') continue;
    list.push({
      dateIso,
      label: formatShortDateId(dateIso),
      why: info.why,
      type: info.type,
    });
  }
  return list;
}

export function getSessionsAvailability(
  venueId: string,
  dateIso: string,
  bookings: Record<string, BookingPublic>
) {
  const approved = Object.values(bookings).filter(
    (b) => b.v === venueId && b.d === dateIso && b.st === 'Disetujui'
  );
  return SESSION_PRESETS.map((sess) => ({
    ...sess,
    occupied: approved.some((b) => b.s < sess.end && sess.start < b.e),
  }));
}

export function sanitizeWhatsappHref(phone: string): string | null {
  let digits = phone.replace(/\D/g, '');
  if (!digits) return null;
  if (digits.startsWith('0')) digits = `62${digits.slice(1)}`;
  if (digits.length < 9 || digits.length > 16) return null;
  return `https://wa.me/${digits}`;
}

export const STATUS_DESCRIPTIONS: Record<string, string> = {
  Menunggu: 'Pengajuan diterima dan menunggu diproses admin.',
  Diproses: 'Pengajuan sedang diproses dan ditinjau oleh admin.',
  Disetujui: 'Peminjaman disetujui. Silakan gunakan tempat sesuai jadwal.',
  Ditolak: 'Maaf, pengajuan belum dapat disetujui.',
};
