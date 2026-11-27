import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { supabase } from '../lib/supabase';
import { STATUSES, type Candidate, type Status } from '../lib/types';
import StatusBadge, { STATUS_HEX } from '../components/StatusBadge';

type Row = Pick<Candidate, 'id' | 'candidate_code' | 'full_name' | 'university' | 'status' | 'created_at'>;

export default function Dashboard() {
  const { t, i18n } = useTranslation();
  const [rows, setRows] = useState<Row[] | null>(null);

  useEffect(() => {
    supabase.from('candidates')
      .select('id, candidate_code, full_name, university, status, created_at')
      .order('created_at', { ascending: false })
      .then(({ data }) => setRows((data as Row[]) ?? []));
  }, []);

  const stats = useMemo(() => {
    const r = rows ?? [];
    const c = (s: Status[]) => r.filter((x) => s.includes(x.status)).length;
    return [
      { key: 'total', value: r.length, color: 'text-slate-900' },
      { key: 'interviewed', value: r.filter((x) => x.status !== 'new').length, color: 'text-blue-700' },
      { key: 'pending', value: c(['new', 'second_interview']), color: 'text-amber-600' },
      { key: 'offer', value: c(['offer']), color: 'text-green-700' },
      { key: 'internship', value: c(['internship']), color: 'text-teal-700' },
      { key: 'talentPool', value: c(['talent_pool']), color: 'text-violet-700' },
      { key: 'rejected', value: c(['rejected']), color: 'text-red-600' },
    ];
  }, [rows]);

  const byStatus = useMemo(() => STATUSES.map((s) => ({
    status: s, name: t(`status.${s}`), value: (rows ?? []).filter((x) => x.status === s).length,
  })), [rows, t]);

  const byUni = useMemo(() => {
    const m = new Map<string, number>();
    (rows ?? []).forEach((r) => {
      const k = r.university.trim();
      m.set(k, (m.get(k) ?? 0) + 1);
    });
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name, value]) => ({ name, value }));
  }, [rows]);

  if (!rows) return <p className="text-slate-500">{t('common.loading')}</p>;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t('dashboard.title')}</h1>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
        {stats.map((s) => (
          <div key={s.key} className="card p-4">
            <div className={`text-3xl font-bold ${s.color}`}>{s.value}</div>
            <div className="mt-1 text-xs text-slate-500">{t(`dashboard.${s.key}`)}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card">
          <h2 className="mb-3 font-semibold">{t('dashboard.byStatus')}</h2>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={byStatus} layout="vertical" margin={{ left: 20 }}>
              <CartesianGrid strokeDasharray="3 3" horizontal={false} />
              <XAxis type="number" allowDecimals={false} />
              <YAxis type="category" dataKey="name" width={150} tick={{ fontSize: 12 }} />
              <Tooltip formatter={(v) => [v, t('dashboard.count')]} />
              <Bar dataKey="value" radius={[0, 4, 4, 0]}>
                {byStatus.map((d) => <Cell key={d.status} fill={STATUS_HEX[d.status]} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="card">
          <h2 className="mb-3 font-semibold">{t('dashboard.byUniversity')}</h2>
          {byUni.length === 0 ? <p className="text-sm text-slate-500">{t('common.noData')}</p> : (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={byUni} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" allowDecimals={false} />
                <YAxis type="category" dataKey="name" width={150} tick={{ fontSize: 12 }} />
                <Tooltip formatter={(v) => [v, t('dashboard.count')]} />
                <Bar dataKey="value" fill="#1d4ed8" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      <div className="card overflow-x-auto p-0">
        <h2 className="px-5 pt-4 font-semibold">{t('dashboard.recent')}</h2>
        <table className="mt-2 w-full">
          <thead className="border-b border-slate-200">
            <tr>
              <th className="th">{t('candidates.code')}</th>
              <th className="th">{t('candidates.name')}</th>
              <th className="th">{t('candidates.university')}</th>
              <th className="th">{t('candidates.status')}</th>
              <th className="th">{t('candidates.registered')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, 8).map((r) => (
              <tr key={r.id} className="border-b border-slate-100 hover:bg-slate-50">
                <td className="td font-mono text-xs">{r.candidate_code}</td>
                <td className="td"><Link className="text-blue-700 hover:underline" to={`/admin/candidates/${r.id}`}>{r.full_name}</Link></td>
                <td className="td">{r.university}</td>
                <td className="td"><StatusBadge status={r.status} /></td>
                <td className="td">{new Date(r.created_at).toLocaleDateString(i18n.language)}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={5} className="td text-center text-slate-500">{t('common.noData')}</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
