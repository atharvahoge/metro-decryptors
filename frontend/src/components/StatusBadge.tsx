import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  XCircle,
} from 'lucide-react';
import { useAppContext } from '../app/AppContext';
import { getCombinedStatusLabel } from '../i18n/translations';
import type { CombinedAssetStatus, FreshnessStatus, VerificationStatus } from '../types/api';

const COMBINED_STYLE: Record<
  CombinedAssetStatus,
  { bg: string; text: string; border: string; Icon: typeof CheckCircle2 }
> = {
  VERIFIED: {
    bg: 'bg-emerald-50',
    text: 'text-emerald-800',
    border: 'border-emerald-300',
    Icon: CheckCircle2,
  },
  STALE: {
    bg: 'bg-amber-50',
    text: 'text-amber-900',
    border: 'border-amber-300',
    Icon: AlertTriangle,
  },
  UNVERIFIED: {
    bg: 'bg-slate-100',
    text: 'text-slate-700',
    border: 'border-slate-300',
    Icon: HelpCircle,
  },
  REPORTED_DOWN: {
    bg: 'bg-orange-50',
    text: 'text-orange-900',
    border: 'border-orange-300',
    Icon: AlertCircle,
  },
  CONFIRMED_UNAVAILABLE: {
    bg: 'bg-rose-50',
    text: 'text-rose-900',
    border: 'border-rose-300',
    Icon: XCircle,
  },
};

export function CombinedStatusBadge({ status }: { status: CombinedAssetStatus }) {
  const { t } = useAppContext();
  const cfg = COMBINED_STYLE[status] || COMBINED_STYLE.UNVERIFIED;
  const Icon = cfg.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.bg} ${cfg.text} ${cfg.border}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{getCombinedStatusLabel(status, t)}</span>
    </span>
  );
}

export function DimensionChips({
  verification,
  freshness,
  operational,
}: {
  verification: VerificationStatus;
  freshness: FreshnessStatus;
  operational: string;
}) {
  const { t } = useAppContext();
  return (
    <div className="flex flex-wrap gap-1.5 text-xs">
      <span className="rounded border border-slate-300 bg-white px-2 py-0.5 font-medium text-slate-700">
        {t.dimVerification}: <strong>{verification}</strong>
      </span>
      <span className="rounded border border-slate-300 bg-white px-2 py-0.5 font-medium text-slate-700">
        {t.dimFreshness}: <strong>{freshness}</strong>
      </span>
      <span className="rounded border border-slate-300 bg-white px-2 py-0.5 font-medium text-slate-700">
        {t.dimOperational}: <strong>{operational}</strong>
      </span>
    </div>
  );
}
