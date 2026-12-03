import { AlertCircle, RefreshCw, WifiOff } from 'lucide-react';
import { useAppContext } from '../app/AppContext';

export function LoadingState({ message }: { message?: string }) {
  const { t } = useAppContext();
  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600"
    >
      {message || t.loadingLabel}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  const { t } = useAppContext();
  return (
    <div
      role="alert"
      className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900 flex flex-wrap items-center justify-between gap-3"
    >
      <div className="flex items-start gap-2">
        <AlertCircle className="h-4 w-4 text-rose-700 shrink-0 mt-0.5" aria-hidden="true" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-900 hover:bg-rose-100"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          {t.retry}
        </button>
      )}
    </div>
  );
}

export function OfflineLimitationsCard({
  cachedAt,
  calculatedAt,
  graphVersion,
}: {
  cachedAt: string;
  calculatedAt?: string;
  graphVersion?: number;
}) {
  const { t } = useAppContext();
  return (
    <section
      role="alert"
      aria-label={t.offlineLimitationsTitle}
      className="rounded-xl border-2 border-amber-400 bg-amber-50 p-4 text-xs sm:text-sm text-amber-950 space-y-2"
    >
      <div className="flex items-center gap-2 font-bold">
        <WifiOff className="h-4 w-4 shrink-0 text-amber-800" aria-hidden="true" />
        <span>
          Offline Cached Route — Potentially Stale (Live Facility Status Cannot Be Verified)
        </span>
      </div>
      <div className="font-mono text-xs">
        Cached: {new Date(cachedAt).toLocaleString()}
        {calculatedAt ? ` • Calculated: ${new Date(calculatedAt).toLocaleString()}` : ''}
        {graphVersion !== undefined ? ` • Graph v${graphVersion}` : ''}
      </div>
      <ul className="list-disc pl-5 text-xs space-y-1 text-amber-950">
        <li>{t.offlineWorksList}</li>
        <li>{t.offlineUnavailableList}</li>
      </ul>
    </section>
  );
}
