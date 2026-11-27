import { useEffect, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, FileText, Linkedin } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import {
  CRITERIA, DECISIONS, ml, STATUSES,
  type Candidate, type Criterion, type Department, type Evaluation, type Note, type Status, type Vacancy,
} from '../lib/types';
import { matchScore } from '../lib/match';
import StatusBadge from '../components/StatusBadge';
import StarRating from '../components/StarRating';

const EMPTY_SCORES = Object.fromEntries(CRITERIA.map((c) => [c, 0])) as Record<Criterion, number>;

function Info({ label, value }: { label: string; value: ReactNode }) {
  if (value === null || value === undefined || value === '' || (Array.isArray(value) && !value.length)) return null;
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="whitespace-pre-line text-sm text-slate-800">{Array.isArray(value) ? value.join(', ') : value}</dd>
    </div>
  );
}

export default function CandidateDetail() {
  const { id } = useParams();
  const { t, i18n } = useTranslation();
  const { profile, can } = useAuth();
  const lang = i18n.language;

  const [c, setC] = useState<Candidate | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [deps, setDeps] = useState<Department[]>([]);
  const [vacs, setVacs] = useState<Vacancy[]>([]);
  const [evals, setEvals] = useState<Evaluation[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [campaignName, setCampaignName] = useState('');

  const [scores, setScores] = useState(EMPTY_SCORES);
  const [vacancyId, setVacancyId] = useState('');
  const [decision, setDecision] = useState<Status | ''>('');
  const [comment, setComment] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const [noteBody, setNoteBody] = useState('');
  const [noteDate, setNoteDate] = useState('');

  const canManage = can('super_admin', 'hr_manager');
  const canEvaluate = can('super_admin', 'hr_manager', 'dept_rep');

  async function load() {
    const { data } = await supabase.from('candidates').select('*').eq('id', id).maybeSingle();
    if (!data) { setNotFound(true); return; }
    const cand = data as Candidate;
    setC(cand);
    const [d, v, e, n] = await Promise.all([
      supabase.from('departments').select('*'),
      supabase.from('vacancies').select('*').eq('is_active', true),
      supabase.from('evaluations').select('*, profiles(full_name)').eq('candidate_id', id).order('interviewed_at', { ascending: false }),
      supabase.from('candidate_notes').select('*, profiles(full_name)').eq('candidate_id', id).order('created_at', { ascending: false }),
    ]);
    setDeps((d.data as Department[]) ?? []);
    setVacs((v.data as Vacancy[]) ?? []);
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
    if (CRITERIA.some((k) => !scores[k]) || !decision) {
      setMsg({ ok: false, text: t('candidate.rateAll') });
      return;
    }
    setBusy(true);
    const row: Record<string, unknown> = {
      candidate_id: id, evaluator_id: profile!.id, vacancy_id: vacancyId || null,
      decision, comment: comment.trim() || null,
    };
    CRITERIA.forEach((k) => { row[`score_${k}`] = scores[k]; });
    const { error } = await supabase.from('evaluations').insert(row);
    setBusy(false);
    if (error) { setMsg({ ok: false, text: t('common.error') }); return; }
    setMsg({ ok: true, text: t('common.saved') });
    setScores(EMPTY_SCORES); setVacancyId(''); setDecision(''); setComment('');
    load();
  }

  async function addNote() {
    if (!noteBody.trim()) return;
    const { error } = await supabase.from('candidate_notes').insert({
      candidate_id: id, author_id: profile!.id, body: noteBody.trim(), follow_up_at: noteDate || null,
    });
    if (!error) { setNoteBody(''); setNoteDate(''); load(); }
  }

  async function openFile(path: string) {
    const { data } = await supabase.storage.from('candidate-docs').createSignedUrl(path, 300);
    if (data?.signedUrl) window.open(data.signedUrl, '_blank', 'noopener');
  }

  if (notFound) return <p>{t('notFound')}</p>;
  if (!c) return <p className="text-slate-500">{t('common.loading')}</p>;

  const filled = CRITERIA.filter((k) => scores[k]);
  const liveAvg = filled.length ? filled.reduce((s, k) => s + scores[k], 0) / filled.length : 0;
  const matches = vacs.map((v) => ({ v, s: matchScore(c, v) })).filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s).slice(0, 3);
  const fmtDate = (s: string) => new Date(s).toLocaleDateString(lang);

  return (
    <div className="space-y-5">
      <Link to="/admin/candidates" className="inline-flex items-center gap-1 text-sm text-blue-700 hover:underline">
        <ArrowLeft size={16} /> {t('candidate.back')}
      </Link>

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
              <select className="input" value={c.status}
                      onChange={(e) => updateCandidate({ status: e.target.value as Status })}>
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
                c.available_internship ? t('candidate.internship') : '',
                c.available_fulltime ? t('candidate.fulltime') : '',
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
            <h2 className="mb-3 font-semibold">{t('candidate.documents')}</h2>
            <div className="space-y-2">
              {c.cv_path ? (
                <button className="btn-secondary w-full" onClick={() => openFile(c.cv_path!)}>
                  <FileText size={16} /> {t('candidate.openCv')}
                </button>
              ) : <p className="text-sm text-slate-500">{t('candidate.noCv')}</p>}
              {c.certificate_paths.map((p, i) => (
                <button key={p} className="btn-secondary w-full" onClick={() => openFile(p)}>
                  <FileText size={16} /> {t('candidate.certificate')} {i + 1}
                </button>
              ))}
              {c.linkedin_url && (
                <a className="btn-secondary w-full" href={c.linkedin_url} target="_blank" rel="noreferrer">
                  <Linkedin size={16} /> LinkedIn
                </a>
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
                    <div className="h-2 flex-1 rounded-full bg-slate-100">
                      <div className="h-2 rounded-full bg-blue-600" style={{ width: `${s}%` }} />
                    </div>
                    <span className="w-10 text-right text-sm font-semibold">{s}%</span>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-slate-500">{t('candidate.noMatches')}</p>}
          </div>

          <div className="card">
            <h2 className="mb-4 font-semibold">{t('candidate.evaluation')}</h2>
            {canEvaluate ? (
              <div className="space-y-4">
                <div className="divide-y divide-slate-100">
                  {CRITERIA.map((k) => (
                    <div key={k} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <span className="text-sm">{t(`candidate.criteria.${k}`)}</span>
                      <div className="flex items-center gap-3">
                        <StarRating value={scores[k]} onChange={(v) => setScores((p) => ({ ...p, [k]: v }))} />
                        <span className="w-8 text-right text-sm text-slate-500">{scores[k] || '–'}/5</span>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between rounded-lg bg-slate-50 px-4 py-3">
                  <span className="text-sm text-slate-600">{t('candidate.average')}</span>
                  <span className="text-2xl font-bold text-blue-800">{liveAvg.toFixed(2)} <span className="text-sm font-normal text-slate-500">/ 5</span></span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label>
                    <span className="label">{t('candidate.vacancy')}</span>
                    <select className="input" value={vacancyId} onChange={(e) => setVacancyId(e.target.value)}>
                      <option value="">—</option>
                      {vacs.map((v) => <option key={v.id} value={v.id}>{ml(v.title, lang)}</option>)}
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
            ) : <p className="text-sm text-slate-500">{t('candidate.readOnly')}</p>}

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
                          <span className="font-bold text-blue-800">{Number(e.average_score).toFixed(2)}</span>
                        </div>
                      </div>
                      {e.vacancy_id && <div className="mt-1 text-xs text-slate-500">{ml(vacs.find((v) => v.id === e.vacancy_id)?.title, lang)}</div>}
                      <div className="mt-2 grid gap-1 sm:grid-cols-2">
                        {CRITERIA.map((k) => (
                          <div key={k} className="flex items-center justify-between gap-2 text-xs text-slate-600">
                            <span className="truncate">{t(`candidate.criteria.${k}`)}</span>
                            <StarRating value={e[`score_${k}` as keyof Evaluation] as number} size={12} />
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
                <li key={n.id} className="rounded-lg bg-slate-50 px-3 py-2 text-sm">
                  <div>{n.body}</div>
                  <div className="mt-1 text-xs text-slate-500">
                    {n.profiles?.full_name || '—'} · {fmtDate(n.created_at)}
                    {n.follow_up_at && <> · {t('candidate.followUp')}: <b>{fmtDate(n.follow_up_at)}</b></>}
                  </div>
                </li>
              ))}
              {!notes.length && <li className="text-sm text-slate-500">{t('common.noData')}</li>}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
