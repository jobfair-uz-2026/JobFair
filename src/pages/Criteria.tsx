import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowUp, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { ml, type Criterion, type Lang, type ML } from '../lib/types';
import { LANGS } from '../i18n';
import Modal from '../components/Modal';

export default function Criteria() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const [rows, setRows] = useState<Criterion[]>([]);
  const [form, setForm] = useState<{ id: string | null; name: ML } | null>(null);
  const [err, setErr] = useState('');
  const langLabel: Record<Lang, string> = { uz: t('vacancies.inUz'), ru: t('vacancies.inRu'), en: t('vacancies.inEn') };

  async function load() {
    const { data } = await supabase.from('criteria').select('*').order('sort_order');
    setRows((data as Criterion[]) ?? []);
  }
  useEffect(() => { load(); }, []);

  const active = rows.filter((r) => r.is_active);
  const removed = rows.filter((r) => !r.is_active);

  async function save() {
    if (!form) return;
    if (LANGS.some((l) => !form.name[l].trim())) { setErr(t('vacancies.allLangs')); return; }
    const { error } = form.id
      ? await supabase.from('criteria').update({ name: form.name }).eq('id', form.id)
      : await supabase.from('criteria').insert({ name: form.name, sort_order: (rows.at(-1)?.sort_order ?? 0) + 1 });
    if (error) { setErr(t('common.error')); return; }
    setForm(null); load();
  }

  async function move(i: number, dir: -1 | 1) {
    const a = active[i], b = active[i + dir];
    if (!a || !b) return;
    await Promise.all([
      supabase.from('criteria').update({ sort_order: b.sort_order }).eq('id', a.id),
      supabase.from('criteria').update({ sort_order: a.sort_order }).eq('id', b.id),
    ]);
    load();
  }

  async function setActive(c: Criterion, v: boolean) {
    if (!v && !confirm(t('criteria.confirmDelete', { name: ml(c.name, lang) }))) return;
    await supabase.from('criteria').update({ is_active: v }).eq('id', c.id);
    load();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t('criteria.title')}</h1>
        <button className="btn-primary" onClick={() => { setErr(''); setForm({ id: null, name: { uz: '', ru: '', en: '' } }); }}>
          <Plus size={16} /> {t('criteria.add')}
        </button>
      </div>
      <p className="text-sm text-slate-600">{t('criteria.hint')}</p>

      <div className="card divide-y divide-slate-100 p-0">
        {active.map((c, i) => (
          <div key={c.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
            <div className="flex items-center gap-3">
              <span className="w-6 text-right text-sm text-slate-400">{i + 1}.</span>
              <div>
                <div className="text-sm font-medium">{ml(c.name, lang)}</div>
                <div className="text-xs text-slate-500">{LANGS.map((l) => c.name[l]).join(' · ')}</div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button className="text-slate-500 hover:text-slate-900 disabled:opacity-30" disabled={i === 0} onClick={() => move(i, -1)} title="↑"><ArrowUp size={16} /></button>
              <button className="text-slate-500 hover:text-slate-900 disabled:opacity-30" disabled={i === active.length - 1} onClick={() => move(i, 1)} title="↓"><ArrowDown size={16} /></button>
              <button className="text-slate-600 hover:text-slate-900" title={t('common.edit')} onClick={() => { setErr(''); setForm({ id: c.id, name: { ...c.name } }); }}><Pencil size={16} /></button>
              <button className="text-red-600 hover:text-red-800" title={t('common.delete')} onClick={() => setActive(c, false)}><Trash2 size={16} /></button>
            </div>
          </div>
        ))}
        {!active.length && <p className="px-4 py-6 text-center text-sm text-slate-500">{t('criteria.none')}</p>}
      </div>

      {removed.length > 0 && (
        <details className="card p-4">
          <summary className="cursor-pointer text-sm font-medium text-slate-600">{t('criteria.removed', { n: removed.length })}</summary>
          <div className="mt-3 divide-y divide-slate-100">
            {removed.map((c) => (
              <div key={c.id} className="flex items-center justify-between py-2">
                <span className="text-sm text-slate-500">{ml(c.name, lang)}</span>
                <button className="btn-secondary btn-sm" onClick={() => setActive(c, true)}><RotateCcw size={14} /> {t('criteria.restore')}</button>
              </div>
            ))}
          </div>
        </details>
      )}

      {form && (
        <Modal title={form.id ? t('common.edit') : t('criteria.add')} onClose={() => setForm(null)}>
          <div className="space-y-3">
            {LANGS.map((l) => (
              <label key={l} className="block"><span className="label">{t('criteria.name')} ({langLabel[l]}) *</span>
                <input className="input" value={form.name[l]} onChange={(e) => setForm({ ...form, name: { ...form.name, [l]: e.target.value } })} /></label>
            ))}
            {err && <p className="text-sm text-red-600">{err}</p>}
            <div className="flex justify-end gap-2">
              <button className="btn-secondary" onClick={() => setForm(null)}>{t('common.cancel')}</button>
              <button className="btn-primary" onClick={save}>{t('common.save')}</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
