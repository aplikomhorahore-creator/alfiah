import { useEffect, useState, type FormEvent } from 'react';
import { Check, Copy, Search } from 'lucide-react';
import { api } from '../lib/api';
import { STATUS_DESCRIPTIONS, formatDateId } from '../lib/calendar';
import type { BookingPublic, Room } from '../lib/types';

interface StatusViewProps {
  rooms: Room[];
  lastSubmittedCode: string | null;
  onToast: (message: string, tone?: 'neutral' | 'success' | 'error') => void;
}

const STATUS_STYLE: Record<string, string> = {
  Menunggu: 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200',
  Diproses: 'bg-indigo-100 text-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-200',
  Disetujui: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200',
  Ditolak: 'bg-red-100 text-red-900 dark:bg-red-950/60 dark:text-red-200',
};

export function StatusView({ rooms, lastSubmittedCode, onToast }: StatusViewProps) {
  const [query, setQuery] = useState(lastSubmittedCode || '');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<BookingPublic | null>(null);
  const [copied, setCopied] = useState(false);

  const performLookup = async (rawCode: string) => {
    const clean = rawCode.trim().toUpperCase();
    if (!clean) {
      setErrorMsg('Masukkan kode pengajuan terlebih dahulu.');
      setResult(null);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.lookupBooking(clean);
      setResult(res.booking);
    } catch (err) {
      setResult(null);
      setErrorMsg(err instanceof Error ? err.message : 'Kode tidak ditemukan.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (lastSubmittedCode) {
      setQuery(lastSubmittedCode);
      void performLookup(lastSubmittedCode);
    }
  }, [lastSubmittedCode]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void performLookup(query);
  };

  const handleCopy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      onToast('Kode pengajuan disalin.', 'success');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onToast('Gagal menyalin otomatis. Silakan salin manual.', 'error');
    }
  };

  const roomName = (id: string) => rooms.find((r) => r.id === id)?.name || `Ruang ${id}`;

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="pb-5 border-b border-slate-200 dark:border-slate-800">
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-slate-50">
          Cek Status Pengajuan
        </h1>
        <p className="mt-1.5 text-sm sm:text-base text-slate-600 dark:text-slate-400">
          Masukkan kode unik yang diterima setelah mengirim formulir untuk melihat perkembangan verifikasi admin.
        </p>
      </div>

      {lastSubmittedCode && (
        <div className="bg-white dark:bg-slate-900 border border-gold-500/50 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
              Pengajuan berhasil terkirim. Simpan kode ini:
            </p>
            <p className="mt-1 font-mono text-2xl sm:text-3xl font-bold tracking-wider text-navy-900 dark:text-gold-400 tabular-nums">
              {lastSubmittedCode}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleCopy(lastSubmittedCode)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Tersalin' : 'Salin kode'}
          </button>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4"
      >
        <label htmlFor="status-code-input" className="block text-sm font-semibold text-slate-800 dark:text-slate-200">
          Kode pengajuan
        </label>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            id="status-code-input"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value.toUpperCase())}
            placeholder="Contoh: FH-ABC123"
            autoCapitalize="characters"
            spellCheck={false}
            className="flex-1 px-4 py-3 text-sm font-mono tracking-wider uppercase rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 placeholder:normal-case placeholder:font-sans placeholder:tracking-normal placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-navy-700/30 dark:focus:ring-gold-500/40 focus:border-navy-700 dark:focus:border-gold-500"
          />
          <button
            type="submit"
            disabled={loading}
            className="px-6 py-3 rounded-xl bg-navy-900 hover:bg-navy-800 dark:bg-gold-500 dark:hover:bg-gold-400 text-white dark:text-navy-950 font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Search className="w-4 h-4" />
            {loading ? 'Mencari...' : 'Cek status'}
          </button>
        </div>
      </form>

      {errorMsg && (
        <div className="bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 rounded-2xl p-5 text-sm text-red-900 dark:text-red-200">
          {errorMsg}
        </div>
      )}

      {result && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {result.id}
              </p>
              <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                {roomName(result.v)}
              </h2>
            </div>
            <span
              className={`px-3 py-1 rounded-md text-xs font-bold ${STATUS_STYLE[result.st] || STATUS_STYLE.Menunggu}`}
            >
              {result.st}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Tanggal kegiatan</p>
              <p className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums">
                {formatDateId(result.d)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Jam peminjaman</p>
              <p className="font-semibold font-mono text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums">
                {result.s}–{result.e}
              </p>
            </div>
          </div>

          <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            {STATUS_DESCRIPTIONS[result.st] || ''}
          </p>

          {result.note && (
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-4 text-sm">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Catatan admin
              </p>
              <p className="text-slate-800 dark:text-slate-200 whitespace-pre-wrap">{result.note}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
