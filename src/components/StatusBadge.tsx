import type { DocumentStatus } from '../types/suite.ts';
import { STATUS_LABELS } from '../utils/businessMath.ts';

const STATUS_STYLE: Record<DocumentStatus, string> = {
  Draft: 'bg-slate-100 text-slate-700 border-slate-200',
  Sent: 'bg-blue-50 text-blue-700 border-blue-200',
  Partial: 'bg-amber-50 text-amber-800 border-amber-200',
  Paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Overdue: 'bg-rose-50 text-rose-700 border-rose-200',
  Cancelled: 'bg-slate-100 text-slate-500 border-slate-200 line-through',
  Accepted: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Rejected: 'bg-rose-50 text-rose-700 border-rose-200',
  Converted: 'bg-violet-50 text-violet-700 border-violet-200',
};

export function StatusBadge({ status }: { status: DocumentStatus }) {
  const cls = STATUS_STYLE[status] || STATUS_STYLE.Draft;
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold tracking-tight whitespace-nowrap ${cls}`}
    >
      {STATUS_LABELS[status] || status}
    </span>
  );
}
