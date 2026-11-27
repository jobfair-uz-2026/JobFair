import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Download, Search } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { avg, ml, STATUSES, type Candidate, type Department } from '../lib/types';
import StatusBadge from '../components/StatusBadge';
import { downloadExcel } from '../lib/excel';

export default function Candidates() {
  const { t, i18n } = useTranslation();
  const [rows, setRows] = useState<Candidate[] | null>(null);
  const [deps, setDeps] = useState<Department[]>([]);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [dep, setDep] = useState('');

  useEffect(() => {
    supabase.from('candidates').select('*, evaluations(average_score)')
      .order('created_at', { ascending: false })
      .then(({ data }) => setRows((data as Candidate[]) ?? []));
    supabase.from('departments').select('*').then(({ data }) => setDeps((data as Department[]) ?? []));
  }, []);

  const depName = (id: string | null) => ml(deps.find((d) => d.id === id)?.name, i18n.language);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    const digits = s.replace(/\D/g, '');
    return (rows ?? []).filter((c) =>
      (!status || c.status === status) &&
      (!dep || (dep === 'none' ? !c.assigned_department_id : c.assigned_department_id === dep)) &&
      (!s || c.full_name.toLowerCase().includes(s) || c.candidate_code.toLowerCase().includes(s) ||
        c.email.includes(s) || (digits.length >= 3 && c.phone.includes(digits))));
  }, [rows, q, status, dep]);

  async function exportXlsx() {
    const headers = [
      t('candidates.code'), t('candidates.name'), t('candidates.phone'), t('candidates.email'),
      t('candidates.university'), t('candidates.major'), t('candidates.year'), t('candidates.position'),
      t('candidates.skills'), t('candidates.english'), t('candidates.status'), t('candidates.department'),
      t('candidates.score'), t('candidates.registered'),
    ];
    const data = list.map((c) => {
      const a = avg(c);
      return [
        c.candidate_code, c.full_name, c.phone, c.email, c.university, c.major, c.study_year,
        c.preferred_position, [...c.technical_skills, ...c.software_skills].join(', '),
        c.english_level, t(`status.${c.status}`), depName(c.assigned_department_id),
        a === null ? null : Number(a.toFixed(2)), new Date(c.created_at).toLocaleDateString(i18n.language),
      ];
    });
    const date = new Date().toISOString().slice(0, 10);
    await downloadExcel(`${t('candidates.fileName')}_${date}.xlsx`, t('candidates.title'), headers, data);
  }

  if (!rows) return <p className="text-slate-500">{t('common.loading')}</p>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t('candidates.title')}</h1>
        <button className="btn-secondary" onClick={exportXlsx} disabled={!list.length}>
          <Download size={16} /> {t('candidates.export')}
        </button>
      </div>

      <div className="card flex flex-wrap gap-3 p-4">
        <div className="relative min-w-[220px] flex-1">
          <Search size={16} className="absolute left-3 top-2.5 text-slate-400" />
          <input className="input pl-9" placeholder={t('candidates.searchPlaceholder')}
                 value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className="input w-auto" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">{t('candidates.status')}: {t('common.all')}</option>
          {STATUSES.map((s) => <option key={s} value={s}>{t(`status.${s}`)}</option>)}
        </select>
        <select className="input w-auto" value={dep} onChange={(e) => setDep(e.target.value)}>
          <option value="">{t('candidates.department')}: {t('common.all')}</option>
          <option value="none">{t('candidate.unassigned')}</option>
          {deps.map((d) => <option key={d.id} value={d.id}>{ml(d.name, i18n.language)}</option>)}
        </select>
      </div>

      <p className="text-sm text-slate-500">{t('candidates.found', { n: list.length })}</p>

      <div className="card overflow-x-auto p-0">
        <table className="w-full">
          <thead className="border-b border-slate-200 bg-slate-50">
            <tr>
              <th className="th">{t('candidates.code')}</th>
              <th className="th">{t('candidates.name')}</th>
              <th className="th">{t('candidates.university')}</th>
              <th className="th">{t('candidates.major')}</th>
              <th className="th">{t('candidates.year')}</th>
              <th className="th">{t('candidates.department')}</th>
              <th className="th">{t('candidates.score')}</th>
              <th className="th">{t('candidates.status')}</th>
            </tr>
          </thead>
          <tbody>
            {list.map((c) => {
              const a = avg(c);
              return (
                <tr key={c.id} className="border-b border-slate-100 hover:bg-slate-50">
                  <td className="td font-mono text-xs">{c.candidate_code}</td>
                  <td className="td">
                    <Link to={`/admin/candidates/${c.id}`} className="font-medium text-blue-700 hover:underline">{c.full_name}</Link>
                    <div className="text-xs text-slate-500">{c.phone}</div>
                  </td>
                  <td className="td">{c.university}</td>
                  <td className="td">{c.major}</td>
                  <td className="td">{c.study_year ?? '—'}</td>
                  <td className="td">{depName(c.assigned_department_id) || '—'}</td>
                  <td className="td">{a === null ? '—' : <span className="font-semibold">{a.toFixed(2)}</span>}</td>
                  <td className="td"><StatusBadge status={c.status} /></td>
                </tr>
              );
            })}
            {!list.length && <tr><td colSpan={8} className="td py-8 text-center text-slate-500">{t('common.noData')}</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
