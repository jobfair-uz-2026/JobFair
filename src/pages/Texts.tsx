import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RotateCcw, Save, Search } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { BASE, LANGS } from '../i18n';
import { useSettings, type TextRow } from '../lib/settings';

function flatten(o: Record<string, unknown>, p = ''): Record<string, string> {
  const r: Record<string, string> = {};
  Object.entries(o).forEach(([k, v]) => {
    const key = p ? `${p}.${k}` : k;
    if (v && typeof v === 'object') Object.assign(r, flatten(v as Record<string, unknown>, key));
    else r[key] = String(v);
  });
  return r;
}

const PAGE = 40;

/** Super admin: saytdagi barcha yozuvlarni uch tilda tahrirlash */
export default function Texts() {
  const { t } = useTranslation();
  const { reload } = useSettings();
  const base = useMemo(() => Object.fromEntries(LANGS.map((l) => [l, flatten(BASE[l] as Record<string, unknown>)])) as Record<string, Record<string, string>>, []);
  const keys = useMemo(() => Object.keys(base.uz), [base]);
  const [over, setOver] = useState<Record<string, TextRow>>({});
  const [draft, setDraft] = useState<Record<string, TextRow>>({});
  const [q, setQ] = useState('');
  const [onlyChanged, setOnlyChanged] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const [saved, setSaved] = useState('');

  async function load() {
    const { data } = await supabase.from('app_texts').select('key, uz, ru, en');
    const m: Record<string, TextRow> = {};
    ((data as TextRow[]) ?? []).forEach((r) => { m[r.key] = r; });
    setOver(m);
    setDraft({});
  }
  useEffect(() => { load(); }, []);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return keys.filter((k) => (!onlyChanged || over[k]) && (!s || k.toLowerCase().includes(s)
      || LANGS.some((l) => (over[k]?.[l] ?? base[l][k] ?? '').toLowerCase().includes(s))));
  }, [keys, q, onlyChanged, over, base]);

  const value = (k: string, l: (typeof LANGS)[number]) => draft[k]?.[l] ?? over[k]?.[l] ?? base[l][k] ?? '';

  function edit(k: string, l: (typeof LANGS)[number], v: string) {
    setDraft((p) => {
      const cur = p[k] ?? { key: k, uz: value(k, 'uz'), ru: value(k, 'ru'), en: value(k, 'en') };
      return { ...p, [k]: { ...cur, [l]: v } };
    });
  }

  async function save(k: string) {
    const d = draft[k];
    if (!d) return;
    const row: TextRow = { key: k, uz: null, ru: null, en: null };
    LANGS.forEach((l) => { const v = (d[l] ?? '').trim(); row[l] = v && v !== base[l][k] ? v : null; });
    if (LANGS.every((l) => row[l] === null)) await supabase.from('app_texts').delete().eq('key', k);
    else await supabase.from('app_texts').upsert({ ...row, updated_at: new Date().toISOString() });
    await load(); await reload();
    setSaved(k); setTimeout(() => setSaved(''), 1500);
  }

  async function reset(k: string) {
    await supabase.from('app_texts').delete().eq('key', k);
    await load(); await reload();
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t('texts.title')}</h1>
      <p className="text-sm text-slate-600">{t('texts.hint')}</p>
      <div className="card flex flex-wrap items-center gap-3 p-4">
        <div className="relative min-w-[240px] flex-1">
          <Search size={16} className="absolute left-3 top-2.5 text-slate-400" />
          <input className="input pl-9" placeholder={t('texts.search')} value={q} onChange={(e) => { setQ(e.target.value); setLimit(PAGE); }} />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={onlyChanged} onChange={(e) => setOnlyChanged(e.target.checked)} /> {t('texts.onlyChanged')}
        </label>
        <span className="text-sm text-slate-500">{t('candidates.found', { n: list.length })}</span>
      </div>

      <div className="space-y-3">
        {list.slice(0, limit).map((k) => (
          <div key={k} className={`card p-4 ${over[k] ? 'border-amber-300' : ''}`}>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <code className="text-xs text-slate-500">{k}</code>
              <div className="flex items-center gap-2">
                {saved === k && <span className="text-xs text-green-700">{t('common.saved')}</span>}
                {over[k] && <button className="btn-secondary btn-sm" onClick={() => reset(k)}><RotateCcw size={14} /> {t('texts.reset')}</button>}
                <button className="btn-primary btn-sm" disabled={!draft[k]} onClick={() => save(k)}><Save size={14} /> {t('common.save')}</button>
              </div>
            </div>
            <div className="grid gap-2 md:grid-cols-3">
              {LANGS.map((l) => (
                <label key={l}>
                  <span className="text-xs font-medium text-slate-500">{t(`lang.${l}`)}</span>
                  <textarea className="input min-h-[40px] text-sm" rows={value(k, l).length > 60 ? 3 : 1}
                            value={value(k, l)} onChange={(e) => edit(k, l, e.target.value)} />
                </label>
              ))}
            </div>
          </div>
        ))}
      </div>
      {list.length > limit && (
        <div className="text-center"><button className="btn-secondary" onClick={() => setLimit(limit + PAGE)}>{t('texts.more')}</button></div>
      )}
    </div>
  );
}
