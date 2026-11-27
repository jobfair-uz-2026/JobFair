import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { ml, type Department, type Lang, type Vacancy } from '../lib/types';
import { splitList } from '../lib/phone';
import { LANGS } from '../i18n';

const blank = () => ({ title: { uz: '', ru: '', en: '' }, description: { uz: '', ru: '', en: '' }, department_id: '', skills: '' });

export default function Vacancies() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const [rows, setRows] = useState<Vacancy[]>([]);
  const [deps, setDeps] = useState<Department[]>([]);
  const [form, setForm] = useState(blank());
  const [editing, setEditing] = useState<string | null>(null);
  const [show, setShow] = useState(false);
  const [err, setErr] = useState('');

  async function load() {
    const [v, d] = await Promise.all([
      supabase.from('vacancies').select('*').order('created_at'),
      supabase.from('departments').select('*'),
    ]);
    setRows((v.data as Vacancy[]) ?? []);
    setDeps((d.data as Department[]) ?? []);
  }
  useEffect(() => { load(); }, []);

  function edit(v: Vacancy) {
    setForm({ title: { ...v.title }, description: Object.assign({ uz: '', ru: '', en: '' }, v.description),
      department_id: v.department_id ?? '', skills: v.required_skills.join(', ') });
    setEditing(v.id); setShow(true); setErr('');
  }

  async function save() {
    if (LANGS.some((l) => !form.title[l].trim())) { setErr(t('vacancies.allLangs')); return; }
    const row = {
      title: form.title, description: form.description,
      department_id: form.department_id || null, required_skills: splitList(form.skills),
    };
    const { error } = editing
      ? await supabase.from('vacancies').update(row).eq('id', editing)
      : await supabase.from('vacancies').insert(row);
    if (error) { setErr(t('common.error')); return; }
    setShow(false); setEditing(null); setForm(blank()); load();
  }

  async function toggle(v: Vacancy) {
    await supabase.from('vacancies').update({ is_active: !v.is_active }).eq('id', v.id);
    load();
  }

  const langLabel: Record<Lang, string> = { uz: t('vacancies.inUz'), ru: t('vacancies.inRu'), en: t('vacancies.inEn') };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t('vacancies.title')}</h1>
        <button className="btn-primary" onClick={() => { setForm(blank()); setEditing(null); setShow(!show); setErr(''); }}>
          <Plus size={16} /> {t('vacancies.add')}
        </button>
      </div>

      {show && (
        <div className="card space-y-3">
          {LANGS.map((l) => (
            <div key={l} className="grid gap-3 sm:grid-cols-2">
              <label><span className="label">{t('vacancies.name')} ({langLabel[l]}) *</span>
                <input className="input" value={form.title[l]}
                       onChange={(e) => setForm({ ...form, title: { ...form.title, [l]: e.target.value } })} />
              </label>
              <label><span className="label">{t('vacancies.description')} ({langLabel[l]})</span>
                <input className="input" value={form.description[l]}
                       onChange={(e) => setForm({ ...form, description: { ...form.description, [l]: e.target.value } })} />
              </label>
            </div>
          ))}
          <div className="grid gap-3 sm:grid-cols-2">
            <label><span className="label">{t('vacancies.department')}</span>
              <select className="input" value={form.department_id} onChange={(e) => setForm({ ...form, department_id: e.target.value })}>
                <option value="">—</option>
                {deps.map((d) => <option key={d.id} value={d.id}>{ml(d.name, lang)}</option>)}
              </select>
            </label>
            <label><span className="label">{t('vacancies.skills')}</span>
              <input className="input" value={form.skills} placeholder={t('common.commaHint')}
                     onChange={(e) => setForm({ ...form, skills: e.target.value })} />
            </label>
          </div>
          {err && <p className="text-sm text-red-600">{err}</p>}
          <div className="flex gap-2">
            <button className="btn-primary" onClick={save}>{t('common.save')}</button>
            <button className="btn-secondary" onClick={() => setShow(false)}>{t('common.cancel')}</button>
          </div>
        </div>
      )}

      <div className="card overflow-x-auto p-0">
        <table className="w-full">
          <thead className="border-b border-slate-200 bg-slate-50">
            <tr>
              <th className="th">{t('vacancies.name')}</th>
              <th className="th">{t('vacancies.department')}</th>
              <th className="th">{t('vacancies.skills')}</th>
              <th className="th">{t('vacancies.status')}</th>
              <th className="th">{t('common.actions')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((v) => (
              <tr key={v.id} className="border-b border-slate-100">
                <td className="td font-medium">{ml(v.title, lang)}
                  {ml(v.description, lang) && <div className="text-xs font-normal text-slate-500">{ml(v.description, lang)}</div>}
                </td>
                <td className="td">{ml(deps.find((d) => d.id === v.department_id)?.name, lang) || '—'}</td>
                <td className="td text-xs">{v.required_skills.join(', ')}</td>
                <td className="td">
                  <button onClick={() => toggle(v)}
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${v.is_active ? 'bg-green-100 text-green-800' : 'bg-slate-100 text-slate-500'}`}>
                    {v.is_active ? t('common.active') : t('common.inactive')}
                  </button>
                </td>
                <td className="td"><button className="text-sm text-blue-700 hover:underline" onClick={() => edit(v)}>✎</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
