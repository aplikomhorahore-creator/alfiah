import { useCallback, useEffect, useRef, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { AdminAuthView } from './components/AdminAuthView';
import { AdminPanelView } from './components/AdminPanelView';
import { BookingView } from './components/BookingView';
import { BrandMark } from './components/BrandMark';
import { StatusView } from './components/StatusView';
import { Toast, type ToastState } from './components/Toast';
import { api } from './lib/api';
import { getLocalTodayIso } from './lib/calendar';
import type {
  ActiveTab,
  AdminUser,
  BlockRecord,
  BookingDetail,
  BookingPublic,
  Room,
} from './lib/types';

export default function App() {
  const now = new Date();
  const [tab, setTab] = useState<ActiveTab>('cal');
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('fh-uhb-theme');
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    } catch {
      return false;
    }
  });

  // Shared public state
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [todayIso, setTodayIso] = useState<string>(getLocalTodayIso());
  const [hasPrimaryAdmin, setHasPrimaryAdmin] = useState(true);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [blocks, setBlocks] = useState<Record<string, BlockRecord>>({});
  const [bookings, setBookings] = useState<Record<string, BookingPublic>>({});

  // Calendar navigation state
  const [venueId, setVenueId] = useState('0');
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [lastSubmittedCode, setLastSubmittedCode] = useState<string | null>(null);

  // Admin auth state (session token held strictly in memory)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [currentAdmin, setCurrentAdmin] = useState<AdminUser | null>(null);
  const [details, setDetails] = useState<Record<string, BookingDetail>>({});
  const [admins, setAdmins] = useState<AdminUser[]>([]);

  // Toast
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback(
    (message: string, tone: 'neutral' | 'success' | 'error' = 'neutral') => {
      setToast({ message, tone });
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
    },
    []
  );

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem('fh-uhb-theme', darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage failures
    }
  }, [darkMode]);

  const loadPublicState = useCallback(async () => {
    try {
      const data = await api.getPublicState();
      setTodayIso(data.today);
      setHasPrimaryAdmin(data.hasPrimaryAdmin);
      setRooms(data.rooms);
      setBlocks(data.blocks);
      setBookings(data.bookings);
      setLoadError(null);
      if (data.rooms.length > 0 && !data.rooms.some((r) => r.id === venueId)) {
        setVenueId(data.rooms[0].id);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Gagal memuat jadwal.');
    } finally {
      setLoading(false);
    }
  }, [venueId]);

  const loadAdminOverview = useCallback(async (token: string) => {
    try {
      const overview = await api.getAdminOverview(token);
      setBookings(overview.bookings);
      setDetails(overview.details);
      setBlocks(overview.blocks);
      setRooms(overview.rooms);
      setAdmins(overview.admins);
    } catch (err) {
      setAdminToken(null);
      setCurrentAdmin(null);
      setDetails({});
      setAdmins([]);
      showToast(err instanceof Error ? err.message : 'Sesi admin berakhir.', 'error');
    }
  }, [showToast]);

  useEffect(() => {
    void loadPublicState();
  }, [loadPublicState]);

  const handleChangeMonth = (delta: number) => {
    setMonth((prevMonth) => {
      let nextMonth = prevMonth + delta;
      if (nextMonth > 11) {
        setYear((y) => y + 1);
        nextMonth = 0;
      } else if (nextMonth < 0) {
        setYear((y) => y - 1);
        nextMonth = 11;
      }
      return nextMonth;
    });
  };

  const handleSelectVenue = (id: string) => {
    setVenueId(id);
    setSelectedDate(null);
  };

  const handleSubmitBooking = async (payload: {
    v: string;
    d: string;
    s: string;
    e: string;
    n: string;
    o: string;
    p: string;
    k: string;
  }) => {
    try {
      const res = await api.submitBooking(payload);
      setLastSubmittedCode(res.code);
      setSelectedDate(null);
      setTab('st');
      showToast('Pengajuan berhasil dikirim.', 'success');
      await loadPublicState();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengirim pengajuan.', 'error');
      throw err;
    }
  };

  const handleAdminAuthenticated = async (token: string, admin: AdminUser) => {
    setAdminToken(token);
    setCurrentAdmin(admin);
    setHasPrimaryAdmin(true);
    await loadAdminOverview(token);
  };

  const handleAdminLogout = async () => {
    const token = adminToken;
    setAdminToken(null);
    setCurrentAdmin(null);
    setDetails({});
    setAdmins([]);
    if (token) {
      await api.logoutAdmin(token).catch(() => undefined);
    }
    showToast('Anda telah keluar dari panel admin.', 'neutral');
    await loadPublicState();
  };

  const handleTabChange = (nextTab: ActiveTab) => {
    setTab(nextTab);
    if (nextTab === 'ad' && adminToken) {
      void loadAdminOverview(adminToken);
    } else if (nextTab === 'cal') {
      void loadPublicState();
    }
  };

  const pendingCount = Object.values(bookings).filter((b) => b.st === 'Menunggu').length;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      {/* Top Bar Contract: 1 row, 3 clean zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-950/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Single-line Brand */}
          <button
            type="button"
            onClick={() => handleTabChange('cal')}
            className="inline-flex items-center gap-2 text-left whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500 rounded-lg"
          >
            <BrandMark className="w-8 h-8 shrink-0" />
            <span className="text-base sm:text-lg font-extrabold tracking-tight text-navy-900 dark:text-slate-50">
              <span className="sm:hidden">FH UHB</span>
              <span className="hidden sm:inline">Fakultas Hukum UHB</span>
            </span>
          </button>

          {/* Zone 2: Clean single-line text navigation */}
          <nav
            aria-label="Navigasi utama"
            className="flex items-center gap-3.5 sm:gap-7 text-sm font-semibold"
          >
            {(
              [
                { id: 'cal', label: 'Kalender', shortLabel: 'Kalender' },
                { id: 'st', label: 'Cek Status', shortLabel: 'Status' },
                {
                  id: 'ad',
                  label:
                    currentAdmin && pendingCount > 0 ? `Admin (${pendingCount})` : 'Admin',
                  shortLabel:
                    currentAdmin && pendingCount > 0 ? `Admin (${pendingCount})` : 'Admin',
                },
              ] as const
            ).map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleTabChange(item.id)}
                  className={`py-1 whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer tabular-nums ${
                    active
                      ? 'border-gold-500 text-navy-900 dark:text-slate-50'
                      : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  <span className="sm:hidden">{item.shortLabel}</span>
                  <span className="hidden sm:inline">{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single utility action */}
          <button
            type="button"
            onClick={() => setDarkMode((prev) => !prev)}
            aria-label={darkMode ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors shrink-0 cursor-pointer"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
        {loading ? (
          <div className="space-y-4 animate-pulse">
            <div className="h-9 w-64 rounded-lg bg-slate-200 dark:bg-slate-800" />
            <div className="h-5 w-96 max-w-full rounded-lg bg-slate-200 dark:bg-slate-800" />
            <div className="grid grid-cols-1 lg:grid-cols-[1.25fr_0.95fr] gap-6 pt-4">
              <div className="h-[460px] rounded-2xl bg-slate-200 dark:bg-slate-800" />
              <div className="h-[320px] rounded-2xl bg-slate-200 dark:bg-slate-800" />
            </div>
          </div>
        ) : loadError ? (
          <div className="max-w-lg mx-auto bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/60 rounded-2xl p-6 text-center space-y-4">
            <p className="text-sm font-semibold text-red-900 dark:text-red-200">{loadError}</p>
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                void loadPublicState();
              }}
              className="px-5 py-2.5 rounded-xl bg-navy-900 dark:bg-gold-500 text-white dark:text-navy-950 text-sm font-bold cursor-pointer"
            >
              Coba lagi
            </button>
          </div>
        ) : tab === 'cal' ? (
          <BookingView
            rooms={rooms}
            venueId={venueId}
            onSelectVenue={handleSelectVenue}
            year={year}
            month={month}
            onChangeMonth={handleChangeMonth}
            todayIso={todayIso}
            blocks={blocks}
            bookings={bookings}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            onSubmitBooking={handleSubmitBooking}
            onToast={showToast}
          />
        ) : tab === 'st' ? (
          <StatusView
            rooms={rooms}
            lastSubmittedCode={lastSubmittedCode}
            onToast={showToast}
          />
        ) : !adminToken || !currentAdmin ? (
          <AdminAuthView
            hasPrimaryAdmin={hasPrimaryAdmin}
            onAuthenticated={(token, admin) => void handleAdminAuthenticated(token, admin)}
            onToast={showToast}
          />
        ) : (
          <AdminPanelView
            token={adminToken}
            currentAdmin={currentAdmin}
            rooms={rooms}
            blocks={blocks}
            bookings={bookings}
            details={details}
            admins={admins}
            todayIso={todayIso}
            venueId={venueId}
            onSelectVenue={handleSelectVenue}
            year={year}
            month={month}
            onChangeMonth={handleChangeMonth}
            onRefresh={() => loadAdminOverview(adminToken)}
            onLogout={handleAdminLogout}
            onToast={showToast}
          />
        )}
      </main>

      {/* Quiet Institutional Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <p>Fakultas Hukum · Universitas Harapan Bangsa</p>
          <p>Tanggal merah mengikuti SKB 3 Menteri. Admin dapat membuka atau menutup tanggal tertentu.</p>
        </div>
      </footer>

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
