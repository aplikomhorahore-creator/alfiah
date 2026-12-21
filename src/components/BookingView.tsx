import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { CalendarDays, Clock, Send } from 'lucide-react';
import {
  formatDateId,
  getDayInfo,
  getMonthNotes,
  getSessionsAvailability,
  MONTH_NAMES,
} from '../lib/calendar';
import type { BlockRecord, BookingPublic, Room } from '../lib/types';
import { CalendarGrid } from './CalendarGrid';

interface BookingViewProps {
  rooms: Room[];
  venueId: string;
  onSelectVenue: (id: string) => void;
  year: number;
  month: number;
  onChangeMonth: (delta: number) => void;
  todayIso: string;
  blocks: Record<string, BlockRecord>;
  bookings: Record<string, BookingPublic>;
  selectedDate: string | null;
  onSelectDate: (iso: string | null) => void;
  onSubmitBooking: (payload: {
    v: string;
    d: string;
    s: string;
    e: string;
    n: string;
    o: string;
    p: string;
    k: string;
  }) => Promise<void>;
  onToast: (message: string, tone?: 'neutral' | 'success' | 'error') => void;
}

export function BookingView({
  rooms,
  venueId,
  onSelectVenue,
  year,
  month,
  onChangeMonth,
  todayIso,
  blocks,
  bookings,
  selectedDate,
  onSelectDate,
  onSubmitBooking,
  onToast,
}: BookingViewProps) {
  const [name, setName] = useState('');
  const [org, setOrg] = useState('');
  const [phone, setPhone] = useState('');
  const [eventName, setEventName] = useState('');
  const [sessionIdx, setSessionIdx] = useState<string>('0');
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('12:00');
  const [submitting, setSubmitting] = useState(false);

  const selectedRoom = rooms.find((r) => r.id === venueId) || rooms[0];

  const sessions = useMemo(
    () => (selectedDate ? getSessionsAvailability(venueId, selectedDate, bookings) : []),
    [venueId, selectedDate, bookings]
  );

  const existingDayBookings = useMemo(() => {
    if (!selectedDate) return [];
    return Object.values(bookings)
      .filter((b) => b.v === venueId && b.d === selectedDate && b.st !== 'Ditolak')
      .sort((a, b) => (a.s < b.s ? -1 : a.s > b.s ? 1 : 0));
  }, [venueId, selectedDate, bookings]);

  const monthNotes = useMemo(
    () => getMonthNotes(venueId, year, month, todayIso, blocks, bookings),
    [venueId, year, month, todayIso, blocks, bookings]
  );

  useEffect(() => {
    if (!selectedDate) return;
    const avail = getSessionsAvailability(venueId, selectedDate, bookings);
    const firstFreeIdx = avail.findIndex((s) => !s.occupied);
    const chosenIdx = firstFreeIdx >= 0 ? firstFreeIdx : 0;
    setSessionIdx(String(chosenIdx));
    setStartTime(avail[chosenIdx].start);
    setEndTime(avail[chosenIdx].end);
  }, [selectedDate, venueId]);

  const handleSessionChange = (value: string) => {
    setSessionIdx(value);
    if (value !== 'custom') {
      const preset = sessions[Number(value)];
      if (preset) {
        setStartTime(preset.start);
        setEndTime(preset.end);
      }
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedDate) return;

    const cleanName = name.trim();
    const cleanOrg = org.trim();
    const cleanPhone = phone.trim();
    const cleanEvent = eventName.trim();

    if (!cleanName || !cleanOrg || !cleanPhone || !cleanEvent || !startTime || !endTime) {
      onToast('Lengkapi semua isian terlebih dahulu.', 'error');
      return;
    }
    if (endTime <= startTime) {
      onToast('Jam selesai harus setelah jam mulai.', 'error');
      return;
    }

    const dayInfo = getDayInfo(venueId, selectedDate, todayIso, blocks, bookings);
    if (!['free', 'part', 'pend'].includes(dayInfo.type)) {
      onSelectDate(null);
      onToast('Tanggal ini baru saja tidak tersedia.', 'error');
      return;
    }

    const conflict = Object.values(bookings).some(
      (b) =>
        b.v === venueId &&
        b.d === selectedDate &&
        b.st === 'Disetujui' &&
        b.s < endTime &&
        startTime < b.e
    );
    if (conflict) {
      onToast('Jam itu sudah terisi. Silakan pilih jam lain.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmitBooking({
        v: venueId,
        d: selectedDate,
        s: startTime,
        e: endTime,
        n: cleanName,
        o: cleanOrg,
        p: cleanPhone,
        k: cleanEvent,
      });
      setName('');
      setOrg('');
      setPhone('');
      setEventName('');
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    'w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-navy-700/30 dark:focus:ring-gold-500/40 focus:border-navy-700 dark:focus:border-gold-500 transition-colors';

  return (
    <div className="space-y-8">
      {/* Page intro */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-slate-50 text-balance">
            Peminjaman Tempat
          </h1>
          <p className="mt-1.5 text-sm sm:text-base text-slate-600 dark:text-slate-400">
            Fakultas Hukum · Universitas Harapan Bangsa — pilih tanggal kosong pada kalender, lalu tentukan sesi waktu.
          </p>
        </div>
        {selectedRoom && (
          <p className="text-sm font-semibold text-navy-800 dark:text-gold-400 whitespace-nowrap shrink-0">
            Ruang aktif: {selectedRoom.name}
          </p>
        )}
      </div>

      {/* Main 2-column grid */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.25fr_0.95fr] gap-6 items-start">
        <CalendarGrid
          rooms={rooms}
          venueId={venueId}
          onSelectVenue={onSelectVenue}
          year={year}
          month={month}
          onChangeMonth={onChangeMonth}
          todayIso={todayIso}
          blocks={blocks}
          bookings={bookings}
          selectedDate={selectedDate}
          onSelectDate={(iso) => onSelectDate(iso)}
        />

        {/* Right column: Booking form OR Guide + Month notes */}
        <div className="space-y-6">
          {selectedDate ? (
            <form
              onSubmit={handleSubmit}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4"
            >
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                    Ajukan peminjaman
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5 tabular-nums">
                    {selectedRoom?.name} · {formatDateId(selectedDate)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectDate(null)}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-slate-200 cursor-pointer whitespace-nowrap shrink-0"
                >
                  Ganti tanggal
                </button>
              </div>

              {existingDayBookings.length > 0 && (
                <div className="rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/60 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200 space-y-1">
                  <p className="font-semibold flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    Jadwal lain di tanggal ini
                  </p>
                  <ul className="space-y-0.5 font-mono tabular-nums">
                    {existingDayBookings.map((b) => (
                      <li key={b.id}>
                        {b.s}–{b.e} ({b.st})
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="space-y-3">
                <div>
                  <label htmlFor="bk-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Nama lengkap
                  </label>
                  <input
                    id="bk-name"
                    type="text"
                    required
                    maxLength={120}
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Contoh: Budi Santoso"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="bk-org" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Instansi / organisasi / UKM
                  </label>
                  <input
                    id="bk-org"
                    type="text"
                    required
                    maxLength={140}
                    value={org}
                    onChange={(e) => setOrg(e.target.value)}
                    placeholder="Contoh: BEM Fakultas Hukum"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="bk-phone" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    No. HP / WhatsApp
                  </label>
                  <input
                    id="bk-phone"
                    type="tel"
                    required
                    maxLength={32}
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Contoh: 081234567890"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="bk-event" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Nama kegiatan
                  </label>
                  <input
                    id="bk-event"
                    type="text"
                    required
                    maxLength={160}
                    value={eventName}
                    onChange={(e) => setEventName(e.target.value)}
                    placeholder="Contoh: Seminar Nasional Hukum Tata Negara"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="bk-session" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Sesi waktu
                  </label>
                  <select
                    id="bk-session"
                    value={sessionIdx}
                    onChange={(e) => handleSessionChange(e.target.value)}
                    className={inputClass}
                  >
                    {sessions.map((sess, i) => (
                      <option key={sess.label} value={String(i)} disabled={sess.occupied}>
                        {sess.label} ({sess.start}–{sess.end}){sess.occupied ? ' · sudah terisi' : ''}
                      </option>
                    ))}
                    <option value="custom">Atur sendiri</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="bk-start" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Mulai
                    </label>
                    <input
                      id="bk-start"
                      type="time"
                      required
                      value={startTime}
                      onChange={(e) => {
                        setStartTime(e.target.value);
                        setSessionIdx('custom');
                      }}
                      className={`${inputClass} font-mono tabular-nums`}
                    />
                  </div>
                  <div>
                    <label htmlFor="bk-end" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Selesai
                    </label>
                    <input
                      id="bk-end"
                      type="time"
                      required
                      value={endTime}
                      onChange={(e) => {
                        setEndTime(e.target.value);
                        setSessionIdx('custom');
                      }}
                      className={`${inputClass} font-mono tabular-nums`}
                    />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 px-4 rounded-xl bg-navy-900 hover:bg-navy-800 dark:bg-gold-500 dark:hover:bg-gold-400 text-white dark:text-navy-950 font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                {submitting ? 'Mengirim pengajuan...' : 'Kirim pengajuan'}
              </button>
            </form>
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0 text-navy-800 dark:text-gold-400">
                  <CalendarDays className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Pilih tanggal untuk memulai
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                    Ketuk tanggal berwarna hijau, kuning, atau sebagian terisi pada kalender untuk membuka formulir peminjaman.
                  </p>
                </div>
              </div>

              <ol className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800 text-sm text-slate-700 dark:text-slate-300">
                <li className="flex gap-3">
                  <span className="font-mono text-xs font-bold text-gold-600 dark:text-gold-400 pt-0.5 tabular-nums">01</span>
                  <span>Pilih ruangan yang ingin digunakan di bagian atas kalender.</span>
                </li>
                <li className="flex gap-3">
                  <span className="font-mono text-xs font-bold text-gold-600 dark:text-gold-400 pt-0.5 tabular-nums">02</span>
                  <span>Klik tanggal yang masih tersedia lalu pilih sesi atau atur jam sendiri.</span>
                </li>
                <li className="flex gap-3">
                  <span className="font-mono text-xs font-bold text-gold-600 dark:text-gold-400 pt-0.5 tabular-nums">03</span>
                  <span>Simpan kode pengajuan untuk memantau persetujuan admin di menu Cek Status.</span>
                </li>
              </ol>
            </div>
          )}

          {/* Monthly notes */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-3">
              Keterangan tanggal {MONTH_NAMES[month]} {year}
            </h3>
            {monthNotes.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Tidak ada tanggal libur nasional, penutupan, atau jadwal terisi pada bulan ini selain hari Minggu.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {monthNotes.map((item) => (
                  <li key={item.dateIso} className="py-2.5 flex items-baseline gap-3">
                    <span className="font-mono text-xs font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 tabular-nums w-14">
                      {item.label}
                    </span>
                    <span className="text-slate-600 dark:text-slate-400 leading-snug">
                      {item.why}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
