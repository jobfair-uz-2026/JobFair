import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Download, FileArchive, FileText, Linkedin, Pencil, Trash2 } from 'lucide-react';
import JSZip from 'jszip';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import {
  allFiles, DECISIONS, ml, STATUSES,
  type Candidate, type Criterion, type Department, type Evaluation, type Note, type Status, type Vacancy,
} from '../lib/types';
import { matchScore } from '../lib/match';
import { removeFiles } from '../lib/api';
import { downloadBlob, downloadWorkbook, today } from '../lib/excel';
import { esc, printHtml, tableHtml } from '../lib/print';
import StatusBadge from '../components/StatusBadge';
import StarRating from '../components/StarRating';
import EditCandidate from '../components/EditCandidate';

function Info({ label, value }: { label: string; value: ReactNode }) {
  if (value === null || value === undefined || value === '' || (Array.isArray(value) && !value.length)) return null;
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="whitespace-pre-line text-sm text-slate-800">{Array.isArray(value) ? value.join(', ') : value}</dd>
    </div>
  );
}

const fileName = (p: string) => p.split('/').pop() ?? p;

export default function CandidateDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const { t, i18n } = useTranslation();
  const { profile, can } = useAuth();
  const lang = i18n.language;

  const [c, setC] = useState<Candidate | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [deps, setDeps] = useState<Department[]>([]);
  const [vacs, setVacs] = useState<Vacancy[]>([]);
  const [crit, setCrit] = useState<Criterion[]>([]);
  const [evals, setEvals] = useState<Evaluation[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [campaignName, setCampaignName] = useState('');
  const [editing, setEditing] = useState(false);

  const [scores, setScores] = useState<Record<string, number>>({});
  const [vacancyId, setVacancyId] = useState('');
  const [decision, setDecision] = useState<Status | ''>('');
  const [comment, setComment] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [noteBody, setNoteBody] = useState('');
  const [noteDate, setNoteDate] = useState('');

  const isSA = can('super_admin');
  const canManage = can('super_admin', 'hr_manager');
  const canEvaluate = can('super_admin', 'hr_manager', 'dept_rep');
  const active = crit.filter((x) => x.is_active);
  const critName = (cid: string) => ml(crit.find((x) => x.id === cid)?.name, lang);

  async function load() {
    const { data } = await supabase.from('candidates').select('*').eq('id', id).maybeSingle();
    if (!data) { setNotFound(true); return; }
    const cand = data as Candidate;
    setC(cand);
    const [d, v, cr, e, n] = await Promise.all([
      supabase.from('departments').select('*'),
      supabase.from('vacancies').select('*'),
      supabase.from('criteria').select('*').order('sort_order'),
      supabase.from('evaluations').select('*, profiles(full_name), evaluation_scores(criterion_id, score)')
        .eq('candidate_id', id).order('interviewed_at', { ascending: false }),
      supabase.from('candidate_notes').select('*, profiles(full_name)').eq('candidate_id', id).order('created_at', { ascending: false }),
    ]);
    setDeps((d.data as Department[]) ?? []);
    setVacs((v.data as Vacancy[]) ?? []);
    setCrit((cr.data as Criterion[]) ?? []);
    setEvals((e.data as Evaluation[]) ?? []);
    setNotes((n.data as Note[]) ?? []);
    if (cand.campaign_id) {
      const { data: q } = await supabase.from('qr_campaigns').select('name').eq('id', cand.campaign_id).maybeSingle();
      setCampaignName((q as { name: string } | null)?.name ?? '');
    }
  }
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [id]);

  async function updateCandidate(patch: Partial<Candidate>) {
    const { error } = await supabase.from('candidates').update(patch).eq('id', id);
    if (!error) setC((p) => (p ? { ...p, ...patch } : p));
  }

  async function saveEvaluation() {
    setMsg(null);
    if (!active.length || active.some((k) => !scores[k.id]) || !decision) {
      setMsg({ ok: false, text: t('candidate.rateAll') }); return;
    }
    setBusy(true);
    const { error } = await supabase.rpc('save_evaluation', {
      p: { candidate_id: id, vacancy_id: vacancyId, decision, comment,
        scores: Object.fromEntries(active.map((k) => [k.id, scores[k.id]])) },
    });
    setBusy(false);
    if (error) { setMsg({ ok: false, text: t('common.error') }); return; }
    setMsg({ ok: true, text: t('common.saved') });
    setScores({}); setVacancyId(''); setDecision(''); setComment('');
    load();
  }

  async function deleteEvaluation(eid: string) {
    if (!confirm(t('common.confirmDelete'))) return;
    await supabase.from('evaluations').delete().eq('id', eid);
    load();
  }

  async function addNote() {
    if (!noteBody.trim()) return;
    const { error } = await supabase.from('candidate_notes').insert({
      candidate_id: id, author_id: profile!.id, body: noteBody.trim(), follow_up_at: noteDate || null,
    });
    if (!error) { setNoteBody(''); setNoteDate(''); load(); }
  }

  async function deleteNote(nid: string) {
    if (!confirm(t('common.confirmDelete'))) return;
    await supabase.from('candidate_notes').delete().eq('id', nid);
    load();
  }

  async function openFile(path: string, download = false) {
    const { data } = await supabase.storage.from('candidate-docs').createSignedUrl(path, 300, download ? { download: fileName(path) } : undefined);
    if (data?.signedUrl) window.open(data.signedUrl, '_blank', 'noopener');
  }

  async function deleteCv() {
    if (!c?.cv_path || !confirm(t('candidate.confirmDeleteCv'))) return;
    try { await removeFiles([c.cv_path]); } catch { /* fayl allaqachon yo'q bo'lishi mumkin */ }
    updateCandidate({ cv_path: null });
  }

  async function deleteCandidate() {
    if (!c || !confirm(t('candidate.confirmDeleteCandidate', { name: c.full_name }))) return;
    try { await removeFiles(allFiles(c)); } catch { /* davom etamiz */ }
    const { error } = await supabase.from('candidates').delete().eq('id', c.id);
    if (error) { alert(t('common.error')); return; }
    nav('/admin/candidates');
  }

  async function downloadZip() {
    if (!c) return;
    const zip = new JSZip();
    const files = allFiles(c);
    for (const [i, p] of files.entries()) {
      const { data } = await supabase.storage.from('candidate-docs').download(p);
      if (data) zip.file(`${i === 0 && c.cv_path === p ? 'CV' : `${t('candidate.certificate')}_${i}`}_${fileName(p)}`, data);
    }
    downloadBlob(await zip.generateAsync({ type: 'blob' }), `${c.candidate_code}_${t('candidate.documents')}.zip`);
  }

  function evalRows(e: Evaluation) {
    return (e.evaluation_scores ?? [])
      .slice().sort((a, b) => (crit.find((x) => x.id === a.criterion_id)?.sort_order ?? 0) - (crit.find((x) => x.id === b.criterion_id)?.sort_order ?? 0))
      .map((s) => [critName(s.criterion_id), s.score] as (string | number)[]);
  }

  function exportCardPdf(onlyEval = false) {
    if (!c) return;
    const yes = (b: boolean) => (b ? t('common.yes') : t('common.no'));
    const dl = (pairs: [string, unknown][]) => `<dl>${pairs.filter(([, v]) => v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && !v.length))
      .map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(Array.isArray(v) ? v.join(', ') : v)}</dd>`).join('')}</dl>`;
    const F = (k: string) => t(`register.fields.${k}`);
    const head = `<h1>${esc(c.full_name)}</h1><div class="meta">${esc(c.candidate_code)} · ${esc(t(`status.${c.status}`))} · ${esc(today())}</div>`;
    const evalHtml = evals.map((e) => `<h3>${esc(e.profiles?.full_name ?? '—')} · ${esc(new Date(e.interviewed_at).toLocaleDateString(lang))} · ${esc(t(`status.${e.decision}`))} · ${esc(t('candidate.average'))}: ${Number(e.average_score ?? 0).toFixed(2)}</h3>
      ${tableHtml([t('criteria.name'), t('candidates.score')], evalRows(e))}
      ${e.vacancy_id ? `<p>${esc(t('candidate.vacancy'))}: ${esc(ml(vacs.find((v) => v.id === e.vacancy_id)?.title, lang))}</p>` : ''}
      ${e.comment ? `<p>${esc(e.comment)}</p>` : ''}`).join('') || `<p>${esc(t('common.noData'))}</p>`;
    const body = onlyEval ? `${head}<h2>${esc(t('candidate.history'))}</h2>${evalHtml}` : `${head}
      <h2>${esc(t('candidate.personal'))}</h2>${dl([[F('phone'), c.phone], [F('email'), c.email], [F('birth_date'), c.birth_date],
        [F('gender'), c.gender ? t(`register.gender.${c.gender}`) : null], [t('candidate.campaign'), campaignName],
        [t('candidates.department'), ml(deps.find((d) => d.id === c.assigned_department_id)?.name, lang)],
        [F('available_internship'), yes(c.available_internship)], [F('available_fulltime'), yes(c.available_fulltime)],
        [t('candidate.registeredAt'), new Date(c.created_at).toLocaleDateString(lang)]])}
      <h2>${esc(t('candidate.education'))}</h2>${dl([[F('university'), c.university], [F('faculty'), c.faculty], [F('department_name'), c.department_name],
        [F('major'), c.major], [F('study_year'), c.study_year], [F('education_format'), c.education_format ? t(`register.eduFormat.${c.education_format}`) : null],
        [F('graduation_year'), c.graduation_year]])}
      <h2>${esc(t('candidate.professional'))}</h2>${dl([[F('preferred_position'), c.preferred_position], [F('english_level'), c.english_level],
        [F('technical_skills'), c.technical_skills], [F('software_skills'), c.software_skills], [F('languages'), c.languages],
        [F('interests'), c.interests], [F('work_experience'), c.work_experience], [F('internship_experience'), c.internship_experience],
        [F('career_expectations'), c.career_expectations], [F('linkedin'), c.linkedin_url]])}
      <h2>${esc(t('candidate.history'))}</h2>${evalHtml}
      <h2>${esc(t('candidate.notes'))}</h2>${notes.length ? tableHtml([t('common.date'), t('candidate.evaluator'), t('candidate.notes'), t('candidate.followUp')],
        notes.map((n) => [new Date(n.created_at).toLocaleDateString(lang), n.profiles?.full_name ?? '—', n.body, n.follow_up_at ?? ''])) : `<p>${esc(t('common.noData'))}</p>`}`;
    printHtml(`${c.candidate_code} ${c.full_name}`, body);
  }

  async function exportEvalXlsx() {
    if (!c) return;
    const headers = [t('common.date'), t('candidate.evaluator'), t('candidate.decision'), t('candidate.vacancy'),
      ...crit.map((x) => ml(x.name, lang)), t('candidate.average'), t('candidate.comment')];
    const rows = evals.map((e) => [
      new Date(e.interviewed_at).toLocaleDateString(lang), e.profiles?.full_name ?? '—', t(`status.${e.decision}`),
      ml(vacs.find((v) => v.id === e.vacancy_id)?.title, lang),
      ...crit.map((x) => e.evaluation_scores?.find((s) => s.criterion_id === x.id)?.score ?? null),
      e.average_score === null ? null : Number(e.average_score), e.comment,
    ]);
    await downloadWorkbook(`${c.candidate_code}_${t('candidate.evalFile')}.xlsx`, [{ name: c.full_name, headers, rows }]);
  }

  if (notFound) return <p>{t('notFound')}</p>;
  if (!c) return <p className="text-slate-500">{t('common.loading')}</p>;

  const filled = active.filter((k) => scores[k.id]);
  const liveAvg = filled.length ? filled.reduce((s, k) => s + scores[k.id], 0) / filled.length : 0;
  const matches = vacs.filter((v) => v.is_active).map((v) => ({ v, s: matchScore(c, v) })).filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s).slice(0, 3);
  const fmtDate = (s: string) => new Date(s).toLocaleDateString(lang);
  const files = allFiles(c);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link to="/admin/candidates" className="inline-flex items-center gap-1 text-sm text-brand hover:underline">
          <ArrowLeft size={16} /> {t('candidate.back')}
        </Link>
        <div className="flex flex-wrap gap-2">
          <button className="btn-secondary btn-sm" onClick={() => exportCardPdf()}><FileText size={14} /> {t('candidate.cardPdf')}</button>
          <button className="btn-secondary btn-sm" onClick={() => exportCardPdf(true)} disabled={!evals.length}><FileText size={14} /> {t('candidate.evalPdf')}</button>
          <button className="btn-secondary btn-sm" onClick={exportEvalXlsx} disabled={!evals.length}><Download size={14} /> {t('candidate.evalExcel')}</button>
          {isSA && <button className="btn-secondary btn-sm" onClick={() => setEditing(true)}><Pencil size={14} /> {t('common.edit')}</button>}
          {isSA && <button className="btn-danger btn-sm" onClick={deleteCandidate}><Trash2 size={14} /> {t('common.delete')}</button>}
        </div>
      </div>

      <div className="card flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="font-mono text-sm text-slate-500">{c.candidate_code}</div>
          <h1 className="text-2xl font-bold">{c.full_name}</h1>
          <div className="mt-1 text-sm text-slate-600">{c.phone} · {c.email}</div>
          <div className="mt-2"><StatusBadge status={c.status} /></div>
        </div>
        {canManage && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              <span className="label">{t('candidate.assignDept')}</span>
              <select className="input" value={c.assigned_department_id ?? ''}
                      onChange={(e) => updateCandidate({ assigned_department_id: e.target.value || null })}>
                <option value="">{t('candidate.unassigned')}</option>
                {deps.map((d) => <option key={d.id} value={d.id}>{ml(d.name, lang)}</option>)}
              </select>
            </label>
            <label>
              <span className="label">{t('candidates.status')}</span>
              <select className="input" value={c.status} onChange={(e) => updateCandidate({ status: e.target.value as Status })}>
                {STATUSES.map((s) => <option key={s} value={s}>{t(`status.${s}`)}</option>)}
              </select>
            </label>
          </div>
        )}
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-1">
          <div className="card">
            <h2 className="mb-3 font-semibold">{t('candidate.personal')}</h2>
            <dl className="space-y-2">
              <Info label={t('register.fields.birth_date')} value={c.birth_date ? fmtDate(c.birth_date) : null} />
              <Info label={t('register.fields.gender')} value={c.gender ? t(`register.gender.${c.gender}`) : null} />
              <Info label={t('candidate.campaign')} value={campaignName} />
              <Info label={t('candidate.registeredAt')} value={fmtDate(c.created_at)} />
              <Info label={t('candidate.availability')} value={[
                c.available_internship ? t('candidate.internship') : '', c.available_fulltime ? t('candidate.fulltime') : '',
              ].filter(Boolean)} />
            </dl>
          </div>
          <div className="card">
            <h2 className="mb-3 font-semibold">{t('candidate.education')}</h2>
            <dl className="space-y-2">
              <Info label={t('register.fields.university')} value={c.university} />
              <Info label={t('register.fields.faculty')} value={c.faculty} />
              <Info label={t('register.fields.department_name')} value={c.department_name} />
              <Info label={t('register.fields.major')} value={c.major} />
              <Info label={t('register.fields.study_year')} value={c.study_year ? t('register.year', { n: c.study_year }) : null} />
              <Info label={t('register.fields.education_format')} value={c.education_format ? t(`register.eduFormat.${c.education_format}`) : null} />
              <Info label={t('register.fields.graduation_year')} value={c.graduation_year} />
            </dl>
          </div>
          <div className="card">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold">{t('candidate.documents')}</h2>
              {files.length > 1 && <button className="btn-secondary btn-sm" onClick={downloadZip}><FileArchive size={14} /> ZIP</button>}
            </div>
            <div className="space-y-2">
              {c.cv_path ? (
                <div className="flex gap-2">
                  <button className="btn-secondary flex-1" onClick={() => openFile(c.cv_path!)}><FileText size={16} /> {t('candidate.openCv')}</button>
                  <button className="btn-secondary px-2.5" title={t('common.download')} onClick={() => openFile(c.cv_path!, true)}><Download size={16} /></button>
                  {isSA && <button className="btn-danger px-2.5" title={t('candidate.deleteCv')} onClick={deleteCv}><Trash2 size={16} /></button>}
                </div>
              ) : <p className="text-sm text-slate-500">{t('candidate.noCv')}</p>}
              {c.certificate_paths.map((p, i) => (
                <div key={p} className="flex gap-2">
                  <button className="btn-secondary flex-1" onClick={() => openFile(p)}><FileText size={16} /> {t('candidate.certificate')} {i + 1}</button>
                  <button className="btn-secondary px-2.5" title={t('common.download')} onClick={() => openFile(p, true)}><Download size={16} /></button>
                </div>
              ))}
              {c.linkedin_url && (
                <a className="btn-secondary w-full" href={c.linkedin_url} target="_blank" rel="noreferrer"><Linkedin size={16} /> LinkedIn</a>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-5 lg:col-span-2">
          <div className="card">
            <h2 className="mb-3 font-semibold">{t('candidate.professional')}</h2>
            <dl className="grid gap-3 sm:grid-cols-2">
              <Info label={t('register.fields.preferred_position')} value={c.preferred_position} />
              <Info label={t('register.fields.english_level')} value={c.english_level ? t(`register.english.${c.english_level}`) : null} />
              <Info label={t('register.fields.technical_skills')} value={c.technical_skills} />
              <Info label={t('register.fields.software_skills')} value={c.software_skills} />
              <Info label={t('register.fields.languages')} value={c.languages} />
              <Info label={t('register.fields.interests')} value={c.interests} />
              <Info label={t('register.fields.work_experience')} value={c.work_experience} />
              <Info label={t('register.fields.internship_experience')} value={c.internship_experience} />
              <Info label={t('register.fields.career_expectations')} value={c.career_expectations} />
            </dl>
          </div>

          <div className="card">
            <h2 className="mb-3 font-semibold">{t('candidate.matches')}</h2>
            {matches.length ? (
              <ul className="space-y-2">
                {matches.map(({ v, s }) => (
                  <li key={v.id} className="flex items-center gap-3">
                    <span className="w-48 truncate text-sm">{ml(v.title, lang)}</span>
                    <div className="h-2 flex-1 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-blue-600" style={{ width: `${s}%` }} /></div>
                    <span className="w-10 text-right text-sm font-semibold">{s}%</span>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-slate-500">{t('candidate.noMatches')}</p>}
          </div>

          <div className="card">
            <h2 className="mb-4 font-semibold">{t('candidate.evaluation')}</h2>
            {!canEvaluate ? <p className="text-sm text-slate-500">{t('candidate.readOnly')}</p>
              : !active.length ? <p className="text-sm text-slate-500">{t('criteria.none')}</p> : (
              <div className="space-y-4">
                <div className="divide-y divide-slate-100">
                  {active.map((k) => (
                    <div key={k.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <span className="text-sm">{ml(k.name, lang)}</span>
                      <div className="flex items-center gap-3">
                        <StarRating value={scores[k.id] ?? 0} onChange={(v) => setScores((p) => ({ ...p, [k.id]: v }))} />
                        <span className="w-8 text-right text-sm text-slate-500">{scores[k.id] || '–'}/5</span>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between rounded-lg bg-slate-50 px-4 py-3">
                  <span className="text-sm text-slate-600">{t('candidate.average')}</span>
                  <span className="text-2xl font-bold text-brand">{liveAvg.toFixed(2)} <span className="text-sm font-normal text-slate-500">/ 5</span></span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label>
                    <span className="label">{t('candidate.vacancy')}</span>
                    <select className="input" value={vacancyId} onChange={(e) => setVacancyId(e.target.value)}>
                      <option value="">—</option>
                      {vacs.filter((v) => v.is_active).map((v) => <option key={v.id} value={v.id}>{ml(v.title, lang)}</option>)}
                    </select>
                  </label>
                  <fieldset>
                    <legend className="label">{t('candidate.decision')}</legend>
                    <div className="space-y-1">
                      {DECISIONS.map((d) => (
                        <label key={d} className="flex items-center gap-2 text-sm">
                          <input type="radio" name="decision" checked={decision === d} onChange={() => setDecision(d)} />
                          {t(`status.${d}`)}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                </div>
                <label className="block">
                  <span className="label">{t('candidate.comment')}</span>
                  <textarea className="input min-h-[90px]" placeholder={t('candidate.commentPlaceholder')}
                            value={comment} onChange={(e) => setComment(e.target.value)} />
                </label>
                {msg && <div className={`rounded-lg px-3 py-2 text-sm ${msg.ok ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-700'}`}>{msg.text}</div>}
                <button className="btn-primary w-full" onClick={saveEvaluation} disabled={busy}>{t('candidate.submit')}</button>
              </div>
            )}

            {evals.length > 0 && (
              <div className="mt-6">
                <h3 className="mb-2 text-sm font-semibold">{t('candidate.history')}</h3>
                <div className="space-y-3">
                  {evals.map((e) => (
                    <div key={e.id} className="rounded-lg border border-slate-200 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-sm">
                          <span className="font-medium">{e.profiles?.full_name || '—'}</span>
                          <span className="text-slate-500"> · {fmtDate(e.interviewed_at)}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <StatusBadge status={e.decision} />
                          <span className="font-bold text-brand">{Number(e.average_score ?? 0).toFixed(2)}</span>
                          {isSA && <button className="text-red-600 hover:text-red-800" title={t('common.delete')} onClick={() => deleteEvaluation(e.id)}><Trash2 size={14} /></button>}
                        </div>
                      </div>
                      {e.vacancy_id && <div className="mt-1 text-xs text-slate-500">{ml(vacs.find((v) => v.id === e.vacancy_id)?.title, lang)}</div>}
                      <div className="mt-2 grid gap-1 sm:grid-cols-2">
                        {(e.evaluation_scores ?? []).map((s) => (
                          <div key={s.criterion_id} className="flex items-center justify-between gap-2 text-xs text-slate-600">
                            <span className="truncate">{critName(s.criterion_id)}</span>
                            <StarRating value={s.score} size={12} />
                          </div>
                        ))}
                      </div>
                      {e.comment && <p className="mt-2 whitespace-pre-line text-sm">{e.comment}</p>}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="card">
            <h2 className="mb-3 font-semibold">{t('candidate.notes')}</h2>
            {canEvaluate && (
              <div className="mb-4 flex flex-wrap gap-2">
                <input className="input min-w-[200px] flex-1" placeholder={t('candidate.notePlaceholder')}
                       value={noteBody} onChange={(e) => setNoteBody(e.target.value)} />
                <input className="input w-auto" type="date" title={t('candidate.followUp')}
                       value={noteDate} onChange={(e) => setNoteDate(e.target.value)} />
                <button className="btn-primary" onClick={addNote}>{t('candidate.addNote')}</button>
              </div>
            )}
            <ul className="space-y-2">
              {notes.map((n) => (
                <li key={n.id} className="flex items-start justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm">
                  <div>
                    <div>{n.body}</div>
                    <div className="mt-1 text-xs text-slate-500">
                      {n.profiles?.full_name || '—'} · {fmtDate(n.created_at)}
                      {n.follow_up_at && <> · {t('candidate.followUp')}: <b>{fmtDate(n.follow_up_at)}</b></>}
                    </div>
                  </div>
                  {isSA && <button className="text-red-600 hover:text-red-800" title={t('common.delete')} onClick={() => deleteNote(n.id)}><Trash2 size={14} /></button>}
                </li>
              ))}
              {!notes.length && <li className="text-sm text-slate-500">{t('common.noData')}</li>}
            </ul>
          </div>
        </div>
      </div>

      {editing && <EditCandidate c={c} onClose={() => setEditing(false)} onSaved={(nc) => setC(nc)} />}
    </div>
  );
}
