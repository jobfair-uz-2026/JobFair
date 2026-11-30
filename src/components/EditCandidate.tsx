import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase';
import { isEmail, normalizePhone, splitList } from '../lib/phone';
import type { Candidate } from '../lib/types';
import Modal, { Msg } from './Modal';

type Kind = 'text' | 'date' | 'area' | 'list' | 'num' | 'bool' | { opts: [string, string][] };

/** Super admin uchun: nomzodning barcha maydonlarini tahrirlash */
export default function EditCandidate({ c, onClose, onSaved }: { c: Candidate; onClose: () => void; onSaved: (c: Candidate) => void }) {
  const { t } = useTranslation();
  const tf = (k: string) => t(`register.fields.${k}`);
  const FIELDS: [keyof Candidate, string, Kind][] = [
    ['full_name', tf('full_name'), 'text'], ['phone', tf('phone'), 'text'], ['email', tf('email'), 'text'],
    ['birth_date', tf('birth_date'), 'date'],
    ['gender', tf('gender'), { opts: [['male', t('register.gender.male')], ['female', t('register.gender.female')]] }],
    ['university', tf('university'), 'text'], ['faculty', tf('faculty'), 'text'], ['department_name', tf('department_name'), 'text'],
    ['major', tf('major'), 'text'], ['study_year', tf('study_year'), 'num'],
    ['education_format', tf('education_format'), { opts: (['full_time', 'part_time', 'evening', 'distance'] as const).map((v) => [v, t(`register.eduFormat.${v}`)]) }],
    ['graduation_year', tf('graduation_year'), 'num'],
    ['preferred_position', tf('preferred_position'), 'text'],
    ['english_level', tf('english_level'), { opts: (['none', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const).map((v) => [v, t(`register.english.${v}`)]) }],
    ['technical_skills', tf('technical_skills'), 'list'], ['software_skills', tf('software_skills'), 'list'],
    ['languages', tf('languages'), 'list'], ['linkedin_url', tf('linkedin'), 'text'],
    ['interests', tf('interests'), 'area'], ['work_experience', tf('work_experience'), 'area'],
    ['internship_experience', tf('internship_experience'), 'area'], ['career_expectations', tf('career_expectations'), 'area'],
    ['available_internship', tf('available_internship'), 'bool'], ['available_fulltime', tf('available_fulltime'), 'bool'],
  ];

  const init: Record<string, string | boolean> = {};
  FIELDS.forEach(([k, , kind]) => {
    const v = c[k];
    init[k] = kind === 'bool' ? Boolean(v) : kind === 'list' ? (v as string[]).join(', ') : v === null || v === undefined ? '' : String(v);
  });
  const [f, setF] = useState(init);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    const phone = normalizePhone(String(f.phone));
    if (!String(f.full_name).trim() || !String(f.university).trim() || !String(f.major).trim()) {
      setMsg({ ok: false, text: t('register.errors.fix') }); return;
    }
    if (!phone) { setMsg({ ok: false, text: t('register.errors.phone') }); return; }
    if (!isEmail(String(f.email))) { setMsg({ ok: false, text: t('register.errors.email') }); return; }
    const patch: Record<string, unknown> = {};
    FIELDS.forEach(([k, , kind]) => {
      const v = f[k];
      if (kind === 'bool') patch[k] = v;
      else if (kind === 'list') patch[k] = splitList(String(v));
      else if (kind === 'num') patch[k] = String(v).trim() ? Number(v) : null;
      else patch[k] = String(v).trim() || null;
    });
    patch.phone = phone;
    patch.email = String(f.email).trim().toLowerCase();
    setBusy(true);
    const { data, error } = await supabase.from('candidates').update(patch).eq('id', c.id).select().single();
    setBusy(false);
    if (error) {
      setMsg({ ok: false, text: /duplicate|unique/i.test(error.message) ? t('register.errors.DUPLICATE_PHONE') : t('common.error') });
      return;
    }
    onSaved(data as Candidate);
    onClose();
  }

  return (
    <Modal title={`${t('common.edit')}: ${c.candidate_code}`} onClose={onClose} wide>
      <div className="grid max-h-[65vh] gap-3 overflow-y-auto pr-1 sm:grid-cols-2">
        {FIELDS.map(([k, label, kind]) => (
          <label key={k} className={kind === 'area' ? 'sm:col-span-2' : kind === 'bool' ? 'flex items-center gap-2 text-sm' : ''}>
            {kind === 'bool' ? (
              <><input type="checkbox" checked={Boolean(f[k])} onChange={(e) => setF({ ...f, [k]: e.target.checked })} />{label}</>
            ) : (
              <>
                <span className="label">{label}</span>
                {typeof kind === 'object' ? (
                  <select className="input" value={String(f[k])} onChange={(e) => setF({ ...f, [k]: e.target.value })}>
                    <option value="">—</option>
                    {kind.opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                ) : kind === 'area' ? (
                  <textarea className="input min-h-[64px]" value={String(f[k])} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
                ) : (
                  <input className="input" type={kind === 'date' ? 'date' : kind === 'num' ? 'number' : 'text'}
                         value={String(f[k])} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
                )}
              </>
            )}
          </label>
        ))}
      </div>
      <div className="mt-4 space-y-3">
        <Msg msg={msg} />
        <div className="flex justify-end gap-2">
          <button className="btn-secondary" onClick={onClose}>{t('common.cancel')}</button>
          <button className="btn-primary" onClick={save} disabled={busy}>{t('common.save')}</button>
        </div>
      </div>
    </Modal>
  );
}
