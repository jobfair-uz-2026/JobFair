import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Download, FileText, HardDrive, Image as ImageIcon, Trash2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import { ml, STATUSES, type Campaign, type Candidate, type Criterion, type Department, type Status } from '../lib/types';
import StatusBadge, { STATUS_HEX } from '../components/StatusBadge';
import { downloadWorkbook, today, type Sheet } from '../lib/excel';
import { chartSvg, downloadSvgAsPng, esc, printHtml, tableHtml } from '../lib/print';
import Cleanup from '../components/Cleanup';

type Row = Pick<Candidate, 'id' | 'candidate_code' | 'full_name' | 'university' | 'status' | 'created_at'
  | 'campaign_id' | 'assigned_department_id' | 'english_level' | 'study_year'>;
interface ScoreRow { criterion_id: string; score: number; evaluations: { candidate_id: string } | null }
interface Datum { name: string; value: number; color?: string }

const LIMIT_MB = 1024;

function ChartCard({ id, title, data, children, height = 280 }: {
  id: string; title: string; data: Datum[]; children: ReactNode; height?: number;
}) {
  const { t } = useTranslation();
  return (
    <div className="card" data-chart={id} data-title={title}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="font-semibold">{title}</h2>
        <button className="btn-secondary btn-sm" title="PNG" disabled={!data.length}
                onClick={(e) => downloadSvgAsPng((e.currentTarget as HTMLElement).closest('.card'), `${id}.png`)}>
          <ImageIcon size={14} /> PNG
        </button>
      </div>
      {data.length === 0 ? <p className="text-sm text-slate-500">{t('common.noData')}</p> : (
        <ResponsiveContainer width="100%" height={height}>{children as never}</ResponsiveContainer>
      )}
    </div>
  );
}

function HBar({ data, color = '#1d4ed8', max }: { data: Datum[]; color?: string; max?: number }) {
  const { t } = useTranslation();
  return (
    <BarChart data={data} layout="vertical" margin={{ left: 10, right: 20 }}>
      <CartesianGrid strokeDasharray="3 3" horizontal={false} />
      <XAxis type="number" allowDecimals={max !== undefined} domain={max ? [0, max] : undefined} />
      <YAxis type="category" dataKey="name" width={160} tick={{ fontSize: 12 }} />
      <Tooltip formatter={(v) => [v, t('dashboard.count')]} />
      <Bar dataKey="value" radius={[0, 4, 4, 0]} isAnimationActive={false}>
        {data.map((d, i) => <Cell key={i} fill={d.color ?? color} />)}
      </Bar>
    </BarChart>
  );
}

function VBar({ data, color = '#1d4ed8' }: { data: Datum[]; color?: string }) {
  const { t } = useTranslation();
  return (
    <BarChart data={data} margin={{ left: 0, right: 10 }}>
      <CartesianGrid strokeDasharray="3 3" vertical={false} />
      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
      <YAxis allowDecimals={false} />
      <Tooltip formatter={(v) => [v, t('dashboard.count')]} />
      <Bar dataKey="value" fill={color} radius={[4, 4, 0, 0]} isAnimationActive={false} />
    </BarChart>
  );
}

const count = (items: string[]) => {
  const m = new Map<string, number>();
  items.forEach((k) => m.set(k, (m.get(k) ?? 0) + 1));
  return m;
};

export default function Dashboard() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { can } = useAuth();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [camps, setCamps] = useState<Campaign[]>([]);
  const [deps, setDeps] = useState<Department[]>([]);
  const [crit, setCrit] = useState<Criterion[]>([]);
  const [scores, setScores] = useState<ScoreRow[]>([]);
  const [usage, setUsage] = useState<number | null>(null);
  const [cleanup, setCleanup] = useState(false);
  const [f, setF] = useState({ from: '', to: '', campaign: '', dep: '' });
  const reportRef = useRef<HTMLDivElement>(null);

  async function load() {
    const [c, q, d, cr, s, u] = await Promise.all([
      supabase.from('candidates').select('id, candidate_code, full_name, university, status, created_at, campaign_id, assigned_department_id, english_level, study_year')
        .order('created_at', { ascending: false }),
      supabase.from('qr_campaigns').select('*').order('created_at'),
      supabase.from('departments').select('*'),
      supabase.from('criteria').select('*').order('sort_order'),
      supabase.from('evaluation_scores').select('criterion_id, score, evaluations(candidate_id)'),
      can('super_admin', 'hr_manager') ? supabase.rpc('storage_usage') : Promise.resolve({ data: null }),
    ]);
    setRows((c.data as Row[]) ?? []);
    setCamps((q.data as Campaign[]) ?? []);
    setDeps((d.data as Department[]) ?? []);
    setCrit((cr.data as Criterion[]) ?? []);
    setScores((s.data as unknown as ScoreRow[]) ?? []);
    setUsage(typeof u.data === 'number' ? u.data : null);
  }
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const list = useMemo(() => (rows ?? []).filter((r) => {
    const d = r.created_at.slice(0, 10);
    return (!f.from || d >= f.from) && (!f.to || d <= f.to)
      && (!f.campaign || r.campaign_id === f.campaign)
      && (!f.dep || r.assigned_department_id === f.dep);
  }), [rows, f]);

  const ids = useMemo(() => new Set(list.map((r) => r.id)), [list]);
  const c = (s: Status[]) => list.filter((x) => s.includes(x.status)).length;
  const stats = [
    { key: 'total', value: list.length, color: 'text-slate-900' },
    { key: 'interviewed', value: list.filter((x) => x.status !== 'new').length, color: 'text-blue-700' },
    { key: 'pending', value: c(['new', 'second_interview']), color: 'text-amber-600' },
    { key: 'offer', value: c(['offer']), color: 'text-green-700' },
    { key: 'internship', value: c(['internship']), color: 'text-teal-700' },
    { key: 'talentPool', value: c(['talent_pool']), color: 'text-violet-700' },
    { key: 'rejected', value: c(['rejected']), color: 'text-red-600' },
  ];

  const charts = useMemo(() => {
    const byStatus: Datum[] = STATUSES.map((s) => ({
      name: t(`status.${s}`), value: list.filter((x) => x.status === s).length, color: STATUS_HEX[s],
    }));
    const top = (m: Map<string, number>, n = 8) =>
      [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([name, value]) => ({ name, value }));
    const byUni = top(count(list.map((r) => r.university.trim())));
    const byCampaign = top(count(list.map((r) => camps.find((q) => q.id === r.campaign_id)?.name ?? t('dashboard.noCampaign'))), 12);

    const dates = list.map((r) => r.created_at.slice(0, 10)).sort();
    const span = dates.length ? (Date.parse(dates.at(-1)!) - Date.parse(dates[0])) / 864e5 : 0;
    const monthly = span > 62;
    const tm = count(list.map((r) => (monthly ? r.created_at.slice(0, 7) : r.created_at.slice(0, 10))));
    const byTime = [...tm.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([name, value]) => ({ name, value }));

    const rec = list.filter((r) => r.status === 'offer' || r.status === 'internship');
    const byDep = top(count(rec.map((r) => ml(deps.find((d) => d.id === r.assigned_department_id)?.name, lang) || t('candidate.unassigned'))), 12);

    const eng = ['none', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
    const em = count(list.map((r) => r.english_level ?? ''));
    const byEnglish = eng.map((k) => ({ name: k === 'none' ? t('register.english.none') : k, value: em.get(k) ?? 0 })).filter((d) => d.value);
    const ym = count(list.map((r) => String(r.study_year ?? '')));
    const byYear = [1, 2, 3, 4, 5, 6].map((y) => ({ name: t('register.year', { n: y }), value: ym.get(String(y)) ?? 0 })).filter((d) => d.value);

    const sc = scores.filter((s) => s.evaluations && ids.has(s.evaluations.candidate_id));
    const byCrit = crit.map((cr) => {
      const xs = sc.filter((s) => s.criterion_id === cr.id).map((s) => s.score);
      return { name: ml(cr.name, lang), value: xs.length ? Number((xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(2)) : 0 };
    }).filter((d) => d.value > 0);

    return { byStatus, byUni, byCampaign, byTime, byDep, byEnglish, byYear, byCrit, monthly };
  }, [list, camps, deps, crit, scores, ids, t, lang]);

  const filterText = [
    f.from && `${t('dashboard.from')}: ${f.from}`, f.to && `${t('dashboard.to')}: ${f.to}`,
    f.campaign && `${t('dashboard.campaign')}: ${camps.find((q) => q.id === f.campaign)?.name}`,
    f.dep && `${t('candidates.department')}: ${ml(deps.find((d) => d.id === f.dep)?.name, lang)}`,
  ].filter(Boolean).join(' · ') || t('common.all');

  const chartList: [string, string, Datum[]][] = [
    ['status', t('dashboard.byStatus'), charts.byStatus],
    ['university', t('dashboard.byUniversity'), charts.byUni],
    ['campaign', t('dashboard.byCampaign'), charts.byCampaign],
    ['time', charts.monthly ? t('dashboard.byMonth') : t('dashboard.byDay'), charts.byTime],
    ['department', t('dashboard.byDepartment'), charts.byDep],
    ['english', t('dashboard.byEnglish'), charts.byEnglish],
    ['year', t('dashboard.byYear'), charts.byYear],
    ['criteria', t('dashboard.byCriteria'), charts.byCrit],
  ];

  function exportPdf() {
    const cards: Element[] = Array.from(reportRef.current?.querySelectorAll('[data-chart]') ?? []);
    const body = `<h1>${esc(t('dashboard.reportTitle'))}</h1>
      <div class="meta">${esc(today())} · ${esc(filterText)}</div>
      <div class="stats">${stats.map((s) => `<div class="stat"><b>${s.value}</b>${esc(t(`dashboard.${s.key}`))}</div>`).join('')}</div>
      ${cards.map((el) => { const svg = chartSvg(el); return svg ? `<div class="chart"><h2>${esc(el.getAttribute('data-title'))}</h2>${svg}</div>` : ''; }).join('')}
      <h2>${esc(t('dashboard.summary'))}</h2>
      ${chartList.map(([, title, data]) => data.length ? `<h3>${esc(title)}</h3>${tableHtml([title, t('dashboard.count')], data.map((d) => [d.name, d.value]))}` : '').join('')}`;
    printHtml(t('dashboard.reportTitle'), body);
  }

  async function exportXlsx() {
    const sheets: Sheet[] = [
      { name: t('dashboard.summary'), headers: [t('dashboard.indicator'), t('dashboard.count')],
        rows: [[t('dashboard.filter'), filterText], ...stats.map((s) => [t(`dashboard.${s.key}`), s.value] as (string | number)[])] },
      ...chartList.filter(([, , d]) => d.length).map(([, title, data]) => ({
        name: title, headers: [title, t('dashboard.count')], rows: data.map((d) => [d.name, d.value]),
      })),
    ];
    await downloadWorkbook(`${t('dashboard.reportFile')}_${today()}.xlsx`, sheets);
  }

  if (!rows) return <p className="text-slate-500">{t('common.loading')}</p>;

  const usedMb = usage === null ? null : usage / 1024 / 1024;
  const pct = usedMb === null ? 0 : Math.min(100, (usedMb / LIMIT_MB) * 100);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t('dashboard.title')}</h1>
        <div className="flex gap-2">
          <button className="btn-secondary" onClick={exportPdf}><FileText size={16} /> PDF</button>
          <button className="btn-secondary" onClick={exportXlsx}><Download size={16} /> Excel</button>
        </div>
      </div>

      <div className="card flex flex-wrap items-end gap-3 p-4">
        <label><span className="label">{t('dashboard.from')}</span>
          <input type="date" className="input" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} /></label>
        <label><span className="label">{t('dashboard.to')}</span>
          <input type="date" className="input" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} /></label>
        <label><span className="label">{t('dashboard.campaign')}</span>
          <select className="input" value={f.campaign} onChange={(e) => setF({ ...f, campaign: e.target.value })}>
            <option value="">{t('common.all')}</option>
            {camps.map((q) => <option key={q.id} value={q.id}>{q.name}</option>)}
          </select></label>
        <label><span className="label">{t('candidates.department')}</span>
          <select className="input" value={f.dep} onChange={(e) => setF({ ...f, dep: e.target.value })}>
            <option value="">{t('common.all')}</option>
            {deps.map((d) => <option key={d.id} value={d.id}>{ml(d.name, lang)}</option>)}
          </select></label>
        <button className="btn-secondary" onClick={() => setF({ from: '', to: '', campaign: '', dep: '' })}>{t('common.reset')}</button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
        {stats.map((s) => (
          <div key={s.key} className="card p-4">
            <div className={`text-3xl font-bold ${s.color}`}>{s.value}</div>
            <div className="mt-1 text-xs text-slate-500">{t(`dashboard.${s.key}`)}</div>
          </div>
        ))}
      </div>

      {usedMb !== null && (
        <div className="card flex flex-wrap items-center gap-4 p-4">
          <HardDrive size={20} className="text-slate-500" />
          <div className="min-w-[200px] flex-1">
            <div className="flex justify-between text-sm">
              <span>{t('storage.title')}</span>
              <span className="font-medium">{usedMb.toFixed(1)} MB / 1 GB</span>
            </div>
            <div className="mt-1 h-2 rounded-full bg-slate-100">
              <div className={`h-2 rounded-full ${pct > 80 ? 'bg-red-500' : 'bg-blue-600'}`} style={{ width: `${pct}%` }} />
            </div>
            {pct > 80 && <p className="mt-1 text-xs text-red-600">{t('storage.warning')}</p>}
          </div>
          {can('super_admin') && (
            <button className="btn-secondary" onClick={() => setCleanup(true)}><Trash2 size={16} /> {t('storage.cleanup')}</button>
          )}
        </div>
      )}

      <div ref={reportRef} className="grid gap-6 lg:grid-cols-2">
        <ChartCard id="status" title={t('dashboard.byStatus')} data={charts.byStatus}><HBar data={charts.byStatus} /></ChartCard>
        <ChartCard id="university" title={t('dashboard.byUniversity')} data={charts.byUni}><HBar data={charts.byUni} /></ChartCard>
        <ChartCard id="campaign" title={t('dashboard.byCampaign')} data={charts.byCampaign}><HBar data={charts.byCampaign} color="#7c3aed" /></ChartCard>
        <ChartCard id="time" title={charts.monthly ? t('dashboard.byMonth') : t('dashboard.byDay')} data={charts.byTime}><VBar data={charts.byTime} color="#0d9488" /></ChartCard>
        <ChartCard id="department" title={t('dashboard.byDepartment')} data={charts.byDep}><HBar data={charts.byDep} color="#16a34a" /></ChartCard>
        <ChartCard id="english" title={t('dashboard.byEnglish')} data={charts.byEnglish}><VBar data={charts.byEnglish} color="#d97706" /></ChartCard>
        <ChartCard id="year" title={t('dashboard.byYear')} data={charts.byYear}><VBar data={charts.byYear} color="#2563eb" /></ChartCard>
        <ChartCard id="criteria" title={t('dashboard.byCriteria')} data={charts.byCrit}><HBar data={charts.byCrit} color="#f59e0b" max={5} /></ChartCard>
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
            {list.slice(0, 8).map((r) => (
              <tr key={r.id} className="border-b border-slate-100 hover:bg-slate-50">
                <td className="td font-mono text-xs">{r.candidate_code}</td>
                <td className="td"><Link className="text-brand hover:underline" to={`/admin/candidates/${r.id}`}>{r.full_name}</Link></td>
                <td className="td">{r.university}</td>
                <td className="td"><StatusBadge status={r.status} /></td>
                <td className="td">{new Date(r.created_at).toLocaleDateString(lang)}</td>
              </tr>
            ))}
            {!list.length && <tr><td colSpan={5} className="td text-center text-slate-500">{t('common.noData')}</td></tr>}
          </tbody>
        </table>
      </div>

      {cleanup && <Cleanup onClose={() => setCleanup(false)} onDone={load} />}
    </div>
  );
}
