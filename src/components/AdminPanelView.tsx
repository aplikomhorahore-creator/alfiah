import { useMemo, useState, type FormEvent } from 'react';
import {
  CalendarCog,
  DoorOpen,
  ExternalLink,
  KeyRound,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UserPlus,
  Users,
  ClipboardList,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatDateId, getDayInfo, sanitizeWhatsappHref } from '../lib/calendar';
import type {
  AdminUser,
  BlockRecord,
  BookingDetail,
  BookingPublic,
  BookingStatus,
  Room,
} from '../lib/types';
import { CalendarGrid } from './CalendarGrid';

type AdminSubTab = 'requests' | 'dates' | 'rooms' | 'admins';
type StatusFilter = 'Semua' | BookingStatus;

interface AdminPanelViewProps {
  token: string;
  currentAdmin: AdminUser;
  rooms: Room[];
  blocks: Record<string, BlockRecord>;
  bookings: Record<string, BookingPublic>;
  details: Record<string, BookingDetail>;
  admins: AdminUser[];
  todayIso: string;
  venueId: string;
  onSelectVenue: (id: string) => void;
  year: number;
  month: number;
  onChangeMonth: (delta: number) => void;
  onRefresh: () => Promise<void>;
  onLogout: () => Promise<void>;
  onToast: (message: string, tone?: 'neutral' | 'success' | 'error') => void;
}

const STATUS_BADGE: Record<BookingStatus, string> = {
  Menunggu: 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200',
  Diproses: 'bg-indigo-100 text-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-200',
  Disetujui: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200',
  Ditolak: 'bg-red-100 text-red-900 dark:bg-red-950/60 dark:text-red-200',
};

export function AdminPanelView({
  token,
  currentAdmin,
  rooms,
  blocks,
  bookings,
  details,
  admins,
  todayIso,
  venueId,
  onSelectVenue,
  year,
  month,
  onChangeMonth,
  onRefresh,
  onLogout,
  onToast,
}: AdminPanelViewProps) {
  const [subTab, setSubTab] = useState<AdminSubTab>('requests');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteCode, setConfirmDeleteCode] = useState<string | null>(null);

  // Date management state
  const [adminDate, setAdminDate] = useState<string | null>(null);
  const [closeReason, setCloseReason] = useState('');
  const [dateBusy, setDateBusy] = useState(false);

  // Rooms state
  const [newRoomName, setNewRoomName] = useState('');
  const [roomBusy, setRoomBusy] = useState(false);

  // Secondary admin creation state (Primary Admin only)
  const [secName, setSecName] = useState('');
  const [secEmail, setSecEmail] = useState('');
  const [secPassword, setSecPassword] = useState('');
  const [adminBusy, setAdminBusy] = useState(false);
  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
  const [resetPassword, setResetPassword] = useState('');

  // Change own password state
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [pwBusy, setPwBusy] = useState(false);

  const isPrimary = currentAdmin.role === 'primary';
  const secondaryAdmins = admins.filter((a) => a.role === 'secondary');
  const primaryAdmin = admins.find((a) => a.role === 'primary');

  const counts = useMemo(() => {
    const all = Object.values(bookings);
    return {
      pending: all.filter((b) => b.st === 'Menunggu').length,
      processing: all.filter((b) => b.st === 'Diproses').length,
      approved: all.filter((b) => b.st === 'Disetujui').length,
      rooms: rooms.length,
    };
  }, [bookings, rooms]);

  const filteredBookings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return Object.values(bookings)
      .filter((b) => (statusFilter === 'Semua' ? true : b.st === statusFilter))
      .filter((b) => {
        if (!q) return true;
        const d = details[b.id];
        return (
          b.id.toLowerCase().includes(q) ||
          (d?.n || '').toLowerCase().includes(q) ||
          (d?.o || '').toLowerCase().includes(q) ||
          (d?.k || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.ts - a.ts);
  }, [bookings, details, statusFilter, searchQuery]);

  const roomName = (id: string) => rooms.find((r) => r.id === id)?.name || `Ruang ${id}`;

  const handleSetStatus = async (booking: BookingPublic, nextStatus: BookingStatus) => {
    const note = (noteDrafts[booking.id] ?? booking.note).trim();
    if (nextStatus === 'Ditolak' && !note) {
      onToast('Isi alasan penolakan di kolom catatan terlebih dahulu.', 'error');
      return;
    }
    setBusyId(booking.id);
    try {
      await api.updateBookingStatus(token, booking.id, { st: nextStatus, note });
      await onRefresh();
      onToast(`Status ${booking.id}: ${nextStatus}`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memperbarui status.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteBooking = async (code: string) => {
    setBusyId(code);
    try {
      await api.deleteBooking(token, code);
      setConfirmDeleteCode(null);
      await onRefresh();
      onToast(`Permohonan ${code} dihapus.`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menghapus permohonan.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleCloseDate = async () => {
    if (!adminDate) return;
    if (!closeReason.trim()) {
      onToast('Isi alasan penutupan tanggal terlebih dahulu.', 'error');
      return;
    }
    setDateBusy(true);
    try {
      await api.setBlock(token, { v: venueId, d: adminDate, open: false, why: closeReason.trim() });
      setCloseReason('');
      await onRefresh();
      onToast('Tanggal berhasil ditutup.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menutup tanggal.', 'error');
    } finally {
      setDateBusy(false);
    }
  };

  const handleOpenDate = async () => {
    if (!adminDate) return;
    setDateBusy(true);
    try {
      await api.setBlock(token, { v: venueId, d: adminDate, open: true });
      await onRefresh();
      onToast('Tanggal berhasil dibuka.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal membuka tanggal.', 'error');
    } finally {
      setDateBusy(false);
    }
  };

  const handleResetDate = async () => {
    if (!adminDate) return;
    setDateBusy(true);
    try {
      await api.resetBlock(token, venueId, adminDate);
      await onRefresh();
      onToast('Pengaturan tanggal dikembalikan ke bawaan.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengembalikan tanggal.', 'error');
    } finally {
      setDateBusy(false);
    }
  };

  const handleAddRoom = async (e: FormEvent) => {
    e.preventDefault();
    const clean = newRoomName.trim();
    if (!clean) {
      onToast('Isi nama ruang terlebih dahulu.', 'error');
      return;
    }
    setRoomBusy(true);
    try {
      await api.addRoom(token, clean);
      setNewRoomName('');
      await onRefresh();
      onToast('Ruang berhasil ditambahkan.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menambahkan ruang.', 'error');
    } finally {
      setRoomBusy(false);
    }
  };

  const handleDeleteRoom = async (room: Room) => {
    setRoomBusy(true);
    try {
      await api.deleteRoom(token, room.id);
      if (venueId === room.id) onSelectVenue('0');
      await onRefresh();
      onToast(`Ruang "${room.name}" dihapus.`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menghapus ruang.', 'error');
    } finally {
      setRoomBusy(false);
    }
  };

  const handleAddSecondaryAdmin = async (e: FormEvent) => {
    e.preventDefault();
    const cleanEmail = secEmail.trim().toLowerCase();
    const cleanName = secName.trim() || `Admin ${secondaryAdmins.length + 2}`;
    if (!cleanEmail || secPassword.length < 8) {
      onToast('Isi email valid dan kata sandi minimal 8 karakter.', 'error');
      return;
    }
    setAdminBusy(true);
    try {
      await api.addSecondaryAdmin(token, {
        name: cleanName,
        email: cleanEmail,
        password: secPassword,
      });
      setSecName('');
      setSecEmail('');
      setSecPassword('');
      await onRefresh();
      onToast(`Akun "${cleanName}" berhasil ditambahkan.`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menambahkan admin.', 'error');
    } finally {
      setAdminBusy(false);
    }
  };

  const handleResetAdminPassword = async (adminId: string) => {
    if (resetPassword.length < 8) {
      onToast('Kata sandi baru minimal 8 karakter.', 'error');
      return;
    }
    setAdminBusy(true);
    try {
      await api.resetSecondaryAdminPassword(token, adminId, resetPassword);
      setResetTargetId(null);
      setResetPassword('');
      onToast('Kata sandi admin berhasil diperbarui.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengganti kata sandi.', 'error');
    } finally {
      setAdminBusy(false);
    }
  };

  const handleRemoveAdmin = async (target: AdminUser) => {
    setAdminBusy(true);
    try {
      await api.removeSecondaryAdmin(token, target.id);
      await onRefresh();
      onToast(`Akses ${target.email} dicabut.`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mencabut akses admin.', 'error');
    } finally {
      setAdminBusy(false);
    }
  };

  const handleChangeOwnPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!curPw || newPw.length < 8) {
      onToast('Isi kata sandi lama dan kata sandi baru minimal 8 karakter.', 'error');
      return;
    }
    setPwBusy(true);
    try {
      await api.changePassword(token, { currentPassword: curPw, newPassword: newPw });
      setCurPw('');
      setNewPw('');
      onToast('Kata sandi Anda berhasil diperbarui.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memperbarui kata sandi.', 'error');
    } finally {
      setPwBusy(false);
    }
  };

  const inputClass =
    'w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-navy-700/30 dark:focus:ring-gold-500/40 focus:border-navy-700 dark:focus:border-gold-500 transition-colors';

  const selectedDateInfo = adminDate
    ? getDayInfo(venueId, adminDate, todayIso, blocks, bookings)
    : null;
  const selectedDateOverride = adminDate ? blocks[`${venueId}_${adminDate}`] : undefined;

  return (
    <div className="space-y-6">
      {/* Header row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-slate-50">
            Panel Admin
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Masuk sebagai <span className="font-semibold text-slate-900 dark:text-slate-100">{currentAdmin.name}</span>
            <span aria-hidden="true"> · </span>
            <span>{currentAdmin.email}</span>
            <span aria-hidden="true"> · </span>
            <span>{isPrimary ? 'Admin Utama' : 'Admin Tambahan'}</span>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void onRefresh()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-4 h-4" />
            Muat ulang
          </button>
          <button
            type="button"
            onClick={() => void onLogout()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs sm:text-sm font-semibold hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
          >
            <LogOut className="w-4 h-4" />
            Keluar
          </button>
        </div>
      </div>

      {/* Real summary metrics row (flat hairline divided, no card sandwiches) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl divide-x divide-y lg:divide-y-0 divide-slate-200 dark:divide-slate-800 overflow-hidden">
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Menunggu</p>
          <p className="text-2xl sm:text-3xl font-extrabold text-amber-700 dark:text-amber-300 mt-1 tabular-nums">
            {counts.pending}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Diproses</p>
          <p className="text-2xl sm:text-3xl font-extrabold text-indigo-700 dark:text-indigo-300 mt-1 tabular-nums">
            {counts.processing}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Disetujui</p>
          <p className="text-2xl sm:text-3xl font-extrabold text-emerald-700 dark:text-emerald-300 mt-1 tabular-nums">
            {counts.approved}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Ruang aktif</p>
          <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
            {counts.rooms}
          </p>
        </div>
      </div>

      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap gap-1.5 p-1 bg-slate-200/70 dark:bg-slate-800/80 rounded-xl w-fit">
        {(
          [
            { id: 'requests', label: 'Permohonan', icon: ClipboardList },
            { id: 'dates', label: 'Atur Tanggal', icon: CalendarCog },
            { id: 'rooms', label: 'Kelola Ruang', icon: DoorOpen },
            { id: 'admins', label: 'Kelola Admin', icon: Users },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* SUB-TAB 1: PERMOHONAN */}
      {subTab === 'requests' && (
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(['Semua', 'Menunggu', 'Diproses', 'Disetujui', 'Ditolak'] as const).map((flt) => (
                <button
                  key={flt}
                  type="button"
                  onClick={() => setStatusFilter(flt)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    statusFilter === flt
                      ? 'bg-navy-900 dark:bg-gold-500 text-white dark:text-navy-950 border-navy-900 dark:border-gold-500'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-gold-500'
                  }`}
                >
                  {flt}
                </button>
              ))}
            </div>

            <div className="relative w-full md:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari kode, nama, atau kegiatan"
                className="w-full pl-9 pr-3.5 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-navy-700/30 dark:focus:ring-gold-500/40"
              />
            </div>
          </div>

          {filteredBookings.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center">
              <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
                Belum ada permohonan yang cocok dengan filter ini.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredBookings.map((booking) => {
                const detail = details[booking.id];
                const waHref = detail?.p ? sanitizeWhatsappHref(detail.p) : null;
                const noteVal = noteDrafts[booking.id] ?? booking.note;
                const isBusy = busyId === booking.id;

                return (
                  <div
                    key={booking.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className={`px-2.5 py-0.5 rounded font-bold ${STATUS_BADGE[booking.st]}`}>
                            {booking.st}
                          </span>
                          <span className="font-mono font-bold text-slate-700 dark:text-slate-300 tabular-nums">
                            {booking.id}
                          </span>
                        </div>
                        <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                          {detail?.k || 'Kegiatan tidak tercatat'}
                        </h3>
                        <p className="text-sm text-slate-700 dark:text-slate-300 tabular-nums">
                          {roomName(booking.v)}
                          <span aria-hidden="true"> · </span>
                          {formatDateId(booking.d)}
                          <span aria-hidden="true"> · </span>
                          <span className="font-mono">
                            {booking.s}–{booking.e}
                          </span>
                        </p>
                      </div>

                      <div className="text-sm text-slate-600 dark:text-slate-400 sm:text-right shrink-0">
                        <p className="font-semibold text-slate-800 dark:text-slate-200">
                          {detail?.n || '-'}
                        </p>
                        <p>{detail?.o || '-'}</p>
                        {detail?.p && (
                          <p className="mt-0.5 font-mono text-xs tabular-nums">
                            {waHref ? (
                              <a
                                href={waHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 hover:underline"
                              >
                                {detail.p}
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            ) : (
                              detail.p
                            )}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                      <input
                        type="text"
                        maxLength={500}
                        aria-label={`Catatan admin untuk ${booking.id}`}
                        value={noteVal}
                        onChange={(e) =>
                          setNoteDrafts((prev) => ({ ...prev, [booking.id]: e.target.value }))
                        }
                        placeholder="Catatan untuk pemohon (wajib jika ditolak)"
                        className={inputClass}
                      />

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleSetStatus(booking, 'Diproses')}
                            className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer"
                          >
                            Proses
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleSetStatus(booking, 'Disetujui')}
                            className="px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold disabled:opacity-50 transition-colors cursor-pointer"
                          >
                            Setujui
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleSetStatus(booking, 'Ditolak')}
                            className="px-3.5 py-2 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs sm:text-sm font-semibold disabled:opacity-50 transition-colors cursor-pointer"
                          >
                            Tolak
                          </button>
                        </div>

                        {confirmDeleteCode === booking.id ? (
                          <div className="flex items-center gap-2 text-xs">
                            <span className="text-slate-600 dark:text-slate-400">Hapus data ini?</span>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleDeleteBooking(booking.id)}
                              className="px-2.5 py-1.5 rounded-md bg-red-700 text-white font-semibold cursor-pointer"
                            >
                              Ya, hapus
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteCode(null)}
                              className="px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-semibold cursor-pointer"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCode(booking.id)}
                            aria-label={`Hapus permohonan ${booking.id}`}
                            className="p-2 rounded-lg text-slate-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 2: ATUR TANGGAL */}
      {subTab === 'dates' && (
        <div className="grid grid-cols-1 lg:grid-cols-[1.25fr_0.95fr] gap-6 items-start">
          <CalendarGrid
            rooms={rooms}
            venueId={venueId}
            onSelectVenue={(id) => {
              onSelectVenue(id);
              setAdminDate(null);
            }}
            year={year}
            month={month}
            onChangeMonth={onChangeMonth}
            todayIso={todayIso}
            blocks={blocks}
            bookings={bookings}
            selectedDate={adminDate}
            onSelectDate={setAdminDate}
            adminMode
          />

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
            {adminDate && selectedDateInfo ? (
              <>
                <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
                  <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                    {formatDateId(adminDate)}
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                    {roomName(venueId)} · {selectedDateInfo.why}
                  </p>
                </div>

                {selectedDateInfo.type === 'red' || selectedDateInfo.type === 'blk' ? (
                  <button
                    type="button"
                    disabled={dateBusy}
                    onClick={() => void handleOpenDate()}
                    className="w-full py-2.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    Buka tanggal ini
                  </button>
                ) : (
                  <div className="space-y-3">
                    <div>
                      <label htmlFor="block-reason" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Alasan penutupan
                      </label>
                      <input
                        id="block-reason"
                        type="text"
                        maxLength={200}
                        value={closeReason}
                        onChange={(e) => setCloseReason(e.target.value)}
                        placeholder="Contoh: Dipakai acara dekanat"
                        className={inputClass}
                      />
                    </div>
                    <button
                      type="button"
                      disabled={dateBusy}
                      onClick={() => void handleCloseDate()}
                      className="w-full py-2.5 px-4 rounded-xl bg-red-700 hover:bg-red-800 text-white text-sm font-bold disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      Tutup tanggal ini
                    </button>
                  </div>
                )}

                {selectedDateOverride && (
                  <button
                    type="button"
                    disabled={dateBusy}
                    onClick={() => void handleResetDate()}
                    className="w-full py-2.5 px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    Kembalikan ke bawaan
                  </button>
                )}
              </>
            ) : (
              <div className="space-y-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Atur ketersediaan tanggal
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Ketuk salah satu tanggal yang belum lewat pada kalender untuk membuka tanggal merah, menutup tanggal karena acara internal, atau mengembalikan ke pengaturan bawaan.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 3: KELOLA RUANG */}
      {subTab === 'rooms' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Daftar ruang terdaftar
            </h2>
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {rooms.map((room) => (
                <li key={room.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {room.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {room.isDefault ? 'Ruang bawaan' : 'Ruang tambahan'}
                    </p>
                  </div>
                  {!room.isDefault && (
                    <button
                      type="button"
                      disabled={roomBusy}
                      onClick={() => void handleDeleteRoom(room)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900/60 text-xs font-semibold text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Hapus
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>

          <form
            onSubmit={handleAddRoom}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4"
          >
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Tambah ruang baru
            </h2>
            <div>
              <label htmlFor="new-room-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Nama ruang
              </label>
              <input
                id="new-room-name"
                type="text"
                maxLength={100}
                value={newRoomName}
                onChange={(e) => setNewRoomName(e.target.value)}
                placeholder="Contoh: Ruang Diskusi Lt. 2"
                className={inputClass}
              />
            </div>
            <button
              type="submit"
              disabled={roomBusy}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-navy-900 hover:bg-navy-800 dark:bg-gold-500 dark:hover:bg-gold-400 text-white dark:text-navy-950 text-sm font-bold disabled:opacity-60 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Tambah ruang
            </button>
          </form>
        </div>
      )}

      {/* SUB-TAB 4: KELOLA ADMIN */}
      {subTab === 'admins' && (
        <div className="grid grid-cols-1 lg:grid-cols-[1.15fr_0.85fr] gap-6 items-start">
          <div className="space-y-6">
            {/* Accounts list */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Daftar akun admin
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Terdapat 1 Admin Utama yang mengatur akses Admin Tambahan (Admin 2 dan seterusnya).
                </p>
              </div>

              {primaryAdmin && (
                <div className="py-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {primaryAdmin.name}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {primaryAdmin.email} · Admin Utama
                    </p>
                  </div>
                </div>
              )}

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Admin tambahan ({secondaryAdmins.length})
                </p>
                {secondaryAdmins.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Belum ada Admin 2. {isPrimary ? 'Gunakan formulir Tambah Admin 2 di bawah untuk menambahkan.' : ''}
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                    {secondaryAdmins.map((adm, idx) => (
                      <li key={adm.id} className="py-3 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {adm.name}
                            </p>
                            <p className="text-xs text-slate-600 dark:text-slate-400">
                              {adm.email} · Admin {idx + 2}
                            </p>
                          </div>

                          {isPrimary && (
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setResetTargetId(resetTargetId === adm.id ? null : adm.id);
                                  setResetPassword('');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                <KeyRound className="w-3.5 h-3.5" />
                                Reset sandi
                              </button>
                              <button
                                type="button"
                                disabled={adminBusy}
                                onClick={() => void handleRemoveAdmin(adm)}
                                className="px-2.5 py-1.5 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                              >
                                Cabut
                              </button>
                            </div>
                          )}
                        </div>

                        {isPrimary && resetTargetId === adm.id && (
                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              type="password"
                              minLength={8}
                              value={resetPassword}
                              onChange={(e) => setResetPassword(e.target.value)}
                              placeholder="Kata sandi baru (min. 8 karakter)"
                              className={inputClass}
                            />
                            <button
                              type="button"
                              disabled={adminBusy}
                              onClick={() => void handleResetAdminPassword(adm.id)}
                              className="px-4 py-2 rounded-xl bg-navy-900 dark:bg-gold-500 text-white dark:text-navy-950 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Simpan sandi
                            </button>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            {/* Add Admin 2 form (Primary Admin only) */}
            {isPrimary ? (
              <form
                onSubmit={handleAddSecondaryAdmin}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4"
              >
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {secondaryAdmins.length === 0 ? 'Tambah Admin 2' : 'Tambah Admin Tambahan'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Buat akun email dan kata sandi untuk admin kedua. Admin tambahan dapat mengelola jadwal, ruang, dan permohonan.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="sec-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Nama
                    </label>
                    <input
                      id="sec-name"
                      type="text"
                      maxLength={80}
                      value={secName}
                      onChange={(e) => setSecName(e.target.value)}
                      placeholder={`Admin ${secondaryAdmins.length + 2}`}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="sec-email" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Email
                    </label>
                    <input
                      id="sec-email"
                      type="email"
                      required
                      value={secEmail}
                      onChange={(e) => setSecEmail(e.target.value)}
                      placeholder="admin2@domain.ac.id"
                      className={inputClass}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="sec-password" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Kata sandi awal
                  </label>
                  <input
                    id="sec-password"
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={secPassword}
                    onChange={(e) => setSecPassword(e.target.value)}
                    placeholder="Minimal 8 karakter"
                    className={inputClass}
                  />
                </div>

                <button
                  type="submit"
                  disabled={adminBusy}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-navy-900 hover:bg-navy-800 dark:bg-gold-500 dark:hover:bg-gold-400 text-white dark:text-navy-950 text-sm font-bold disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  {secondaryAdmins.length === 0 ? 'Tambahkan Admin 2' : 'Tambahkan Admin'}
                </button>
              </form>
            ) : (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6">
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Hanya Admin Utama yang dapat menambahkan, mengatur ulang kata sandi, atau mencabut akses admin tambahan.
                </p>
              </div>
            )}
          </div>

          {/* Change own password */}
          <form
            onSubmit={handleChangeOwnPassword}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4"
          >
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Ganti kata sandi Anda
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Perbarui kata sandi untuk {currentAdmin.email}.
              </p>
            </div>
            <div>
              <label htmlFor="cur-pw" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Kata sandi saat ini
              </label>
              <input
                id="cur-pw"
                type="password"
                required
                autoComplete="current-password"
                value={curPw}
                onChange={(e) => setCurPw(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="new-pw" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Kata sandi baru
              </label>
              <input
                id="new-pw"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={newPw}
                onChange={(e) => setNewPw(e.target.value)}
                placeholder="Minimal 8 karakter"
                className={inputClass}
              />
            </div>
            <button
              type="submit"
              disabled={pwBusy}
              className="w-full py-2.5 px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-bold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {pwBusy ? 'Menyimpan...' : 'Perbarui kata sandi'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
