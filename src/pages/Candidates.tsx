import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Download, FileText, Search, Trash2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import { allFiles, avg, ml, STATUSES, type Campaign, type Candidate, type Criterion, type Department } from '../lib/types';
import StatusBadge from '../components/StatusBadge';
import { downloadExcel, today } from '../lib/excel';
import { esc, printHtml, tableHtml } from '../lib/print';
import { removeFiles } from '../lib/api';

interface ScoreRow { criterion_id: string; score: number; evaluations: { candidate_id: string } | null }
const EMPTY = { q: '', status: '', dep: '', campaign: '', uni: '', year: '', from: '', to: '', min: '', intern: false, full: false };

export default function Candidates() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { can } = useAuth();
  const [rows, setRows] = useState<Candidate[] | null>(null);
  const [deps, setDeps] = useState<Department[]>([]);
  const [camps, setCamps] = useState<Campaign[]>([]);
  const [crit, setCrit] = useState<Criterion[]>([]);
  const [f, setF] = useState(EMPTY);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [bulkDep, setBulkDep] = useState('');
  const [more, setMore] = useState(false);

  async function load() {
    const [c, d, q, cr] = await Promise.all([
      supabase.from('candidates').select('*, evaluations(average_score)').order('created_at', { ascending: false }),
      supabase.from('departments').select('*'),
      supabase.from('qr_campaigns').select('*'),
      supabase.from('criteria').select('*').order('sort_order'),
    ]);
    setRows((c.data as Candidate[]) ?? []);
    setDeps((d.data as Department[]) ?? []);
    setCamps((q.data as Campaign[]) ?? []);
    setCrit((cr.data as Criterion[]) ?? []);
    setSel(new Set());
  }
  useEffect(() => { load(); }, []);

  const depName = (id: string | null) => ml(deps.find((d) => d.id === id)?.name, lang);
  const campName = (id: string | null) => camps.find((q) => q.id === id)?.name ?? '';
  const universities = useMemo(() => [...new Set((rows ?? []).map((r) => r.university.trim()))].sort(), [rows]);

  const list = useMemo(() => {
    const s = f.q.trim().toLowerCase();
    const digits = s.replace(/\D/g, '');
    return (rows ?? []).filter((c) => {
      const d = c.created_at.slice(0, 10);
      const a = avg(c);
      return (!f.status || c.status === f.status)
        && (!f.dep || (f.dep === 'none' ? !c.assigned_department_id : c.assigned_department_id === f.dep))
        && (!f.campaign || c.campaign_id === f.campaign)
        && (!f.uni || c.university.trim() === f.uni)
        && (!f.year || String(c.study_year) === f.year)
        && (!f.from || d >= f.from) && (!f.to || d <= f.to)
        && (!f.min || (a !== null && a >= Number(f.min)))
        && (!f.intern || c.available_internship) && (!f.full || c.available_fulltime)
        && (!s || c.full_name.toLowerCase().includes(s) || c.candidate_code.toLowerCase().includes(s)
          || c.email.includes(s) || (digits.length >= 3 && c.phone.includes(digits)));
    });
  }, [rows, f]);

  const allSel = list.length > 0 && list.every((c) => sel.has(c.id));
  const toggle = (id: string) => setSel((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const chosen = list.filter((c) => sel.has(c.id));
  const target = chosen.length ? chosen : list;

  async function exportXlsx() {
    const { data } = await supabase.from('evaluation_scores').select('criterion_id, score, evaluations(candidate_id)');
    const sc = (data as unknown as ScoreRow[]) ?? [];
    const critAvg = (cid: string, crId: string) => {
      const xs = sc.filter((s) => s.evaluations?.candidate_id === cid && s.criterion_id === crId).map((s) => s.score);
      return xs.length ? Number((xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(2)) : null;
    };
    const yes = (b: boolean) => (b ? t('common.yes') : t('common.no'));
    const F = (k: string) => t(`register.fields.${k}`);
    const headers = [
      t('candidates.code'), F('full_name'), F('phone'), F('email'), F('birth_date'), F('gender'),
      F('university'), F('faculty'), F('department_name'), F('major'), F('study_year'), F('education_format'), F('graduation_year'),
      F('preferred_position'), F('interests'), F('technical_skills'), F('software_skills'), F('languages'), F('english_level'),
      F('work_experience'), F('internship_experience'), F('career_expectations'), F('linkedin'),
      F('available_internship'), F('available_fulltime'), t('candidate.campaign'), t('candidates.status'),
      t('candidates.department'), t('candidates.score'), ...crit.map((c) => ml(c.name, lang)), t('candidates.registered'),
    ];
    const out = target.map((c) => {
      const a = avg(c);
      return [
        c.candidate_code, c.full_name, c.phone, c.email, c.birth_date, c.gender ? t(`register.gender.${c.gender}`) : null,
        c.university, c.faculty, c.department_name, c.major, c.study_year,
        c.education_format ? t(`register.eduFormat.${c.education_format}`) : null, c.graduation_year,
        c.preferred_position, c.interests, c.technical_skills.join(', '), c.software_skills.join(', '), c.languages.join(', '),
        c.english_level, c.work_experience, c.internship_experience, c.career_expectations, c.linkedin_url,
        yes(c.available_internship), yes(c.available_fulltime), campName(c.campaign_id), t(`status.${c.status}`),
        depName(c.assigned_department_id), a === null ? null : Number(a.toFixed(2)),
        ...crit.map((cr) => critAvg(c.id, cr.id)), new Date(c.created_at).toLocaleDateString(lang),
      ];
    });
    await downloadExcel(`${t('candidates.fileName')}_${today()}.xlsx`, t('candidates.title'), headers, out);
  }

  function exportPdf() {
    const headers = [t('candidates.code'), t('candidates.name'), t('candidates.phone'), t('candidates.university'),
      t('candidates.major'), t('candidates.year'), t('candidates.department'), t('candidates.score'), t('candidates.status')];
    const data = target.map((c) => {
      const a = avg(c);
      return [c.candidate_code, c.full_name, c.phone, c.university, c.major, c.study_year,
        depName(c.assigned_department_id) || '—', a === null ? '—' : a.toFixed(2), t(`status.${c.status}`)];
    });
    printHtml(t('candidates.title'), `<h1>${esc(t('candidates.title'))}</h1>
      <div class="meta">${esc(today())} · ${esc(t('candidates.found', { n: target.length }))}</div>${tableHtml(headers, data)}`);
  }

  async function assign() {
    if (!bulkDep || !chosen.length) return;
    await supabase.from('candidates').update({ assigned_department_id: bulkDep === 'none' ? null : bulkDep })
      .in('id', chosen.map((c) => c.id));
    setBulkDep('');
    load();
  }

  async function removeSelected() {
    if (!chosen.length || !confirm(t('candidates.confirmDelete', { n: chosen.length }))) return;
    try {
      await removeFiles(chosen.flatMap(allFiles));
      await supabase.from('candidates').delete().in('id', chosen.map((c) => c.id));
    } catch { alert(t('common.error')); }
    load();
  }

  if (!rows) return <p className="text-slate-500">{t('common.loading')}</p>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t('candidates.title')}</h1>
        <div className="flex gap-2">
          <button className="btn-secondary" onClick={exportPdf} disabled={!target.length}><FileText size={16} /> PDF</button>
          <button className="btn-secondary" onClick={exportXlsx} disabled={!target.length}><Download size={16} /> {t('candidates.export')}</button>
        </div>
      </div>

      <div className="card space-y-3 p-4">
        <div className="flex flex-wrap gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search size={16} className="absolute left-3 top-2.5 text-slate-400" />
            <input className="input pl-9" placeholder={t('candidates.searchPlaceholder')}
                   value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
          </div>
          <select className="input w-auto" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>
            <option value="">{t('candidates.status')}: {t('common.all')}</option>
            {STATUSES.map((s) => <option key={s} value={s}>{t(`status.${s}`)}</option>)}
          </select>
          <select className="input w-auto" value={f.dep} onChange={(e) => setF({ ...f, dep: e.target.value })}>
            <option value="">{t('candidates.department')}: {t('common.all')}</option>
            <option value="none">{t('candidate.unassigned')}</option>
            {deps.map((d) => <option key={d.id} value={d.id}>{ml(d.name, lang)}</option>)}
          </select>
          <button className="btn-secondary" onClick={() => setMore(!more)}>{more ? '−' : '+'} {t('candidates.moreFilters')}</button>
        </div>
        {more && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label><span className="label">{t('candidate.campaign')}</span>
              <select className="input" value={f.campaign} onChange={(e) => setF({ ...f, campaign: e.target.value })}>
                <option value="">{t('common.all')}</option>
                {camps.map((q) => <option key={q.id} value={q.id}>{q.name}</option>)}
              </select></label>
            <label><span className="label">{t('candidates.university')}</span>
              <select className="input" value={f.uni} onChange={(e) => setF({ ...f, uni: e.target.value })}>
                <option value="">{t('common.all')}</option>
                {universities.map((u) => <option key={u} value={u}>{u}</option>)}
              </select></label>
            <label><span className="label">{t('candidates.year')}</span>
              <select className="input" value={f.year} onChange={(e) => setF({ ...f, year: e.target.value })}>
                <option value="">{t('common.all')}</option>
                {[1, 2, 3, 4, 5, 6].map((y) => <option key={y} value={y}>{t('register.year', { n: y })}</option>)}
              </select></label>
            <label><span className="label">{t('candidates.minScore')}</span>
              <select className="input" value={f.min} onChange={(e) => setF({ ...f, min: e.target.value })}>
                <option value="">{t('common.all')}</option>
                {['2', '3', '3.5', '4', '4.5'].map((v) => <option key={v} value={v}>≥ {v}</option>)}
              </select></label>
            <label><span className="label">{t('dashboard.from')}</span>
              <input type="date" className="input" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} /></label>
            <label><span className="label">{t('dashboard.to')}</span>
              <input type="date" className="input" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} /></label>
            <label className="flex items-center gap-2 text-sm sm:pt-6">
              <input type="checkbox" checked={f.intern} onChange={(e) => setF({ ...f, intern: e.target.checked })} />
              {t('register.fields.available_internship')}</label>
            <label className="flex items-center gap-2 text-sm sm:pt-6">
              <input type="checkbox" checked={f.full} onChange={(e) => setF({ ...f, full: e.target.checked })} />
              {t('register.fields.available_fulltime')}</label>
            <div><button className="btn-secondary" onClick={() => setF(EMPTY)}>{t('common.reset')}</button></div>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500">
          {t('candidates.found', { n: list.length })}
          {chosen.length > 0 && <> · <b>{t('candidates.selected', { n: chosen.length })}</b> ({t('candidates.exportSelected')})</>}
        </p>
        {chosen.length > 0 && can('super_admin', 'hr_manager') && (
          <div className="flex flex-wrap items-center gap-2">
            <select className="input w-auto" value={bulkDep} onChange={(e) => setBulkDep(e.target.value)}>
              <option value="">{t('candidate.assignDept')}…</option>
              <option value="none">{t('candidate.unassigned')}</option>
              {deps.map((d) => <option key={d.id} value={d.id}>{ml(d.name, lang)}</option>)}
            </select>
            <button className="btn-primary btn-sm" onClick={assign} disabled={!bulkDep}>{t('common.apply')}</button>
            {can('super_admin') && (
              <button className="btn-danger btn-sm" onClick={removeSelected}><Trash2 size={14} /> {t('common.delete')}</button>
            )}
          </div>
        )}
      </div>

      <div className="card overflow-x-auto p-0">
        <table className="w-full">
          <thead className="border-b border-slate-200 bg-slate-50">
            <tr>
              <th className="th w-8"><input type="checkbox" checked={allSel}
                onChange={() => setSel(allSel ? new Set() : new Set(list.map((c) => c.id)))} /></th>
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
                <tr key={c.id} className={`border-b border-slate-100 hover:bg-slate-50 ${sel.has(c.id) ? 'bg-blue-50/60' : ''}`}>
                  <td className="td"><input type="checkbox" checked={sel.has(c.id)} onChange={() => toggle(c.id)} /></td>
                  <td className="td font-mono text-xs">{c.candidate_code}</td>
                  <td className="td">
                    <Link to={`/admin/candidates/${c.id}`} className="font-medium text-brand hover:underline">{c.full_name}</Link>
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
            {!list.length && <tr><td colSpan={9} className="td py-8 text-center text-slate-500">{t('common.noData')}</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
