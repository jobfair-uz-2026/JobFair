import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Bold, Italic, RotateCcw, Save, Trash2, Upload } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { uploadSiteImage } from '../lib/api';
import {
  bgStyle, mergeDesign, textStyle, useSettings, type Bg, type Design as D, type TextStyle,
} from '../lib/settings';
import { LANGS } from '../i18n';
import type { Lang } from '../lib/types';
import { Msg } from '../components/Modal';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="card space-y-3"><h2 className="font-semibold">{title}</h2>{children}</section>;
}

function ImagePick({ onPick, busy }: { onPick: (f: File) => void; busy: boolean }) {
  const { t } = useTranslation();
  return (
    <label className={`btn-secondary cursor-pointer ${busy ? 'pointer-events-none opacity-50' : ''}`}>
      <Upload size={16} /> {busy ? t('common.loading') : t('design.upload')}
      <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
             onChange={(e) => { const f = e.target.files?.[0]; if (f) onPick(f); e.target.value = ''; }} />
    </label>
  );
}

function StyleControls({ s, onChange, sizes }: { s: TextStyle; onChange: (s: TextStyle) => void; sizes: TextStyle['size'][] }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select className="input w-auto" value={s.size} onChange={(e) => onChange({ ...s, size: e.target.value as TextStyle['size'] })}>
        {sizes.map((z) => <option key={z} value={z}>{t(`design.size.${z}`)}</option>)}
      </select>
      <button className={`btn-secondary px-2.5 ${s.bold ? 'bg-slate-200' : ''}`} title={t('design.bold')} onClick={() => onChange({ ...s, bold: !s.bold })}><Bold size={16} /></button>
      <button className={`btn-secondary px-2.5 ${s.italic ? 'bg-slate-200' : ''}`} title={t('design.italic')} onClick={() => onChange({ ...s, italic: !s.italic })}><Italic size={16} /></button>
      <select className="input w-auto" value={s.align ?? 'center'} onChange={(e) => onChange({ ...s, align: e.target.value as TextStyle['align'] })}>
        {(['left', 'center', 'right'] as const).map((a) => <option key={a} value={a}>{t(`design.align.${a}`)}</option>)}
      </select>
      <label className="flex items-center gap-2 text-sm">{t('design.color')}
        <input type="color" value={s.color} onChange={(e) => onChange({ ...s, color: e.target.value })} /></label>
    </div>
  );
}

/** Super admin: fon rasmlari, logotip, ranglar va matn uslubi */
export default function Design() {
  const { t, i18n } = useTranslation();
  const { saved, setPreview, reload } = useSettings();
  const [d, setD] = useState<D>(saved);
  useEffect(() => { setD(saved); }, [saved]);
  const [area, setArea] = useState<'public' | 'admin'>('public');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Tahrirlash paytida butun sayt jonli ko'rinishni ko'rsatadi; sahifadan chiqilsa bekor bo'ladi
  useEffect(() => { setPreview(d); }, [d, setPreview]);
  useEffect(() => () => setPreview(null), [setPreview]);

  const bg = d[area];
  const setBg = (patch: Partial<Bg>) => setD({ ...d, [area]: { ...bg, ...patch } });

  async function upload(f: File, apply: (url: string) => void, maxW?: number) {
    setBusy(true); setMsg(null);
    try { apply(await uploadSiteImage(f, maxW)); } catch { setMsg({ ok: false, text: t('register.errors.upload') }); }
    setBusy(false);
  }

  async function save() {
    setBusy(true);
    const { error } = await supabase.from('app_settings').update({ data: d, updated_at: new Date().toISOString() }).eq('id', 1);
    setBusy(false);
    if (error) { setMsg({ ok: false, text: t('common.error') }); return; }
    setPreview(null);
    await reload();
    setMsg({ ok: true, text: t('design.saved') });
  }

  function resetAll() {
    if (!confirm(t('design.confirmReset'))) return;
    setD({ ...mergeDesign({}), cvEnabled: d.cvEnabled });
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t('design.title')}</h1>
        <div className="flex gap-2">
          <button className="btn-secondary" onClick={resetAll}><RotateCcw size={16} /> {t('design.reset')}</button>
          <button className="btn-secondary" onClick={() => setD(saved)} disabled={busy}>{t('common.cancel')}</button>
          <button className="btn-primary" onClick={save} disabled={busy}><Save size={16} /> {t('common.save')}</button>
        </div>
      </div>
      <p className="text-sm text-slate-600">{t('design.hint')}</p>
      <Msg msg={msg} />

      <div className="grid gap-5 xl:grid-cols-2">
        <div className="space-y-5">
          <Section title={t('design.general')}>
            <div className="flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-2 text-sm">{t('design.primary')}
                <input type="color" value={d.primary} onChange={(e) => setD({ ...d, primary: e.target.value })} /></label>
              <label className="flex items-center gap-2 text-sm">{t('design.fontScale')}
                <select className="input w-auto" value={d.fontScale} onChange={(e) => setD({ ...d, fontScale: e.target.value as D['fontScale'] })}>
                  {(['sm', 'md', 'lg'] as const).map((z) => <option key={z} value={z}>{t(`design.size.${z}`)}</option>)}
                </select></label>
            </div>
          </Section>

          <Section title={t('design.logo')}>
            <div className="flex flex-wrap items-center gap-3">
              <ImagePick busy={busy} onPick={(f) => upload(f, (url) => setD({ ...d, logoUrl: url }), 800)} />
              {d.logoUrl && <button className="btn-danger" onClick={() => setD({ ...d, logoUrl: null })}><Trash2 size={16} /> {t('common.delete')}</button>}
            </div>
            {d.logoUrl && (
              <label className="block text-sm">{t('design.logoSize')}: {d.logoHeight}px
                <input type="range" min={20} max={120} value={d.logoHeight} className="w-full"
                       onChange={(e) => setD({ ...d, logoHeight: Number(e.target.value) })} /></label>
            )}
          </Section>

          <Section title={t('design.background')}>
            <div className="flex overflow-hidden rounded-lg border border-slate-200">
              {(['public', 'admin'] as const).map((a) => (
                <button key={a} onClick={() => setArea(a)}
                        className={`flex-1 px-3 py-2 text-sm ${area === a ? 'bg-[var(--brand)] text-white' : 'bg-white text-slate-700'}`}>
                  {t(`design.area.${a}`)}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-sm">{t('design.bgColor')}
                <input type="color" value={bg.color} onChange={(e) => setBg({ color: e.target.value })} /></label>
              <ImagePick busy={busy} onPick={(f) => upload(f, (url) => setBg({ image: url }))} />
              {bg.image && <button className="btn-danger" onClick={() => setBg({ image: null })}><Trash2 size={16} /> {t('design.removeImage')}</button>}
            </div>
            {bg.image && (
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm">{t('design.fit')}
                  <select className="input" value={bg.size} onChange={(e) => setBg({ size: e.target.value as Bg['size'] })}>
                    {(['cover', 'contain', 'zoom'] as const).map((s) => <option key={s} value={s}>{t(`design.fitOpt.${s}`)}</option>)}
                  </select></label>
                <label className="text-sm">{t('design.position')}
                  <select className="input" value={bg.position} onChange={(e) => setBg({ position: e.target.value })}>
                    {['center', 'top', 'bottom', 'left', 'right'].map((p) => <option key={p} value={p}>{t(`design.pos.${p}`)}</option>)}
                  </select></label>
                {bg.size === 'zoom' && (
                  <label className="text-sm sm:col-span-2">{t('design.zoom')}: {bg.zoom}%
                    <input type="range" min={20} max={300} value={bg.zoom} className="w-full" onChange={(e) => setBg({ zoom: Number(e.target.value) })} /></label>
                )}
                <label className="text-sm sm:col-span-2">{t('design.overlay')}: {Math.round(bg.overlay * 100)}%
                  <input type="range" min={0} max={80} value={Math.round(bg.overlay * 100)} className="w-full"
                         onChange={(e) => setBg({ overlay: Number(e.target.value) / 100 })} /></label>
              </div>
            )}
          </Section>

          <Section title={t('design.titleStyle')}>
            <p className="text-xs text-slate-500">{t('design.titleHint')}</p>
            <StyleControls s={d.title} sizes={['sm', 'md', 'lg', 'xl']} onChange={(s) => setD({ ...d, title: s })} />
          </Section>

          <Section title={t('design.announcement')}>
            <p className="text-xs text-slate-500">{t('design.announcementHint')}</p>
            {LANGS.map((l) => (
              <label key={l} className="block"><span className="text-xs font-medium text-slate-500">{t(`lang.${l}`)}</span>
                <textarea className="input min-h-[60px]" value={d.announcement[l]}
                          onChange={(e) => setD({ ...d, announcement: { ...d.announcement, [l]: e.target.value } })} /></label>
            ))}
            <StyleControls s={d.announcement} sizes={['sm', 'md', 'lg', 'xl']}
                           onChange={(s) => setD({ ...d, announcement: { ...d.announcement, ...s } })} />
          </Section>
        </div>

        <div className="xl:sticky xl:top-20 xl:self-start">
          <Section title={t('design.preview')}>
            <div className="overflow-hidden rounded-lg border border-slate-200" style={{ ...bgStyle(d.public), backgroundAttachment: 'scroll' }}>
              <div className="flex items-center justify-between px-3 py-2">
                {d.logoUrl ? <img src={d.logoUrl} alt="" style={{ height: d.logoHeight * 0.8 }} /> : <span className="font-bold" style={{ color: d.primary }}>{t('app.name')}</span>}
                <span className="rounded border border-slate-300 bg-white px-2 py-0.5 text-xs">🇺🇿 {t(`lang.${i18n.language}`)}</span>
              </div>
              <div className="space-y-3 px-4 pb-6">
                {d.announcement[i18n.language as Lang]?.trim() && (
                  <div className="rounded-lg bg-white/85 px-3 py-2" style={textStyle(d.announcement)}>
                    <p className="whitespace-pre-line">{d.announcement[i18n.language as Lang]}</p>
                  </div>
                )}
                <div className="rounded-lg bg-white p-4 shadow-sm">
                  <div className="mb-3 flex">
                    <span className="flex-1 py-2 text-center text-sm font-semibold text-white" style={{ background: d.primary }}>{t('entry.student')}</span>
                    <span className="flex-1 bg-slate-100 py-2 text-center text-sm font-semibold">{t('entry.hr')}</span>
                  </div>
                  <div style={textStyle(d.title, true)}>{t('register.title')}</div>
                  <div className="mt-3 h-8 rounded border border-slate-300" />
                  <div className="mt-2 h-8 rounded border border-slate-300" />
                  <div className="mt-3 rounded py-2 text-center text-sm text-white" style={{ background: d.primary }}>{t('register.submit')}</div>
                </div>
              </div>
            </div>
            <p className="text-xs text-slate-500">{t('design.previewHint')}</p>
          </Section>
        </div>
      </div>
    </div>
  );
}

