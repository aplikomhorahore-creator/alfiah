import { CheckCircle2, AlertCircle, X } from 'lucide-react';

export interface ToastState {
  message: string;
  tone: 'neutral' | 'success' | 'error';
}

export function Toast({
  toast,
  onDismiss,
}: {
  toast: ToastState | null;
  onDismiss: () => void;
}) {
  if (!toast) return null;

  const toneClass =
    toast.tone === 'success'
      ? 'bg-emerald-950 text-emerald-50 border-emerald-800'
      : toast.tone === 'error'
        ? 'bg-red-950 text-red-50 border-red-800'
        : 'bg-navy-950 text-white border-navy-800';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 w-full max-w-md pointer-events-none"
    >
      <div
        className={`pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-xl border shadow-lg text-sm font-medium transition-opacity duration-200 ${toneClass}`}
      >
        {toast.tone === 'success' && <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />}
        {toast.tone === 'error' && <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />}
        <span className="flex-1 leading-snug">{toast.message}</span>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Tutup pemberitahuan"
          className="p-1 rounded-md opacity-75 hover:opacity-100 transition-opacity cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
