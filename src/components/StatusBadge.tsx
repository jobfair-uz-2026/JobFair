import { useTranslation } from 'react-i18next';
import type { Status } from '../lib/types';

export const STATUS_COLORS: Record<Status, string> = {
  new: 'bg-slate-100 text-slate-700',
  interviewed: 'bg-blue-100 text-blue-800',
  offer: 'bg-green-100 text-green-800',
  internship: 'bg-teal-100 text-teal-800',
  talent_pool: 'bg-violet-100 text-violet-800',
  second_interview: 'bg-amber-100 text-amber-800',
  rejected: 'bg-red-100 text-red-700',
};

export const STATUS_HEX: Record<Status, string> = {
  new: '#94a3b8', interviewed: '#2563eb', offer: '#16a34a', internship: '#0d9488',
  talent_pool: '#7c3aed', second_interview: '#d97706', rejected: '#dc2626',
};

export default function StatusBadge({ status }: { status: Status }) {
  const { t } = useTranslation();
  return (
    <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_COLORS[status]}`}>
      {t(`status.${status}`)}
    </span>
  );
}
