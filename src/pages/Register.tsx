import { useState, type FormEvent, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CheckCircle2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { isEmail, normalizePhone, splitList } from '../lib/phone';
import PublicShell, { Announcement } from '../components/PublicShell';
import { textStyle, useSettings } from '../lib/settings';
import Field from '../components/Field';

const CV_EXT = ['pdf', 'doc', 'docx'];
const CERT_EXT = ['pdf', 'jpg', 'jpeg', 'png'];
const MAX = 10 * 1024 * 1024;
const ext = (f: File) => f.name.split('.').pop()?.toLowerCase() ?? '';

const EMPTY = {
  full_name: '', phone: '', email: '', birth_date: '', gender: '',
  university: '', faculty: '', department_name: '', major: '', study_year: '',
  education_format: '', graduation_year: '',
  preferred_position: '', interests: '', technical_skills: '', software_skills: '',
  languages: '', english_level: '', work_experience: '', internship_experience: '',
  career_expectations: '', linkedin_url: '',
  available_internship: false, available_fulltime: false, consent_given: false,
};
type Form = typeof EMPTY;
type TextKey = { [K in keyof Form]: Form[K] extends string ? K : never }[keyof Form];

async function upload(file: File): Promise<string> {
  const path = `incoming/${crypto.randomUUID()}.${ext(file)}`;
  const { error } = await supabase.storage.from('candidate-docs').upload(path, file, {
    contentType: file.type || undefined, upsert: false,
  });
  if (error) throw new Error('upload');
  return path;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card">
      <h2 className="mb-4 text-base font-semibold text-blue-800">{title}</h2>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}

export default function Register({ embedded = false }: { embedded?: boolean }) {
  const { t } = useTranslation();
  const { design } = useSettings();
  const [params] = useSearchParams();
  const campaign = params.get('c') ?? '';
  const [f, setF] = useState<Form>(EMPTY);
  const [cv, setCv] = useState<File | null>(null);
  const [certs, setCerts] = useState<File[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [fileKey, setFileKey] = useState(0);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((p) => ({ ...p, [k]: v }));
  const text = (k: TextKey, opts: { required?: boolean; type?: string; ph?: boolean; span?: boolean; hint?: string } = {}) => (
    <Field label={t(`register.fields.${k === 'linkedin_url' ? 'linkedin' : k}`)} required={opts.required}
           error={errors[k]} hint={opts.hint} className={opts.span ? 'sm:col-span-2' : ''}>
      <input
        className="input" type={opts.type ?? 'text'} value={f[k]}
        placeholder={opts.ph ? t(`register.placeholders.${k === 'linkedin_url' ? 'linkedin' : k}`) : undefined}
        onChange={(e) => set(k, e.target.value)}
      />
    </Field>
  );
  const area = (k: TextKey) => (
    <Field label={t(`register.fields.${k}`)} className="sm:col-span-2">
      <textarea className="input min-h-[72px]" value={f[k]} onChange={(e) => set(k, e.target.value)} />
    </Field>
  );
  const select = (k: TextKey, options: [string, string][], required = false) => (
    <Field label={t(`register.fields.${k}`)} required={required} error={errors[k]}>
      <select className="input" value={f[k]} onChange={(e) => set(k, e.target.value)}>
        <option value="">{t('register.select')}</option>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </Field>
  );

  function validate() {
    const e: Record<string, string> = {};
    const req = t('register.errors.required');
    (['full_name', 'phone', 'email', 'birth_date', 'gender', 'university', 'faculty', 'department_name',
      'major', 'study_year', 'education_format', 'graduation_year'] as const).forEach((k) => {
      if (!String(f[k]).trim()) e[k] = req;
    });
    if (f.full_name.trim() && f.full_name.trim().length < 3) e.full_name = req;
    if (f.phone && !normalizePhone(f.phone)) e.phone = t('register.errors.phone');
    if (f.email && !isEmail(f.email)) e.email = t('register.errors.email');
    if (f.linkedin_url && !/^https?:\/\/\S+$/.test(f.linkedin_url)) e.linkedin_url = t('register.errors.url');
    if (cv && design.cvEnabled) {
      if (!CV_EXT.includes(ext(cv))) e.cv = t('register.errors.fileType');
      else if (cv.size > MAX) e.cv = t('register.errors.fileSize');
    }
    if (certs.some((c) => !CERT_EXT.includes(ext(c)))) e.certs = t('register.errors.certType');
    else if (certs.some((c) => c.size > MAX)) e.certs = t('register.errors.fileSize');
    if (!f.consent_given) e.consent_given = t('register.errors.consent');
    return e;
  }

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    setFormError('');
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) { setFormError(t('register.errors.fix')); return; }

    setBusy(true);
    try {
      const cv_path = cv && design.cvEnabled ? await upload(cv) : null;
      const certificate_paths = await Promise.all(certs.map(upload));
      const { data, error } = await supabase.rpc('register_candidate', {
        p: {
          ...f,
          phone: normalizePhone(f.phone),
          email: f.email.trim().toLowerCase(),
          technical_skills: splitList(f.technical_skills),
          software_skills: splitList(f.software_skills),
          languages: splitList(f.languages),
          cv_path, certificate_paths,
          campaign_code: campaign,
          preferred_language: localStorage.getItem('lang') ?? 'uz',
        },
      });
      if (error) {
        const code = ['DUPLICATE_PHONE', 'DUPLICATE_EMAIL', 'INVALID_CAMPAIGN', 'CAMPAIGN_CLOSED', 'CONSENT_REQUIRED']
          .find((c) => error.message.includes(c));
        setFormError(t(`register.errors.${code ?? 'generic'}`));
        return;
      }
      setDone(data as string);
      window.scrollTo({ top: 0 });
    } catch (err) {
      setFormError(t(`register.errors.${(err as Error).message === 'upload' ? 'upload' : 'generic'}`));
    } finally {
      setBusy(false);
    }
  }

  function again() {
    setF(EMPTY); setCv(null); setCerts([]); setErrors({}); setFormError(''); setDone(null);
    setFileKey((k) => k + 1);
  }

  const year = new Date().getFullYear();

  const content = (
      <>
        {done ? (
          <div className="card mt-6 text-center">
            <CheckCircle2 className="mx-auto mb-3 text-green-600" size={56} />
            <h1 className="text-2xl font-bold">{t('register.successTitle')}</h1>
            <p className="mt-2 text-slate-600">{t('register.successText')}</p>
            <div className="mx-auto mt-6 inline-block rounded-xl bg-blue-50 px-8 py-4">
              <div className="text-sm text-slate-600">{t('register.yourId')}</div>
              <div className="text-3xl font-bold tracking-wider text-blue-800">{done}</div>
            </div>
            <div className="mt-6">
              <button className="btn-secondary" onClick={again}>{t('register.again')}</button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} noValidate className="space-y-5">
            <div className="py-4">
              <h1 style={textStyle(design.title, true)}>{t('register.title')}</h1>
              <p className="mt-2 text-slate-600" style={{ textAlign: design.title.align ?? 'center' }}>{t('register.subtitle')}</p>
            </div>

            <Section title={t('register.sections.personal')}>
              {text('full_name', { required: true, ph: true, span: true })}
              {text('phone', { required: true, type: 'tel', ph: true })}
              {text('email', { required: true, type: 'email', ph: true })}
              {text('birth_date', { type: 'date', required: true })}
              {select('gender', [['male', t('register.gender.male')], ['female', t('register.gender.female')]], true)}
            </Section>

            <Section title={t('register.sections.education')}>
              {text('university', { required: true, span: true })}
              {text('faculty', { required: true })}
              {text('department_name', { required: true })}
              {text('major', { required: true })}
              {select('study_year', [1, 2, 3, 4, 5, 6].map((n) => [String(n), t('register.year', { n })]), true)}
              {select('education_format', (['full_time', 'part_time', 'evening', 'distance'] as const)
                .map((v) => [v, t(`register.eduFormat.${v}`)]), true)}
              {select('graduation_year', Array.from({ length: 8 }, (_, i) => String(year - 1 + i)).map((y) => [y, y]), true)}
            </Section>

            <Section title={t('register.sections.professional')}>
              {text('preferred_position', { span: true })}
              {area('interests')}
              {text('technical_skills', { ph: true, hint: t('common.commaHint') })}
              {text('software_skills', { ph: true, hint: t('common.commaHint') })}
              {text('languages', { ph: true, hint: t('common.commaHint') })}
              {select('english_level', (['none', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const)
                .map((v) => [v, t(`register.english.${v}`)]))}
              {area('work_experience')}
              {area('internship_experience')}
              {area('career_expectations')}
            </Section>

            <Section title={t('register.sections.documents')}>
              {design.cvEnabled && (
                <Field label={t('register.fields.cv')} error={errors.cv} className="sm:col-span-2">
                  <input key={`cv${fileKey}`} type="file" accept=".pdf,.doc,.docx" className="input"
                         onChange={(e) => setCv(e.target.files?.[0] ?? null)} />
                </Field>
              )}
              <Field label={`${t('register.fields.certificates')} (${t('common.optional')})`} error={errors.certs}>
                <input key={`ce${fileKey}`} type="file" multiple accept=".pdf,.jpg,.jpeg,.png" className="input"
                       onChange={(e) => setCerts(Array.from(e.target.files ?? []))} />
              </Field>
              {text('linkedin_url', { type: 'url', ph: true })}
            </Section>

            <Section title={t('register.sections.additional')}>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={f.available_internship}
                       onChange={(e) => set('available_internship', e.target.checked)} />
                {t('register.fields.available_internship')}
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={f.available_fulltime}
                       onChange={(e) => set('available_fulltime', e.target.checked)} />
                {t('register.fields.available_fulltime')}
              </label>
              <div className="sm:col-span-2">
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" className="mt-1" checked={f.consent_given}
                         onChange={(e) => set('consent_given', e.target.checked)} />
                  <span>{t('register.fields.consent')} <span className="text-red-600">*</span></span>
                </label>
                {errors.consent_given && <p className="mt-1 text-xs text-red-600">{errors.consent_given}</p>}
              </div>
            </Section>

            {formError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{formError}</div>
            )}
            <button type="submit" className="btn-primary w-full py-3 text-base" disabled={busy}>
              {busy ? t('register.submitting') : t('register.submit')}
            </button>
          </form>
        )}
      </>
  );

  if (embedded) return content;
  return (
    <PublicShell>
      <Announcement />
      {content}
    </PublicShell>
  );
}
