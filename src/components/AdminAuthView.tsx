import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api';
import type { AdminUser } from '../lib/types';

interface AdminAuthViewProps {
  hasPrimaryAdmin: boolean;
  onAuthenticated: (token: string, admin: AdminUser) => void;
  onToast: (message: string, tone?: 'neutral' | 'success' | 'error') => void;
}

export function AdminAuthView({
  hasPrimaryAdmin,
  onAuthenticated,
  onToast,
}: AdminAuthViewProps) {
  const [name, setName] = useState('Admin Utama');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isSetup = !hasPrimaryAdmin;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setErrorMsg('Lengkapi email dan kata sandi terlebih dahulu.');
      return;
    }

    if (isSetup) {
      if (password.length < 8) {
        setErrorMsg('Kata sandi minimal terdiri dari 8 karakter.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('Konfirmasi kata sandi tidak sama.');
        return;
      }
    }

    setLoading(true);
    try {
      const result = isSetup
        ? await api.setupPrimaryAdmin({ name: name.trim() || 'Admin Utama', email: cleanEmail, password })
        : await api.loginAdmin({ email: cleanEmail, password });
      onToast(
        isSetup ? 'Akun Admin Utama berhasil dibuat.' : `Selamat datang, ${result.admin.name}.`,
        'success'
      );
      onAuthenticated(result.token, result.admin);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal masuk ke panel admin.');
    } finally {
      setLoading(false);
    }
  };

  const inputClass =
    'w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-navy-700/30 dark:focus:ring-gold-500/40 focus:border-navy-700 dark:focus:border-gold-500 transition-colors';

  return (
    <div className="max-w-md mx-auto py-4 sm:py-8">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="space-y-2">
          <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 text-navy-800 dark:text-gold-400 flex items-center justify-center">
            {isSetup ? <ShieldCheck className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-slate-50">
            {isSetup ? 'Buat Akun Admin Utama' : 'Masuk Admin'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            {isSetup
              ? 'Daftarkan 1 akun email dan kata sandi pilihan Anda sebagai Admin Utama. Pengaturan ini hanya dilakukan satu kali; setelah aktif, Anda dapat menambahkan Admin 2 dari dalam panel.'
              : 'Masuk menggunakan email dan kata sandi admin untuk memproses pengajuan, mengatur tanggal, ruang, dan akun admin tambahan.'}
          </p>
        </div>

        {errorMsg && (
          <div className="rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 px-3.5 py-2.5 text-sm text-red-900 dark:text-red-200">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {isSetup && (
            <div>
              <label htmlFor="adm-setup-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Nama tampilan
              </label>
              <input
                id="adm-setup-name"
                type="text"
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Admin Fakultas Hukum"
                className={inputClass}
              />
            </div>
          )}

          <div>
            <label htmlFor="adm-email" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Email admin
            </label>
            <input
              id="adm-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@domain.ac.id"
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="adm-password" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Kata sandi
            </label>
            <div className="relative">
              <input
                id="adm-password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={isSetup ? 8 : 1}
                autoComplete={isSetup ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isSetup ? 'Minimal 8 karakter' : 'Masukkan kata sandi'}
                className={`${inputClass} pr-11`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {isSetup && (
            <div>
              <label htmlFor="adm-confirm" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Ulangi kata sandi
              </label>
              <input
                id="adm-confirm"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Ketik ulang kata sandi"
                className={inputClass}
              />
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 px-4 rounded-xl bg-navy-900 hover:bg-navy-800 dark:bg-gold-500 dark:hover:bg-gold-400 text-white dark:text-navy-950 font-bold text-sm transition-colors disabled:opacity-60 cursor-pointer"
          >
            {loading
              ? 'Memproses...'
              : isSetup
                ? 'Simpan & Aktifkan Admin Utama'
                : 'Masuk ke Panel Admin'}
          </button>
        </form>
      </div>
    </div>
  );
}
