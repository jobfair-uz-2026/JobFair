import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import { ml, type Department, type Lang, type ML, type Vacancy } from '../lib/types';
import { splitList } from '../lib/phone';
import { LANGS } from '../i18n';
import Modal from '../components/Modal';

const emptyML = (): ML => ({ uz: '', ru: '', en: '' });
const blank = () => ({ title: emptyML(), description: emptyML(), department_id: '', skills: '' });

export default function Vacancies() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { can } = useAuth();
  const [rows, setRows] = useState<Vacancy[]>([]);
  const [deps, setDeps] = useState<Department[]>([]);
  const [form, setForm] = useState(blank());
  const [editing, setEditing] = useState<string | null>(null);
  const [show, setShow] = useState(false);
  const [err, setErr] = useState('');
  const [depForm, setDepForm] = useState<{ id: string | null; name: ML } | null>(null);

  const langLabel: Record<Lang, string> = { uz: t('vacancies.inUz'), ru: t('vacancies.inRu'), en: t('vacancies.inEn') };

  async function load() {
    const [v, d] = await Promise.all([
      supabase.from('vacancies').select('*').order('created_at'),
      supabase.from('departments').select('*').order('created_at'),
    ]);
    setRows((v.data as Vacancy[]) ?? []);
    setDeps((d.data as Department[]) ?? []);
  }
  useEffect(() => { load(); }, []);

  function edit(v: Vacancy) {
    setForm({ title: { ...emptyML(), ...v.title }, description: { ...emptyML(), ...v.description },
      department_id: v.department_id ?? '', skills: v.required_skills.join(', ') });
    setEditing(v.id); setShow(true); setErr('');
  }

  async function save() {
    if (LANGS.some((l) => !form.title[l].trim())) { setErr(t('vacancies.allLangs')); return; }
    const row = { title: form.title, description: form.description,
      department_id: form.department_id || null, required_skills: splitList(form.skills) };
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

  async function remove(v: Vacancy) {
    if (!confirm(t('vacancies.confirmDelete', { name: ml(v.title, lang) }))) return;
    const { error } = await supabase.from('vacancies').delete().eq('id', v.id);
    if (error) alert(t('common.error'));
    load();
  }

  async function saveDep() {
    if (!depForm) return;
    if (LANGS.some((l) => !depForm.name[l].trim())) { alert(t('vacancies.allLangs')); return; }
    const { error } = depForm.id
      ? await supabase.from('departments').update({ name: depForm.name }).eq('id', depForm.id)
      : await supabase.from('departments').insert({ name: depForm.name });
    if (error) { alert(t('common.error')); return; }
    setDepForm(null); load();
  }

  async function removeDep(d: Department) {
    if (!confirm(t('departments.confirmDelete', { name: ml(d.name, lang) }))) return;
    const { error } = await supabase.from('departments').delete().eq('id', d.id);
    if (error) alert(t('common.error'));
    load();
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t('vacancies.title')}</h1>
        <button className="btn-primary" onClick={() => { setForm(blank()); setEditing(null); setShow(true); setErr(''); }}>
          <Plus size={16} /> {t('vacancies.add')}
        </button>
      </div>

      {show && (
        <Modal title={editing ? t('common.edit') : t('vacancies.add')} onClose={() => setShow(false)} wide>
          <div className="space-y-3">
            {LANGS.map((l) => (
              <div key={l} className="grid gap-3 sm:grid-cols-2">
                <label><span className="label">{t('vacancies.name')} ({langLabel[l]}) *</span>
                  <input className="input" value={form.title[l]}
                         onChange={(e) => setForm({ ...form, title: { ...form.title, [l]: e.target.value } })} /></label>
                <label><span className="label">{t('vacancies.description')} ({langLabel[l]})</span>
                  <input className="input" value={form.description[l]}
                         onChange={(e) => setForm({ ...form, description: { ...form.description, [l]: e.target.value } })} /></label>
              </div>
            ))}
            <div className="grid gap-3 sm:grid-cols-2">
              <label><span className="label">{t('vacancies.department')}</span>
                <select className="input" value={form.department_id} onChange={(e) => setForm({ ...form, department_id: e.target.value })}>
                  <option value="">—</option>
                  {deps.map((d) => <option key={d.id} value={d.id}>{ml(d.name, lang)}</option>)}
                </select></label>
              <label><span className="label">{t('vacancies.skills')}</span>
                <input className="input" value={form.skills} placeholder={t('common.commaHint')}
                       onChange={(e) => setForm({ ...form, skills: e.target.value })} /></label>
            </div>
            {err && <p className="text-sm text-red-600">{err}</p>}
            <div className="flex justify-end gap-2">
              <button className="btn-secondary" onClick={() => setShow(false)}>{t('common.cancel')}</button>
              <button className="btn-primary" onClick={save}>{t('common.save')}</button>
            </div>
          </div>
        </Modal>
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
                <td className="td">
                  <div className="flex gap-2">
                    <button className="text-slate-600 hover:text-slate-900" title={t('common.edit')} onClick={() => edit(v)}><Pencil size={16} /></button>
                    <button className="text-red-600 hover:text-red-800" title={t('common.delete')} onClick={() => remove(v)}><Trash2 size={16} /></button>
                  </div>
                </td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={5} className="td py-6 text-center text-slate-500">{t('common.noData')}</td></tr>}
          </tbody>
        </table>
      </div>

      {can('super_admin') && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold">{t('departments.title')}</h2>
            <button className="btn-secondary" onClick={() => setDepForm({ id: null, name: emptyML() })}><Plus size={16} /> {t('departments.add')}</button>
          </div>
          <div className="card divide-y divide-slate-100 p-0">
            {deps.map((d) => (
              <div key={d.id} className="flex items-center justify-between px-4 py-2.5">
                <div>
                  <div className="text-sm font-medium">{ml(d.name, lang)}</div>
                  <div className="text-xs text-slate-500">{LANGS.map((l) => d.name[l]).join(' · ')}</div>
                </div>
                <div className="flex gap-2">
                  <button className="text-slate-600 hover:text-slate-900" title={t('common.edit')} onClick={() => setDepForm({ id: d.id, name: { ...emptyML(), ...d.name } })}><Pencil size={16} /></button>
                  <button className="text-red-600 hover:text-red-800" title={t('common.delete')} onClick={() => removeDep(d)}><Trash2 size={16} /></button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {depForm && (
        <Modal title={depForm.id ? t('common.edit') : t('departments.add')} onClose={() => setDepForm(null)}>
          <div className="space-y-3">
            {LANGS.map((l) => (
              <label key={l} className="block"><span className="label">{t('departments.name')} ({langLabel[l]}) *</span>
                <input className="input" value={depForm.name[l]}
                       onChange={(e) => setDepForm({ ...depForm, name: { ...depForm.name, [l]: e.target.value } })} /></label>
            ))}
            <div className="flex justify-end gap-2">
              <button className="btn-secondary" onClick={() => setDepForm(null)}>{t('common.cancel')}</button>
              <button className="btn-primary" onClick={saveDep}>{t('common.save')}</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
